// "Today": the one next step for this person, built from what is already in the
// app (their Program, talks waiting for an outcome, experiments waiting for a
// result, open threads in the memory, today's check-in). It closes the loop:
// things the user started come back to them instead of sitting in separate tools.
//
// buildToday() is pure (no database), so it is tested on its own.
// registerTodayRoutes() reads the data and exposes GET /api/today.

const HOUR = 3600 * 1000;
const clip = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

export function buildToday({ now = new Date(), paid = false, program = null, talks = [], experiments = [], openThreads = [], checkedInToday = false, conversationCount = 0, answeredInvites = [] } = {}) {
  const items = [];
  const t = now.getTime();

  // 0. Your partner answered the question you sent
  const answered = answeredInvites.find((x) => x && x.answeredAt && !x.seenAt);
  if (answered) {
    const who = answered.partnerName ? clip(answered.partnerName, 30) : "Your partner";
    items.push({ id: `invite:${answered.id}`, kind: "invite", priority: 18, title: `${who} answered your question`, body: clip(answered.question, 120), cta: "Read the answer", href: "ask.html" });
  }

  // 1. An unfinished talk: ask how it went (the outcome feeds the history)
  for (const talk of talks) {
    const d = talk.data || {};
    if (d.outcome && d.status === "done") continue;
    if (t - new Date(talk.createdAt).getTime() < 12 * HOUR) continue;
    const topic = clip((d.inputs && d.inputs.topic) || talk.title, 90);
    const who = d.inputs && d.inputs.withName ? ` with ${clip(d.inputs.withName, 30)}` : "";
    items.push({ id: `talk:${talk.id}`, kind: "talk", priority: 20, title: `How did the talk${who} go?`, body: `You prepared: ${topic}`, cta: "Tell me how it went", href: "prep.html" });
    break; // one at a time
  }

  // 2. Something the coach suggested that is due for a result
  const due = experiments
    .filter((e) => e.status === "active" && (e.remindAt ? new Date(e.remindAt).getTime() <= t : t - new Date(e.createdAt).getTime() > 48 * HOUR))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))[0];
  if (due) {
    items.push({ id: `exp:${due.id}`, kind: "experiment", priority: 25, title: "How did your experiment go?", body: clip(due.text, 120), cta: "Log the result", href: "playbook.html" });
  }

  // 3. The Program: this week's step
  if (program && program.data && program.data.status !== "complete") {
    const d = program.data;
    const n = d.currentWeek || 1;
    const week = ((d.plan && d.plan.weeks) || [])[n - 1];
    if (week) {
      if (n > 1 && !paid) {
        items.push({ id: "program", kind: "program", priority: 22, title: `Week ${n} is ready`, body: clip(week.title, 80), cta: "See your program", href: "program.html" });
      } else {
        items.push({ id: "program", kind: "program", priority: 22, title: `Week ${n} of 6: ${clip(week.title, 70)}`, body: week.homework ? `This week: ${clip(week.homework, 140)}` : clip(week.aim, 140), cta: "Open this week", href: "program.html" });
      }
    }
  }

  // 4. Something still on their mind
  const thread = openThreads.find((x) => x && x.status !== "resolved" && x.text);
  if (thread) {
    items.push({ id: "thread", kind: "thread", priority: 40, title: "Still on your mind?", body: clip(thread.text, 140), cta: "Pick it up", href: "chat.html?new=1" });
  }

  // 5. Today's check-in
  if (!checkedInToday) {
    items.push({ id: "checkin", kind: "checkin", priority: 50, title: "Today's check-in", body: "One question and a quick score. It takes a minute.", cta: "Check in", href: "daily.html" });
  }

  // 6. Nothing started: invite them to begin
  if (!program) {
    items.push({
      id: "start-program",
      kind: "start",
      priority: conversationCount > 0 ? 30 : 60,
      title: "Try the 6-week program",
      body: "A short plan built around your situation, with one small step each week.",
      cta: "Start the program",
      href: "program.html",
    });
  }
  if (!items.length) {
    items.push({ id: "chat", kind: "chat", priority: 90, title: "What's on your mind today?", body: "Tell your coach what happened. It stays private.", cta: "Start a conversation", href: "chat.html?new=1" });
  }

  items.sort((a, b) => a.priority - b.priority);
  return { main: items[0], also: items.slice(1, 4) };
}

export function registerTodayRoutes(app, d) {
  const { authMiddleware, getDocByKey, listDocs, listExperiments, getOpenThreads, todayKey } = d;
  const listInvites = d.listInvites || (() => []);
  app.get("/api/today", authMiddleware, (req, res) => {
    try {
      const user = req.user;
      const db = req.db || {};
      const today = todayKey();
      const entry = (db.checkins || []).find((c) => c.userId === user.id && c.date === today);
      const checkedInToday = !!(entry && (entry.answer || typeof entry.score === "number"));
      const conversationCount = (db.conversations || []).filter((c) => c.userId === user.id).length;
      res.json(
        buildToday({
          paid: user.plan !== "free",
          program: getDocByKey(user.id, "program", "main"),
          talks: listDocs(user.id, "talk"),
          experiments: listExperiments(user.id),
          openThreads: getOpenThreads(user.id),
          checkedInToday,
          conversationCount,
          answeredInvites: listInvites(user.id).map((x) => ({ id: x.id, question: x.data.question, partnerName: x.data.partnerName, answeredAt: x.data.answeredAt, seenAt: x.data.seenAt })),
        })
      );
    } catch (err) {
      console.error("Today error:", err.message);
      res.status(500).json({ error: "Couldn't load that." });
    }
  });
}
