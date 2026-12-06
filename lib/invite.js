// Ask your partner: a link that lets the other person answer ONE question
// without making an account. The person who sends it sees the answer.
//
// What the partner page can see: the sender's first name and the question.
// What the sender sees: the answer, an optional 1-10 "how connected do you feel",
// and an optional first name. Nothing else crosses over. Stored as docs of kind
// "invite", key = the secret token. Dependencies come in from server.js so this
// file can be tested on its own.
import crypto from "node:crypto";

export const INVITE_QUESTIONS = [
  "What is one small thing I did this week that made you feel cared for?",
  "Is there something you have wanted to tell me but did not know how to bring up?",
  "When do you feel closest to me?",
  "What is one thing that would make this week easier for you?",
  "What do you wish I understood better about how you feel when we disagree?",
  "What is something we used to do together that you miss?",
];

const MAX_ACTIVE = 10;
const RATE = { windowMs: 3600 * 1000, max: 40 };

export function registerInviteRoutes(app, d) {
  const { authMiddleware, saveDoc, getDocByKindKey, listDocs, getDoc, deleteDoc, generateId, asStr, track } = d;

  const hits = new Map();
  function limited(req) {
    const now = Date.now();
    const ip = String(req.ip || (req.socket && req.socket.remoteAddress) || "x");
    const h = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
    h.push(now);
    hits.set(ip, h);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < RATE.windowMs)) hits.delete(k);
    return h.length > RATE.max;
  }

  const clampInt = (v, lo, hi) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
  };
  const firstName = (u) => String((u && u.name) || "").trim().split(/\s+/)[0].slice(0, 30) || "Someone";

  const mine = (doc, user) => doc && doc.kind === "invite" && doc.userId === user.id;
  const view = (doc) => ({
    id: doc.id,
    token: doc.key,
    question: doc.data.question,
    createdAt: doc.createdAt,
    answered: !!doc.data.answeredAt,
    answeredAt: doc.data.answeredAt || null,
    answer: doc.data.answer || null,
    connection: typeof doc.data.connection === "number" ? doc.data.connection : null,
    from: doc.data.partnerName || "",
    unseen: !!doc.data.answeredAt && !doc.data.seenAt,
  });

  app.get("/api/invites", authMiddleware, (req, res) => {
    const list = listDocs(req.user.id, "invite").filter((x) => !x.data.revoked);
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ questions: INVITE_QUESTIONS, invites: list.map(view) });
  });

  app.post("/api/invites", authMiddleware, (req, res) => {
    try {
      const b = req.body || {};
      const active = listDocs(req.user.id, "invite").filter((x) => !x.data.revoked && !x.data.answeredAt);
      if (active.length >= MAX_ACTIVE) return res.status(403).json({ error: "You have a lot of open questions. Wait for some answers or remove a few." });
      const question = asStr(b.question, 200) || INVITE_QUESTIONS[0];
      if (question.length < 8) return res.status(400).json({ error: "Write a slightly longer question." });
      const token = crypto.randomBytes(24).toString("hex");
      const doc = saveDoc({
        id: generateId("inv"),
        userId: req.user.id,
        kind: "invite",
        key: token,
        title: question.slice(0, 70),
        data: { question, answer: null, connection: null, answeredAt: null, partnerName: "", seenAt: null, revoked: false },
      });
      track("invite_created", req.user.id);
      res.json(view(doc));
    } catch (err) {
      console.error("Invite create error:", err.message);
      res.status(500).json({ error: "Couldn't create that. Please try again." });
    }
  });

  app.post("/api/invites/seen", authMiddleware, (req, res) => {
    for (const doc of listDocs(req.user.id, "invite")) {
      if (doc.data.answeredAt && !doc.data.seenAt) {
        doc.data.seenAt = new Date().toISOString();
        saveDoc(doc);
      }
    }
    res.json({ ok: true });
  });

  app.delete("/api/invites/:id", authMiddleware, (req, res) => {
    const doc = getDoc(req.params.id);
    if (!mine(doc, req.user)) return res.status(404).json({ error: "Not found." });
    deleteDoc(doc.id);
    res.json({ ok: true });
  });

  // ---- public: the partner's side (no account) ----
  const tokenOk = (t) => /^[0-9a-f]{48}$/.test(String(t || ""));
  function openInvite(req, res) {
    if (limited(req)) {
      res.status(429).json({ error: "Too many tries. Please wait a little." });
      return null;
    }
    if (!tokenOk(req.params.token)) {
      res.status(404).json({ error: "This link isn't available." });
      return null;
    }
    const doc = getDocByKindKey("invite", req.params.token);
    if (!doc || doc.data.revoked) {
      res.status(404).json({ error: "This link isn't available. It may have been removed." });
      return null;
    }
    return doc;
  }

  app.get("/api/public/invites/:token", (req, res) => {
    const doc = openInvite(req, res);
    if (!doc) return;
    const owner = d.getUser ? d.getUser(doc.userId) : null;
    res.json({ from: firstName(owner), question: doc.data.question, answered: !!doc.data.answeredAt });
  });

  app.post("/api/public/invites/:token/answer", (req, res) => {
    const doc = openInvite(req, res);
    if (!doc) return;
    if (doc.data.answeredAt) return res.status(409).json({ error: "This question has already been answered." });
    const b = req.body || {};
    const answer = asStr(b.answer, 800);
    if (answer.length < 2) return res.status(400).json({ error: "Write a few words first." });
    doc.data.answer = answer;
    doc.data.connection = clampInt(b.connection, 1, 10);
    doc.data.partnerName = asStr(b.name, 30);
    doc.data.answeredAt = new Date().toISOString();
    saveDoc(doc);
    track("invite_answered", doc.userId);
    res.json({ ok: true });
  });
}
