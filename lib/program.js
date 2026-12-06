// Program: a guided 6-week path instead of an open-ended chat.
// Intake -> "your pattern" card -> six weekly steps (aim, steps, homework) ->
// weekly check-in -> progress. Stored as ONE doc per user (kind "program",
// key "main"). Everything it needs from server.js is passed in, so this file
// has no imports and can be tested on its own.
//
// Plans: everyone gets the intake, the pattern card and week 1. Weeks 2 to 6
// are for paid plans (user.plan !== "free"); a free account sees their titles
// locked.

export const PROGRAM_WEEKS = 6;

const GOALS = ["talk_better", "fight_less", "rebuild_trust", "feel_closer", "decide", "other"];
const CYCLES = ["i_pursue", "i_withdraw", "both_escalate", "both_avoid", "not_sure"];

const PROGRAM_PROMPT = `You build a short, personal 6-week program for one person who wants to improve a close relationship, inside a private AI relationship-coaching app (not therapy, not a diagnosis). You get their goal, how things go between them and the other person, what they already tried, and sometimes background and what has worked before.

Respond with ONLY a JSON object in exactly this shape:
{"pattern": {"name": "<2-4 words naming the cycle between them, e.g. Chase and retreat>", "summary": "<1-2 sentences that start with 'It sounds like' and describe the cycle in plain words>", "you": "<what the user tends to do in the cycle and what may be underneath it, 1-2 sentences>", "them": "<what the other person may do and what may be underneath it, phrased as a guess ('may', 'might'), 1-2 sentences>", "trigger": "<what usually sets the cycle off, 1 sentence>", "earlySign": "<one early body or thought signal the user can notice that the cycle is starting, 1 sentence>"}, "weeks": [{"title": "<3-6 words>", "aim": "<what this week is for, 1 sentence>", "steps": ["<exactly 3 short, concrete things to do or notice this week>"], "homework": "<ONE small, specific thing doable in 10 minutes, no vague advice>", "say": "<a ready-to-say sentence in the user's own voice for this week's aim, or an empty string>"}]}

Rules:
- Exactly 6 weeks. Build up: week 1 settle and notice the cycle; then softer starts to hard talks; repair after a fight; saying what you need; listening and understanding; keeping it going. Adapt to THEIR situation and goal instead of copying this order blindly.
- The pattern is a hypothesis, not a fact. Never blame either person, never diagnose, never label anyone (no "narcissist", "toxic", etc.).
- Small and specific beats big and vague. Never repeat something that did not help them before.
- If the text suggests violence, fear for their safety, control, abuse or self-harm: do not build a reconciliation program. Return the same JSON shape but make the pattern name "Your safety comes first", say gently in "summary" that talking to someone they trust or a local support service can help, keep every week to one short line about safety and support, and leave "say" empty. Do not mention phone numbers.
- Warm, plain, short sentences. Address the user informally and in the singular (for example "ty" in Slovak or Czech, "du" in German), never the formal or plural "you".
- LANGUAGE: write every text field in the language of the situation text the user typed, even if it has no accents. If it is empty or unclear, use English.
- Never guess the other person's gender. Use their name if given, otherwise "your partner" or "they".`;

