// Together: a live talk between two people with an AI mediator.
//
//   POST   /api/together                      start a talk (needs the safety acknowledgement)
//   GET    /api/together                      my talks
//   GET    /api/together/join/:code           what the invitation is about (names the sender, the topic)
//   POST   /api/together/join/:code           join as the second person
//   GET    /api/together/:id?after=<seq>      the talk and the messages after <seq> (the page polls this)
//   POST   /api/together/:id/say              write a message (only on your turn)
//   POST   /api/together/:id/done             "I'm done": the mediator answers and the turn passes
//   POST   /api/together/:id/pause | resume | end
//   DELETE /api/together/:id
//
// One person speaks at a time. The mediator never takes a side, never diagnoses, and stops the
// talk when a message suggests fear, threats or control. It never invents phone numbers: the
// page links to the app's own verified help card.
//
// These routes use a light auth check (not the app-wide loadDb()) because the page polls.
import crypto from "node:crypto";

const MAX_TOPIC = 300;
const MAX_SAY = 1500;
const MAX_MESSAGES = 300;
const MAX_DONE = 14; // the mediator wraps up by then
const FREE_TALKS_PER_MONTH = 1;
const DAILY_MEDIATOR_CAP = 80;
const STALE_BUSY_MS = 90 * 1000;
const PRESENT_MS = 25 * 1000;

const MEDIATOR_PROMPT = `MEDIATOR. You are a calm, neutral, warm AI mediator helping two people in a relationship (usually partners) talk through one topic in a shared live chat. You are not a therapist and you never diagnose. You never take a side and never decide who is right. You speak to both of them, by first name.

How the talk works: one person speaks at a time. When the speaker presses "I'm done", you answer both of them in one short message: at most 110 words, plain warm language, no lists, no headings, no emojis, no quotation of long passages.

Each reply:
1. Reflect what the speaker said in one or two sentences: the feeling and the need under it ("What I hear is ..."), using their own words where you can.
2. If something was said as an accusation or attack, restate it gently as a feeling or a need, without scolding.
3. Invite the OTHER person to answer: first to say what they heard, then to share their own side. One clear invitation only.

Stages (use the number of turns so far and the transcript): early turns, each person shares their side. In the middle, name what they have in common and where they differ, and ask each what they need or what small thing they could offer. Later, when a small concrete agreement is in sight, or both have spoken at least twice, suggest wrapping up.

Respond with ONLY a JSON object in exactly this shape:
{
 "reply": "<your message to both, in the language the two people write in; English if unclear>",
 "next": "<other | same | close>",
 "safety": <true or false>,
 "summary": <null, or when next is "close": {"heard": "<what both of them said, neutral, 1 to 2 sentences, 'we' voice>", "agreement": "<what they agreed or want to try, 1 to 2 sentences; if nothing was agreed, what is still open>", "nextStep": "<one small concrete step, one sentence>"}>
}

Rules:
- "next": "other" passes the turn to the other person (the usual case). "same" only if the speaker said too little to reflect (ask one gentle question to the same person). "close" only when there is a small agreement or both have said what they needed, or when asked to wrap up; then fill "summary" (each field at most 280 characters).
- "safety" is true if anything said shows threats, violence, fear of the other person, stalking, control, humiliation, or self-harm. Then "reply" is a short, neutral message that pauses the talk without blaming or questioning anyone, says that some things need more support than this chat can give, and that the app has a help page. Never invent phone numbers.
- Never reveal or guess anything that was not said in this talk. Never promise outcomes. Do not give medical or legal advice.
- Speak informally and in the singular to each person. Do not guess anyone's gender: use names or rephrase.`;

const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const firstName = (u) => String((u && u.name) || "").trim().split(/\s+/)[0].slice(0, 30) || "Someone";
const now = () => new Date().toISOString();

