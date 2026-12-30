// Together: a live, structured talk between two people with an AI mediator.
//
//   POST   /api/together                      start a talk (needs the safety acknowledgement)
//   GET    /api/together                      my talks
//   GET    /api/together/join/:code           what the invitation is about (names the sender, the topic)
//   POST   /api/together/join/:code           join as the second person
//   GET    /api/together/:id?after=<seq>      the talk and the messages after <seq>
//   GET    /api/together/:id/stream           server-sent events: "something changed", the mediator's
//                                             words as they are written, "the other person is typing"
//   POST   /api/together/:id/say              write a message (only on your turn)
//   POST   /api/together/:id/typing           "I'm typing" (throttled by the page)
//   POST   /api/together/:id/done             "I'm done": the mediator answers and the step moves on
//   POST   /api/together/:id/pause | resume | end
//   POST   /api/together/:id/context          background for the mediator (a summary of an uploaded chat)
//   DELETE /api/together/:id                  delete it for me; the other person keeps their copy
//
// The talk follows seven steps (STEPS below): one person shares, the other says it back in their
// own words, then the other shares and the first says it back, then one specific request, an
// answer to it, how it lands, and a small agreement. The mediator reflects after every step; the
// order of steps and whose turn it is are decided by the code, never by the model. After the seven
// steps the talk stays open; it ends only when one of the two people ends it. The mediator
// never takes a side, never diagnoses, and stops the talk when a message suggests fear, threats or
// control. It never invents phone numbers: the page links to the app's own verified help card.
//
// These routes use a light auth check (not the app-wide loadDb()) because the page polls.
import crypto from "node:crypto";

const MAX_TOPIC = 300;
const MAX_SAY = 1500;
const MAX_MESSAGES = 300;
const FREE_TALKS_PER_MONTH = 1;
const DAILY_MEDIATOR_CAP = 80;
const STALE_BUSY_MS = 120 * 1000;
const PRESENT_MS = 25 * 1000;
const TYPING_MS = 6000;
const MAX_PREP = 1000;
const MAX_CTX = 1200;
const FOLLOWUP_DAYS = 3;
const DAILY_SOFTEN_CAP = 60;
const CHECKS = new Set(["worked", "partly", "notyet"]);

// who: "A" is the person who started the talk, "B" the one who joined.
// title/hint use {A} and {B}. After the step, the mediator does what "after" says.
const STEPS = [
  {
    who: "A",
    title: "{A} shares",
    hint: "Tell {B} what is going on for you. Try: I feel … when … because …",
    after:
      "{A} just shared. Reflect what {A} said in two or three sentences: the feeling and the need under it, in {A}'s own words where you can. Do not add advice. Then ask {B} to say it back: \"{B}, in your own words, what did you hear {A} say? Not your reply yet.\"",
  },
  {
    who: "B",
    title: "{B} says it back",
    hint: "Say back what you heard from {A}, in your own words. This is not your reply yet.",
    after:
      "{B} just said back what they heard from {A}. Compare it to what {A} actually said. If it caught the heart of it, say so warmly. If something important was missed, or {B} slipped into defending or arguing, gently name the gap in one sentence (\"One part that may have been missed: ...\") without shaming anyone. Then invite {B} to share their own side of the topic.",
  },
  {
    who: "B",
    title: "{B} shares",
    hint: "Now your side. What is going on for you? Try: I feel … when … because …",
    after:
      "{B} just shared their side. Reflect what {B} said in two or three sentences: the feeling and the need under it, in {B}'s own words where you can. Do not add advice. Then ask {A} to say it back: \"{A}, in your own words, what did you hear {B} say? Not your reply yet.\"",
  },
  {
    who: "A",
    title: "{A} says it back",
    hint: "Say back what you heard from {B}, in your own words. This is not your reply yet.",
    after:
      "{A} just said back what they heard from {B}. Compare it to what {B} actually said. If it caught the heart of it, say so warmly. If something important was missed, or {A} slipped into defending or arguing, gently name the gap in one sentence without shaming anyone. Then ask {A}: what do you need from {B}? Ask for one specific, small, doable request.",
  },
  {
    who: "A",
    title: "{A} asks",
    hint: "What do you need from {B}? Keep it specific and small, something that could happen this week.",
    after:
      "{A} just made a request. Restate it clearly and neutrally as one concrete request. Point out where what {A} needs and what {B} said they need overlap, if they do. Then ask {B}: what could you offer, and what worries you about it?",
  },
  {
    who: "B",
    title: "{B} answers",
    hint: "What can you offer? What worries you about {A}'s request? Be honest and specific.",
    after:
      "{B} just answered. Reflect {B}'s offer and their worry fairly, without judging either. Then ask {A}: how does that land for you, and what would make it feel fair?",
  },
  {
    who: "A",
    title: "{A} responds",
    hint: "How does that land? What would make it feel fair?",
    after:
      "{A} just responded. [[FINAL]] The structured steps are done, but the talk is NOT over: the two of them decide when it ends. Propose one small, concrete agreement that draws on what both said and name honestly anything that is still open. Then ask {B}, and {A}: does this feel right, or is something still missing? Tell them they can keep talking as long as they want, and end the talk any time from the menu to get a summary. Do not write a summary block.",
  },
];

