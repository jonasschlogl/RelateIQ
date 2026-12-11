// One subscription, two accounts. The person who pays (the owner) invites ONE partner with a link.
// While the owner's plan is active and the link is not ended, the partner gets the same plan.
// The partner never sees anything about the owner's billing, only the owner's first name.
import crypto from "node:crypto";
import { getPlanShareByOwner, getPlanShareByPartner, getPlanShareByCode, savePlanShare } from "./store.js";

export function registerPlanShareRoutes(app, d) {
  const { authMiddleware, getUserById, generateId, track, appUrl } = d;

  const hits = new Map();
  function limited(req) {
    const now = Date.now();
    const ip = String(req.ip || (req.socket && req.socket.remoteAddress) || "x");
    const h = (hits.get(ip) || []).filter((t) => now - t < 3600e3);
    h.push(now);
    hits.set(ip, h);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k);
    return h.length > 60;
  }

  const first = (u) => (u && u.name ? String(u.name).split(" ")[0] : "") || "Your partner";
  const ownPlanOf = (u) => u._ownPlan || u.plan || "free";
  const link = (code) => `${appUrl}/plan-invite.html?c=${code}`;

  function stateFor(user) {
    const own = ownPlanOf(user);
    const mine = getPlanShareByOwner(user.id);
    const asPartner = getPlanShareByPartner(user.id);
    if (asPartner) {
      const owner = getUserById(asPartner.ownerId);
      const active = !!owner && owner.plan !== "free";
      return { role: "member", ownerName: first(owner), active };
    }
    if (own !== "free") {
      const partner = mine && mine.partnerId ? getUserById(mine.partnerId) : null;
      return {
        role: "owner",
        partner: partner ? { name: first(partner) } : null,
        invite: mine && !mine.partnerId ? { code: mine.code, link: link(mine.code) } : null,
      };
    }
    return { role: "none" };
  }

  app.get("/api/plan-share", authMiddleware, (req, res) => {
    res.json(stateFor(req.user));
  });

  // The owner creates (or re-reads) the invite link.
  app.post("/api/plan-share/invite", authMiddleware, (req, res) => {
    const user = req.user;
    if (ownPlanOf(user) === "free") return res.status(403).json({ error: "Sharing is part of the paid plan." });
    if (user.sharedFrom) return res.status(409).json({ error: "Your plan is shared with you by your partner." });
    let share = getPlanShareByOwner(user.id);
    if (share && share.partnerId) return res.status(409).json({ error: "You already share your plan with your partner." });
    if (!share) {
      share = savePlanShare({ id: generateId("psh"), ownerId: user.id, partnerId: null, code: crypto.randomBytes(14).toString("hex"), createdAt: new Date().toISOString() });
      track("plan_share_invite", user.id);
    }
    res.json({ invite: { code: share.code, link: link(share.code) } });
  });

  // Ends the link: the owner removes the partner (or cancels an open invite), the partner leaves.
  app.post("/api/plan-share/end", authMiddleware, (req, res) => {
    const user = req.user;
    const asPartner = getPlanShareByPartner(user.id);
    const mine = getPlanShareByOwner(user.id);
    const target = asPartner || mine;
    if (!target) return res.json({ ok: true });
    target.endedAt = new Date().toISOString();
    savePlanShare(target);
    track("plan_share_end", user.id);
    res.json({ ok: true });
  });

  // Anyone with the link may see whose plan it is (first name only), so the page can say who invited them.
  app.get("/api/plan-share/preview/:code", (req, res) => {
    if (limited(req)) return res.status(429).json({ error: "Too many tries. Please wait a little." });
    const share = getPlanShareByCode(req.params.code);
    if (!share || share.endedAt) return res.json({ valid: false });
    const owner = getUserById(share.ownerId);
    if (!owner || owner.plan === "free") return res.json({ valid: false, reason: "inactive" });
    res.json({ valid: !share.partnerId, taken: !!share.partnerId, ownerName: first(owner) });
  });

  app.post("/api/plan-share/accept", authMiddleware, (req, res) => {
    if (limited(req)) return res.status(429).json({ error: "Too many tries. Please wait a little." });
    const user = req.user;
    const share = getPlanShareByCode((req.body || {}).code);
    if (!share || share.endedAt) return res.status(404).json({ error: "This invitation is no longer valid." });
    if (share.ownerId === user.id) return res.status(400).json({ error: "This is your own invitation. Send the link to your partner." });
    const owner = getUserById(share.ownerId);
    if (!owner || owner.plan === "free") return res.status(409).json({ error: "This plan is not active right now." });
    if (share.partnerId && share.partnerId === user.id) return res.json({ ok: true, ownerName: first(owner) });
    if (share.partnerId) return res.status(409).json({ error: "This invitation was already used." });
    if (ownPlanOf(user) !== "free") return res.status(400).json({ error: "You already have your own paid plan, so you don't need this." });
    if (getPlanShareByPartner(user.id)) return res.status(409).json({ error: "You already share a plan. Leave it first." });
    if (getPlanShareByOwner(user.id)) return res.status(409).json({ error: "You already invited someone to share your plan." });
    share.partnerId = user.id;
    share.acceptedAt = new Date().toISOString();
    savePlanShare(share);
    track("plan_share_accept", user.id);
    res.json({ ok: true, ownerName: first(owner) });
  });
}