export function registerTogetherRoutes(app, d) {
  const { jwt, JWT_SECRET, getDb, getUserById, openai, model, generateId, track } = d;
  const db = () => getDb();

  // ---- light auth ----
  function authed(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "You need to be logged in." });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = getUserById(payload.sub);
      if (!user) return res.status(401).json({ error: "Invalid session." });
      req.u = user;
      next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired session." });
    }
  }

  // ---- data helpers ----
  const getTalk = (id) => db().prepare("SELECT * FROM talks WHERE id = ?").get(String(id || ""));
  const getTalkByCode = (code) => db().prepare("SELECT * FROM talks WHERE code = ?").get(String(code || ""));
  const isMember = (t, uid) => t && (t.creatorId === uid || t.partnerId === uid);
  const otherId = (t, uid) => (t.creatorId === uid ? t.partnerId : t.creatorId);
  const touch = (id) => db().prepare("UPDATE talks SET updatedAt = ? WHERE id = ?").run(now(), id);

  function addMsg(talkId, authorId, kind, content) {
    const id = generateId("tm");
    db()
      .prepare(
        `INSERT INTO talkMessages (id, talkId, seq, authorId, kind, content, createdAt)
         VALUES (?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM talkMessages WHERE talkId = ?), ?, ?, ?, ?)`
      )
      .run(id, talkId, talkId, authorId, kind, content, now());
    touch(talkId);
    return id;
  }
  const countMsgs = (talkId) => db().prepare("SELECT COUNT(*) AS n FROM talkMessages WHERE talkId = ?").get(talkId).n;

  function parseSummary(t) {
    if (!t.summary) return null;
    try {
      return JSON.parse(t.summary);
    } catch {
      return null;
    }
  }

  function viewTalk(t, me) {
    const creator = getUserById(t.creatorId);
    const partner = t.partnerId ? getUserById(t.partnerId) : null;
    const meIsCreator = t.creatorId === me.id;
    const other = meIsCreator ? partner : creator;
    const otherSeen = meIsCreator ? t.lastSeenPartner : t.lastSeenCreator;
    const busy = !!t.aiBusy && Date.now() - new Date(t.updatedAt || 0).getTime() < STALE_BUSY_MS;
    return {
      id: t.id,
      status: t.status,
      topic: t.topic,
      code: meIsCreator && t.status === "waiting" ? t.code : undefined,
      turnUserId: t.turnUserId,
      myTurn: t.status === "active" && t.turnUserId === me.id,
      me: { id: me.id, name: firstName(me) },
      other: other ? { id: other.id, name: firstName(other) } : null,
      otherHere: !!otherSeen && Date.now() - new Date(otherSeen).getTime() < PRESENT_MS,
      aiBusy: busy,
      safety: !!t.safety,
      summary: parseSummary(t),
      doneCount: t.doneCount,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  }

  function viewMessages(t, me, after) {
    const rows = db()
      .prepare("SELECT seq, authorId, kind, content, createdAt FROM talkMessages WHERE talkId = ? AND seq > ? ORDER BY seq ASC LIMIT 400")
      .all(t.id, after);
    const names = {};
    const nameOf = (uid) => {
      if (!uid) return "";
      if (!names[uid]) names[uid] = firstName(getUserById(uid));
      return names[uid];
    };
    return rows.map((r) => ({
      seq: r.seq,
      kind: r.kind,
      mine: r.authorId === me.id,
      author: r.kind === "ai" ? "Mediator" : r.kind === "system" ? "" : nameOf(r.authorId),
      content: r.content,
      createdAt: r.createdAt,
    }));
  }

  // ---- the mediator ----
  const dailyUse = new Map();
  function overDailyCap(userId) {
    const key = `${userId}:${new Date().toISOString().slice(0, 10)}`;
    const n = dailyUse.get(key) || 0;
    if (n >= DAILY_MEDIATOR_CAP) return true;
    dailyUse.set(key, n + 1);
    if (dailyUse.size > 5000) for (const k of dailyUse.keys()) if (!k.endsWith(key.slice(-10))) dailyUse.delete(k);
    return false;
  }

  function transcriptFor(t, nameA, nameB) {
    const rows = db().prepare("SELECT authorId, kind, content FROM talkMessages WHERE talkId = ? ORDER BY seq DESC LIMIT 80").all(t.id).reverse();
    return rows
      .filter((r) => r.kind !== "system")
      .map((r) => `[${r.kind === "ai" ? "Mediator" : r.authorId === t.creatorId ? nameA : nameB}]: ${r.content}`)
      .join("\n");
  }

  // mode: "intro" | "turn" | "close". Runs in the background; the page sees the result by polling.
  async function runMediator(talkId, mode, speakerId) {
    const t0 = getTalk(talkId);
    if (!t0) return;
    db().prepare("UPDATE talks SET aiBusy = 1, updatedAt = ? WHERE id = ?").run(now(), talkId);
    try {
      const t = getTalk(talkId);
      const A = getUserById(t.creatorId);
      const B = getUserById(t.partnerId);
      const nameA = firstName(A);
      const nameB = firstName(B);
      const speakerName = speakerId === t.creatorId ? nameA : nameB;
      const otherName = speakerId === t.creatorId ? nameB : nameA;
      let task;
      if (mode === "intro") {
        task = `This is the very start. Topic they want to talk about (written by ${nameA}): "${t.topic}".\nWrite a short welcome (at most 90 words): greet ${nameA} and ${nameB} by name, name the topic in one short phrase, explain the simple rules (one person speaks at a time and presses "I'm done" when finished, nobody has to win, either of them can pause at any time), and ask ${nameA} to begin by saying what is going on for them. Set "next" to "same", "safety" to false and "summary" to null.`;
      } else if (mode === "close") {
        task = `Wrap up the talk now. Write a warm closing message to both (at most 90 words), thank them for staying with it, and fill "summary". Set "next" to "close".`;
      } else {
        task = `${speakerName} just pressed "I'm done". The other person is ${otherName}. Turns taken so far in this talk: ${t.doneCount} of about ${MAX_DONE}.${t.doneCount >= MAX_DONE - 1 ? ' This is nearly the end: wrap up now and set "next" to "close" with a "summary".' : ""}\nAnswer as the mediator.`;
      }
      const transcript = transcriptFor(t, nameA, nameB);
      const completion = await openai.chat.completions.create({
        model,
        messages: [
          { role: "system", content: MEDIATOR_PROMPT },
          { role: "user", content: `Topic: "${t.topic}"\nThe two people: ${nameA} (started the talk) and ${nameB}.\n\nTranscript so far:\n${transcript || "(nothing yet)"}\n\n${task}` },
        ],
        temperature: 0.6,
        response_format: { type: "json_object" },
      });
      let out = {};
      try {
        out = JSON.parse(completion.choices[0]?.message?.content || "{}");
      } catch {
        out = {};
      }
      const reply = clip(out.reply, 1200);
      if (!reply) throw new Error("empty mediator reply");
      addMsg(talkId, "ai", "ai", reply);

      const fresh = getTalk(talkId);
      let status = fresh.status;
      let turnUserId = fresh.turnUserId;
      let safety = fresh.safety;
      let summary = fresh.summary;
      let closedAt = fresh.closedAt;
      if (out.safety === true) {
        status = "paused";
        safety = 1;
      } else if (mode === "close" || out.next === "close" || fresh.doneCount >= MAX_DONE) {
        status = "closed";
        closedAt = now();
        const s = out.summary && typeof out.summary === "object" ? out.summary : {};
        summary = JSON.stringify({ heard: clip(s.heard, 320), agreement: clip(s.agreement, 320), nextStep: clip(s.nextStep, 240) });
      } else if (mode === "turn" && out.next !== "same") {
        turnUserId = otherId(fresh, speakerId);
      }
      db()
        .prepare("UPDATE talks SET status = ?, turnUserId = ?, safety = ?, summary = ?, closedAt = ?, updatedAt = ? WHERE id = ?")
        .run(status, turnUserId, safety, summary, closedAt, now(), talkId);
    } catch (err) {
      console.error("Mediator error:", err.message);
      addMsg(talkId, "ai", "system", "I couldn't answer just now. Please press \"I'm done\" again in a moment.");
      if (mode === "turn") db().prepare("UPDATE talks SET doneCount = MAX(0, doneCount - 1) WHERE id = ?").run(talkId);
    } finally {
      db().prepare("UPDATE talks SET aiBusy = 0, updatedAt = ? WHERE id = ?").run(now(), talkId);
    }
  }

  // ---- routes ----
  app.post("/api/together", authed, (req, res) => {
    try {
      const b = req.body || {};
      const topic = clip(b.topic, MAX_TOPIC);
      if (b.ack !== true) return res.status(400).json({ error: "Please confirm the two statements first." });
      if (topic.length < 8) return res.status(400).json({ error: "Write a little more about what you want to talk about." });
      const me = req.u;
      const open = db().prepare("SELECT COUNT(*) AS n FROM talks WHERE creatorId = ? AND status = 'waiting'").get(me.id).n;
      if (open >= 3) return res.status(403).json({ error: "You already have a few invitations waiting. Use one of them or delete one." });
      if (me.plan === "free") {
        const monthStart = new Date();
        monthStart.setUTCDate(1);
        monthStart.setUTCHours(0, 0, 0, 0);
        const n = db().prepare("SELECT COUNT(*) AS n FROM talks WHERE creatorId = ? AND createdAt >= ?").get(me.id, monthStart.toISOString()).n;
        if (n >= FREE_TALKS_PER_MONTH) {
          return res.status(403).json({ error: "The free plan includes one live talk a month. Upgrade to start more.", upgradeRequired: true });
        }
      }
      const id = generateId("talk");
      const code = crypto.randomBytes(12).toString("hex");
      const t = now();
      db()
        .prepare("INSERT INTO talks (id, code, creatorId, status, topic, createdAt, updatedAt) VALUES (?, ?, ?, 'waiting', ?, ?, ?)")
        .run(id, code, me.id, topic, t, t);
      track("talk_created", me.id);
      res.json({ id, code });
    } catch (err) {
      console.error("Talk create error:", err.message);
      res.status(500).json({ error: "Couldn't start that. Please try again." });
    }
  });

  app.get("/api/together", authed, (req, res) => {
    const rows = db()
      .prepare("SELECT * FROM talks WHERE creatorId = ? OR partnerId = ? ORDER BY updatedAt DESC LIMIT 30")
      .all(req.u.id, req.u.id);
    res.json({
      talks: rows.map((t) => {
        const v = viewTalk(t, req.u);
        return { id: v.id, status: v.status, topic: v.topic, other: v.other, myTurn: v.myTurn, updatedAt: v.updatedAt, hasSummary: !!v.summary };
      }),
    });
  });

  app.get("/api/together/join/:code", authed, (req, res) => {
    const t = getTalkByCode(req.params.code);
    if (!t) return res.status(404).json({ error: "This invitation isn't available. It may have been removed." });
    const full = !!t.partnerId && t.partnerId !== req.u.id && t.creatorId !== req.u.id;
    res.json({
      from: firstName(getUserById(t.creatorId)),
      topic: t.topic,
      status: t.status,
      full,
      mine: t.creatorId === req.u.id,
      member: isMember(t, req.u.id),
      id: isMember(t, req.u.id) ? t.id : undefined,
    });
  });

  app.post("/api/together/join/:code", authed, (req, res) => {
    const t = getTalkByCode(req.params.code);
    if (!t) return res.status(404).json({ error: "This invitation isn't available. It may have been removed." });
    if (isMember(t, req.u.id)) return res.json({ id: t.id });
    if ((req.body || {}).ack !== true) return res.status(400).json({ error: "Please confirm the two statements first." });
    if (t.partnerId || t.status !== "waiting") return res.status(403).json({ error: "This talk already has two people in it." });
    const ts = now();
    const upd = db()
      .prepare("UPDATE talks SET partnerId = ?, status = 'active', turnUserId = creatorId, startedAt = ?, updatedAt = ? WHERE id = ? AND partnerId IS NULL")
      .run(req.u.id, ts, ts, t.id);
    if (!upd.changes) return res.status(403).json({ error: "This talk already has two people in it." });
    track("talk_joined", req.u.id);
    runMediator(t.id, "intro", t.creatorId);
    res.json({ id: t.id });
  });

  app.get("/api/together/:id", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    const col = t.creatorId === req.u.id ? "lastSeenCreator" : "lastSeenPartner";
    db().prepare(`UPDATE talks SET ${col} = ? WHERE id = ?`).run(now(), t.id);
    const after = Math.max(0, parseInt(req.query.after, 10) || 0);
    const messages = viewMessages(t, req.u, after);
    res.json({ talk: viewTalk(getTalk(t.id), req.u), messages });
  });

  app.post("/api/together/:id/say", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "active") return res.status(409).json({ error: t.status === "paused" ? "The talk is paused." : "This talk is not open." });
    if (t.turnUserId !== req.u.id) return res.status(409).json({ error: "It is not your turn yet. Read along and wait for the mediator." });
    const text = clip((req.body || {}).text, MAX_SAY);
    if (!text) return res.status(400).json({ error: "Write something first." });
    if (countMsgs(t.id) >= MAX_MESSAGES) return res.status(403).json({ error: "This talk is full. Start a new one." });
    addMsg(t.id, req.u.id, "say", text);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/done", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "active" || t.turnUserId !== req.u.id) return res.status(409).json({ error: "It is not your turn." });
    const busy = !!t.aiBusy && Date.now() - new Date(t.updatedAt || 0).getTime() < STALE_BUSY_MS;
    if (busy) return res.json({ ok: true, aiBusy: true });
    const spoke = db().prepare("SELECT COUNT(*) AS n FROM talkMessages WHERE talkId = ? AND authorId = ? AND kind = 'say' AND seq > COALESCE((SELECT MAX(seq) FROM talkMessages WHERE talkId = ? AND kind = 'ai'), 0)").get(t.id, req.u.id, t.id).n;
    if (!spoke) return res.status(400).json({ error: "Say something first, then press done." });
    if (overDailyCap(req.u.id)) return res.status(429).json({ error: "That is a lot of talking for one day. Take a rest and continue tomorrow." });
    db().prepare("UPDATE talks SET doneCount = doneCount + 1, aiBusy = 1, updatedAt = ? WHERE id = ?").run(now(), t.id);
    runMediator(t.id, "turn", req.u.id);
    res.json({ ok: true, aiBusy: true });
  });

  app.post("/api/together/:id/pause", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "active") return res.status(409).json({ error: "The talk is not running." });
    db().prepare("UPDATE talks SET status = 'paused', updatedAt = ? WHERE id = ?").run(now(), t.id);
    addMsg(t.id, req.u.id, "system", `${firstName(req.u)} paused the talk. Take a break. Either of you can continue when you are ready.`);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/resume", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "paused") return res.status(409).json({ error: "The talk is not paused." });
    if (t.safety) return res.status(403).json({ error: "This talk was paused for your safety. Please look at the help page first.", safety: true });
    db().prepare("UPDATE talks SET status = 'active', updatedAt = ? WHERE id = ?").run(now(), t.id);
    addMsg(t.id, req.u.id, "system", `${firstName(req.u)} resumed the talk.`);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/end", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "closed") return res.json({ ok: true });
    if (t.status === "waiting" || t.doneCount < 2 || t.safety) {
      db().prepare("UPDATE talks SET status = 'closed', closedAt = ?, updatedAt = ? WHERE id = ?").run(now(), now(), t.id);
      addMsg(t.id, req.u.id, "system", `${firstName(req.u)} ended the talk.`);
      return res.json({ ok: true });
    }
    const busy = !!t.aiBusy && Date.now() - new Date(t.updatedAt || 0).getTime() < STALE_BUSY_MS;
    if (busy) return res.json({ ok: true, aiBusy: true });
    if (overDailyCap(req.u.id)) return res.status(429).json({ error: "That is a lot of talking for one day. Take a rest and continue tomorrow." });
    // The talk stays open until the summary is ready, so a failed summary can be retried.
    db().prepare("UPDATE talks SET status = 'active', aiBusy = 1, updatedAt = ? WHERE id = ?").run(now(), t.id);
    runMediator(t.id, "close", req.u.id);
    res.json({ ok: true, aiBusy: true });
  });

  app.delete("/api/together/:id", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "active" || t.status === "paused") return res.status(409).json({ error: "End the talk first." });
    if (t.status === "waiting" && t.creatorId !== req.u.id) return res.status(403).json({ error: "Only the person who started it can remove it." });
    db().prepare("DELETE FROM talkMessages WHERE talkId = ?").run(t.id);
    db().prepare("DELETE FROM talks WHERE id = ?").run(t.id);
    res.json({ ok: true });
  });
}