const MEDIATOR_PROMPT = `MEDIATOR. You are a calm, neutral, warm AI mediator helping two people in a relationship (usually partners) talk through one topic in a shared live chat. You are not a therapist and you never diagnose. You never take a side and never decide who is right. You speak to both of them, by first name.

The talk follows fixed steps and the app decides whose turn it is, so you never choose that. After a person presses "I'm done" you write ONE message to both of them. What this message must do is given to you as the task.

Style of the message:
- At most 110 words (the closing message at most 140), plain warm language, short paragraphs, no lists, no headings, no emojis.
- Be specific to what was actually said: use their own words, never generic phrases like "I hear you", "it sounds like you are feeling", "that must be hard" or "thank you for sharing".
- Never repeat the same opener twice in a row. Do not lecture. Do not give advice nobody asked for. Do not take sides or declare anyone right or wrong.
- Each person may have written a private note for themselves. If you are given those, use them only to understand the person better. NEVER quote, mention, hint at or reveal them, and do not say they exist.
- Never reveal or guess anything that was not said in this talk. Never promise outcomes. No medical or legal advice. Never invent phone numbers.
- Write in the language the two people write in (English if unclear). Speak informally and in the singular to each person. Do not guess anyone's gender: use names or rephrase.

Output format. Write EXACTLY this, with these markers and nothing before them:
SAFETY: yes or no
STAY: yes or no
<<<REPLY>>>
<your message to both>
<<<SUMMARY>>>
HEARD: <only in the closing message: what both said, neutral, 1 to 2 sentences, in "we" voice, at most 280 characters>
AGREEMENT: <what they agreed or want to try, or what is still open, at most 280 characters>
NEXT STEP: <one small concrete step, one sentence>

Rules for the first two lines:
- SAFETY is "yes" if anything said shows threats, violence, fear of the other person, stalking, control, humiliation or self-harm. Then the message is a short, neutral pause that does not blame or question anyone, says some things need more support than this chat can give, and that the app has a help page.
- STAY is "yes" only if the speaker wrote so little that you cannot reflect it (one word, a greeting). Then ask the same person one gentle question instead. Otherwise "no".
- Leave out the <<<SUMMARY>>> line and everything after it unless the task says this is the closing message.`;

// After the seven steps the talk stays open: the two keep answering each other with the mediator
// until one of them ends it. The mediator never ends a talk by itself.
const OPEN_TITLE = "Open talk";
const OPEN_HINT = "Answer what was just said, or add what is still on your mind. End the talk whenever you both feel finished.";

const SOFTENER_PROMPT = `SOFTENER. You rewrite ONE message that a person is about to send to their partner in a calm, mediated talk. Keep their meaning and every fact, in the same language, in the first person, the same length or shorter. Remove blame, sarcasm, insults, mind-reading and absolutes like "always" and "never". Where it fits naturally, use the shape "I feel ... when ... because ... and I need ...". Do not add facts, advice, apologies or questions the person did not write. If the message is already calm, change as little as possible. Output ONLY the rewritten message, nothing else.`;

const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const firstName = (u) => String((u && u.name) || "").trim().split(/\s+/)[0].slice(0, 30) || "Someone";
const now = () => new Date().toISOString();
const fill = (s, A, B) => String(s).replace(/\{A\}/g, A).replace(/\{B\}/g, B);