export function registerProgramRoutes(app, d) {
  const {
    authMiddleware,
    saveDoc,
    getDocByKey,
    deleteDoc,
    generateId,
    aiJson,
    asStr,
    asList,
    isOverDailyLimit,
    bumpUsage,
    track,
    buildPartnerContextBlock,
    buildPlaybookContext,
    modelFor,
  } = d;

  const isPaid = (user) => user.plan !== "free";
  const ownDoc = (user) => getDocByKey(user.id, "program", "main");
  const clampInt = (v, lo, hi) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
  };

  function view(doc, user) {
    const data = doc.data || {};
    const paid = isPaid(user);
    const weeks = (data.plan?.weeks || []).map((w, i) => {
      const n = i + 1;
      return paid || n === 1 ? { n, ...w } : { n, title: w.title, locked: true };
    });
    return {
      id: doc.id,
      createdAt: doc.createdAt,
      status: data.status || "active",
      currentWeek: data.currentWeek || 1,
      intake: data.intake || {},
      pattern: data.pattern || {},
      patternFit: data.patternFit || null,
      weeks,
      log: Array.isArray(data.log) ? data.log : [],
      paid,
      total: PROGRAM_WEEKS,
    };
  }

  app.get("/api/program", authMiddleware, (req, res) => {
    const doc = ownDoc(req.user);
    const partners = (req.db.partnerProfiles || []).filter((p) => p.userId === req.user.id).map((p) => ({ id: p.id, name: p.name }));
    res.json({ plan: req.user.plan, paid: isPaid(req.user), partners, program: doc ? view(doc, req.user) : null });
  });

  app.post("/api/program", authMiddleware, async (req, res) => {
    try {
      const user = req.user;
      const b = req.body || {};
      const situation = asStr(b.situation, 800);
      if (situation.length < 10) return res.status(400).json({ error: "Tell me a little more about what's going on." });
      const existing = ownDoc(user);
      if (existing && !b.restart) return res.status(409).json({ error: "You already have a program.", exists: true });
      if (isOverDailyLimit(user, res)) return;

      const goal = GOALS.includes(b.goal) ? b.goal : "other";
      const cycle = CYCLES.includes(b.cycle) ? b.cycle : "not_sure";
      const tried = asStr(b.tried, 400);
      const baseline = clampInt(b.baseline, 1, 10);
      const partner = b.partnerProfileId ? (req.db.partnerProfiles || []).find((p) => p.id === b.partnerProfileId && p.userId === user.id) : null;
      const paid = isPaid(user);
      const partnerBlock = partner ? buildPartnerContextBlock(partner) : "";
      const playbook = paid ? buildPlaybookContext(user.id) : "";
      const model = modelFor(user);

      const raw = await aiJson(
        PROGRAM_PROMPT,
        [
          `Their goal: ${goal.replace(/_/g, " ")}`,
          `How things usually go: ${cycle.replace(/_/g, " ")}`,
          partner ? `The other person: ${partner.name}` : "",
          `What's going on, in their words:\n"""\n${situation}\n"""`,
          tried ? `What they already tried:\n"""\n${tried}\n"""` : "",
          baseline ? `How connected they feel right now: ${baseline}/10` : "",
          partnerBlock ? `What's known about ${partner.name}:\n${partnerBlock}` : "",
          paid && user.relationshipMemory ? `Background on the user's story: ${asStr(user.relationshipMemory, 600)}` : "",
          playbook ? `What they've tried before (Playbook):\n${playbook}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        0.6,
        model
      );

      const p = raw.pattern || {};
      const pattern = {
        name: asStr(p.name, 60),
        summary: asStr(p.summary, 400),
        you: asStr(p.you, 400),
        them: asStr(p.them, 400),
        trigger: asStr(p.trigger, 300),
        earlySign: asStr(p.earlySign, 300),
      };
      const weeks = (Array.isArray(raw.weeks) ? raw.weeks : [])
        .slice(0, PROGRAM_WEEKS)
        .map((w) => ({
          title: asStr(w?.title, 80),
          aim: asStr(w?.aim, 300),
          steps: asList(w?.steps, 3, 240),
          homework: asStr(w?.homework, 300),
          say: asStr(w?.say, 300),
        }));
      if (!pattern.name || !pattern.summary || weeks.length < PROGRAM_WEEKS || weeks.some((w) => !w.title || !w.homework)) {
        return res.status(500).json({ error: "Couldn't build your program right now. Please try again." });
      }

      const doc = saveDoc({
        id: existing ? existing.id : generateId("prog"),
        userId: user.id,
        kind: "program",
        key: "main",
        title: pattern.name,
        data: {
          intake: { goal, cycle, situation, tried, baseline, partnerProfileId: partner ? partner.id : null, partnerName: partner ? partner.name : "" },
          pattern,
          patternFit: null,
          plan: { weeks },
          currentWeek: 1,
          status: "active",
          log: [],
        },
      });
      bumpUsage(user, model);
      track(existing ? "program_restart" : "program_start", user.id);
      res.json(view(doc, user));
    } catch (err) {
      console.error("Program error:", err.message);
      res.status(500).json({ error: "Couldn't build your program right now. Please try again." });
    }
  });

  app.post("/api/program/pattern-fit", authMiddleware, (req, res) => {
    const doc = ownDoc(req.user);
    if (!doc) return res.status(404).json({ error: "No program yet." });
    const b = req.body || {};
    if (!["yes", "partly", "no"].includes(b.fit)) return res.status(400).json({ error: "Pick one." });
    doc.data.patternFit = { fit: b.fit, note: asStr(b.note, 400) };
    res.json(view(saveDoc(doc), req.user));
  });

  app.post("/api/program/checkin", authMiddleware, (req, res) => {
    const user = req.user;
    const doc = ownDoc(user);
    if (!doc) return res.status(404).json({ error: "No program yet." });
    const b = req.body || {};
    const data = doc.data;
    const week = clampInt(b.week, 1, PROGRAM_WEEKS);
    if (!week || week > (data.currentWeek || 1)) return res.status(400).json({ error: "That week hasn't started yet." });
    if (week > 1 && !isPaid(user)) return res.status(403).json({ error: "Weeks 2 to 6 are part of Pro.", upgradeRequired: true });
    if (!["yes", "partly", "no"].includes(b.done)) return res.status(400).json({ error: "Tell me how the week's step went." });
    const entry = {
      week,
      done: b.done,
      connection: clampInt(b.connection, 1, 10),
      conflicts: clampInt(b.conflicts, 0, 14),
      note: asStr(b.note, 500),
      at: new Date().toISOString(),
    };
    data.log = (Array.isArray(data.log) ? data.log : []).filter((e) => e.week !== week).concat(entry).sort((a, b2) => a.week - b2.week);
    if (week === (data.currentWeek || 1)) {
      data.currentWeek = week + 1;
      if (data.currentWeek > PROGRAM_WEEKS) data.status = "complete";
    }
    track("program_checkin", user.id, { week });
    res.json(view(saveDoc(doc), user));
  });

  app.delete("/api/program", authMiddleware, (req, res) => {
    const doc = ownDoc(req.user);
    if (doc) deleteDoc(doc.id);
    res.json({ ok: true });
  });
}