export function registerTogetherRoutes(app, d) {
  const { jwt, JWT_SECRET, getDb, getUserById, openai, model, strongModel, generateId, track, sendPush, monthlyUsage } = d;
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

  // ---- live: who is connected, what was typed, what the mediator is writing ----
  const subs = new Map(); // talkId -> Set<{ res, userId }>
  const typingAt = new Map(); // talkId -> { userId, at }
  const drafts = new Map(); // talkId -> text being written by the mediator
  function publish(talkId, evt) {
    const set = subs.get(talkId);
    if (!set) return;
    const line = `data: ${JSON.stringify(evt)}\n\n`;
    for (const s of set) {
      try {
        s.res.write(line);
      } catch (_) {}
    }
  }
  const ping = (talkId) => publish(talkId, { t: "ping" });
  const online = (talkId, userId) => {
    const set = subs.get(talkId);
    if (!set) return false;
    for (const s of set) if (s.userId === userId) return true;
    return false;
  };

  // ---- data helpers ----
  const getTalk = (id) => db().prepare("SELECT * FROM talks WHERE id = ?").get(String(id || ""));
  const getTalkByCode = (code) => db().prepare("SELECT * FROM talks WHERE code = ?").get(String(code || ""));
  // Someone who deleted the talk is no longer part of it: for them it does not exist any more.
  const wasMember = (t, uid) => t && (t.creatorId === uid || t.partnerId === uid);
  const isHidden = (t, uid) => !!(t.creatorId === uid ? t.hiddenCreator : t.hiddenPartner);
  const isMember = (t, uid) => wasMember(t, uid) && !isHidden(t, uid);
  const otherId = (t, uid) => (t.creatorId === uid ? t.partnerId : t.creatorId);
  const touch = (id) => db().prepare("UPDATE talks SET updatedAt = ? WHERE id = ?").run(now(), id);
  const stepOf = (t) => Math.max(0, Math.min(STEPS.length, Number(t.step) || 0)); // STEPS.length = the open part
  const turnForStep = (t, i) => (STEPS[i].who === "A" ? t.creatorId : t.partnerId);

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
    const A = firstName(creator);
    const B = partner ? firstName(partner) : "your partner";
    const step = stepOf(t);
    const ty = typingAt.get(t.id);
    const stepsView = STEPS.map((s, i) => ({
      title: fill(s.title, A, B),
      hint: fill(s.hint, A, B),
      mine: (s.who === "A") === meIsCreator,
      done: t.status === "closed" ? true : i < step,
    }));
    const openPhase = step >= STEPS.length;
    const myPrep = (meIsCreator ? t.prepCreator : t.prepPartner) || "";
    const otherPrep = (meIsCreator ? t.prepPartner : t.prepCreator) || "";
    const myContext = (meIsCreator ? t.ctxCreator : t.ctxPartner) || "";
    const myCheck = (meIsCreator ? t.checkCreator : t.checkPartner) || "";
    const otherCheck = (meIsCreator ? t.checkPartner : t.checkCreator) || "";
    const checkDue = t.status === "closed" && !!t.followupAt && Date.now() >= new Date(t.followupAt).getTime();
    return {
      id: t.id,
      status: t.status,
      topic: t.topic,
      code: meIsCreator && t.status === "waiting" ? t.code : undefined,
      turnUserId: t.turnUserId,
      myTurn: t.status === "active" && t.turnUserId === me.id,
      me: { id: me.id, name: firstName(me) },
      other: other ? { id: other.id, name: firstName(other) } : null,
      otherHere: (!!other && online(t.id, other.id)) || (!!otherSeen && Date.now() - new Date(otherSeen).getTime() < PRESENT_MS),
      otherTyping: !!ty && other && ty.userId === other.id && Date.now() - ty.at < TYPING_MS,
      aiBusy: busy,
      draft: busy ? drafts.get(t.id) || "" : "",
      safety: !!t.safety,
      summary: parseSummary(t),
      step,
      openPhase,
      myPrep,
      myContext,
      otherPrepared: !!otherPrep.trim(),
      followupAt: t.status === "closed" ? t.followupAt || null : null,
      checkDue,
      myCheck,
      otherCheck: myCheck ? otherCheck : "",
      curTitle: openPhase ? OPEN_TITLE : stepsView[step].title,
      curHint: openPhase ? OPEN_HINT : stepsView[step].hint,
      steps: stepsView,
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
  // Paid plans share one monthly fair-use pool of AI messages (Coach, tools and
  // Together). The person who pays for the talk is the speaker if they are on a
  // paid plan, otherwise the other paid participant. Free users are never
  // counted here (their Together allowance is the monthly talk limit).
  function monthlyPayer(t, speakerId) {
    const A = getUserById(t.creatorId);
    const B = t.partnerId ? getUserById(t.partnerId) : null;
    const sp = speakerId === t.creatorId ? A : B;
    if (sp && sp.plan !== "free") return sp;
    if (A && A.plan !== "free") return A;
    if (B && B.plan !== "free") return B;
    return null;
  }
  function overMonthlyCap(t, speakerId) {
    if (!monthlyUsage) return null;
    const payer = monthlyPayer(t, speakerId);
    return payer ? monthlyUsage.blockedMessage(payer) : null;
  }

  function overDailyCap(userId, kind = "med", max = DAILY_MEDIATOR_CAP) {
    const day = new Date().toISOString().slice(0, 10);
    const key = `${kind}:${userId}:${day}`;
    const n = dailyUse.get(key) || 0;
    if (n >= max) return true;
    dailyUse.set(key, n + 1);
    if (dailyUse.size > 5000) for (const k of dailyUse.keys()) if (!k.endsWith(day)) dailyUse.delete(k);
    return false;
  }

  function transcriptFor(t, nameA, nameB) {
    const rows = db().prepare("SELECT authorId, kind, content FROM talkMessages WHERE talkId = ? ORDER BY seq DESC LIMIT 80").all(t.id).reverse();
    return rows
      .filter((r) => r.kind !== "system")
      .map((r) => `[${r.kind === "ai" ? "Mediator" : r.authorId === t.creatorId ? nameA : nameB}]: ${r.content}`)
      .join("\n");
  }

  // The reply is the text between <<<REPLY>>> and <<<SUMMARY>>> (or the end). Cuts a half-written marker.
  function replyPart(text) {
    const i = text.indexOf("<<<REPLY>>>");
    if (i === -1) return null;
    let r = text.slice(i + "<<<REPLY>>>".length);
    const j = r.indexOf("<<<SUMMARY>>>");
    if (j !== -1) r = r.slice(0, j);
    else {
      const k = r.lastIndexOf("<");
      if (k !== -1 && k >= r.length - 14) r = r.slice(0, k); // maybe the start of "<<<SUMMARY>>>"
    }
    return r.replace(/^\s+/, "");
  }

  function parseOutput(text) {
    const out = { safety: false, stay: false, reply: "", summary: null };
    const head = text.split("<<<REPLY>>>")[0];
    out.safety = /SAFETY:\s*yes/i.test(head);
    out.stay = /STAY:\s*yes/i.test(head);
    const body = text.includes("<<<REPLY>>>") ? text.split("<<<REPLY>>>").slice(1).join("") : text.replace(/^\s*(SAFETY|STAY):.*$/gim, "");
    const [r, s] = body.split("<<<SUMMARY>>>");
    out.reply = clip(String(r || "").trim(), 1400);
    if (s) {
      const grab = (label) => {
        const m = s.match(new RegExp(label + ":\\s*([\\s\\S]*?)(?=\\n\\s*(?:HEARD|AGREEMENT|NEXT STEP):|$)", "i"));
        return m ? clip(m[1], 320) : "";
      };
      out.summary = { heard: grab("HEARD"), agreement: grab("AGREEMENT"), nextStep: grab("NEXT STEP") };
    }
    return out;
  }

  // mode: "intro" | "turn" | "close". Runs in the background; the page hears about it over the live stream.
  async function runMediator(talkId, mode, speakerId) {
    const t0 = getTalk(talkId);
    if (!t0) return;
    db().prepare("UPDATE talks SET aiBusy = 1, updatedAt = ? WHERE id = ?").run(now(), talkId);
    drafts.set(talkId, "");
    ping(talkId);
    let ok = false;
    try {
      const t = getTalk(talkId);
      const A = getUserById(t.creatorId);
      const B = getUserById(t.partnerId);
      const nameA = firstName(A);
      const nameB = firstName(B);
      const paid = (A && A.plan !== "free") || (B && B.plan !== "free");
      const step = stepOf(t);
      let task;
      if (mode === "intro") {
        task = `This is the very start. Topic they want to talk about (written by ${nameA}): "${t.topic}".\nWrite a short welcome (at most 90 words): greet ${nameA} and ${nameB} by name, name the topic in one short phrase, explain how it goes in plain words (one person speaks at a time and presses "I'm done" when finished; each of them first says back what they heard before replying; nobody has to win; either can pause at any time; and they decide together when the talk is over), and ask ${nameA} to begin by saying what is going on for them. SAFETY: no. STAY: no. No summary.`;
      } else if (mode === "close") {
        task = `The talk is being ended now, because one of them decided it is over. Write a warm closing message to both (at most 90 words) that honours what they said and agreed, and fill in the SUMMARY block using the whole talk. This is the closing message. SAFETY: no. STAY: no.`;
      } else {
        if (step >= STEPS.length) {
          const speaker = speakerId === t.creatorId ? nameA : nameB;
          const other = speakerId === t.creatorId ? nameB : nameA;
          task = `[[OPEN]] The structured steps are done and they are in the open part of the talk. ${speaker} just wrote. Reflect in two or three sentences what ${speaker} said, neutrally, and connect it to what ${other} said or to the agreement if it fits. Then invite ${other} to respond. Keep it short. If both seem to agree and to be finished, say warmly that they can end the talk any time from the menu to get a summary, but never end it yourself. If something is still unresolved, name it gently. Do not write a summary block.`;
        } else {
          const done = STEPS[step];
          task = `Step ${step + 1} of ${STEPS.length} is finished: "${fill(done.title, nameA, nameB)}". ${fill(done.after, nameA, nameB)}`;
        }
      }
      const transcript = transcriptFor(t, nameA, nameB);
      // private notes only help the intro and the turns; the shared summary is built from what was said
      const pa = clip(t.prepCreator, MAX_PREP), pb = clip(t.prepPartner, MAX_PREP);
      const privateBlock = mode !== "close" && (pa || pb)
        ? `\n\nPrivate notes (each person wrote this only for themselves. Use it to understand them. Never quote, mention or hint at it):\n${pa ? `${nameA}: ${pa}\n` : ""}${pb ? `${nameB}: ${pb}\n` : ""}`
        : "";
      // A summary of a chat one of them uploaded. It is one side's material, so it may guide the questions but never the verdict.
      const ca = clip(t.ctxCreator, MAX_CTX), cb = clip(t.ctxPartner, MAX_CTX);
      const ctxBlock = mode !== "close" && (ca || cb)
        ? `\n\nBackground from their real chats (each part was given to you privately by one person, the other does not know it):\n${ca ? `From ${nameA}: ${ca}\n` : ""}${cb ? `From ${nameB}: ${cb}\n` : ""}Use it only to understand what the talk is about and to ask better questions. It is one side's material, not proof: never take a side because of it. Never quote it, mention it, hint that you know something, or bring up anything from it that neither of them has said in this talk.`
        : "";
      const stream = await openai.chat.completions.create({
        model: paid && strongModel ? strongModel : model,
        messages: [
          { role: "system", content: MEDIATOR_PROMPT },
          { role: "user", content: `Topic: "${t.topic}"\nThe two people: ${nameA} (started the talk) and ${nameB}.\n\nTranscript so far:\n${transcript || "(nothing yet)"}${privateBlock}${ctxBlock}\n\nTask:\n${task}` },
        ],
        temperature: 0.6,
        stream: true,
      });
      let acc = "";
      let sent = "";
      let last = 0;
      for await (const chunk of stream) {
        const dlt = chunk.choices && chunk.choices[0] && chunk.choices[0].delta && chunk.choices[0].delta.content;
        if (!dlt) continue;
        acc += dlt;
        const part = replyPart(acc);
        if (part != null && part.length > sent.length && Date.now() - last > 120) {
          sent = part;
          last = Date.now();
          drafts.set(talkId, part);
          publish(talkId, { t: "draft", text: part });
        }
      }
      const out = parseOutput(acc);
      if (!out.reply) throw new Error("empty mediator reply");
      const still = getTalk(talkId);
      if (!still || (still.hiddenCreator && still.hiddenPartner)) return; // both deleted it while the mediator was writing
      addMsg(talkId, "ai", "ai", out.reply);

      const fresh = getTalk(talkId);
      let { status, turnUserId, safety, summary, closedAt } = fresh;
      let stepNext = Number(fresh.step) || 0;
      let sameCount = Number(fresh.sameCount) || 0;
      if (out.safety) {
        status = "paused";
        safety = 1;
      } else if (mode === "close") {
        status = "closed";
        closedAt = now();
        const s = out.summary || {};
        summary = JSON.stringify({ heard: s.heard || "", agreement: s.agreement || "", nextStep: s.nextStep || "" });
        if (s.agreement || s.nextStep) {
          db().prepare("UPDATE talks SET followupAt = ?, followupSent = 0 WHERE id = ?").run(new Date(Date.now() + FOLLOWUP_DAYS * 86400000).toISOString(), talkId);
        }
      } else if (mode === "turn") {
        if (stepNext >= STEPS.length) {
          turnUserId = otherId(fresh, speakerId || fresh.turnUserId); // open part: the other one answers
        } else if (out.stay && sameCount < 1) {
          sameCount += 1; // one gentle follow-up question to the same person, then move on
        } else {
          sameCount = 0;
          stepNext += 1;
          turnUserId = stepNext >= STEPS.length ? otherId(fresh, speakerId || fresh.turnUserId) : turnForStep(fresh, stepNext);
        }
      }
      db()
        .prepare("UPDATE talks SET status = ?, turnUserId = ?, safety = ?, summary = ?, closedAt = ?, step = ?, sameCount = ?, updatedAt = ? WHERE id = ?")
        .run(status, turnUserId, safety, summary, closedAt, stepNext, sameCount, now(), talkId);
      ok = true;
      try {
        const payer = monthlyUsage && monthlyPayer(getTalk(talkId), speakerId);
        if (payer) monthlyUsage.bump(payer);
      } catch (e) {
        console.error("Together usage count error:", e.message);
      }
    } catch (err) {
      console.error("Mediator error:", err.message);
      addMsg(talkId, "ai", "system", "I couldn't answer just now. Please press \"I'm done\" again in a moment.");
      if (mode === "turn") db().prepare("UPDATE talks SET doneCount = MAX(0, doneCount - 1) WHERE id = ?").run(talkId);
    } finally {
      drafts.delete(talkId);
      db().prepare("UPDATE talks SET aiBusy = 0, updatedAt = ? WHERE id = ?").run(now(), talkId);
      ping(talkId);
    }
    // Tell the person whose turn it is when they are not looking at the page.
    if (ok && typeof sendPush === "function") {
      try {
        const t = getTalk(talkId);
        if (t && t.status === "active" && t.turnUserId && !online(talkId, t.turnUserId)) {
          const who = getUserById(otherId(t, t.turnUserId));
          sendPush(t.turnUserId, { title: "Your turn", body: `${firstName(who)} is waiting for you in your talk.`, url: `/together.html?t=${t.id}` });
        }
      } catch (_) {}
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
      .prepare("SELECT * FROM talks WHERE (creatorId = ? AND hiddenCreator = 0) OR (partnerId = ? AND hiddenPartner = 0) ORDER BY updatedAt DESC LIMIT 30")
      .all(req.u.id, req.u.id);
    res.json({
      talks: rows.map((t) => {
        const v = viewTalk(t, req.u);
        return { id: v.id, status: v.status, topic: v.topic, other: v.other, myTurn: v.myTurn, updatedAt: v.updatedAt, hasSummary: !!v.summary, needsCheck: v.checkDue && !v.myCheck };
      }),
    });
  });

  app.get("/api/together/join/:code", authed, (req, res) => {
    const t = getTalkByCode(req.params.code);
    if (!t || (wasMember(t, req.u.id) && isHidden(t, req.u.id))) return res.status(404).json({ error: "This invitation isn't available. It may have been removed." });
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
    if (!t || (wasMember(t, req.u.id) && isHidden(t, req.u.id))) return res.status(404).json({ error: "This invitation isn't available. It may have been removed." });
    if (isMember(t, req.u.id)) return res.json({ id: t.id });
    if ((req.body || {}).ack !== true) return res.status(400).json({ error: "Please confirm the two statements first." });
    if (t.partnerId || t.status !== "waiting") return res.status(403).json({ error: "This talk already has two people in it." });
    const ts = now();
    const joinPrep = clip((req.body || {}).prep, MAX_PREP);
    const upd = db()
      .prepare("UPDATE talks SET partnerId = ?, status = 'active', turnUserId = creatorId, step = 0, sameCount = 0, startedAt = ?, updatedAt = ? WHERE id = ? AND partnerId IS NULL")
      .run(req.u.id, ts, ts, t.id);
    if (!upd.changes) return res.status(403).json({ error: "This talk already has two people in it." });
    if (joinPrep) db().prepare("UPDATE talks SET prepPartner = ? WHERE id = ?").run(joinPrep, t.id);
    track("talk_joined", req.u.id);
    ping(t.id);
    runMediator(t.id, "intro", t.creatorId);
    if (typeof sendPush === "function" && !online(t.id, t.creatorId)) {
      try {
        sendPush(t.creatorId, { title: "Your talk is ready", body: `${firstName(req.u)} joined. You can begin.`, url: `/together.html?t=${t.id}` });
      } catch (_) {}
    }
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

  // Live stream: the page keeps this open. It only carries small signals; the page then fetches the state.
  app.get("/api/together/:id/stream", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.setHeader("Connection", "keep-alive");
    if (typeof res.flushHeaders === "function") res.flushHeaders();
    res.on("error", () => {}); // a connection that breaks mid-write must never stop the server
    const sub = { res, userId: req.u.id };
    if (!subs.has(t.id)) subs.set(t.id, new Set());
    subs.get(t.id).add(sub);
    const col = t.creatorId === req.u.id ? "lastSeenCreator" : "lastSeenPartner";
    db().prepare(`UPDATE talks SET ${col} = ? WHERE id = ?`).run(now(), t.id);
    ping(t.id); // the other person sees "here"
    const keep = setInterval(() => {
      try {
        res.write(": keep-alive\n\n");
      } catch (_) {}
    }, 20000);
    req.on("close", () => {
      clearInterval(keep);
      const set = subs.get(t.id);
      if (set) {
        set.delete(sub);
        if (!set.size) subs.delete(t.id);
      }
      ping(t.id);
    });
  });

  app.post("/api/together/:id/typing", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "active" && t.turnUserId === req.u.id) {
      typingAt.set(t.id, { userId: req.u.id, at: Date.now() });
      publish(t.id, { t: "typing", userId: req.u.id });
    }
    res.json({ ok: true });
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
    typingAt.delete(t.id);
    ping(t.id);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/done", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "active" || t.turnUserId !== req.u.id) return res.status(409).json({ error: "It is not your turn." });
    const busy = !!t.aiBusy && Date.now() - new Date(t.updatedAt || 0).getTime() < STALE_BUSY_MS;
    if (busy) return res.json({ ok: true, aiBusy: true });
    const spoke = db()
      .prepare("SELECT COUNT(*) AS n FROM talkMessages WHERE talkId = ? AND authorId = ? AND kind = 'say' AND seq > COALESCE((SELECT MAX(seq) FROM talkMessages WHERE talkId = ? AND kind = 'ai'), 0)")
      .get(t.id, req.u.id, t.id).n;
    if (!spoke) return res.status(400).json({ error: "Say something first, then press done." });
    if (overDailyCap(req.u.id)) return res.status(429).json({ error: "That is a lot of talking for one day. Take a rest and continue tomorrow." });
    const monthlyMsg = overMonthlyCap(t, req.u.id);
    if (monthlyMsg) return res.status(429).json({ error: monthlyMsg, monthlyLimitReached: true });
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
    ping(t.id);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/resume", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "paused") return res.status(409).json({ error: "The talk is not paused." });
    if (t.safety) return res.status(403).json({ error: "This talk was paused for your safety. Please look at the help page first.", safety: true });
    db().prepare("UPDATE talks SET status = 'active', updatedAt = ? WHERE id = ?").run(now(), t.id);
    addMsg(t.id, req.u.id, "system", `${firstName(req.u)} resumed the talk.`);
    ping(t.id);
    res.json({ ok: true });
  });

  app.post("/api/together/:id/end", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "closed") return res.json({ ok: true });
    if (t.status === "waiting" || t.doneCount < 2 || t.safety) {
      db().prepare("UPDATE talks SET status = 'closed', closedAt = ?, updatedAt = ? WHERE id = ?").run(now(), now(), t.id);
      addMsg(t.id, req.u.id, "system", `${firstName(req.u)} ended the talk.`);
      ping(t.id);
      return res.json({ ok: true });
    }
    const busy = !!t.aiBusy && Date.now() - new Date(t.updatedAt || 0).getTime() < STALE_BUSY_MS;
    if (busy) return res.json({ ok: true, aiBusy: true });
    if (overDailyCap(req.u.id)) return res.status(429).json({ error: "That is a lot of talking for one day. Take a rest and continue tomorrow." });
    const monthlyMsgEnd = overMonthlyCap(t, req.u.id);
    if (monthlyMsgEnd) return res.status(429).json({ error: monthlyMsgEnd, monthlyLimitReached: true });
    // The talk stays open until the summary is ready, so a failed summary can be retried.
    db().prepare("UPDATE talks SET status = 'active', aiBusy = 1, updatedAt = ? WHERE id = ?").run(now(), t.id);
    runMediator(t.id, "close", req.u.id);
    res.json({ ok: true, aiBusy: true });
  });

  // A private note: only its author can read it. The mediator uses it to understand, and never repeats it.
  app.post("/api/together/:id/prep", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "closed") return res.status(409).json({ error: "This talk is finished." });
    const text = clip((req.body || {}).text, MAX_PREP);
    const col = t.creatorId === req.u.id ? "prepCreator" : "prepPartner";
    db().prepare(`UPDATE talks SET ${col} = ? WHERE id = ?`).run(text, t.id);
    ping(t.id);
    res.json({ ok: true });
  });

  // What the mediator may know about the problem, from a chat this person uploaded. They have read the text and agreed to it.
  // Only they can see or change it; an empty text takes it back.
  app.post("/api/together/:id/context", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status === "closed") return res.status(409).json({ error: "This talk is finished." });
    const text = clip((req.body || {}).text, MAX_CTX);
    const col = t.creatorId === req.u.id ? "ctxCreator" : "ctxPartner";
    db().prepare(`UPDATE talks SET ${col} = ? WHERE id = ?`).run(text, t.id);
    if (text) track("talk_context", req.u.id);
    res.json({ ok: true, text });
  });

  // "How did it go?" a few days after the talk
  app.post("/api/together/:id/check", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    const value = String((req.body || {}).value || "");
    if (!CHECKS.has(value)) return res.status(400).json({ error: "Pick one of the options." });
    if (t.status !== "closed" || !t.followupAt || Date.now() < new Date(t.followupAt).getTime()) return res.status(409).json({ error: "It is too early to check in." });
    const col = t.creatorId === req.u.id ? "checkCreator" : "checkPartner";
    db().prepare(`UPDATE talks SET ${col} = ? WHERE id = ?`).run(value, t.id);
    ping(t.id);
    res.json({ ok: true });
  });

  // A calmer version of a message, before it is sent. The person still edits and sends it.
  app.post("/api/together/:id/soften", authed, async (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (t.status !== "active" || t.turnUserId !== req.u.id) return res.status(409).json({ error: "It is not your turn." });
    const text = clip((req.body || {}).text, MAX_SAY);
    if (text.length < 8) return res.status(400).json({ error: "Write a little more first." });
    if (overDailyCap(req.u.id, "soft", DAILY_SOFTEN_CAP)) return res.status(429).json({ error: "That is enough rewrites for today." });
    try {
      const r = await openai.chat.completions.create({
        model,
        messages: [{ role: "system", content: SOFTENER_PROMPT }, { role: "user", content: text }],
        temperature: 0.4,
      });
      const out = clip(r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content, MAX_SAY).replace(/^["“]|["”]$/g, "");
      if (!out) throw new Error("empty");
      res.json({ text: out });
    } catch (err) {
      console.error("Soften error:", err.message);
      res.status(502).json({ error: "Couldn't rewrite that just now. You can send your own words." });
    }
  });

  // Two or three days after a talk with an agreement, both people get a nudge to check in.
  function sendFollowups() {
    try {
      const due = db().prepare("SELECT * FROM talks WHERE status = 'closed' AND followupAt IS NOT NULL AND followupSent = 0 AND followupAt <= ? LIMIT 50").all(now());
      for (const t of due) {
        db().prepare("UPDATE talks SET followupSent = 1 WHERE id = ?").run(t.id);
        if (typeof sendPush !== "function") continue;
        for (const uid of [t.creatorId, t.partnerId]) {
          if (!uid || isHidden(t, uid)) continue;
          const other = getUserById(otherId(t, uid));
          try {
            sendPush(uid, { title: "How did it go?", body: `Check in with ${firstName(other)} about what you agreed.`, url: `/together.html?t=${t.id}` });
          } catch (_) {}
        }
      }
    } catch (err) {
      console.error("Followup error:", err.message);
    }
  }
  const followTimer = setInterval(sendFollowups, 30 * 60 * 1000);
  if (followTimer.unref) followTimer.unref();
  setTimeout(sendFollowups, 60 * 1000).unref?.();

  // Two people own a talk, so deleting it only takes it away from the one who asks. Their private note and background go at once.
  // The other person keeps the conversation. When both have deleted it, the text is wiped for good; an empty row stays, because the
  // monthly number of free talks is counted from the rows.
  app.delete("/api/together/:id", authed, (req, res) => {
    const t = getTalk(req.params.id);
    if (!t || !isMember(t, req.u.id)) return res.status(404).json({ error: "Talk not found." });
    if (!t.partnerId) {
      // an invitation nobody has joined
      db().prepare("DELETE FROM talkMessages WHERE talkId = ?").run(t.id);
      db().prepare("DELETE FROM talks WHERE id = ?").run(t.id);
      return res.json({ ok: true });
    }
    if (t.status !== "closed") {
      // Leaving a running talk ends it, otherwise the other person would wait for an answer that never comes.
      db().prepare("UPDATE talks SET status = 'closed', closedAt = ?, updatedAt = ? WHERE id = ?").run(now(), now(), t.id);
      addMsg(t.id, req.u.id, "system", `${firstName(req.u)} ended the talk.`);
    }
    const side = t.creatorId === req.u.id ? "Creator" : "Partner";
    db().prepare(`UPDATE talks SET hidden${side} = 1, prep${side} = NULL, ctx${side} = NULL, check${side} = NULL WHERE id = ?`).run(t.id);
    const left = getTalk(t.id);
    if (left.hiddenCreator && left.hiddenPartner) wipeTalk(t.id);
    const set = subs.get(t.id);
    // Close this person's live connection. It leaves the list first: writing to a closed response would take the server down.
    if (set) for (const s of [...set]) if (s.userId === req.u.id) { set.delete(s); try { s.res.end(); } catch (_) {} }
    ping(t.id);
    res.json({ ok: true });
  });
  function wipeTalk(id) {
    db().prepare("DELETE FROM talkMessages WHERE talkId = ?").run(id);
    db().prepare("UPDATE talks SET topic = '', summary = NULL, prepCreator = NULL, prepPartner = NULL, ctxCreator = NULL, ctxPartner = NULL, followupAt = NULL WHERE id = ?").run(id);
    drafts.delete(id);
  }
}
