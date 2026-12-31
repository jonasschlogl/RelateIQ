const IS_EMBED = new URLSearchParams(location.search).get("embed") === "1";
// Inside the side panel there is no checkout page of our own (Stripe cannot be framed): ask the main page to do it.
if (IS_EMBED) window.startCheckout = () => { try { window.parent.postMessage({ readit: "upgrade" }, location.origin); } catch (_) {} };
let currentConversationId = null;
let practiceMemory = null; // memory picked on the rehearsal setup screen (null = not touched: the partner's default applies)
let partnerFormMemory = null;
const coachChatsForMemory = () => conversations.filter((c) => (c.mode || "coach") !== "practice" && c.id !== currentConversationId && c.title && c.title !== "New conversation");
const exportedConversationIds = new Set(); // conversations opened for export this session
let conversations = [];
let partners = [];
let currentMode = "coach"; // 'coach' | 'practice' — mirrors the mode of whatever is on screen
let currentConvCtx = { mode: "coach", partnerName: null };
let isSending = false;
// Set while the person is editing & resending their last Coach Chat message
// (see startEditLastMessage/cancelEditLastMessage below) — the id of the
// user message being replaced, or null the rest of the time. Threaded
// through to the server as editMessageId on the next send.
let editingMessageId = null;
let currentConvHasUserMessage = false; // drives whether the "Export for therapist" button shows
// The currently-open sidebar-history "⋮" popover (task #97), and the
// chat-item-menu-btn that opened it — see openHistoryMenu/closeHistoryMenu.
// Only one can be open at a time, in the sidebar or inside the "View all"
// modal alike.
let openHistoryMenuEl = null;
let openHistoryMenuTriggerBtn = null;

// Attachments (images, screen recordings, other files) picked but not yet sent
let pendingAttachments = [];
let composerErrorTimeout = null;
let practiceSetupErrorTimeout = null;
// Mirrors MAX_FILES_PER_MESSAGE_BY_PLAN in server.js — keep the two in sync.
const MAX_FILES_PER_MESSAGE_BY_PLAN = { free: 3, pro: 10, premium: 10 };
function maxFilesPerMessage() {
  const plan = getUser()?.plan;
  return MAX_FILES_PER_MESSAGE_BY_PLAN[plan] ?? MAX_FILES_PER_MESSAGE_BY_PLAN.free;
}
const MAX_TOTAL_UPLOAD_BYTES = 15 * 1024 * 1024;
const TRASH_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m5 0V4a2 2 0 012-2h0a2 2 0 012 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
const PENCIL_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
const THUMBS_UP_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3zM7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/></svg>';
const THUMBS_DOWN_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 003 3l4-9V2H5.72a2 2 0 00-2 1.7l-1.38 9a2 2 0 002 2.3zM17 2h3a2 2 0 012 2v7a2 2 0 01-2 2h-3"/></svg>';
// Sidebar history kebab menu (task #97) — trigger icon and the pin glyph
// used both as the pinned-row indicator and the "Pin"/"Unpin" menu item.
const KEBAB_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>';
const PIN_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 00-1.11-1.79L15 12V6a1 1 0 011-1 1 1 0 000-2H8a1 1 0 000 2 1 1 0 011 1v6l-2.89 1.45A2 2 0 005 15.24V17z"/></svg>';

// null when the partner form (see renderPracticeSetup) is creating a new
// profile, or a partner id when it's editing an existing one — swaps the
// submit handler between POST (create) and PATCH (update) and what happens
// after a successful save (start practicing vs. just return to the list).
let editingPartnerId = null;
// Set once per renderPracticeSetup() call (see there) — the resize function
// autoGrowTextarea returns for #partner-traits, so openPartnerForm can
// re-trigger it after pre-filling an existing partner's traits by setting
// .value directly (which, unlike typing, never fires an "input" event).
let resizePartnerTraits = () => {};
// Set once at startup (see DOMContentLoaded) — the resize function
// autoGrowTextarea returns for the main composer #input, so sendMessage can
// re-trigger it after restoring a failed send's text by setting .value
// directly (which never fires a real "input" event on its own).
let resizeComposerInput = () => {};

// Starter ideas shown when someone clicks "Need an idea?" on the practice
// setup screen — a lot of people stall on a blank scenario field even
// though they know roughly what's bothering them. Purely a convenience:
// clicking one just fills the (still freely editable) scenario input, it
// doesn't lock anything in.
const PRACTICE_SCENARIO_LIBRARY = [
  "Asking for more help with chores/kids without it turning into a fight",
  "Telling them I feel unheard when we disagree",
  "Asking for more alone time without it sounding like rejection",
  "Bringing up a recurring argument we keep having",
  "Talking about money stress without it becoming blame",
  "Saying no to something without feeling guilty",
  "Reconnecting after a fight neither of us really resolved",
  "Bringing up wanting more affection/closeness",
  "Addressing something a friend or family member said that upset me",
  "Talking about a big next step (moving in, a trip, the future)",
];

// The full desktop placeholder text ("Tell me what's going on in your
// relationship…") is too long to fit on one line in the composer at phone
// widths, and the box only reserves room for a single line — so it used to
// get visually clipped mid-word. A shorter phone-only variant keeps the
// placeholder fully visible instead of growing the box to fit 2-3 lines of
// placeholder text.
function composerPlaceholder(mode) {
  const isNarrow = window.matchMedia("(max-width: 640px)").matches;
  if (mode === "practice") {
    return isNarrow ? "Type what you'd say…" : "Type what you'd actually say…";
  }
  return isNarrow ? "What's going on?" : "What's going on?";
}

if (window.CoachTools) {
  CoachTools.setup({
    source: () => {
      const convId = currentConversationId;
      const post = async (body) => {
        const res = await authFetch(`/api/conversations/${encodeURIComponent(convId)}/partner-style`, { method: "POST", body: JSON.stringify(body) });
        const d = await safeJson(res);
        if (!res.ok) return { error: d.error || "Couldn't learn from those messages right now.", upgradeRequired: !!d.upgradeRequired };
        currentConvCtx.learnedProfile = d.profile;
        currentConvCtx.learnedVoice = d.voice;
        return d;
      };
      return realStyleCard({
        name: currentConvCtx.partnerName || "them",
        profile: currentConvCtx.learnedProfile,
        voice: currentConvCtx.learnedVoice,
        post,
        remove: () => post({ profile: "", voice: "" }),
        onHide: () => {},
      });
    },
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  requireAuth();

  const user = getUser();
  // free plan: keep the composer simple (no answer-quality switch)
  document.body.classList.toggle("plan-free", !user || !user.plan || user.plan === "free");
  const userLabel = document.getElementById("user-label");
  if (userLabel && user) userLabel.textContent = user.name || user.email;
  renderPlanBadge(user?.plan);
  renderUsageBadge(user);
  refreshPlanBadge();

  const disclaimer = document.getElementById("chat-disclaimer");
  if (disclaimer) {
    const limit = maxFilesPerMessage();
    // its own element, so the two sentences are translated separately
    const attachNote = document.createElement("span");
    attachNote.textContent = ` Attachments: up to ${limit} file${limit === 1 ? "" : "s"}, 15MB total per message.`;
    disclaimer.appendChild(attachNote);
  }

  // Covers the empty-state landing (no conversations yet), which never
  // calls setActiveTab() and so would otherwise keep the static long
  // placeholder from the HTML. Also keeps it correct across an orientation
  // change / window resize.
  const inputEl0 = document.getElementById("input");
  if (inputEl0) inputEl0.placeholder = composerPlaceholder(currentMode);
  window.addEventListener("resize", () => {
    const el = document.getElementById("input");
    if (el && document.activeElement !== el) el.placeholder = composerPlaceholder(currentMode);
  });

  document.getElementById("logout-btn")?.addEventListener("click", logout);
  document.getElementById("new-chat-btn")?.addEventListener("click", () => {
    startNewChat(currentMode);
    closeSidebarDrawer();
  });
  document.getElementById("send-btn")?.addEventListener("click", sendMessage);
  document.getElementById("cancel-edit-btn")?.addEventListener("click", cancelEditLastMessage);
  document.getElementById("history-search")?.addEventListener("input", renderHistory);

  // Mobile off-canvas drawer (harmless no-op on desktop, where the sidebar
  // is always visible and .open has no matching CSS rule).
  document.getElementById("sidebar-toggle")?.addEventListener("click", openSidebarDrawer);
  document.getElementById("sidebar-close-btn")?.addEventListener("click", closeSidebarDrawer);
  document.getElementById("sidebar-backdrop")?.addEventListener("click", closeSidebarDrawer);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSidebarDrawer();
  });
  document.getElementById("debrief-btn")?.addEventListener("click", requestPracticeDebrief);
  document.getElementById("export-summary-btn")?.addEventListener("click", async () => {
    if (!currentConversationId) return;
    // Free plan: 1 export in total. Check with the server first so the
    // upgrade dialog opens right here instead of in an empty new tab. A
    // conversation that already has its summary can always be reopened.
    const convId = currentConversationId;
    try {
      const meRes = await authFetch("/api/me");
      if (meRes.ok) {
        const me = await safeJson(meRes);
        const ex = me && me.exportSummaries;
        if (ex && ex.used >= ex.limit && !exportedConversationIds.has(convId)) {
          const convRes = await authFetch("/api/conversations/" + encodeURIComponent(convId));
          const conv = convRes.ok ? await safeJson(convRes) : null;
          if (!(conv && conv.therapistSummary)) {
            await new Promise((r) => setTimeout(r, 150));
            const go = await showAppConfirm(
              "You've used your 1 free therapist summary export. Pro gives you unlimited exports and no daily message limit.",
              { confirmLabel: "Try Pro free", cancelLabel: "Not now" }
            );
            if (go) startCheckout("pro");
            return;
          }
        }
      }
    } catch (err) {
      // fall through: the summary page and server enforce the limit anyway
    }
    exportedConversationIds.add(convId);
    window.open("summary.html?id=" + encodeURIComponent(convId), "_blank");
  });
  document.getElementById("attach-btn")?.addEventListener("click", () => document.getElementById("file-input")?.click());
  document.getElementById("file-input")?.addEventListener("change", handleFilesSelected);
  // Read it lives inside Coach: the upload opens in a sheet, and its result continues as a normal Coach message.
  document.getElementById("readit-btn")?.addEventListener("click", openReadIt);
  document.getElementById("side-pane-close")?.addEventListener("click", closeSidePane);
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("[data-readit]");
    if (t) { e.preventDefault(); openReadIt(); closeSidebarDrawer(); return; }
    const r = e.target.closest && e.target.closest("[data-rehearse]");
    if (r) { e.preventDefault(); openSidePane("practice"); closeSidebarDrawer(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSidePane(); });
  window.addEventListener("message", onReadItMessage);
  document.getElementById("chat-file-input")?.addEventListener("change", onChatFilesSelected);
  try {
    // Old "upload a chat" links land here: a browser only opens the file picker from a tap, so just tidy the address.
    if (new URLSearchParams(location.search).get("read") === "1") history.replaceState(null, "", location.pathname);
  } catch (e) { /* ignore */ }

  // Only the real mode tabs (Coach/Practice) switch mode in-page — the
  // Insights tab is a plain link to its own page (no data-mode), so it's
  // excluded here and just navigates normally.
  document.querySelectorAll(".mode-tab[data-mode]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode;
      if (mode === "practice") { openSidePane("practice"); closeSidebarDrawer(); return; }
      pushModeUrl(mode);
      if (mode === "practice") {
        setActiveTab("practice");
        currentConversationId = null;
        currentConvCtx = { mode: "practice", partnerName: null };
        showPartnerBanner(false);
        showComposer(false);
        renderCoachTagBar();
        renderHistory();
        renderPracticeSetup();
      } else {
        startNewChat("coach");
      }
      closeSidebarDrawer();
    });
  });

  const input = document.getElementById("input");
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
  resizeComposerInput = autoGrowTextarea(input, Math.round(window.innerHeight * 0.45));

  // Loaded here (not just inside the Practice setup screen) because Coach
  // Chat also needs to know how many partner profiles exist, to decide
  // whether the "who is this about" tag bar is even relevant — see
  // renderCoachTagBar. Harmless/cheap for users with 0-1 partner profiles,
  // which is the common case.
  await Promise.all([loadConversations(), loadPartners()]);

  await renderFromUrl();
  // Two days after a rehearsal: "How did the talk go?", above the message box, whichever chat is open.
  if (!IS_EMBED && window.TalkOutcome) {
    const oc = await TalkOutcome.due();
    if (oc && currentMode !== "practice" && !chatHasHelp()) document.getElementById("input-area")?.before(oc);
  }

  // Switching between Coach Chat and Partner Practice happens in the page, so
  // the tabs add a history entry (see the tab click handler). Back/forward then
  // re-render the matching screen instead of leaving the app.
  window.addEventListener("popstate", () => {
    renderFromUrl();
    closeSidebarDrawer();
  });
});

async function renderFromUrl() {
  let params = new URLSearchParams(window.location.search);
  // Rehearsal lives in the side panel next to the Coach chat, so an old ?mode=practice link opens the Coach chat plus that panel.
  let openRehearsal = false;
  let rehearsalScenario = "";
  if (!IS_EMBED && params.get("mode") === "practice") {
    // Practice has its own page now.
    const sc = (params.get("s") || "").slice(0, 300);
    location.replace("practice.html" + (sc ? "?s=" + encodeURIComponent(sc) : ""));
    return;
  }
  let requested = params.get("c");
  // Words waiting for Coach (feedback from a rehearsal, how a talk went): they start or continue a chat.
  if (!IS_EMBED && params.get("from") === "talk") {
    let hand = null;
    try { hand = JSON.parse(sessionStorage.getItem("rai_to_coach") || "null"); sessionStorage.removeItem("rai_to_coach"); } catch (_) {}
    try { history.replaceState(null, "", location.pathname); } catch (_) {}
    if (hand && hand.text) {
      if (hand.conv && conversations.some((c) => c.id === hand.conv)) await openConversation(hand.conv);
      else await startNewChat("coach");
      const box = document.getElementById("input");
      if (box) { box.value = hand.text; box.dispatchEvent(new Event("input", { bubbles: true })); sendMessage(); }
      return;
    }
    params = new URLSearchParams();
  }
  if (params.get("outcome") === "1") {
    try { history.replaceState(null, "", location.pathname); } catch (_) {}
    await startNewChat("coach");
    return;
  }
  if (IS_EMBED && params.get("again")) {
    setActiveTab("practice");
    const r = await startPracticeConversation({ retryOf: params.get("again") });
    if (r.ok) return;
    requested = null;
    params = new URLSearchParams("mode=practice");
    setTimeout(() => showPracticeSetupError(r.error || "Couldn't start that practice conversation.", { upgradeRequired: r.upgradeRequired }), 600);
  }
  if (params.get("mode") === "practice") {
    setActiveTab("practice");
    currentConversationId = null;
    currentConvCtx = { mode: "practice", partnerName: null };
    showPartnerBanner(false);
    showComposer(false);
    renderCoachTagBar();
    renderHistory();
    renderPracticeSetup();
  } else if (params.get("new") === "1" || params.get("upset") === "1") {
    await startNewChat("coach");
    if (params.get("upset") === "1") {
      // "I'm upset right now": open a fresh Coach chat with the first words already written.
      const box = document.getElementById("input");
      if (box && !box.value) {
        box.value = "I just had a fight with my partner and I'm really upset. ";
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
        try { box.setSelectionRange(box.value.length, box.value.length); } catch (_) {}
      }
    }
    // Coming back from "how did the talk go?" on Home: the first words are already written.
    const say = params.get("say");
    if (say) {
      const box = document.getElementById("input");
      if (box && !box.value) {
        box.value = say.slice(0, 400);
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
        try { box.setSelectionRange(box.value.length, box.value.length); } catch (_) {}
      }
      try { history.replaceState(null, "", location.pathname); } catch (_) {}
    }
  } else if (requested) {
    await openConversation(requested);
  } else {
    // Coach Chat opens the latest Coach conversation, never a Practice one.
    // Reset any Practice screen first (matters when arriving here via Back).
    setActiveTab("coach");
    currentConversationId = null;
    currentConvCtx = { mode: "coach", partnerName: null, aboutPartnerId: null };
    updatePracticeCap(null);
    showPartnerBanner(false);
    showComposer(true);
    renderCoachTagBar();
    renderHistory();
    const lastCoach = conversations.find((c) => (c.mode || "coach") !== "practice");
    if (lastCoach) await openConversation(lastCoach.id);
    else renderEmptyState();
  }
  if (openRehearsal) openSidePane("practice", null, rehearsalScenario);
}

// Adds a history entry when the visible mode changes, so the browser's back
// button goes from Practice to Coach Chat (like every other page in the app).
function pushModeUrl(mode) {
  try {
    const isPracticeUrl = new URLSearchParams(window.location.search).get("mode") === "practice";
    if (mode === "practice" && !isPracticeUrl) history.pushState({ mode }, "", "chat.html?mode=practice");
    else if (mode !== "practice" && isPracticeUrl) history.pushState({ mode }, "", "chat.html");
  } catch (_) {}
}

// ---------------------------------------------------------------------------
// mode / composer visibility helpers
// ---------------------------------------------------------------------------

function setActiveTab(mode) {
  currentMode = mode;
  document.body.classList.toggle("in-practice", mode === "practice");
  document.querySelectorAll(".mode-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.mode === mode);
  });
  const input = document.getElementById("input");
  if (input) {
    input.placeholder = composerPlaceholder(mode);
  }
  updateExportButtonVisibility();
}

function openSidebarDrawer() {
  document.getElementById("sidebar")?.classList.add("open");
  document.getElementById("sidebar-backdrop")?.classList.add("open");
}

function closeSidebarDrawer() {
  document.getElementById("sidebar")?.classList.remove("open");
  document.getElementById("sidebar-backdrop")?.classList.remove("open");
}

function showComposer(visible) {
  const area = document.getElementById("input-area");
  const disclaimer = document.getElementById("chat-disclaimer");
  if (area) area.style.display = visible ? "flex" : "none";
  if (disclaimer) disclaimer.style.display = visible ? "block" : "none";
  if (visible) applyQualityUI();
}

// ---------------------------------------------------------------------------
// Answer quality (per chat): Fast = efficient model, Advanced = strongest
// model while the plan's monthly advanced budget lasts. The server enforces
// the same rules (see canChooseAdvanced / chatModelFor in server.js).
// ---------------------------------------------------------------------------
let currentQuality = "fast"; // the user's pick for the chat on screen

function canChooseAdvancedHere() {
  const u = getUser();
  if (!u) return false;
  return u.plan === "premium" || u.plan === "pro";
}

// The meter that applies to the chat on screen: Pro has a separate small
// allowance for Coach Chat; everything else uses the main strong-model budget.
function activeStrongUsage(u) {
  if (!u) return null;
  if (currentConvCtx.mode === "practice") return null; // Practice has no limit on paid plans
  if (u.plan === "pro") return u.coachStrongUsage || null;
  return u.strongModelUsage || null;
}

// What will actually be sent for this chat.
function effectiveQuality() {
  return canChooseAdvancedHere() && currentQuality === "advanced" ? "advanced" : "fast";
}

function applyQualityUI() {
  const row = document.getElementById("quality-row");
  if (!row) return;
  const u = getUser();
  const canAdv = canChooseAdvancedHere();
  // Free accounts cannot use Advanced, and a locked switch they cannot judge is only noise.
  row.style.display = canAdv ? "" : "none";
  const eff = effectiveQuality();
  row.querySelectorAll(".quality-btn").forEach((b) => {
    const on = b.dataset.quality === eff;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const lock = row.querySelector('.quality-btn[data-quality="advanced"] .quality-lock');
  if (lock) lock.style.display = canAdv ? "none" : "inline-block";

  const note = document.getElementById("quality-note");
  if (!note) return;
  const s = activeStrongUsage(u);
  const left = s ? Math.max(0, s.limit - s.used) : null;
  let text = "";
  if (!canAdv) {
    text = u && u.plan === "free" ? "Advanced is part of the paid plans" : "";
  } else if (eff === "advanced") {
    text = left === null ? "" : left > 0 ? `${left} advanced message${left === 1 ? "" : "s"} left this month` : "Advanced messages used up: replies use Fast until the 1st";
  } else {
    text = left === null ? "" : "Saves your advanced messages";
  }
  note.textContent = text;
  note.classList.toggle("quality-note-low", canAdv && eff === "advanced" && left !== null && left <= 0);
}

async function onQualityClick(q) {
  if (q === "advanced" && !canChooseAdvancedHere()) {
    await new Promise((r) => setTimeout(r, 150));
    const go = await showAppConfirm(
      "Advanced answers use our most capable AI model, for deeper and more nuanced replies. Pro includes a generous monthly amount, plus the deeper tools. Try it free for 7 days.",
      { confirmLabel: "Try Pro free", cancelLabel: "Not now" }
    );
    if (go) startCheckout("pro");
    return;
  }
  currentQuality = q;
  applyQualityUI();
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("#quality-row .quality-btn").forEach((b) => b.addEventListener("click", () => onQualityClick(b.dataset.quality)));
  applyQualityUI();
});

function updateExportButtonVisibility() {
  const btn = document.getElementById("export-summary-btn");
  if (btn) {
    btn.style.display = currentMode === "coach" && currentConversationId && currentConvHasUserMessage ? "inline-flex" : "none";
  }
}

// Pro: the short plan for this talk, shown as a collapsible card right
// under the partner banner. `plan` is the object stored by POST /api/talks.
function renderPracticePlan(plan, open) {
  document.getElementById("practice-plan")?.remove();
  const banner = document.getElementById("partner-banner");
  if (!banner || !plan) return;
  const list = (items) => (items && items.length ? `<ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>` : "");
  const reactions = (plan.reactions || [])
    .map((r) => {
      // The model is told to phrase reactions as "they might ..." in the plan's own language,
      // so show it as written (capitalised) instead of adding an English prefix.
      const rx = String(r.reaction || "").trim().replace(/^might\s/i, "they might ");
      return `<li><strong>${escapeHtml(rx.charAt(0).toUpperCase() + rx.slice(1))}</strong><br>${escapeHtml(r.respond || "")}</li>`;
    })
    .join("");
  const el = document.createElement("details");
  el.id = "practice-plan";
  el.className = "practice-plan";
  if (open) el.open = true;
  el.innerHTML = `
    <summary>Your plan for this talk</summary>
    <div class="practice-plan-body">
      ${plan.goal ? `<p class="practice-plan-goal"><strong>Aim for:</strong> ${escapeHtml(plan.goal)}</p>` : ""}
      ${plan.opening ? `<div class="practice-plan-block"><span class="practice-plan-label">Start with</span><p class="practice-plan-opening">"${escapeHtml(plan.opening)}"</p></div>` : ""}
      ${plan.keyPoints && plan.keyPoints.length ? `<div class="practice-plan-block"><span class="practice-plan-label">Get across</span>${list(plan.keyPoints)}</div>` : ""}
      ${plan.avoid && plan.avoid.length ? `<div class="practice-plan-block"><span class="practice-plan-label">Avoid</span>${list(plan.avoid)}</div>` : ""}
      ${reactions ? `<div class="practice-plan-block"><span class="practice-plan-label">If they react</span><ul>${reactions}</ul></div>` : ""}
      ${plan.ifHeated ? `<div class="practice-plan-block"><span class="practice-plan-label">If it gets heated</span><p>${escapeHtml(plan.ifHeated)}</p></div>` : ""}
    </div>`;
  banner.after(el);
}

function showPartnerBanner(visible, name, scenario, meta) {
  const banner = document.getElementById("partner-banner");
  if (!banner) return;
  if (!visible) document.getElementById("practice-plan")?.remove();
  banner.style.display = visible ? "flex" : "none";
  if (visible) {
    const nameEl = document.getElementById("partner-banner-name");
    if (nameEl) nameEl.textContent = name || "your partner";
    const scenarioEl = document.getElementById("partner-banner-scenario");
    if (scenarioEl) {
      if (scenario) {
        scenarioEl.textContent = `Practicing: ${scenario}`;
        scenarioEl.style.display = "block";
      } else {
        scenarioEl.style.display = "none";
      }
    }
    const tagsEl = document.getElementById("partner-banner-tags");
    if (tagsEl) {
      const tags = [];
      if (meta?.roleSwap) tags.push("Roles swapped");
      if (meta?.intensity === "supportive") tags.push("Supportive mode");
      if (meta?.intensity === "tough") tags.push("Hard mode");
      if (tags.length) {
        tagsEl.textContent = tags.join(" · ");
        tagsEl.style.display = "block";
      } else {
        tagsEl.style.display = "none";
      }
    }
  }
}

// Lets the user say which partner profile a Coach Chat conversation is
// about — self-reported, not guessed. Shown for any Coach Chat conversation
// as long as there's at least one partner profile to reference (task #96 —
// previously this required MORE than one, so with exactly one partner
// profile — the single most common case — there was no visible "who is
// this about" at all, even though that's exactly the orientation cue
// someone with one relationship in the app benefits from most). With only
// one partner the automatic learning in server.js already treats all Coach
// Chat history as belonging to that relationship regardless of this tag —
// see learnPartnerProfileIfStale in server.js — so the tag itself stays
// optional either way; this only changes whether the label is visible.
function renderCoachTagBar() {
  const bar = document.getElementById("coach-tag-bar");
  if (!bar) return;

  if (currentConvCtx.mode !== "coach" || !currentConversationId || partners.length === 0) {
    bar.style.display = "none";
    return;
  }

  bar.style.display = "flex";
  const chipsDiv = document.getElementById("coach-tag-chips");
  const current = currentConvCtx.aboutPartnerId || null;
  const options = [...partners.map((p) => ({ id: p.id, label: p.name })), { id: null, label: "Not sure" }];

  chipsDiv.innerHTML = options
    .map(
      (opt) =>
        `<button type="button" class="coach-tag-chip${opt.id === current ? " active" : ""}" data-id="${opt.id ? escapeHtml(opt.id) : ""}">${escapeHtml(opt.label)}</button>`
    )
    .join("");

  chipsDiv.querySelectorAll(".coach-tag-chip").forEach((chip) => {
    chip.addEventListener("click", async () => {
      const newId = chip.dataset.id || null;
      if (newId === (currentConvCtx.aboutPartnerId || null)) return;
      chip.disabled = true;
      try {
        const res = await authFetch(`/api/conversations/${encodeURIComponent(currentConversationId)}`, {
          method: "PATCH",
          body: JSON.stringify({ aboutPartnerId: newId }),
        });
        if (!res.ok) return;
        currentConvCtx.aboutPartnerId = newId;
        const entry = conversations.find((c) => c.id === currentConversationId);
        if (entry) entry.aboutPartnerId = newId;
        renderCoachTagBar();
      } catch (err) {
        console.error(err);
        chip.disabled = false;
      }
    });
  });
}

// ---------------------------------------------------------------------------
// attachments (images, screen recordings, other files) — picking + preview
// ---------------------------------------------------------------------------

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Couldn't read file"));
    reader.readAsDataURL(file);
  });
}

function classifyAttachmentKind(mimeType) {
  if (!mimeType) return "file";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "file";
}

function formatFileSize(bytes) {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// `opts.upgradeRequired` renders a real "Try Pro free" button alongside
// the message (wired straight to Stripe Checkout via startCheckout, same as
// the pricing page buttons) and skips the auto-hide timeout — a plan-limit
// notice needs to stay up long enough to actually be read and acted on, not
// vanish after 4.5s like a routine validation error (e.g. "paste a message
// first").
function showComposerError(msg, opts) {
  let el = document.getElementById("composer-error");
  if (!el) {
    el = document.createElement("div");
    el.id = "composer-error";
    el.className = "form-error";
    el.style.margin = "0 0 10px";
    document.getElementById("composer")?.before(el);
  }
  el.innerHTML = "";
  el.classList.toggle("form-error-with-action", !!(opts && opts.upgradeRequired));

  const textSpan = document.createElement("span");
  textSpan.textContent = msg;
  el.appendChild(textSpan);

  clearTimeout(composerErrorTimeout);
  el.style.display = opts && opts.upgradeRequired ? "flex" : "block";

  if (opts && opts.upgradeRequired) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-gradient btn-sm";
    btn.textContent = "Try Pro free";
    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "Redirecting…";
      startCheckout("pro").finally(() => {
        btn.disabled = false;
        btn.textContent = "Try Pro free";
      });
    });
    el.appendChild(btn);
  } else {
    composerErrorTimeout = setTimeout(() => {
      el.style.display = "none";
    }, 4500);
  }
}

async function handleFilesSelected(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = ""; // allow re-selecting the same file later

  const limit = maxFilesPerMessage();
  for (const file of files) {
    if (pendingAttachments.length >= limit) {
      const upgradeHint = getUser()?.plan === "free" ? " Upgrade to Pro for up to 3 files per message." : "";
      showComposerError(`You can attach up to ${limit} file${limit === 1 ? "" : "s"} per message.${upgradeHint}`);
      break;
    }
    const currentTotal = pendingAttachments.reduce((sum, a) => sum + a.size, 0);
    if (currentTotal + file.size > MAX_TOTAL_UPLOAD_BYTES) {
      showComposerError(`Attachments are limited to ${Math.round(MAX_TOTAL_UPLOAD_BYTES / 1024 / 1024)}MB total per message.`);
      break;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      pendingAttachments.push({
        localId: "local_" + Math.random().toString(36).slice(2),
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        dataUrl,
        kind: classifyAttachmentKind(file.type),
      });
    } catch (err) {
      showComposerError(`Couldn't read "${file.name}".`);
    }
  }

  renderAttachmentPreview();
}

function renderAttachmentPreview() {
  const preview = document.getElementById("attachment-preview");
  if (!preview) return;
  preview.innerHTML = "";

  if (pendingAttachments.length === 0) {
    preview.style.display = "none";
    return;
  }

  preview.style.display = "flex";
  pendingAttachments.forEach((a) => {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";

    const thumb =
      a.kind === "image"
        ? `<img class="attachment-chip-thumb" src="${a.dataUrl}" alt="" />`
        : `<span class="attachment-chip-thumb" style="display:flex;align-items:center;justify-content:center;">${a.kind === "video" ? "▶" : "▤"}</span>`;

    chip.innerHTML = `${thumb}<span class="attachment-chip-name">${escapeHtml(a.name)}</span>`;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "attachment-chip-remove";
    removeBtn.setAttribute("aria-label", "Remove attachment");
    removeBtn.textContent = "✕";
    removeBtn.addEventListener("click", () => {
      pendingAttachments = pendingAttachments.filter((x) => x.localId !== a.localId);
      renderAttachmentPreview();
    });
    chip.appendChild(removeBtn);

    preview.appendChild(chip);
  });
}

function clearPendingAttachments() {
  pendingAttachments = [];
  renderAttachmentPreview();
}

function renderAttachments(bubble, attachments) {
  if (!attachments || attachments.length === 0) return;

  const wrap = document.createElement("div");
  wrap.className = "message-attachments";

  attachments.forEach((att) => {
    const src = att.url || att.dataUrl;
    if (!src) return;

    if (att.kind === "image") {
      const a = document.createElement("a");
      a.href = src;
      a.target = "_blank";
      a.rel = "noopener";
      a.className = "attachment-image-link";
      const img = document.createElement("img");
      img.src = src;
      img.alt = att.name || "attached image";
      a.appendChild(img);
      wrap.appendChild(a);
    } else if (att.kind === "video") {
      const div = document.createElement("div");
      div.className = "attachment-video-wrap";
      const video = document.createElement("video");
      video.src = src;
      video.controls = true;
      div.appendChild(video);
      wrap.appendChild(div);
    } else {
      const a = document.createElement("a");
      a.href = src;
      a.target = "_blank";
      a.rel = "noopener";
      a.className = "attachment-file-chip";
      a.innerHTML = `<span class="attachment-file-icon">▤</span><span class="attachment-file-meta"><span class="attachment-file-name">${escapeHtml(
        att.name || "file"
      )}</span><span class="attachment-file-size">${formatFileSize(att.size)}</span></span>`;
      wrap.appendChild(a);
    }
  });

  bubble.appendChild(wrap);
}

// ---------------------------------------------------------------------------
// conversation history (sidebar)
// ---------------------------------------------------------------------------

async function loadConversations() {
  try {
    const res = await authFetch("/api/conversations");
    const data = await safeJson(res);
    conversations = Array.isArray(data) ? data : [];
    renderHistory();
  } catch (err) {
    console.error(err);
  }
}

// Recency buckets for the sidebar history (task #95) — same idea as
// ChatGPT's own history sidebar, so someone with dozens of conversations
// has actual landmarks to scan for instead of one long undifferentiated
// list. Order matters here (render order below follows this exactly);
// "Today" covers anything from the start of the current calendar day,
// including a moment in the future (clock skew) — never negative.
const HISTORY_BUCKETS = ["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"];

function historyBucketLabel(updatedAt) {
  const now = new Date();
  const date = new Date(updatedAt);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays <= 7) return "Previous 7 days";
  if (diffDays <= 30) return "Previous 30 days";
  return "Older";
}

// opts.onSelect (used by openHistoryModal below) runs after a row is
// clicked and the conversation opened, so the modal can close itself.
function buildHistoryItem(c, opts) {
  const div = document.createElement("div");
  div.className = "chat-item" + (c.id === currentConversationId ? " active" : "");

  // Same 💬/🎭 pairing as the mode tabs right below this list (and as
  // dashboard.js's own conversation list) — instantly recognizable at a
  // glance, unlike the old plain color dot this replaces.
  const icon = document.createElement("span");
  icon.className = "chat-item-icon";
  icon.innerHTML =
    c.mode === "practice"
      ? '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
  div.appendChild(icon);

  if (c.pinned) {
    const pinIcon = document.createElement("span");
    pinIcon.className = "chat-item-pin-icon";
    pinIcon.innerHTML = PIN_ICON_SVG;
    pinIcon.title = "Pinned";
    div.appendChild(pinIcon);
  }

  const label = document.createElement("span");
  label.className = "chat-item-label";
  label.textContent = c.title || "New conversation";
  div.appendChild(label);

  // "⋮" options menu (task #97) — Pin/Unpin, Rename, Delete. Replaces the
  // old always-visible trash-can button; Delete now lives inside the menu.
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "chat-item-menu-btn";
  menuBtn.setAttribute("aria-label", "Conversation options");
  menuBtn.setAttribute("aria-haspopup", "true");
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.innerHTML = KEBAB_ICON_SVG;
  menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (openHistoryMenuTriggerBtn === menuBtn) {
      closeHistoryMenu();
    } else {
      openHistoryMenu(c, menuBtn);
    }
  });
  div.appendChild(menuBtn);

  div.addEventListener("click", () => {
    openConversation(c.id);
    closeSidebarDrawer();
    if (opts && opts.onSelect) opts.onSelect();
  });
  return div;
}

// Opens the anchored "⋮" popover for conversation c, positioned off
// triggerBtn's own bounding rect. Appended to <body> (not .sidebar-history
// or .history-modal-list) specifically so it's never clipped by either
// container's overflow-y: auto — see the .chat-item-menu CSS comment.
function openHistoryMenu(c, triggerBtn) {
  closeHistoryMenu();

  const menu = document.createElement("div");
  menu.className = "chat-item-menu";
  menu.innerHTML = `
    <button type="button" class="chat-item-menu-item" data-action="pin">${PIN_ICON_SVG}<span>${c.pinned ? "Unpin" : "Pin"}</span></button>
    <button type="button" class="chat-item-menu-item" data-action="rename">${PENCIL_ICON_SVG}<span>Rename</span></button>
    <button type="button" class="chat-item-menu-item chat-item-menu-item-danger" data-action="delete">${TRASH_ICON_SVG}<span>Delete</span></button>
  `;
  document.body.appendChild(menu);

  const triggerRect = triggerBtn.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  let top = triggerRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - 8) {
    top = triggerRect.top - menuRect.height - 4;
  }
  let left = triggerRect.right - menuRect.width;
  left = Math.max(8, Math.min(left, window.innerWidth - menuRect.width - 8));
  menu.style.top = `${Math.max(8, top)}px`;
  menu.style.left = `${left}px`;

  triggerBtn.setAttribute("aria-expanded", "true");
  openHistoryMenuEl = menu;
  openHistoryMenuTriggerBtn = triggerBtn;

  menu.querySelector('[data-action="pin"]').addEventListener("click", (e) => {
    e.stopPropagation();
    closeHistoryMenu();
    toggleConversationPin(c);
  });
  menu.querySelector('[data-action="rename"]').addEventListener("click", (e) => {
    e.stopPropagation();
    closeHistoryMenu();
    renameConversation(c);
  });
  menu.querySelector('[data-action="delete"]').addEventListener("click", (e) => {
    e.stopPropagation();
    closeHistoryMenu();
    deleteConversation(c.id);
  });

  // Deferred by a tick so the click that opened the menu (still bubbling
  // when this runs synchronously) doesn't immediately close it again.
  setTimeout(() => {
    document.addEventListener("click", onHistoryMenuOutsideClick, true);
    document.addEventListener("keydown", onHistoryMenuKeydown, true);
    window.addEventListener("scroll", closeHistoryMenu, true);
    window.addEventListener("resize", closeHistoryMenu);
  }, 0);
}

function closeHistoryMenu() {
  if (!openHistoryMenuEl) return;
  openHistoryMenuEl.remove();
  if (openHistoryMenuTriggerBtn) openHistoryMenuTriggerBtn.setAttribute("aria-expanded", "false");
  document.removeEventListener("click", onHistoryMenuOutsideClick, true);
  document.removeEventListener("keydown", onHistoryMenuKeydown, true);
  window.removeEventListener("scroll", closeHistoryMenu, true);
  window.removeEventListener("resize", closeHistoryMenu);
  openHistoryMenuEl = null;
  openHistoryMenuTriggerBtn = null;
}

function onHistoryMenuOutsideClick(e) {
  if (!openHistoryMenuEl || openHistoryMenuEl.contains(e.target)) return;
  // Leave a click on the trigger button that opened this very menu alone —
  // this listener runs in the capture phase, before that button's own click
  // handler (buildHistoryItem) gets to toggle it closed, so closing here too
  // would just cause openHistoryMenu() to immediately reopen it right after.
  if (openHistoryMenuTriggerBtn && openHistoryMenuTriggerBtn.contains(e.target)) return;
  closeHistoryMenu();
}

function onHistoryMenuKeydown(e) {
  if (e.key !== "Escape") return;
  // Stop here (this listener runs in the capture phase, before the "View
  // all" modal's own Escape handler) so Escape closes just the popover when
  // one is open over the modal, not both layers in one keypress.
  e.stopPropagation();
  closeHistoryMenu();
}

async function toggleConversationPin(c) {
  const nextPinned = !c.pinned;
  try {
    const res = await authFetch("/api/conversations/" + encodeURIComponent(c.id), {
      method: "PATCH",
      body: JSON.stringify({ pinned: nextPinned }),
    });
    if (!res.ok) {
      const data = await safeJson(res);
      await showAppAlert(data.error || "Couldn't update that conversation.");
      return;
    }
    c.pinned = nextPinned;
    renderHistory();
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't update that conversation. Check your connection and try again.");
  }
}

async function renameConversation(c) {
  const newTitle = await showAppPrompt("Rename conversation", c.title || "", { confirmLabel: "Rename", maxLength: 120 });
  if (newTitle === null || newTitle === (c.title || "")) return;

  try {
    const res = await authFetch("/api/conversations/" + encodeURIComponent(c.id), {
      method: "PATCH",
      body: JSON.stringify({ title: newTitle }),
    });
    if (!res.ok) {
      const data = await safeJson(res);
      await showAppAlert(data.error || "Couldn't rename that conversation.");
      return;
    }
    c.title = newTitle;
    renderHistory();
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't rename that conversation. Check your connection and try again.");
  }
}

// Groups `list` into a "Pinned" section (if any) followed by the
// HISTORY_BUCKETS date groups, appending header + row elements straight
// into `container`. Shared by the sidebar (#history) and the "View all"
// modal's list so both render identically — see renderHistory and
// openHistoryModal.
function appendHistoryGroups(container, list, opts) {
  const pinned = list.filter((c) => c.pinned).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  const rest = list.filter((c) => !c.pinned);

  if (pinned.length > 0) {
    const header = document.createElement("div");
    header.className = "history-group-label";
    header.textContent = "Pinned";
    container.appendChild(header);
    pinned.forEach((c) => container.appendChild(buildHistoryItem(c, opts)));
  }

  // rest is already sorted most-recent-first (see GET /api/conversations in
  // server.js), so grouping by bucket below preserves that order within
  // each group without needing to re-sort anything.
  const groups = new Map();
  rest.forEach((c) => {
    const bucket = historyBucketLabel(c.updatedAt);
    if (!groups.has(bucket)) groups.set(bucket, []);
    groups.get(bucket).push(c);
  });

  HISTORY_BUCKETS.forEach((bucket) => {
    const items = groups.get(bucket);
    if (!items || items.length === 0) return;

    const header = document.createElement("div");
    header.className = "history-group-label";
    header.textContent = bucket;
    container.appendChild(header);

    items.forEach((c) => container.appendChild(buildHistoryItem(c, opts)));
  });
}

// How many non-pinned conversations the sidebar itself shows before
// deferring the rest to "View all conversations" (task #97) — keeps the
// sidebar short and scannable the way task #95 originally intended, now
// that a long history no longer means a long sidebar. Pinned conversations
// are exempt: a user only pins a handful on purpose, so there's no reason
// to hide any of them here.
const HISTORY_SIDEBAR_RECENT_LIMIT = 8;

// A coach chat that never got a first message is only a placeholder: keep it out of the lists.
const isBlankCoachChat = (c) => (c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation");

function renderHistory() {
  const historyDiv = document.getElementById("history");
  historyDiv.innerHTML = "";
  const shown = conversations.filter((c) => !isBlankCoachChat(c));

  if (shown.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "No conversations yet";
    historyDiv.appendChild(empty);
    return;
  }

  // Client-side title search (task #95) — cheap and instant since the full
  // list is already loaded; no reason to round-trip to the server for
  // something this small. #history-search's input listener just calls
  // renderHistory() again, so this always reflects the current box value.
  // Search always runs over the FULL conversations list (never just the
  // capped view below), so it can always find what it's looking for.
  const query = (document.getElementById("history-search")?.value || "").trim().toLowerCase();
  const filtered = query ? shown.filter((c) => (c.title || "New conversation").toLowerCase().includes(query)) : shown;

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = `No conversations match "${query}"`;
    historyDiv.appendChild(empty);
    return;
  }

  if (query) {
    appendHistoryGroups(historyDiv, filtered);
    return;
  }

  const pinned = filtered.filter((c) => c.pinned);
  const unpinned = filtered.filter((c) => !c.pinned).slice(0, HISTORY_SIDEBAR_RECENT_LIMIT);
  appendHistoryGroups(historyDiv, pinned.concat(unpinned));

  const viewAllBtn = document.createElement("button");
  viewAllBtn.type = "button";
  viewAllBtn.className = "history-view-all-btn";
  viewAllBtn.textContent = `View all conversations (${shown.length}) →`;
  viewAllBtn.addEventListener("click", openHistoryModal);
  historyDiv.appendChild(viewAllBtn);
}

// "View all conversations" (task #97) — a bigger, dedicated view of the
// complete, searchable history, for when the sidebar's own capped list
// (HISTORY_SIDEBAR_RECENT_LIMIT) doesn't have what the user is looking for.
// Reuses the exact same row markup and "⋮" menu as the sidebar.
function openHistoryModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  const card = document.createElement("div");
  card.className = "modal-card history-modal-card";
  card.innerHTML = `
    <div class="history-modal-header">
      <h3>All conversations</h3>
      <button type="button" class="history-modal-close" aria-label="Close">✕</button>
    </div>
    <input type="search" class="history-search history-modal-search" id="history-modal-search" placeholder="Search conversations…" aria-label="Search conversations" autocomplete="off" />
    <div class="history-modal-list" id="history-modal-list"></div>
  `;
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  function renderModalList() {
    const listEl = card.querySelector("#history-modal-list");
    listEl.innerHTML = "";
    const query = (card.querySelector("#history-modal-search")?.value || "").trim().toLowerCase();
    const base = conversations.filter((c) => !isBlankCoachChat(c));
    const filtered = query ? base.filter((c) => (c.title || "New conversation").toLowerCase().includes(query)) : base;

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = query ? `No conversations match "${query}"` : "No conversations yet";
      listEl.appendChild(empty);
      return;
    }
    appendHistoryGroups(listEl, filtered, { onSelect: closeModal });
  }

  function closeModal() {
    closeHistoryMenu();
    document.removeEventListener("keydown", onKeydown);
    overlay.remove();
  }
  function onKeydown(e) {
    if (e.key === "Escape") closeModal();
  }
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });
  card.querySelector(".history-modal-close").addEventListener("click", closeModal);
  card.querySelector("#history-modal-search").addEventListener("input", renderModalList);

  document.addEventListener("keydown", onKeydown);
  renderModalList();
  card.querySelector("#history-modal-search").focus();
}

async function deleteConversation(id) {
  const target = conversations.find((c) => c.id === id);
  const label = target?.title ? `"${target.title}"` : "this conversation";
  const ok = await showAppConfirm(`Delete ${label}? This can't be undone.`, { confirmLabel: "Delete", danger: true });
  if (!ok) return;

  try {
    const res = await authFetch("/api/conversations/" + encodeURIComponent(id), { method: "DELETE" });
    if (!res.ok) {
      const data = await safeJson(res);
      await showAppAlert(data.error || "Couldn't delete that conversation.");
      return;
    }

    conversations = conversations.filter((c) => c.id !== id);
    renderHistory();

    if (id === currentConversationId) {
      currentConversationId = null;
      if (conversations.length > 0) {
        await openConversation(conversations[0].id);
      } else {
        resetEditState();
        currentConvCtx = { mode: "coach", partnerName: null };
        setActiveTab("coach");
        showPartnerBanner(false);
        showComposer(true);
        renderEmptyState();
      }
    }
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't connect to the server.");
  }
}

// Dismissible one-time tip (task #97, competitive-differentiation pass):
// the single biggest lever a USER has over how good Coach Chat's answer is
// — more specific detail in, more specific (less generic) advice out — so
// it's worth teaching explicitly rather than hoping people discover it.
// Shown only for Coach Chat's empty state (not Practice, where it doesn't
// apply the same way), and only until dismissed once.
const DETAIL_TIP_DISMISSED_KEY = "relateiq_detail_tip_dismissed";

function isDetailTipDismissed() {
  try {
    return localStorage.getItem(DETAIL_TIP_DISMISSED_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function dismissDetailTip() {
  try {
    localStorage.setItem(DETAIL_TIP_DISMISSED_KEY, "1");
  } catch (e) {
    /* ignore storage errors */
  }
}

// Optional context chips on the empty Coach screen. Each pick becomes one plain
// sentence in the message box (editable before sending), so the coach can skip
// the basic questions and answer the real situation from the first reply.
const CONTEXT_GROUPS = [
  { key: "rel", label: "Us", opts: [
    ["Dating", "We're dating."],
    ["Under a year", "We've been together under a year."],
    ["1 to 5 years", "We've been together 1 to 5 years."],
    ["Over 5 years", "We've been together over 5 years."],
    ["Married", "We're married."],
    ["Separated", "We're separated."],
  ] },
  { key: "dur", label: "How long has this been going on?", opts: [
    ["Just happened", "It just happened."],
    ["A few weeks", "It's been going on for a few weeks."],
    ["Months", "It's been going on for months."],
    ["Years", "It's been going on for years."],
  ] },
  { key: "want", label: "What do you want?", opts: [
    ["Understand it", "I want to understand what's going on."],
    ["Stop the fights", "I want the fights to stop."],
    ["Know what to say", "I need to know what to say."],
    ["Decide something", "I need to decide something."],
  ] },
];

// The memory choice shown in a new, still empty Coach chat: all memory, none, or only the chats the person picks.
function wireEmptyMemory() {
  const btn = document.getElementById("eb-mem-btn");
  const panel = document.getElementById("eb-mem-panel");
  const lab = document.getElementById("eb-mem-label");
  if (!btn || !panel || !lab || !window.MemoryPicker) return;
  const refresh = () => { lab.textContent = MemoryPicker.label(currentConvCtx.memory); };
  refresh();
  let built = false;
  btn.addEventListener("click", () => {
    const open = panel.hidden;
    if (open && !built) {
      built = true;
      panel.appendChild(MemoryPicker.build({
        kind: "coach",
        value: currentConvCtx.memory,
        chats: coachChatsForMemory(),
        onChange: async (v) => {
          currentConvCtx.memory = v.mode === "all" ? null : v;
          refresh();
          if (!currentConversationId) return;
          try {
            await authFetch("/api/conversations/" + encodeURIComponent(currentConversationId), { method: "PATCH", body: JSON.stringify({ memory: currentConvCtx.memory }) });
          } catch (_) { /* the choice is applied again on the next change */ }
        },
      }));
    }
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  });
}

// "Coach remembers": a small line on the empty Coach screen so it is clear this is not a blank chatbot. Hidden when there is nothing to show.
async function loadMemoryCard() {
  try {
    const res = await authFetch("/api/memory");
    if (!res.ok) return;
    const mem = await safeJson(res);
    if (!mem || mem.empty || !mem.sections) return;
    const pick = [];
    ["facts", "themes", "patterns", "openThreads"].forEach((k) => (mem.sections[k] || []).forEach((i) => { if (i && i.text && pick.length < 2 && !pick.includes(i.text)) pick.push(i.text); }));
    const host = document.querySelector("#empty-state");
    if (!pick.length || !host || host.querySelector(".co-mem")) return;
    window.__coachHasMemory = true;
    const short = (t) => { t = String(t).replace(/\s+/g, " ").trim(); return t.length > 64 ? t.slice(0, 61).trimEnd() + "\u2026" : t; };
    const card = document.createElement("a");
    card.className = "co-mem";
    card.href = "know.html";
    card.innerHTML = '<span class="cm-h"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 00-3.6 10.8c.4.4.6.9.6 1.4V16h6v-.8c0-.5.2-1 .6-1.4A6 6 0 0012 3zM9.5 19.5h5M10.5 22h3"/></svg>Coach remembers</span><span class="cm-list">' +
      pick.map((t) => '<span data-no-i18n>' + escapeHtml(short(t)) + "</span>").join("") + '</span><span class="cm-all">See all</span>';
    host.insertBefore(card, host.querySelector(".co-style") || host.querySelector(".eb-mem") || null);
  } catch (e) { /* the empty screen works fine without it */ }
}

// One-time, optional: how should Coach talk to you? Two taps, saved, then the card folds away. Changeable later in Me.
function renderCoachStyleCard() {
  try {
    if (!window.CoachStyle) return;
    var st = CoachStyle.current();
    var dismissed = false;
    try { dismissed = localStorage.getItem("coachStyleCardDone") === "1"; } catch (e) { /* ignore */ }
    var host = document.querySelector("#empty-state");
    if (!host || host.querySelector(".co-style") || st.tone || st.length || dismissed) return;
    var card = document.createElement("div");
    card.className = "co-style";
    card.innerHTML = '<div class="cst-h"><b>How should I talk to you?</b><span>Optional. Change it anytime in Me.</span></div><div class="cst-rows"></div><button type="button" class="cst-x" aria-label="Hide">\u2715</button>';
    var done = function () { try { localStorage.setItem("coachStyleCardDone", "1"); } catch (e) { /* ignore */ } };
    CoachStyle.mount(card.querySelector(".cst-rows"), function (s) {
      if (s.tone || s.length) {
        done();
        card.classList.add("is-saved");
        card.querySelector(".cst-h span").textContent = "Saved. I will talk to you like that from now on.";
      }
    });
    card.querySelector(".cst-x").addEventListener("click", function () { done(); card.remove(); });
    var anchor = host.querySelector(".co-starters");
    if (anchor && anchor.nextSibling) host.insertBefore(card, anchor.nextSibling); else host.appendChild(card);
  } catch (e) { /* optional */ }
}

function renderEmptyState() {
  const chatDiv = document.getElementById("chat");
  // Coach Chat with no conversation yet: a greeting, the three small tools, and the message box below.
  if (currentConvCtx.mode !== "practice") {
    let firstName = "";
    try { firstName = String((getUser() || {}).name || "").trim().split(/\s+/)[0] || ""; } catch (e) { /* ignore */ }
    const I = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
    const tools = [
      { cls: "t1", attr: 'data-readit="1"', ico: I('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3"/>'), title: "Upload a chat", sub: "See what is really going on, and what to send." },
      { cls: "t2", attr: 'data-opentool="tone"', ico: I('<path d="M3 12h3l3-8 4 16 3-8h5"/>'), title: "Check a message", sub: "How will it land? Get a calmer version." },
      { cls: "t3", attr: 'data-opentool="apology"', ico: I('<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>'), title: "Review an apology", sub: "Does it say sorry in a way that works?" },
    ];
    const STARTERS0 = ["We keep having the same argument", "My partner has gone quiet", "I'm overthinking something they said"];
    chatDiv.innerHTML = '<div id="empty-state" class="empty-chat empty-blank">' +
      '<h2 class="co-hello">' + (firstName ? "Hi " + escapeHtml(firstName) + ", what" : "What") + " do you want to <em>work out</em> today?</h2>" +
      '<p class="co-sub">Private to you. Tell me what happened, or start with one of these.</p>' +
      '<div class="co-tools">' + tools.map((t) => '<button type="button" class="co-tool ' + t.cls + '" ' + t.attr + '><span class="ic">' + t.ico + '</span><span class="tx"><b>' + t.title + '</b><span class="d">' + t.sub + "</span></span></button>").join("") + "</div>" +
      '<div class="co-starters">' + STARTERS0.map((t) => '<button type="button" class="co-starter" data-text="' + escapeHtml(t) + '">' + escapeHtml(t) + "</button>").join("") + "</div>" +
      '<div class="eb-mem"><button type="button" class="eb-mem-btn" id="eb-mem-btn" aria-expanded="false">Memory: <b id="eb-mem-label"></b></button><div class="eb-mem-panel" id="eb-mem-panel" hidden></div></div></div>';
    chatDiv.querySelectorAll(".co-starter").forEach((b) =>
      b.addEventListener("click", () => {
        const inp = document.getElementById("input");
        if (!inp) return;
        inp.value = b.dataset.text + ". ";
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      })
    );
    wireEmptyMemory();
    loadMemoryCard();
    renderCoachStyleCard();
    chatDiv.scrollTop = 0;
    const inp0 = document.getElementById("input");
    if (inp0 && window.matchMedia("(min-width: 901px)").matches) inp0.focus();
    return;
  }
  const showTip = currentConvCtx.mode !== "practice" && !isDetailTipDismissed();
  const tipHtml = showTip
    ? `<div class="empty-chat-tip" id="empty-chat-tip">
         <span>The more specific detail you give (exactly what happened, what was actually said), the more specific (and less generic) the advice back will be.</span>
         <button type="button" id="empty-chat-tip-close" aria-label="Dismiss tip">✕</button>
       </div>`
    : "";
  const isCoach = currentConvCtx.mode !== "practice";
  // Kept deliberately short: a greeting and three tap-to-start ideas.
  const STARTERS = [
    "We keep having the same argument.",
    "My partner has gone quiet.",
    "I'm overthinking something they said.",
  ];
  const ICO = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const TOOLS = [
    { href: "chat.html?read=1", readit: true, title: "Upload your whole chat", sub: "WhatsApp, Telegram, Instagram or screenshots. See what is really going on, and what to send.", ico: ICO('<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/><path d="M8 9h8M8 13h5"/>') },
  ];
  const ctxGroupHtml = (g) =>
    `<div class="ctx-group"><span class="ctx-label">${escapeHtml(g.label)}</span><div class="ctx-chips">${g.opts
      .map((o, i) => `<button type="button" class="ctx-chip" data-g="${g.key}" data-i="${i}" aria-pressed="false">${escapeHtml(o[0])}</button>`)
      .join("")}</div></div>`;
  const startHtml = isCoach
    ? `<div class="empty-start">
         <div class="empty-starters">${STARTERS.map((t) => `<button type="button" class="pb-choice empty-starter" data-text="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("")}</div>
         <button type="button" class="ctx-toggle" id="ctx-toggle" aria-expanded="false">Add a little context <small>(optional, makes the answer more specific)</small></button>
         <div class="ctx-panel" id="ctx-panel" hidden>${CONTEXT_GROUPS.map(ctxGroupHtml).join("")}</div>
         <p class="empty-start-label">Or show me the conversation</p>
         <div class="empty-tools">${TOOLS.map((t) => `<a class="empty-tool" href="${t.href}"${t.readit ? ' data-readit="1"' : ""}><span class="empty-tool-ico">${t.ico}</span><strong>${escapeHtml(t.title)}</strong><span>${escapeHtml(t.sub)}</span></a>`).join("")}</div>
       </div>`
    : "";
  let firstName = "";
  try { firstName = String((getUser() || {}).name || "").trim().split(/\s+/)[0] || ""; } catch (e) { /* ignore */ }
  const heading = isCoach
    ? `${firstName ? "Hi " + escapeHtml(firstName) + ", what" : "What"}&rsquo;s on your mind?`
    : "Say it the way you would to them.";
  chatDiv.innerHTML =
    `<div id="empty-state" class="empty-chat"><h2>${heading}</h2>${isCoach ? '<p class="empty-sub">Private to you. A minute is enough.</p>' : ""}${startHtml}</div>`;
  const ctxPanel = document.getElementById("ctx-panel");
  const ctxToggle = document.getElementById("ctx-toggle");
  const openCtx = () => {
    if (!ctxPanel || !ctxPanel.hidden) return;
    ctxPanel.hidden = false;
    ctxToggle?.setAttribute("aria-expanded", "true");
  };
  ctxToggle?.addEventListener("click", () => {
    if (!ctxPanel) return;
    ctxPanel.hidden = !ctxPanel.hidden;
    ctxToggle.setAttribute("aria-expanded", ctxPanel.hidden ? "false" : "true");
  });
  chatDiv.querySelectorAll(".empty-starter").forEach((b) =>
    b.addEventListener("click", () => {
      const inp = document.getElementById("input");
      if (!inp) return;
      inp.value = b.dataset.text + " ";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
      openCtx();
    })
  );
  // Chips: keep one sentence per group in the message box, after whatever the person typed.
  const ctxPick = {};
  const allCtxSentences = CONTEXT_GROUPS.flatMap((g) => g.opts.map((o) => o[1]));
  chatDiv.querySelectorAll(".ctx-chip").forEach((chip) =>
    chip.addEventListener("click", () => {
      const inp = document.getElementById("input");
      if (!inp) return;
      const g = CONTEXT_GROUPS.find((x) => x.key === chip.dataset.g);
      const idx = Number(chip.dataset.i);
      ctxPick[g.key] = ctxPick[g.key] === idx ? undefined : idx;
      chatDiv.querySelectorAll(`.ctx-chip[data-g="${g.key}"]`).forEach((c) => {
        const on = ctxPick[g.key] === Number(c.dataset.i);
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      let base = inp.value;
      allCtxSentences.forEach((t) => { base = base.split(t).join(""); });
      base = base.replace(/\s+/g, " ").trim();
      const extra = CONTEXT_GROUPS.map((x) => (ctxPick[x.key] !== undefined ? x.opts[ctxPick[x.key]][1] : "")).filter(Boolean).join(" ");
      inp.value = (base ? base + " " : "") + extra + (extra ? " " : "");
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    })
  );
  document.getElementById("empty-chat-tip-close")?.addEventListener("click", (e) => {
    e.stopPropagation();
    dismissDetailTip();
    document.getElementById("empty-chat-tip")?.remove();
  });
}

// ---------------------------------------------------------------------------
// Practice mode — partner profile setup screen
// ---------------------------------------------------------------------------

async function loadPartners() {
  try {
    const res = await authFetch("/api/partners");
    const data = await safeJson(res);
    partners = Array.isArray(data) ? data : [];
  } catch (err) {
    console.error(err);
    partners = [];
  }
}

// Shared by "+ Create a new partner profile" and each card's edit button
// (see buildPartnerCard) — both act on the #partner-form rendered inside
// renderPracticeSetup. Passing a partner pre-fills the form and swaps the
// submit handler over to PATCH (see editingPartnerId); passing nothing
// resets it to a blank create form. Top-level (not nested inside
// renderPracticeSetup) so buildPartnerCard's edit button, which is built
// separately when the list re-renders, can call it directly.
function openPartnerForm(partner) {
  editingPartnerId = partner ? partner.id : null;
  document.getElementById("partner-name").value = partner?.name || "";
  document.getElementById("partner-traits").value = partner?.traits || "";
  document.getElementById("partner-context").value = partner?.context || "";
  document.getElementById("partner-attachment").value = partner?.attachmentStyle || "";
  document.getElementById("partner-real-text").value = "";
  partnerFormFiles = null;
  document.getElementById("partner-files-note").textContent = PARTNER_FILES_INTRO;
  document.getElementById("partner-files-btn").textContent = "Upload a chat";
  // an existing partner has the same upload in the list, right under the name
  document.getElementById("partner-real-new").style.display = partner ? "none" : "";
  partnerFormMemory = partner?.memory || null;
  const mslot = document.getElementById("partner-memory-slot");
  if (mslot && window.MemoryPicker) {
    mslot.innerHTML = "";
    mslot.appendChild(MemoryPicker.build({ kind: "practice", value: partnerFormMemory, chats: coachChatsForMemory(), onChange: (v) => { partnerFormMemory = v.mode === "all" ? null : v; } }));
  }
  document.getElementById("partner-form-error").style.display = "none";
  document.getElementById("partner-form-submit").textContent = partner ? "Save changes" : "Start the rehearsal";
  const moreBox = document.getElementById("partner-more");
  if (moreBox) moreBox.open = !!partner;
  document.getElementById("partner-form-cancel-btn").style.display = partner ? "block" : "none";
  document.getElementById("partner-form").style.display = "block";
  document.getElementById("show-partner-form-btn").style.display = "none";
  // Measure only once the form is visible: while it is display:none the
  // textarea reports a scrollHeight of 0 and would be sized to a clipped line.
  resizePartnerTraits();
}

function closePartnerForm() {
  editingPartnerId = null;
  const form = document.getElementById("partner-form");
  form.reset();
  form.style.display = "none";
  document.getElementById("show-partner-form-btn").style.display = "block";
}

// The upload in the form for a new partner: the files are read now and learned from once the profile is saved.
let partnerFormFiles = null;
const PARTNER_FILES_INTRO = "Upload your chat and the AI writes and reacts like them. Optional, only you see it.";
function wirePartnerFiles() {
  const btn = document.getElementById("partner-files-btn");
  const input = document.getElementById("partner-files-input");
  const note = document.getElementById("partner-files-note");
  if (!btn || !input || !note || !window.CoachTools) return;
  btn.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const files = Array.from(input.files || []);
    input.value = "";
    if (!files.length) return;
    note.textContent = "Reading it carefully…";
    const r = await CoachTools.filesForLearning(files);
    partnerFormFiles = r.error ? null : r;
    note.textContent = r.error || "Added. The AI learns it when you start.";
    btn.textContent = r.error ? "Upload a chat" : "Change";
  });
}

async function renderPracticeSetup() {
  const chatDiv = document.getElementById("chat");
  chatDiv.innerHTML = `
    <div class="practice-setup" id="practice-setup">
      <div class="practice-setup-intro">
        <h2>Rehearse the talk you are dreading</h2>
        <p class="text-muted">The AI plays your partner, in character. Say it the way you would for real, then get honest feedback before the real thing.</p>
      </div>

      <div class="practice-limit-banner" id="practice-limit-banner" style="display:none;"></div>

      <div class="practice-setup-card">
        <div class="practice-setup-field">
          <label class="practice-setup-field-label" for="practice-scenario">What do you need to say? <span class="text-muted">(one sentence is enough)</span></label>
          <input type="text" id="practice-scenario" maxlength="300" placeholder="e.g. asking for more help with the kids without it turning into a fight" autocomplete="off" />
          <button type="button" class="scenario-library-toggle" id="scenario-library-toggle">Need an idea? Browse scenarios</button>
          <div class="scenario-chip-row" id="scenario-chip-row" style="display:none;"></div>
        </div>

        <details class="practice-more">
        <summary>More options <small>Intensity, swap roles, memory, a plan first</small></summary>
        <div class="practice-setup-field">
          <label class="practice-setup-field-label">Intensity</label>
          <div class="intensity-toggle" id="intensity-toggle" role="group" aria-label="Practice intensity">
            <button type="button" class="intensity-option is-active" data-value="realistic" aria-pressed="true">
              <span class="intensity-option-title">Realistic</span>
              <span class="intensity-option-desc">Real friction &amp; pushback</span>
            </button>
            <button type="button" class="intensity-option" data-value="supportive" aria-pressed="false">
              <span class="intensity-option-title">Supportive</span>
              <span class="intensity-option-desc">Gentler, for building confidence</span>
            </button>
            <button type="button" class="intensity-option" data-value="tough" aria-pressed="false">
              <span class="intensity-option-title">Hard <span class="intensity-lock">Pro</span></span>
              <span class="intensity-option-desc">Guarded and defensive, a real stress test</span>
            </button>
          </div>
          <select id="practice-intensity" style="display:none;" aria-hidden="true" tabindex="-1">
            <option value="realistic">Realistic: real friction &amp; pushback</option>
            <option value="supportive">Supportive: gentler, for building confidence</option>
            <option value="tough">Hard: guarded and defensive, a real stress test</option>
          </select>
        </div>

        <label class="role-swap-row" for="practice-role-swap">
          <span class="role-swap-text">
            <span class="role-swap-title">Swap roles</span>
            <span class="role-swap-desc">I'll voice my partner, AI plays me</span>
          </span>
          <span class="switch">
            <input type="checkbox" id="practice-role-swap" />
            <span class="switch-track"><span class="switch-thumb"></span></span>
          </span>
        </label>
        <div class="practice-setup-field">
          <label class="practice-setup-field-label">Memory</label>
          <div id="practice-memory-slot"></div>
        </div>
        <label class="role-swap-row" for="practice-plan-first">
          <span class="role-swap-text">
            <span class="role-swap-title">Get a short plan first <span class="intensity-lock">Pro</span></span>
            <span class="role-swap-desc">Opening line, what to avoid, how they might react</span>
          </span>
          <span class="switch">
            <input type="checkbox" id="practice-plan-first" />
            <span class="switch-track"><span class="switch-thumb"></span></span>
          </span>
        </label>
        </details>
      </div>

      <div class="practice-setup-partners">
        <label class="practice-setup-field-label">Who do you want to practice with?</label>
        <div class="form-error" id="practice-setup-error" style="display:none;"></div>
        <div class="partner-list" id="partner-list"><p class="text-muted">Loading…</p></div>
        <button class="btn btn-ghost btn-block" id="show-partner-form-btn" type="button">+ Create a new partner profile</button>
      <form class="partner-form" id="partner-form" style="display:none;">
        <div class="form-error" id="partner-form-error" style="display:none;"></div>
        <label for="partner-name">Who is it with?</label>
        <input type="text" id="partner-name" required maxlength="60" placeholder="e.g. Alex" autocomplete="off" />
        <div class="partner-real" id="partner-real-new">
          <div class="partner-real-tx"><b>Make them sound real</b><span id="partner-files-note">Upload your chat and the AI writes and reacts like them. Optional, only you see it.</span></div>
          <button type="button" class="partner-real-btn" id="partner-files-btn">Upload a chat</button>
          <input type="file" id="partner-files-input" multiple accept=".txt,.json,.zip,image/png,image/jpeg,image/webp" hidden />
        </div>
        <details class="partner-more" id="partner-more">
        <summary>Tell me more about them <small>optional, makes it feel more real</small></summary>
        <label for="partner-traits">Personality: how they usually are</label>
        <textarea id="partner-traits" rows="3" maxlength="500" placeholder="e.g. warm but avoids conflict, gets quiet when stressed, jokes to deflect difficult topics"></textarea>
        <label for="partner-context">Context (optional)</label>
        <input type="text" id="partner-context" maxlength="200" placeholder="e.g. together 2 years, we just moved in together" autocomplete="off" />
        <label for="partner-attachment">Their attachment style <span class="text-muted">(optional, only if you already know it)</span></label>
        <select id="partner-attachment">
          <option value="">Not sure / skip</option>
          <option value="secure">Secure</option>
          <option value="anxious">Anxious</option>
          <option value="avoidant">Avoidant</option>
          <option value="disorganized">Disorganized (Fearful-Avoidant)</option>
        </select>
        <label for="partner-real-text">Or paste a few of their messages <span class="text-muted">(optional)</span></label>
        <textarea id="partner-real-text" rows="3" maxlength="12000" placeholder="Paste messages here…"></textarea>
        <label>Memory</label>
        <div id="partner-memory-slot"></div>
        <p class="text-muted" style="font-size:12px; margin-top:8px;">When set, RelationshipAI plays them with realistic patterns for that style (like pulling back under pressure, or needing more reassurance) so the practice feels closer to the real thing.</p>
        <p class="text-muted" style="font-size:11.5px; margin-top:6px;">You're entering information about another real person here, not just yourself. Please use this to prepare for a kinder conversation, not to build a case against them. Only you can see this profile.</p>
        </details>
        <div class="partner-form-actions">
          <button type="submit" class="btn btn-gradient btn-block" id="partner-form-submit">Start the rehearsal</button>
          <button type="button" class="btn btn-ghost btn-block" id="partner-form-cancel-btn" style="display:none;">Cancel</button>
        </div>
      </form>
      </div>
    </div>
  `;

  const form = document.getElementById("partner-form");
  const showFormBtn = document.getElementById("show-partner-form-btn");
  practiceMemory = null;
  if (window.MemoryPicker) {
    document.getElementById("practice-memory-slot")?.appendChild(
      MemoryPicker.build({ kind: "practice", value: null, chats: coachChatsForMemory(), onChange: (v) => { practiceMemory = v; } })
    );
  }
  wirePartnerFiles();

  showFormBtn.addEventListener("click", () => openPartnerForm(null));
  document.getElementById("partner-form-cancel-btn").addEventListener("click", closePartnerForm);
  resizePartnerTraits = autoGrowTextarea(document.getElementById("partner-traits"));
  document.getElementById("partner-more")?.addEventListener("toggle", () => { if (resizePartnerTraits) resizePartnerTraits(); });

  // Scenario library — a "need an idea?" toggle that reveals a row of chips;
  // clicking one fills the scenario input but leaves it freely editable.
  const scenarioInput = document.getElementById("practice-scenario");
  // Coming from Home ("what conversation are you dreading?"): the sentence is already written.
  if (IS_EMBED) {
    const fromHome = new URLSearchParams(location.search).get("s");
    if (fromHome) scenarioInput.value = fromHome.slice(0, 300);
  }
  const chipToggle = document.getElementById("scenario-library-toggle");
  const chipRow = document.getElementById("scenario-chip-row");
  chipToggle.addEventListener("click", () => {
    const showing = chipRow.style.display !== "none";
    if (!showing && chipRow.children.length === 0) {
      PRACTICE_SCENARIO_LIBRARY.forEach((s) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "scenario-chip";
        chip.textContent = s;
        chip.addEventListener("click", () => {
          scenarioInput.value = s;
          chipRow.style.display = "none";
          chipToggle.textContent = "Need an idea? Browse scenarios";
        });
        chipRow.appendChild(chip);
      });
    }
    chipRow.style.display = showing ? "none" : "flex";
    chipToggle.textContent = showing ? "Need an idea? Browse scenarios" : "Hide suggestions";
  });

  // Intensity segmented control — two visible buttons that drive a hidden
  // <select id="practice-intensity">, which stays the source of truth read
  // by selectPartnerAndStart(). Keeping the real <select> in the DOM (just
  // visually hidden, not removed) means none of that existing read logic
  // needs to change.
  const intensitySelect = document.getElementById("practice-intensity");
  if (getUser()?.plan === "premium") document.querySelectorAll(".intensity-lock").forEach((el) => el.remove());
  document.getElementById("practice-plan-first")?.addEventListener("click", async (e) => {
    if (getUser()?.plan === "premium") return;
    e.preventDefault();
    const go = await showAppConfirm(
      "A short plan for the talk is part of Pro: the opening line, what to avoid and how they might react, shown above your rehearsal.",
      { confirmLabel: "Try Pro free", cancelLabel: "Not now" }
    );
    if (go) startCheckout("premium");
  });
  document.querySelectorAll(".intensity-option").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.value === "tough" && getUser()?.plan !== "premium") {
        const go = await showAppConfirm("Hard mode is part of Pro: your partner stays guarded and defensive, a real stress test for the talk you're dreading.", { confirmLabel: "Try Pro free", cancelLabel: "Not now" });
        if (go) startCheckout("premium");
        return;
      }
      document.querySelectorAll(".intensity-option").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-pressed", "true");
      intensitySelect.value = btn.dataset.value;
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("partner-name").value.trim();
    const traits = document.getElementById("partner-traits").value.trim();
    const context = document.getElementById("partner-context").value.trim();
    const attachmentStyle = document.getElementById("partner-attachment").value;
    const pasted = (document.getElementById("partner-real-text")?.value || "").trim();
    const realText = [partnerFormFiles?.messages, pasted].filter(Boolean).join("\n\n").slice(-12000);
    const realImages = partnerFormFiles?.images || [];
    const errorBox = document.getElementById("partner-form-error");
    errorBox.style.display = "none";

    if (!name) return;

    try {
      if (editingPartnerId) {
        const res = await authFetch(`/api/partners/${encodeURIComponent(editingPartnerId)}`, {
          method: "PATCH",
          body: JSON.stringify({ name, traits, context, attachmentStyle, memory: partnerFormMemory }),
        });
        let updated = await safeJson(res);
        if (!res.ok) {
          errorBox.textContent = updated.error || "Couldn't save those changes.";
          errorBox.style.display = "block";
          return;
        }
        if (realText.length >= 40 || realImages.length) {
          const lr = await authFetch(`/api/partners/${encodeURIComponent(updated.id)}/learn-from-messages`, { method: "POST", body: JSON.stringify({ messages: realText, images: realImages }) });
          const learned = await safeJson(lr);
          if (!lr.ok) { errorBox.textContent = learned.error || "Couldn't learn from those messages."; errorBox.style.display = "block"; return; }
          updated = learned;
        }
        const idx = partners.findIndex((x) => x.id === updated.id);
        if (idx !== -1) partners[idx] = updated;
        closePartnerForm();
        renderPartnerList();
      } else {
        const res = await authFetch("/api/partners", {
          method: "POST",
          body: JSON.stringify({ name, traits, context, attachmentStyle, memory: partnerFormMemory }),
        });
        let partner = await safeJson(res);
        if (!res.ok) {
          errorBox.textContent = partner.error || "Couldn't save that partner profile.";
          errorBox.style.display = "block";
          return;
        }
        if (realText.length >= 40 || realImages.length) {
          try {
            const lr = await authFetch(`/api/partners/${encodeURIComponent(partner.id)}/learn-from-messages`, { method: "POST", body: JSON.stringify({ messages: realText, images: realImages }) });
            const learned = await safeJson(lr);
            if (lr.ok) partner = learned;
          } catch (_) { /* the profile is saved; the messages can be added again later */ }
        }
        partners.unshift(partner);
        await selectPartnerAndStart(partner.id);
      }
    } catch (err) {
      errorBox.textContent = "Couldn't connect to the server.";
      errorBox.style.display = "block";
    }
  });

  // Rendered immediately from the cached session (no flash of nothing), then
  // refreshed from the server — the cached count can be stale right after
  // finishing a rehearsal elsewhere in the same session (POST
  // /api/conversations doesn't return the updated user object, only the new
  // conversation), and this screen in particular is exactly where a stale
  // "1 left" would be misleading right before someone clicks a partner card.
  renderPracticeLimitBanner(getUser());
  authFetch("/api/me")
    .then(safeJson)
    .then((data) => {
      if (!data || !data.plan) return;
      renderPracticeLimitBanner(data);
      const token = getToken();
      if (token) setSession(token, data);
    })
    .catch(() => {
      // Non-critical — the banner just stays at whatever the cached plan said.
    });

  await loadPartners();
  renderPartnerList();
  applyRehearseOffer();
  if (window.TalkOutcome) {
    const oc = await TalkOutcome.due();
    const intro = document.querySelector("#practice-setup .practice-setup-intro");
    if (oc && intro) intro.after(oc);
  }
}

// Coming from Coach's question "try it out now?": what to say is already written and the right person is picked.
function applyRehearseOffer() {
  let r = null;
  try { r = JSON.parse(sessionStorage.getItem("rai_rehearse") || "null"); sessionStorage.removeItem("rai_rehearse"); } catch (_) {}
  if (!r) return;
  try { sessionStorage.setItem("rai_from_coach", r.from || ""); } catch (_) {}
  const sc = document.getElementById("practice-scenario");
  if (sc && r.topic) sc.value = r.topic;
  const known = partners.find((p) => p.id === r.partnerId);
  if (known) {
    const card = document.querySelector(`.partner-card[data-id="${CSS.escape(known.id)}"]`);
    card?.classList.add("is-picked");
    card?.scrollIntoView({ block: "center" });
    return;
  }
  openPartnerForm(null);
  const nm = document.getElementById("partner-name");
  if (nm) { nm.value = r.name || ""; if (!r.name) nm.focus(); }
  document.getElementById("partner-form")?.scrollIntoView({ block: "center" });
}

// Free-plan-only "N of LIMIT free rehearsals left this month" banner on the Practice
// setup screen (task #92) — shown BEFORE anyone picks a partner, so hitting
// FREE_MONTHLY_PRACTICE_CONVERSATIONS is never a surprise 403 after
// already filling out a scenario and picking someone to practice with.
// Pro/Pro have no cap (practiceConversations is null for
// them — see publicUser in server.js), so this stays hidden. Once the free
// rehearsal(s) are used up, this doubles as the primary "upgrade" nudge for
// Practice mode, right where someone would otherwise hit a dead end.
function renderPracticeLimitBanner(user) {
  const banner = document.getElementById("practice-limit-banner");
  if (!banner) return; // setup screen isn't showing (e.g. this resolved after navigating away)

  const pc = user && user.practiceConversations;
  if (!user || user.plan !== "free" || !pc) {
    banner.style.display = "none";
    return;
  }

  // The second free try starts from the feedback card of the first one, so here it is only mentioned.
  const remaining = Math.max(0, pc.limit - pc.used);
  const secondLeft = remaining <= 0 && !pc.secondTryUsed && !!pc.firstConvId && conversations.some((c) => c.id === pc.firstConvId);
  banner.innerHTML = "";
  banner.classList.toggle("practice-limit-banner-exhausted", remaining <= 0 && !secondLeft);

  const textSpan = document.createElement("span");
  textSpan.textContent =
    remaining > 0
      ? "Free: one talk a month, with two tries."
      : secondLeft
        ? "You still have a second free try at this month's talk."
        : "You've used both free tries this month. They come back on the 1st, or get Pro for unlimited practice.";
  banner.appendChild(textSpan);

  if (secondLeft) {
    const open = document.createElement("button");
    open.type = "button";
    open.className = "btn btn-gradient btn-sm";
    open.textContent = "Open it";
    open.addEventListener("click", () => openConversation(pc.firstConvId));
    banner.appendChild(open);
  } else if (remaining <= 0) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-gradient btn-sm";
    btn.textContent = "Try Pro free";
    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "Redirecting…";
      startCheckout("pro").finally(() => {
        btn.disabled = false;
        btn.textContent = "Try Pro free";
      });
    });
    banner.appendChild(btn);
  }

  banner.style.display = "flex";
}

// Inline error for the Practice setup screen (task #92) — same visual shape
// as showComposerError (text + an optional "Try Pro free" button for a
// plan-limit rejection), but composer-error's element lives inside
// #input-area, which is hidden (showComposer(false)) while this screen is
// showing, so composer-error itself is invisible here. This targets its own
// #practice-setup-error instead, so the free-limit rejection from clicking
// a partner card actually reaches the person instead of the old bare
// alert().
function showPracticeSetupError(msg, opts) {
  const el = document.getElementById("practice-setup-error");
  if (!el) return;
  el.innerHTML = "";
  el.classList.toggle("form-error-with-action", !!(opts && opts.upgradeRequired));

  const textSpan = document.createElement("span");
  textSpan.textContent = msg;
  el.appendChild(textSpan);

  clearTimeout(practiceSetupErrorTimeout);
  el.style.display = opts && opts.upgradeRequired ? "flex" : "block";

  if (opts && opts.upgradeRequired) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-gradient btn-sm";
    btn.textContent = "Try Pro free";
    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "Redirecting…";
      startCheckout("pro").finally(() => {
        btn.disabled = false;
        btn.textContent = "Try Pro free";
      });
    });
    el.appendChild(btn);
  } else {
    practiceSetupErrorTimeout = setTimeout(() => {
      el.style.display = "none";
    }, 4500);
  }
}

async function deletePartnerAction(p) {
  const ok = await showAppConfirm(
    `Delete ${p.name}'s profile? This can't be undone, and any practice conversations you had with them will lose their partner context.`,
    { confirmLabel: "Delete", danger: true }
  );
  if (!ok) return;
  try {
    const res = await authFetch(`/api/partners/${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await safeJson(res);
      await showAppAlert(data.error || "Couldn't delete that partner profile.");
      return;
    }
    partners = partners.filter((x) => x.id !== p.id);
    renderPartnerList();
  } catch (err) {
    await showAppAlert("Couldn't connect to the server.");
  }
}

function formatShortDate(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(window.appLocale, { month: "short", day: "numeric" });
  } catch (e) {
    return "";
  }
}

// Mirrors ATTACHMENT_STYLES in server.js — kept in sync manually, no shared
// module system between server and client here.
const ATTACHMENT_STYLE_LABELS = {
  secure: "Secure",
  anxious: "Anxious",
  avoidant: "Avoidant",
  disorganized: "Disorganized",
};

function renderPartnerList() {
  const listDiv = document.getElementById("partner-list");
  if (!listDiv) return;
  listDiv.innerHTML = "";

  if (partners.length === 0) {
    listDiv.innerHTML = '<p class="text-muted" style="text-align:center;">Tell me about them in a few words and we start.</p>';
    // Nothing to pick from yet: show the short form straight away instead of a button that opens it.
    if (!editingPartnerId && document.getElementById("partner-form")?.style.display === "none") openPartnerForm(null);
    return;
  }

  partners.forEach((p) => {
    const wrap = document.createElement("div");
    wrap.className = "partner-card-wrap";
    wrap.appendChild(buildPartnerCard(p));
    wrap.appendChild(buildPartnerLearnRow(p));
    listDiv.appendChild(wrap);
  });
}

function buildPartnerCard(p) {
  const styleLabel = ATTACHMENT_STYLE_LABELS[p.attachmentStyle];
  const card = document.createElement("div");
  card.className = "partner-card";
  card.dataset.id = p.id;
  card.innerHTML = `
    <div class="partner-card-avatar">${escapeHtml((p.name || "?").trim().charAt(0).toUpperCase())}</div>
    <div class="partner-card-info">
      <div class="partner-name">${escapeHtml(p.name)}${styleLabel ? ` <span class="partner-style-tag">${escapeHtml(styleLabel)}</span>` : ""}</div>
      <div class="partner-context">${escapeHtml(p.context || p.traits || "")}</div>
    </div>
    <div class="partner-card-actions">
      <button type="button" class="partner-card-icon-btn partner-card-edit" aria-label="Edit ${escapeHtml(p.name)}'s profile" title="Edit profile">${PENCIL_ICON_SVG}</button>
      <button type="button" class="partner-card-icon-btn partner-card-delete" aria-label="Delete ${escapeHtml(p.name)}'s profile" title="Delete profile">${TRASH_ICON_SVG}</button>
      <span class="text-faint">Practice →</span>
    </div>
  `;
  card.querySelector(".partner-card-edit").addEventListener("click", (e) => {
    e.stopPropagation();
    openPartnerForm(p);
  });
  card.querySelector(".partner-card-delete").addEventListener("click", (e) => {
    e.stopPropagation();
    deletePartnerAction(p);
  });
  // Attached to the whole card (not just .partner-card-info) so clicking
  // anywhere else — the "Practice →" label, empty space — still starts
  // practicing; the two icon buttons above stop the click from bubbling
  // here in the first place.
  card.addEventListener("click", () => selectPartnerAndStart(p.id));
  return card;
}

// "Make Alex sound real", right under each partner: a line with the reason and one button. It opens into the card with the
// upload and, once the AI knows something (from a chat, or by itself from Coach), the text it uses, which can be corrected.
function buildPartnerLearnRow(p) {
  const row = document.createElement("div");
  row.className = "partner-real";
  const known = !!(p.learnedProfile || p.learnedVoice);
  const real = known && p.learnedProfileSource === "real_messages";
  const close = () => row.replaceWith(buildPartnerLearnRow(partners.find((x) => x.id === p.id) || p));
  const keep = (updated) => { const idx = partners.findIndex((x) => x.id === p.id); if (idx !== -1) partners[idx] = updated; return { profile: updated.learnedProfile, voice: updated.learnedVoice }; };
  const call = async (path, method, body) => {
    const res = await authFetch(`/api/partners/${encodeURIComponent(p.id)}${path}`, { method, body: JSON.stringify(body) });
    const d = await safeJson(res);
    return res.ok ? keep(d) : { error: d.error || "Couldn't learn from those messages right now.", upgradeRequired: !!d.upgradeRequired };
  };
  const tx = document.createElement("div");
  tx.className = "partner-real-tx";
  const b = document.createElement("b");
  b.textContent = real ? `${p.name} sounds like your real chat` : `Make ${p.name} sound real`;
  const sp = document.createElement("span");
  sp.textContent = real ? `Updated ${formatShortDate(p.learnedProfileUpdatedAt)}. You can change it, also during the rehearsal.` : `Upload your chat and the AI writes and reacts like ${p.name}. Only you see it.`;
  tx.append(b, sp);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "partner-real-btn";
  btn.textContent = real ? "Change" : "Upload a chat";
  btn.addEventListener("click", () => {
    const card = CoachTools.sourceCard(realStyleCard({
      name: p.name,
      profile: p.learnedProfile,
      voice: p.learnedVoice,
      fromChats: known && !real,
      post: (body) => (body.messages !== undefined ? call("/learn-from-messages", "POST", body) : call("", "PATCH", { learnedProfile: body.profile, learnedVoice: body.voice })),
      remove: () => call("", "PATCH", { resetLearned: true }),
      onHide: close,
    }));
    row.replaceChildren(card);
    row.classList.add("open");
  });
  row.append(tx, btn);
  return row;
}

// Shared by selectPartnerAndStart (the setup screen's "Start practicing")
// and retryPracticeConversation (the debrief card's "Try again" — task
// #91) — both just POST the same conversation shape and land on the result
// the same way, so the actual creation + navigation only lives once.
async function startPracticeConversation({ partnerProfileId, scenario, intensity, roleSwap, planFirst, memory, retryOf }) {
  const res = await authFetch("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ mode: "practice", partnerProfileId, scenario, intensity, roleSwap, memory, retryOf }),
  });
  const conv = await safeJson(res);
  if (!res.ok) return { ok: false, error: conv.error, upgradeRequired: !!conv.upgradeRequired };
  if (planFirst) {
    // Pro: build the short plan for this talk and attach it to the rehearsal.
    // If it fails the rehearsal still opens, just without the plan.
    try {
      const tr = await authFetch("/api/talks", { method: "POST", body: JSON.stringify({ topic: scenario, partnerProfileId }) });
      const talk = await safeJson(tr);
      if (tr.ok && talk && talk.id) {
        await authFetch(`/api/talks/${talk.id}/link`, { method: "POST", body: JSON.stringify({ conversationId: conv.id }) });
        conv.plan = talk.plan;
        conv._openPlan = true;
      }
    } catch (err) {
      console.error(err);
    }
  }
  conversations.unshift({
    id: conv.id,
    title: conv.title,
    updatedAt: conv.updatedAt,
    createdAt: conv.createdAt,
    mode: conv.mode,
    partnerName: conv.partnerName,
  });
  await openConversation(conv.id, conv);
  if (IS_EMBED) { try { window.parent.postMessage({ practice: "changed" }, location.origin); } catch (_) {} }
  return { ok: true };
}

async function selectPartnerAndStart(partnerId) {
  try {
    const scenario = document.getElementById("practice-scenario")?.value.trim() || "";
    const intensityValue = document.getElementById("practice-intensity")?.value;
    const intensity = intensityValue === "supportive" ? "supportive" : intensityValue === "tough" ? "tough" : "realistic";
    const roleSwap = !!document.getElementById("practice-role-swap")?.checked;
    const planFirst = !!document.getElementById("practice-plan-first")?.checked && getUser()?.plan === "premium";
    if (planFirst && scenario.length < 8) {
      showPracticeSetupError("Write what you want to practice above first, so the plan fits it.");
      return;
    }
    const result = await startPracticeConversation({ partnerProfileId: partnerId, scenario, intensity, roleSwap, planFirst, memory: practiceMemory === null ? undefined : (practiceMemory.mode === "all" ? null : practiceMemory) });
    if (!result.ok) {
      // Most commonly the free-plan monthly practice limit (see
      // FREE_MONTHLY_PRACTICE_CONVERSATIONS in server.js) — the banner
      // above the partner list already warns about this ahead of time (see
      // renderPracticeLimitBanner), this is the graceful catch for anyone
      // who clicks anyway (or hit the limit via a rehearsal in another tab).
      showPracticeSetupError(result.error || "Couldn't start that practice conversation.", { upgradeRequired: result.upgradeRequired });
    }
  } catch (err) {
    console.error(err);
    showPracticeSetupError("Couldn't connect to the server.");
  }
}

// ---------------------------------------------------------------------------
// starting / opening conversations
// ---------------------------------------------------------------------------

async function startNewChat(mode) {
  resetEditState();
  if (window.CoachTools) CoachTools.close();
  if (mode === "practice") {
    setActiveTab("practice");
    currentConversationId = null;
    updatePracticeCap(null);
    showPartnerBanner(false);
    showComposer(false);
    renderHistory();
    await renderPracticeSetup();
    return;
  }

  updatePracticeCap(null);
  // Reuse a Coach chat that is still empty (no first message yet) instead of
  // piling up blank "New conversation" rows every time someone taps New.
  const blank = conversations.find((c) => (c.mode || "coach") === "coach" && (!c.title || c.title === "New conversation"));
  if (blank) {
    await openConversation(blank.id);
    return;
  }
  try {
    const res = await authFetch("/api/conversations", { method: "POST", body: JSON.stringify({ mode: "coach" }) });
    const conv = await safeJson(res);
    conversations.unshift({
      id: conv.id,
      title: conv.title,
      updatedAt: conv.updatedAt,
      createdAt: conv.createdAt,
      mode: "coach",
      partnerName: null,
      aboutPartnerId: null,
    });
    currentConversationId = conv.id;
    currentConvCtx = { mode: "coach", partnerName: null, aboutPartnerId: null, memory: null };
    currentConvHasUserMessage = false;
    updateExportButtonVisibility();
    setActiveTab("coach");
    currentQuality = "fast";
    showPartnerBanner(false);
    showComposer(true);
    renderCoachTagBar();
    renderHistory();
    renderEmptyState();
  } catch (err) {
    console.error(err);
  }
}

// Free plan: the one free Practice rehearsal has its own message cap (it does
// not use the 8/day Coach pool). Shows "N of 10 messages", and once the cap is
// reached the composer is locked and the person is pointed at the debrief
// ("Get feedback") and Pro. `cap` is { used, limit, closed } or null.
let practiceCapClosed = false;
let practiceCapNow = null;

// Shown when someone tries to write in a finished free rehearsal: the chat
// stays open to read, but writing needs Pro.
async function showPracticeUpgradeModal() {
  // Wait a tick: this is usually opened by pressing Enter in the composer, and
  // that same Enter must not also confirm the dialog.
  await new Promise((r) => setTimeout(r, 150));
  // First try: nothing to sell yet. The feedback comes next, and then the second free try.
  if (practiceCapNow && practiceCapNow.retryAvailable) {
    const ok = await showAppConfirm("This try is finished. See how it went, then try the same talk once more for free.", { confirmLabel: "Get feedback", cancelLabel: "Not now" });
    if (ok) requestPracticeDebrief();
    return;
  }
  const go = await showAppConfirm(
    "You've used both free tries. You can still read this and get your feedback. Pro gives you unlimited rehearsals on our strongest AI, with feedback after each one.",
    { confirmLabel: "Try Pro free", cancelLabel: "Not now" }
  );
  if (go) startCheckout("pro");
}

// Coach Chat, Free plan: the 8 daily messages are used up. The chat stays open
// to read and write in; trying to send opens this upgrade dialog.
function freeDailyLimitReached() {
  const u = getUser();
  if (!u || u.plan !== "free") return false;
  const today = new Date().toISOString().slice(0, 10);
  const count = u.usage && u.usage.date === today ? u.usage.count : 0;
  return count >= (u.usageLimit || 8);
}

// Is the help card on the screen in this chat?
function chatHasHelp() {
  return !!document.querySelector("#chat .help-inline");
}

async function showDailyLimitUpgradeModal() {
  await new Promise((r) => setTimeout(r, 150));
  const go = await showAppConfirm(
    "You've used your 8 free messages for today. They reset tomorrow. Pro has no daily limit (fair use applies).",
    { confirmLabel: "Try Pro free", cancelLabel: "Maybe tomorrow" }
  );
  if (go) startCheckout("pro");
}

function updatePracticeCap(cap) {
  practiceCapClosed = !!(cap && cap.closed);
  practiceCapNow = cap || null;
  let el = document.getElementById("practice-cap-note");
  const input = document.getElementById("input");
  const sendBtn = document.getElementById("send-btn");
  const originalPlaceholder = composerPlaceholder(currentConvCtx.mode === "practice" ? "practice" : "coach");
  if (!cap) {
    if (el) el.style.display = "none";
    if (input) { input.disabled = false; input.placeholder = originalPlaceholder; }
    if (sendBtn) sendBtn.disabled = false;
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "practice-cap-note";
    el.className = "practice-limit-banner";
    document.getElementById("input-area")?.before(el);
  }
  el.innerHTML = "";
  el.style.display = "flex";
  el.classList.toggle("practice-limit-banner-exhausted", !!cap.closed && !cap.retryAvailable);
  const span = document.createElement("span");
  const canRetry = !!(cap.closed && cap.retryAvailable);
  span.textContent = canRetry
    ? "This try is finished. See how it went, then try the same talk once more for free."
    : cap.closed
      ? "You've used both free tries. You can still read this and get your feedback."
      : cap.attempt === 2
        ? `Second free try: ${cap.used} of ${cap.limit} messages used.`
        : `First free try: ${cap.used} of ${cap.limit} messages used. You get feedback, then one more try.`;
  el.appendChild(span);
  if (canRetry) {
    const fb = document.createElement("button");
    fb.type = "button";
    fb.className = "btn btn-gradient btn-sm";
    fb.textContent = "Get feedback";
    fb.addEventListener("click", () => requestPracticeDebrief());
    el.appendChild(fb);
  } else if (cap.closed) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-gradient btn-sm";
    btn.textContent = "Try Pro free";
    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "Redirecting…";
      startCheckout("pro").finally(() => {
        btn.disabled = false;
        btn.textContent = "Try Pro free";
      });
    });
    el.appendChild(btn);
  }
  if (input) {
    input.disabled = false;
    input.placeholder = canRetry ? "This try is finished. Get your feedback above." : cap.closed ? "This rehearsal is finished. Upgrade to Pro to keep practicing." : originalPlaceholder;
  }
  if (sendBtn) sendBtn.disabled = false;
}

async function openConversation(id, preloadedConv) {
  // A rehearsal opens in the side panel, next to the Coach chat.
  if (!IS_EMBED && !preloadedConv) {
    const known = conversations.find((c) => c.id === id);
    if (known && known.mode === "practice") { openSidePane("practice", id); return; }
  }
  resetEditState();
  if (window.CoachTools) CoachTools.close();
  try {
    let conv = preloadedConv;
    if (!conv) {
      const res = await authFetch("/api/conversations/" + encodeURIComponent(id));
      if (!res.ok) return;
      conv = await safeJson(res);
    }

    currentConversationId = conv.id;
    currentConvCtx = {
      mode: conv.mode || "coach",
      partnerName: conv.partnerName || null,
      // Needed to re-create the SAME rehearsal on "Try again" after a
      // debrief (see retryPracticeConversation) — aboutPartnerId below is a
      // different, Coach-Chat-only concept (which relationship a coaching
      // conversation is about) and doesn't apply here.
      partnerProfileId: conv.partnerProfileId || null,
      scenario: conv.scenario || null,
      aboutPartnerId: conv.aboutPartnerId || null,
      memory: conv.memory || null,
      intensity: conv.intensity || null,
      roleSwap: !!conv.practiceRoleSwap,
      learnedProfile: conv.partnerLearnedProfile || "",
      learnedVoice: conv.partnerLearnedVoice || "",
    };
    currentConvHasUserMessage = (conv.messages || []).some((m) => m.role === "user");
    updateExportButtonVisibility();
    setActiveTab(currentConvCtx.mode);
    // Practice plays the partner on the strongest AI unless the person picked Fast for this rehearsal.
    currentQuality = conv.quality === "advanced" || (conv.mode === "practice" && conv.quality !== "fast") ? "advanced" : "fast";
    showComposer(true);
    updatePracticeCap(conv.practiceCap || null);
    showPartnerBanner(currentConvCtx.mode === "practice", currentConvCtx.partnerName, currentConvCtx.scenario, {
      intensity: currentConvCtx.intensity,
      roleSwap: currentConvCtx.roleSwap,
    });
    renderPracticePlan(currentConvCtx.mode === "practice" ? conv.plan || null : null, !!conv._openPlan);
    renderCoachTagBar();
    renderHistory();

    const chatDiv = document.getElementById("chat");
    chatDiv.innerHTML = "";

    if (!conv.messages || conv.messages.length === 0) {
      renderEmptyState();
      return;
    }

    conv.messages.forEach((msg) => {
      // A tool result (message check, apology review) saved in this chat: drawn as its card, not as a chat bubble.
      if (msg.role === "tool") {
        if (window.CoachTools) CoachTools.renderStored(msg);
        return;
      }
      appendMessage(msg.role, msg.content, false, currentConvCtx, msg.attachments, msg.id, msg.feedback, msg.suggestion, msg.help, msg === conv.messages[conv.messages.length - 1] ? msg.rehearse : null);
    });
    chatDiv.scrollTop = chatDiv.scrollHeight;
    refreshEditAffordance();
  } catch (err) {
    console.error(err);
  }
}

// ---------------------------------------------------------------------------
// messages
// ---------------------------------------------------------------------------

// Thumbs up/down on a Coach Chat reply — a real, per-message signal for
// whether the advice actually landed, visible to Jonas on the admin stats
// page (see PATCH /api/conversations/:id/messages/:messageId/feedback and
// the "feedback" block in /api/admin/stats). Practice mode deliberately has
// no feedback button — appendMessage only calls this for Coach replies — a
// roleplay line isn't "advice" to rate the same way. Clicking an already-
// active button clears the vote (feedback: null) rather than requiring a
// separate "undo" affordance.
function buildFeedbackButtons(conversationId, messageId, initialFeedback) {
  const wrap = document.createElement("div");
  wrap.className = "feedback-buttons";

  function makeBtn(kind, label, svg) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `feedback-btn feedback-btn-${kind}`;
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.innerHTML = svg;
    if (initialFeedback === kind) btn.classList.add("active");

    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const next = btn.classList.contains("active") ? null : kind;
      wrap.querySelectorAll(".feedback-btn").forEach((b) => b.classList.remove("active"));
      if (next) btn.classList.add("active");
      try {
        await authFetch(
          `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`,
          { method: "PATCH", body: JSON.stringify({ feedback: next }) }
        );
      } catch (err) {
        // Non-critical — a vote that didn't save just doesn't stick; no
        // need to interrupt the conversation with an error over this.
      }
    });

    return btn;
  }

  wrap.appendChild(makeBtn("up", "This was helpful", THUMBS_UP_ICON_SVG));
  wrap.appendChild(makeBtn("down", "This wasn't helpful", THUMBS_DOWN_ICON_SVG));
  return wrap;
}

// Detects a Coach Chat reply's drafted, ready-to-send message(s) — see the
// COACH_SYSTEM_PROMPT instruction (server.js) to write the actual message
// "on its own line, in quotes" when the person asks what to say, with at
// most one clearly-labeled alternative. Matches a whole line wrapped in
// quote characters — straight or curly/language-specific, since the coach
// replies in whatever language the person writes in and the quote style
// follows along. Deliberately doesn't require the opening/closing marks to
// be a matched pair: Slovak/German typography closes a low-opening „quote
// with “ (U+201C) — the same character English uses to OPEN a curly quote
// — so a strict pairing would miss it, and getting this slightly loose
// costs nothing since it only drives an optional "Copy" button. Requires
// some length and a space so a short quoted single word used for emphasis
// elsewhere in a reply doesn't false-positive into a button of its own.
const QUOTE_LINE_RE = /^[ \t]*["“”„«»‚']([^\n]{7,}?)["“”„«»‚'][ \t]*$/gm;

// Coach is asked to put a message to send on its own line, but sometimes writes it inside a sentence: "You could text: “...”".
// A long quote right after a colon is moved to its own line, so it still becomes a card with a Copy button.
function draftsOnOwnLine(text) {
  if (typeof text !== "string") return text;
  const out = text.replace(/:[ \t]*(["“”„«»][^\n"“”„«»]{28,}["“”«»])[ \t]*[.,]?[ \t]*(\n*)/g, ":\n$1\n$2");
  return out === text ? text : out.replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
}

function extractDraftedMessages(text) {
  const found = [];
  QUOTE_LINE_RE.lastIndex = 0;
  let m;
  while ((m = QUOTE_LINE_RE.exec(text))) {
    const content = m[1].trim();
    if (content.length >= 8 && content.includes(" ")) found.push(content);
  }
  return found;
}

function buildCopyDraftRow(drafts) {
  const row = document.createElement("div");
  row.className = "copy-draft-row";
  drafts.forEach((draft, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-ghost btn-sm copy-draft-btn";
    const label = drafts.length > 1 ? `Copy option ${i + 1}` : "Copy message";
    btn.textContent = label;
    btn.addEventListener("click", () => {
      if (!navigator.clipboard) {
        showComposerError("Couldn't copy automatically. Please select the text manually.");
        return;
      }
      navigator.clipboard
        .writeText(draft)
        .then(() => {
          btn.textContent = "Copied!";
          setTimeout(() => {
            btn.textContent = label;
          }, 1800);
        })
        .catch(() => {
          showComposerError("Couldn't copy automatically. Please select the text manually.");
        });
    });
    row.appendChild(btn);
  });
  return row;
}

// "Try this" card under a Coach reply: one small thing to try, nothing is stored.
function buildTryCard(text, messageId) {
  const card = document.createElement("div");
  card.className = "try-card";
  const icon = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>';
  card.innerHTML = `<div class="try-card-label">${icon} Try this</div><p class="try-card-text"></p><div class="try-card-actions"></div>`;
  card.querySelector(".try-card-text").textContent = text;
  const ok = document.createElement("button");
  ok.type = "button";
  ok.className = "btn btn-ghost btn-sm";
  ok.textContent = "Got it";
  ok.addEventListener("click", () => card.remove());
  card.querySelector(".try-card-actions").appendChild(ok);
  return card;
}

// Older replies (written before the server started cleaning them) can still
// contain long dashes; show them with natural punctuation like new ones.
function softenDashes(text) {
  if (typeof text !== "string" || !/[\u2014\u2013]/.test(text)) return text;
  return text
    .replace(/(\d)\s*\u2013\s*(\d)/g, "$1-$2")
    .replace(/(\p{L})\u2013(?=\p{L})/gu, "$1-")
    .replace(/^[ \t]*[\u2014\u2013][ \t]*/gm, "")
    .replace(/[ \t]*[\u2014\u2013][ \t]*/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.!?])/g, "$1");
}

// Coach asked whether to try the talk out now or keep talking: the two answers as buttons. Writing a message is an answer too.
function buildRehearseRow(r) {
  const row = document.createElement("div");
  row.className = "rehearse-row";
  const go = document.createElement("button");
  go.type = "button";
  go.className = "rr-go";
  go.textContent = r.name ? `Practice it with ${r.name}` : "Practice it now";
  go.addEventListener("click", () => {
    trackEvent("rehearse_offer_go");
    // The topic and the name travel in this tab only, never in the address.
    try { sessionStorage.setItem("rai_rehearse", JSON.stringify({ name: r.name || "", topic: r.topic || "", partnerId: r.partnerId || null, from: currentConversationId })); } catch (_) {}
    window.top.location.href = "practice.html";
  });
  const stay = document.createElement("button");
  stay.type = "button";
  stay.className = "rr-stay";
  stay.textContent = "Keep talking here";
  stay.addEventListener("click", () => {
    trackEvent("rehearse_offer_stay");
    row.remove();
    document.getElementById("input")?.focus();
  });
  row.append(go, stay);
  return row;
}

function appendMessage(role, text, animate, ctx, attachments, messageId, feedback, suggestion, help, rehearse) {
  const chatDiv = document.getElementById("chat");
  const isUserRole = role === "user";
  if (!isUserRole) text = softenDashes(text);
  if (!isUserRole && !(ctx && ctx.mode === "practice")) text = draftsOnOwnLine(text);
  document.getElementById("empty-state")?.remove();

  const isUser = role === "user";
  const isPractice = ctx && ctx.mode === "practice";
  const isRoleSwap = isPractice && ctx.roleSwap;

  const row = document.createElement("div");
  row.className = "message-row " + (isUser ? "user" : isPractice ? "partner" : "ai");

  const label = document.createElement("div");
  label.className = "message-role-label";
  // In role-swap practice, the user is voicing their partner and the AI is
  // voicing the user's own likely side — flip the labels to match, so it
  // doesn't look backwards on screen (see buildPartnerSystemPrompt's
  // roleSwap branch in server.js for the prompt-side half of this).
  if (isRoleSwap) {
    label.textContent = isUser ? `${ctx.partnerName || "Partner"} (you)` : "You (AI reply)";
  } else {
    label.textContent = isUser ? "You" : isPractice ? ctx.partnerName || "Partner" : "RelationshipAI";
  }
  // Initial for the partner avatar in a rehearsal.
  if (isPractice && !isUser) label.dataset.initial = String((ctx && ctx.partnerName) || "P").trim().charAt(0).toUpperCase() || "P";
  if (isPractice && !isUser) row.dataset.initial = label.dataset.initial;
  row.appendChild(label);

  const bubble = document.createElement("div");
  bubble.className = isUser ? "user-msg" : isPractice ? "partner-msg" : "ai-msg";

  const textEl = document.createElement("div");
  textEl.className = "msg-text";
  bubble.appendChild(textEl);

  // Coach Chat only: a message the coach drafts for the person to send is shown as a "You could send" card with a Copy button
  // (see renderWithDraftCards). Partner Practice's in-character replies stay plain text.
  const useDraftCards = !isUser && !isPractice && !!text && extractDraftedMessages(text).length > 0;

  // Coach Chat only (not Practice — see buildFeedbackButtons) and only once
  // the server has actually assigned this message an id (older messages
  // saved before this feature existed, and the transient "thinking…"
  // placeholder, have none).
  // Playbook: if the Coach ended its reply with one small thing to try, show
  // it as a card the user can save with one tap (see buildTryCard).
  if (!isUser && !isPractice && messageId && suggestion) {
    bubble.appendChild(buildTryCard(suggestion, messageId));
  }

  if (isUser) document.querySelectorAll(".rehearse-row").forEach((el) => el.remove());
  if (!isUser && !isPractice && rehearse && !help) bubble.appendChild(buildRehearseRow(rehearse));

  // A serious message (self-harm, violence): real contacts right under the reply, and no upgrade offers in this chat.
  if (!isUser && help) {
    const hc = window.HelpCard && HelpCard.build(help);
    if (hc) bubble.appendChild(hc);
    document.getElementById("limit-note")?.remove();
  }

  if (!isUser && !isPractice && messageId) {
    bubble.appendChild(buildFeedbackButtons(currentConversationId, messageId, feedback || null));
  }

  row.appendChild(bubble);
  chatDiv.appendChild(row);

  if (text) {
    if (animate) {
      typeText(textEl, text, 12, useDraftCards ? () => renderWithDraftCards(textEl, text) : null);
    } else if (useDraftCards) {
      renderWithDraftCards(textEl, text);
    } else {
      textEl.innerText = text;
    }
  } else {
    textEl.style.display = "none";
  }

  if (attachments && attachments.length > 0) {
    renderAttachments(bubble, attachments);
  }

  // Recorded on every row (not just user ones) so a future feature has them
  // for free, but only user rows are actually read today — see
  // refreshEditAffordance/startEditLastMessage below. rawText is the plain
  // text this row was rendered from (before typeText's animation, if any),
  // so re-opening it in the composer round-trips exactly.
  row.dataset.messageId = messageId || "";
  row.dataset.rawText = text || "";
  row.dataset.hasAttachments = attachments && attachments.length > 0 ? "1" : "0";

  chatDiv.scrollTop = chatDiv.scrollHeight;
  return bubble;
}

// ---------------------------------------------------------------------------
// edit & resend the last message (Coach Chat only)
// ---------------------------------------------------------------------------
//
// Deliberately scoped to only ever the LAST exchange: the server's
// editMessageId handling (see POST /api/conversations/:id/messages in
// server.js) only truncates when the given id matches the conversation's
// actual last user message, with an assistant reply right after it. So the
// "Edit" affordance below only ever appears on the last user row, never
// on an earlier one — there's nothing to wire up for editing further back.

// Clears any in-progress edit and hides the banner — called whenever the
// person navigates away from the conversation they were editing (opening a
// different one, starting a new chat, deleting the current one), so a stale
// editingMessageId from a previous conversation can never leak into a send
// on this one. Deliberately leaves any typed composer text alone, matching
// how switching conversations already doesn't clear an unsent draft.
function resetEditState() {
  editingMessageId = null;
  const banner = document.getElementById("edit-mode-banner");
  if (banner) banner.style.display = "none";
}

// Adds the "Edit" button to the last user message in the transcript, if
// conditions allow it: Coach Chat only (Practice is a roleplay transcript,
// not something you redraft), nothing in flight, no edit already in
// progress, the row has a known message id (older messages predating this
// feature, and the transient optimistic bubble before a send resolves,
// won't), and no attachments (keeps the resend simple — re-attaching files
// on an edit isn't supported). Called after anything that can change what
// the last message is: opening a conversation, and after a send settles.
// Called by coachtools.js once a tool result is saved in the open conversation: the chat list shows the new title, and the edit button goes away.
function onToolSaved(convId, message) {
  const c = conversations.find((x) => x.id === convId);
  if (c) {
    if (!c.title || c.title === "New conversation") c.title = message.tool === "apology" ? "Apology review" : "Message check";
    c.updatedAt = message.at;
  }
  renderHistory();
  refreshEditAffordance();
}

function refreshEditAffordance() {
  document.querySelectorAll(".edit-msg-row").forEach((el) => el.remove());
  if (currentConvCtx.mode !== "coach" || isSending || editingMessageId) return;

  const userRows = document.querySelectorAll("#chat .message-row.user");
  const lastRow = userRows[userRows.length - 1];
  if (!lastRow || !lastRow.dataset.messageId || lastRow.dataset.hasAttachments === "1") return;
  // a saved tool card after the last message means that exchange is no longer the end of the chat, so it can't be edited
  for (let n = lastRow.nextElementSibling; n; n = n.nextElementSibling) if (n.classList.contains("tool-row")) return;

  const actionRow = document.createElement("div");
  actionRow.className = "edit-msg-row";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "edit-msg-btn";
  btn.textContent = "Edit";
  btn.addEventListener("click", () => {
    startEditLastMessage(lastRow.dataset.messageId, lastRow.dataset.rawText, lastRow);
  });
  actionRow.appendChild(btn);
  lastRow.appendChild(actionRow);
}

function startEditLastMessage(messageId, text, row) {
  if (isSending) return;
  // Pull this row and anything rendered after it (in the ordinary case just
  // this one row, since it was confirmed to be the last message — but walk
  // forward instead of assuming, in case something else got appended in
  // between) out of the transcript; openConversation() re-renders the real
  // thing if the edit is cancelled.
  let node = row;
  while (node) {
    const next = node.nextSibling;
    node.remove();
    node = next;
  }

  editingMessageId = messageId;
  const input = document.getElementById("input");
  input.value = text || "";
  resizeComposerInput();
  input.focus();
  const banner = document.getElementById("edit-mode-banner");
  if (banner) banner.style.display = "flex";
  refreshEditAffordance();
}

function cancelEditLastMessage() {
  if (!editingMessageId) return;
  resetEditState();
  const input = document.getElementById("input");
  input.value = "";
  resizeComposerInput();
  if (currentConversationId) {
    openConversation(currentConversationId);
  } else {
    refreshEditAffordance();
  }
}

let isFetchingDebrief = false;

// Wired to the "Get feedback" button in the practice banner (see
// #debrief-btn in chat.html). Calls the new debrief endpoint and renders
// the result as a card at the end of the rehearsal — a real, specific
// readout (what went well, what to watch for, a concrete tip), not just a
// hand-off to Coach Chat. A "Talk it through with Coach" link inside the
// card still offers that hand-off for anyone who wants to go deeper.
async function requestPracticeDebrief() {
  if (isFetchingDebrief || !currentConversationId) return;
  isFetchingDebrief = true;
  const btn = document.getElementById("debrief-btn");
  const originalLabel = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Getting feedback…";
  }

  try {
    const res = await authFetch(`/api/conversations/${encodeURIComponent(currentConversationId)}/debrief`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      // Put the button back before the dialog opens, so it doesn't sit on
      // "Getting feedback…" behind the message.
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = originalLabel;
      }
      await showAppAlert(data.error || "Couldn't generate a debrief right now.");
      return;
    }
    // Captured now, not read live from currentConvCtx inside the card's
    // click handler — the debrief card isn't persisted (it's rebuilt fresh
    // each time "Get feedback" is clicked), so by the time someone clicks
    // "Try again" this IS still the right conversation's context, but
    // there's no reason to depend on that staying true if this card ever
    // outlives a navigation in some future change.
    appendPracticeDebrief(data, currentConvCtx);
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't connect to the server.");
  } finally {
    isFetchingDebrief = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalLabel;
    }
  }
}

// ---------------------------------------------------------------------------
// Quick share — a one-click alternative to the full share.html workflow
// (create a share, open it, "choose a conversation", preview, confirm).
// Reuses exactly the same backend (POST /api/shares, then
// POST /api/shares/:id/items/from-conversation) and the same
// preview-before-sharing principle (renderTranscriptHtml, from shared.js),
// but does the whole thing inline in one small modal without ever leaving
// the chat. Always creates a fresh, single-conversation share rather than
// picking an existing one — simpler to reason about than guessing which of
// the user's other shares (if any) this conversation "belongs" in.
// ---------------------------------------------------------------------------

// Thumbs up/down on the debrief itself (task #93) — same up/down/clear-on-
// reclick shape as buildFeedbackButtons (Coach Chat replies), but PATCHes
// the conversation-scoped debrief feedback route instead of a per-message
// one (see the comment on that route in server.js for why there's no
// message id to key off of here — a conversation only ever has ONE active
// debrief at a time).
function buildDebriefFeedbackButtons(conversationId, initialFeedback) {
  const wrap = document.createElement("div");
  wrap.className = "feedback-buttons practice-debrief-feedback";

  const label = document.createElement("span");
  label.className = "practice-debrief-feedback-label";
  label.textContent = "Was this useful?";
  wrap.appendChild(label);

  function makeBtn(kind, ariaLabel, svg) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `feedback-btn feedback-btn-${kind}`;
    btn.setAttribute("aria-label", ariaLabel);
    btn.title = ariaLabel;
    btn.innerHTML = svg;
    if (initialFeedback === kind) btn.classList.add("active");

    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const next = btn.classList.contains("active") ? null : kind;
      wrap.querySelectorAll(".feedback-btn").forEach((b) => b.classList.remove("active"));
      if (next) btn.classList.add("active");
      try {
        await authFetch(`/api/conversations/${encodeURIComponent(conversationId)}/debrief/feedback`, {
          method: "PATCH",
          body: JSON.stringify({ feedback: next }),
        });
      } catch (err) {
        // Non-critical — same as message feedback (buildFeedbackButtons): a
        // vote that didn't save just doesn't stick, no need to interrupt.
      }
    });

    return btn;
  }

  wrap.appendChild(makeBtn("up", "This debrief was helpful", THUMBS_UP_ICON_SVG));
  wrap.appendChild(makeBtn("down", "This debrief wasn't helpful", THUMBS_DOWN_ICON_SVG));
  return wrap;
}

function appendPracticeDebrief(debrief, ctx) {
  const chatDiv = document.getElementById("chat");
  if (!chatDiv) return;
  const convId = currentConversationId;
  const freeTry = debrief.freeTry || null; // Free plan: { attempt, retryAvailable, firstScore }
  chatDiv.querySelectorAll(".practice-debrief-card").forEach((c) => c.remove()); // tapping twice must not stack two cards

  const card = document.createElement("div");
  card.className = "practice-debrief-card";

  const heading = document.createElement("div");
  heading.className = "practice-debrief-heading";
  heading.textContent = "Feedback on this rehearsal";
  card.appendChild(heading);

  // Readiness (everyone) and progress across rehearsals with this person
  // (Pro; others get a one-line hint once they have 2+ rehearsals).
  if (typeof debrief.readiness === "number") {
    const r = document.createElement("div");
    r.className = "readiness";
    const segs = Array.from({ length: 10 }, (_, i) => `<span class="readiness-seg${i < debrief.readiness ? " on" : ""}"></span>`).join("");
    r.innerHTML = `<div class="readiness-top"><span class="readiness-label">Ready for the real talk</span><span class="readiness-score">${debrief.readiness}/10</span></div><div class="readiness-bar">${segs}</div>`;
    if (Array.isArray(debrief.progress) && debrief.progress.length >= 2) {
      const line = document.createElement("div");
      line.className = "readiness-progress";
      line.textContent = `Your rehearsals${debrief.progressWith ? " with " + debrief.progressWith : ""}: ${debrief.progress.join(" → ")}`;
      r.appendChild(line);
    } else if (freeTry && typeof freeTry.firstScore === "number") {
      const line = document.createElement("div");
      line.className = "readiness-progress";
      line.textContent = `First try: ${freeTry.firstScore}/10. This try: ${debrief.readiness}/10.`;
      r.appendChild(line);
    } else if (debrief.progressLocked) {
      const line = document.createElement("div");
      line.className = "readiness-progress";
      line.innerHTML = 'Pro shows how your score changes across rehearsals. <a href="#">Try Pro free</a>';
      line.querySelector("a").addEventListener("click", (e) => {
        e.preventDefault();
        startCheckout("premium");
      });
      r.appendChild(line);
    }
    card.appendChild(r);
  }

  const sections = [
    ["What went well", debrief.wentWell],
    ["Watch for", debrief.watchFor],
    ["Try this in the real conversation", debrief.tip],
  ];
  sections.forEach(([label, text]) => {
    if (!text) return;
    const section = document.createElement("div");
    section.className = "practice-debrief-section";
    const labelEl = document.createElement("div");
    labelEl.className = "practice-debrief-label";
    labelEl.textContent = label;
    const textEl = document.createElement("p");
    textEl.className = "practice-debrief-text";
    textEl.textContent = text;
    section.appendChild(labelEl);
    section.appendChild(textEl);
    card.appendChild(section);
  });

  if (currentConversationId) {
    card.appendChild(buildDebriefFeedbackButtons(currentConversationId, debrief.feedback || null));
  }

  if (ctx && ctx.mode === "practice" && !(freeTry && freeTry.retryAvailable)) {
    const nextNote = document.createElement("p");
    nextNote.className = "practice-debrief-next";
    nextNote.textContent = "After the real talk, tell me how it went. I will ask you in two days.";
    card.appendChild(nextNote);
  }

  const footer = document.createElement("div");
  footer.className = "practice-debrief-footer";

  // "Try again" (task #91) — re-runs the exact same rehearsal (same
  // partner, scenario, intensity, role-swap) as a fresh conversation, so
  // the feedback just given can actually be put into practice right away
  // instead of the person having to reopen the setup screen and refill it.
  // Only offered when we actually have a partner to restart with — should
  // always be true for a real practice debrief, but the debrief endpoint
  // itself is defensive elsewhere, so this is too.
  const retryLeft = !freeTry || freeTry.retryAvailable;
  if (freeTry && !chatHasHelp()) {
    const p = document.createElement("p");
    p.className = "practice-debrief-try";
    p.textContent = freeTry.retryAvailable
      ? "You have one more free try at this talk. Start with the tip above and see what changes."
      : "That was your second free try. With Pro you can rehearse as often as you need, on our strongest AI.";
    card.appendChild(p);
  }
  if (!retryLeft && !chatHasHelp()) {
    const proBtn = document.createElement("button");
    proBtn.type = "button";
    proBtn.className = "btn btn-gradient btn-sm";
    proBtn.textContent = "Try Pro free";
    proBtn.addEventListener("click", () => startCheckout("pro"));
    footer.appendChild(proBtn);
  }
  if (retryLeft && ctx && ctx.mode === "practice" && ctx.partnerProfileId) {
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn btn-gradient btn-sm";
    retryBtn.id = "practice-debrief-retry-btn";
    retryBtn.textContent = "Try again";
    retryBtn.addEventListener("click", () => retryPracticeConversation({ ...ctx, retryOf: convId }, retryBtn));
    footer.appendChild(retryBtn);
  }

  const coachLink = document.createElement("button");
  coachLink.type = "button";
  coachLink.className = "btn btn-ghost btn-sm";
  coachLink.textContent = "Talk it through with Coach →";
  coachLink.addEventListener("click", () => {
    if (IS_EMBED) {
      // The rehearsal is in the side panel: hand the feedback to the Coach chat next to it.
      const t = window.appT || ((s) => s);
      const who = ctx && ctx.partnerName;
      const parts = [t(who ? `I just rehearsed a hard talk with ${who} and got this feedback.` : "I just rehearsed a hard talk and got this feedback.")];
      if (debrief.wentWell) parts.push(t("What went well") + ": " + debrief.wentWell);
      if (debrief.watchFor) parts.push(t("Watch for") + ": " + debrief.watchFor);
      if (debrief.tip) parts.push(t("Try this in the real conversation") + ": " + debrief.tip);
      parts.push(t("Help me get ready for the real conversation."));
      try { window.parent.postMessage({ readit: "coach", text: parts.join(" ") }, location.origin); } catch (_) {}
      return;
    }
    startNewChat("coach");
  });
  footer.appendChild(coachLink);
  card.appendChild(footer);

  // The card now says what comes next and has the button, so the note above the message box would only cover it.
  if (practiceCapClosed) { const note = document.getElementById("practice-cap-note"); if (note) note.style.display = "none"; }
  chatDiv.appendChild(card);
  // start at the score, not at the buttons
  chatDiv.scrollTop += card.getBoundingClientRect().top - chatDiv.getBoundingClientRect().top - 72;
}

// "Try again" on the practice debrief card (task #91). The Free plan has one
// talk a month with two tries, so this can legitimately fail with the same upgrade-required shape sendMessage
// already handles — reuses showComposerError (with its "Try Pro free"
// button) rather than a bare alert() for that specific case, since the
// composer is always visible during Practice mode, debrief card or not.
async function retryPracticeConversation(ctx, btn) {
  const originalLabel = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Starting…";
  }
  try {
    const result = await startPracticeConversation({
      partnerProfileId: ctx.partnerProfileId,
      scenario: ctx.scenario,
      intensity: ctx.intensity,
      roleSwap: ctx.roleSwap,
      memory: ctx.memory || null,
      retryOf: ctx.retryOf,
    });
    if (!result.ok) {
      showComposerError(result.error || "Couldn't start a new rehearsal.", { upgradeRequired: result.upgradeRequired });
      if (btn) {
        btn.disabled = false;
        btn.textContent = originalLabel;
      }
    }
    // On success, openConversation (inside startPracticeConversation) has
    // already replaced the whole chat pane — including this very card and
    // button — so there's nothing left here to re-enable.
  } catch (err) {
    console.error(err);
    showComposerError("Couldn't connect to the server.");
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalLabel;
    }
  }
}

function typeText(element, text, speed = 12, onDone) {
  let i = 0;
  element.innerText = "";
  function typing() {
    if (i < text.length) {
      element.innerText += text[i] === " " ? " " : text[i];
      i++;
      setTimeout(typing, speed);
    } else if (onDone) {
      onDone();
    }
  }
  typing();
}

// A reply with drafted messages: ordinary text stays as it is, every quoted draft becomes a card ("You could send") with one Copy button.
function renderWithDraftCards(el, text) {
  el.textContent = "";
  QUOTE_LINE_RE.lastIndex = 0;
  let last = 0;
  let m;
  const addText = (t) => {
    t = t.replace(/^\s*\n/, "").replace(/\n\s*$/, "");
    if (!t.trim()) return;
    const d = document.createElement("div");
    d.className = "msg-seg";
    d.textContent = t;
    el.appendChild(d);
  };
  while ((m = QUOTE_LINE_RE.exec(text))) {
    const content = m[1].trim();
    if (!(content.length >= 8 && content.includes(" "))) continue;
    addText(text.slice(last, m.index));
    el.appendChild(buildDraftCard(content));
    last = m.index + m[0].length;
  }
  addText(text.slice(last));
}

function buildDraftCard(draft) {
  const card = document.createElement("div");
  card.className = "draft-card";
  const top = document.createElement("div");
  top.className = "dc-top";
  const lab = document.createElement("span");
  lab.className = "dc-label";
  lab.textContent = "You could send";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dc-copy";
  btn.textContent = "Copy";
  btn.addEventListener("click", () => {
    if (!navigator.clipboard) { showComposerError("Couldn't copy automatically. Please select the text manually."); return; }
    navigator.clipboard.writeText(draft).then(() => {
      btn.textContent = "Copied";
      btn.classList.add("done");
      setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("done"); }, 1800);
    }).catch(() => showComposerError("Couldn't copy automatically. Please select the text manually."));
  });
  top.appendChild(lab);
  top.appendChild(btn);
  const p = document.createElement("p");
  p.textContent = draft;
  card.appendChild(top);
  card.appendChild(p);
  return card;
}

// "Your chat at a glance": a few numbers worked out in the browser from an uploaded chat (nothing extra is sent anywhere).
function appendChatStatsCard(st) {
  try {
    const chatDiv = document.getElementById("chat");
    if (!chatDiv || !st || !st.messages) return;
    const H = ChatParse.human;
    const pct = (a, b) => (a + b ? Math.round((a / (a + b)) * 100) : 50);
    const row = (label, a, b, fmt) => {
      const pa = pct(a, b);
      return '<div class="cs-row"><div class="cs-lab">' + label + '</div><div class="cs-bar"><i style="width:' + pa + '%"></i></div><div class="cs-vals"><span><b>' + fmt(a) + "</b> You</span><span>" + escapeHtml(st.otherName) + " <b>" + fmt(b) + "</b></span></div></div>";
    };
    const num = (n) => String(n);
    let html = '<div class="cs-h">Your chat at a glance</div>' + row("Messages", st.messages.you, st.messages.other, num);
    if (st.reply && st.reply.you != null && st.reply.other != null) {
      const ry = Math.max(st.reply.you, 1), ro = Math.max(st.reply.other, 1);
      html += '<div class="cs-row"><div class="cs-lab">Usually replies within</div><div class="cs-vals cs-plain"><span><b>' + H(st.reply.you) + "</b> You</span><span>" + escapeHtml(st.otherName) + " <b>" + H(st.reply.other) + "</b></span></div></div>";
    }
    if (st.starts && (st.starts.you || st.starts.other)) html += row("Starts the conversation", st.starts.you, st.starts.other, num);
    if (st.longest) html += '<div class="cs-note">Longest silence: ' + H(st.longest.gap) + "</div>";
    const row_ = document.createElement("div");
    row_.className = "message-row ai chat-stats-row";
    row_.innerHTML = '<div class="chat-stats">' + html + "</div>";
    chatDiv.appendChild(row_);
    chatDiv.scrollTop = chatDiv.scrollHeight;
  } catch (e) { /* the numbers are a bonus */ }
}

// ---- Read it, inside Coach --------------------------------------------------
// Uploading a chat happens inside the Coach chat itself: pick the file, it is sent to Coach, and Coach asks what the person wants from it.
function openReadIt() {
  // In a rehearsal the upload teaches the AI how the partner really writes, any time.
  if (currentMode === "practice" && window.CoachTools) { CoachTools.showSource(); return; }
  document.getElementById("chat-file-input")?.click();
}

// "Make Alex sound real": the same card before a rehearsal (in the partner list) and during it (behind +).
// `profile`/`voice`: what the AI already knows. `post(body)` saves it and resolves to { profile, voice } or { error }.
function realStyleCard({ name, profile, voice, fromChats, post, remove, onHide }) {
  const values = profile || voice ? { profile: profile || "", voice: voice || "" } : null;
  const done = (r) => (r.error ? r : { values: { profile: r.profile || "", voice: r.voice || "" }, saved: true });
  return {
    kick: `Make ${name} sound real`,
    intro: `Upload your chat with ${name}. The AI learns how they really write and react, so the rehearsal feels like the real talk.`,
    savedNote: fromChats
      ? `This is what the AI picked up about ${name} from your chats with Coach. Upload a real chat to make it more exact, or correct it here.`
      : `The AI plays ${name} like this. You can correct it any time.`,
    fields: [
      { key: "profile", label: "How they react", max: 800, rows: 3 },
      { key: "voice", label: "How they write", max: 300, rows: 2 },
    ],
    values,
    upload: async (files) => {
      const f = await CoachTools.filesForLearning(files);
      return f.error ? f : done(await post({ messages: f.messages, images: f.images }));
    },
    save: async (v) => done(await post({ profile: v.profile, voice: v.voice })),
    remove: async () => done(await remove()),
    onHide,
  };
}

async function onChatFilesSelected(e) {
  const input = e.target;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length || isSending) return;
  if (freeDailyLimitReached()) { await showDailyLimitUpgradeModal(); return; }
  let r;
  try {
    r = await ChatFile.read(files, (getUser() || {}).name);
  } catch (err) {
    showComposerError("I couldn't open that file.");
    return;
  }
  if (r.error) { showComposerError(r.error); return; }
  if (r.kind === "images") {
    // Screenshots of a conversation do not count as ordinary attachments: they go with the chat upload (up to 8 at once).
    const shots = await ChatFile.shrinkAll(r.files);
    if (!shots.length) { showComposerError("Those pictures couldn't be opened."); return; }
    pendingAttachments = shots.map((a) => ({ ...a, localId: "local_" + Math.random().toString(36).slice(2) }));
    await sendMessage({ message: "Here are screenshots of a conversation.", chatUpload: { source: "screenshots", count: shots.length } });
    return;
  }
  await sendMessage({
    message: r.summary,
    chatUpload: { source: r.source, count: r.count, names: r.names, you: r.you, from: r.from, to: r.to, text: r.text },
    chatStats: r.stats || null,
  });
}

// The right-hand panel: the rehearsal (a second chat) or the chat analysis, both next to the Coach chat.
const SIDE_PANE_INFO = { practice: ["Rehearsal", "Practice the hard talk"] };
function openSidePane(kind, convId, scenario) {
  if (IS_EMBED) return;
  if (kind === "practice") {
    // Practice lives on its own page: the rehearsal opens there.
    location.href = "practice.html" + (convId ? "?c=" + encodeURIComponent(convId) : scenario ? "?s=" + encodeURIComponent(scenario) : "");
    return;
  }
  const pane = document.getElementById("side-pane");
  const fr = document.getElementById("side-frame");
  if (!pane || !fr) return;
  let url = "";
  if (kind === "practice") url = convId ? "chat.html?embed=1&c=" + encodeURIComponent(convId) : "chat.html?embed=1&mode=practice" + (scenario ? "&s=" + encodeURIComponent(scenario) : "");
  fr.setAttribute("src", url);
  pane.dataset.kind = kind;
  const info = SIDE_PANE_INFO[kind] || ["", ""];
  document.getElementById("side-pane-kick").textContent = info[0];
  document.getElementById("side-pane-title").textContent = info[1];
  pane.hidden = false;
  document.body.classList.add("has-side");
}
async function closeSidePane() {
  const pane = document.getElementById("side-pane");
  if (!pane || pane.hidden) return;
  const kind = pane.dataset.kind;
  pane.hidden = true;
  document.body.classList.remove("has-side");
  // Start fresh next time so an old reading is not left behind.
  document.getElementById("side-frame")?.setAttribute("src", "about:blank");
  if (kind === "practice") await loadConversations();
}
async function onReadItMessage(e) {
  if (e.origin !== location.origin) return;
  const d = e.data || {};
  if (d.readit === "upgrade") { if (d.reason) showUpgradeSheet({ reason: String(d.reason).slice(0, 400) }); else startCheckout("pro"); return; }
  if (d.practice === "changed") { await loadConversations(); return; }
  if (d.readit !== "coach" || typeof d.text !== "string" || !d.text.trim()) return;
  closeSidePane();
  if (currentMode === "practice") await startNewChat("coach");
  const input = document.getElementById("input");
  if (!input) return;
  input.value = d.text.slice(0, 4000);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  sendMessage();
}

async function sendMessage(opts) {
  // opts.chatUpload: the person just uploaded a chat (see onChatFilesSelected), Coach asks what they want from it.
  const up = opts && opts.chatUpload ? opts : null;
  if (!up && window.CoachTools && CoachTools.active()) return CoachTools.send();
  if (isSending) return;
  // Once the rehearsal starts, fold the plan away so the conversation is not hidden behind it
  // (especially on phones). It stays one tap away under the partner banner.
  document.getElementById("practice-plan")?.removeAttribute("open");
  if (window.CoachTools) CoachTools.sent();

  const input = document.getElementById("input");
  const message = up ? up.message : input.value.trim();
  if (!message && pendingAttachments.length === 0) return;

  if (practiceCapClosed && currentConvCtx.mode === "practice" && currentConversationId) {
    await showPracticeUpgradeModal();
    return;
  }
  // Coach Chat (and anything else on the shared daily pool): out of messages
  // for today -> upgrade dialog instead of sending. Free Practice has its own
  // cap and isn't on this pool.
  // Someone who may be in danger is never stopped by the limit or shown an offer (the server lets these through too).
  const urgent = chatHasHelp() || !!(window.SafetyCheck && SafetyCheck.check(message));
  if (currentConvCtx.mode !== "practice" && freeDailyLimitReached() && !urgent) {
    await showDailyLimitUpgradeModal();
    return;
  }

  if (!currentConversationId) {
    // ChatGPT-style: typing a first message and hitting Enter/Send starts a
    // new conversation on its own, instead of requiring an explicit "+ New
    // chat" click first. Practice mode can't auto-start this way since it
    // needs a partner profile picked first — its composer is hidden until
    // a practice conversation already exists, so this only really applies
    // to Coach mode's empty-state landing.
    if (currentMode === "practice") return;
    isSending = true;
    await startNewChat("coach");
    isSending = false;
    if (!currentConversationId) {
      showComposerError("Couldn't start a new conversation. Please try again.");
      return;
    }
  }

  isSending = true;
  const draft = input.value;
  input.value = up ? draft : "";
  input.style.height = "auto";

  const attachmentsForDisplay = pendingAttachments.map((a) => ({
    name: a.name,
    mimeType: a.mimeType,
    kind: a.kind,
    size: a.size,
    dataUrl: a.dataUrl,
  }));
  const attachmentsForUpload = pendingAttachments.map((a) => ({ name: a.name, mimeType: a.mimeType, dataUrl: a.dataUrl }));
  clearPendingAttachments();

  const userBubble = appendMessage("user", message, false, currentConvCtx, attachmentsForDisplay);
  if (opts && opts.chatStats) appendChatStatsCard(opts.chatStats);
  const thinkingText = currentConvCtx.mode === "practice" ? `${currentConvCtx.partnerName || "Your partner"} is typing…` : "RelationshipAI is thinking…";
  const thinkingBubble = appendMessage("assistant", thinkingText, false, currentConvCtx);
  thinkingBubble.classList.add("is-thinking");
  thinkingBubble.setAttribute("aria-label", thinkingText);
  if (currentConvCtx.mode !== "practice") {
    const tm = thinkingBubble.querySelector(".msg-text");
    if (tm) tm.dataset.hint = window.__coachHasMemory ? "Thinking, with what I know about you" : "Thinking it through";
  }

  // If the send fails for any reason (plan limit, server error, dropped
  // connection), put the person back exactly where they started instead of
  // making them retype everything: remove the optimistic user bubble and
  // the "thinking" placeholder (neither was ever actually saved
  // server-side, so leaving them in the transcript would just look like a
  // ghost message that vanishes on the next reload), and restore the typed
  // text and any attachments to the composer.
  function rollBackFailedSend() {
    userBubble.closest(".message-row")?.remove();
    thinkingBubble.closest(".message-row")?.remove();
    input.value = up ? draft : message;
    resizeComposerInput();
    // Re-add localId (dropped by the attachmentsForDisplay mapping above,
    // since it's only meaningful to the composer, not the server or the
    // message log) so the restored chips' remove (✕) buttons in
    // renderAttachmentPreview can tell them apart again.
    pendingAttachments = attachmentsForDisplay.map((a) => ({ ...a, localId: "local_" + Math.random().toString(36).slice(2) }));
    renderAttachmentPreview();
  }

  // Captured up front, before the request resolves — a failed send (see
  // rollBackFailedSend) deliberately leaves editingMessageId untouched so a
  // retry still attempts the same edit, but we still need to know here
  // whether THIS attempt was an edit, since editingMessageId may already
  // have been cleared by the time the response comes back in the success path.
  const editMessageId = editingMessageId;

  try {
    const res = await authFetch(`/api/conversations/${encodeURIComponent(currentConversationId)}/messages`, {
      method: "POST",
      body: JSON.stringify({ message, attachments: attachmentsForUpload, editMessageId, quality: effectiveQuality(), stream: true, chatUpload: up ? up.chatUpload : undefined }),
    });
    let data;
    let streamed = false;
    const isStream = res.ok && /text\/event-stream/i.test(res.headers.get("content-type") || "") && res.body && res.body.getReader;
    if (isStream) {
      // Words appear as they are written instead of after the whole answer.
      data = {};
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let shown = "";
      const textEl = thinkingBubble.querySelector(".msg-text");
      const chatDiv = document.getElementById("chat");
      const handle = (evt) => {
        if (evt.delta) {
          shown += evt.delta;
          if (!streamed) {
            streamed = true;
            thinkingBubble.classList.remove("is-thinking");
            thinkingBubble.removeAttribute("aria-label");
          }
          if (textEl) textEl.innerText = softenDashes(shown.replace(/^\s+/, ""));
          const nearBottom = chatDiv.scrollHeight - chatDiv.scrollTop - chatDiv.clientHeight < 160;
          if (nearBottom) chatDiv.scrollTop = chatDiv.scrollHeight;
        } else if (evt.done) {
          data = evt;
        } else if (evt.error) {
          data = { error: evt.error };
        }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const line = chunk.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;
          try {
            handle(JSON.parse(line.slice(5).trim()));
          } catch (_) {}
        }
      }
    } else {
      data = await safeJson(res);
    }

    if (!res.ok || !data.reply) {
      rollBackFailedSend();
      if (urgent) showHelpAfterFailure(message);
      if (data.practiceClosed) {
        updatePracticeCap(data.practice || { used: 8, limit: 8, closed: true });
        await showPracticeUpgradeModal();
        return;
      }
      if (data.dailyLimitReached) {
        await showDailyLimitUpgradeModal();
        return;
      }
      showComposerError(data.error || "Something went wrong.", { upgradeRequired: !!data.upgradeRequired });
      return;
    }
    if (data.practice) updatePracticeCap(data.practice);
    if (data.strongModelUsage) {
      const cu = getUser();
      if (cu) {
        cu.strongModelUsage = data.strongModelUsage;
        if (data.coachStrongUsage) cu.coachStrongUsage = data.coachStrongUsage;
        setSession(getToken(), cu);
      }
    }
    applyQualityUI();

    if (editMessageId) {
      editingMessageId = null;
      const banner = document.getElementById("edit-mode-banner");
      if (banner) banner.style.display = "none";
    }
    if (data.userMessageId) {
      const userRow = userBubble.closest(".message-row");
      if (userRow) userRow.dataset.messageId = data.userMessageId;
    }

    thinkingBubble.closest(".message-row")?.remove();
    // Already shown word by word when streamed, so no second typing effect.
    appendMessage("assistant", data.reply, !streamed, currentConvCtx, undefined, data.messageId, null, data.suggestion, data.help, data.rehearse);
    if (data.help) {
      // show the reply from its first words, with the contacts under it
      const rows = document.querySelectorAll("#chat .message-row");
      const lastRow = rows[rows.length - 1];
      const box = document.getElementById("chat");
      if (lastRow && box) box.scrollTop += lastRow.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
    }
    refreshEditAffordance();

    if (data.usage) {
      const cachedUser = getUser();
      if (cachedUser) {
        cachedUser.usage = data.usage;
        setSession(getToken(), cachedUser);
        renderUsageBadge(cachedUser);
      }
    }

    if (currentConvCtx.mode === "coach" && !currentConvHasUserMessage) {
      currentConvHasUserMessage = true;
      updateExportButtonVisibility();
    }

    const idx = conversations.findIndex((c) => c.id === currentConversationId);
    if (idx > -1 && data.title) {
      conversations[idx].title = data.title;
      conversations[idx].updatedAt = new Date().toISOString();
      const [moved] = conversations.splice(idx, 1);
      conversations.unshift(moved);
    }
    renderHistory();
  } catch (err) {
    rollBackFailedSend();
    if (urgent) showHelpAfterFailure(message);
    showComposerError("Couldn't connect to the server.");
  } finally {
    isSending = false;
  }
}

// ---------------------------------------------------------------------------
// Plan badge — shows Free/Pro/Pro in the top bar, links to the account
// page. Renders immediately from the cached session so there's no flash of
// nothing, then quietly refreshes from the server in case the plan changed
// since login (e.g. just upgraded via Stripe Checkout).
// ---------------------------------------------------------------------------

function renderPlanBadge(plan) {
  const badge = document.getElementById("plan-badge");
  if (!badge || !plan) return;
  const label = { free: "Free", pro: "Pro", premium: "Pro" }[plan] || "Free";
  badge.textContent = label;
  badge.classList.toggle("plan-badge-paid", plan !== "free");
}

// Free-plan-only daily AI message counter ("5/8 today"), shown right next
// to the plan badge — see the .usage-badge comment in style.css for why:
// this used to be invisible until the person actually hit the wall (see
// isOverDailyLimit in server.js) and got a hard error with no warning.
// Pro/Pro have no daily cap, so the badge just stays hidden for them.
// Accepts the same shape /api/me and every message-send response return:
// { plan, usage: { date, count } | undefined, usageLimit }.
function renderUsageBadge(user) {
  const badge = document.getElementById("usage-badge");
  if (!badge) return;
  if (!user || user.plan !== "free") {
    badge.style.display = "none";
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const count = user.usage && user.usage.date === today ? user.usage.count : 0;
  const limit = user.usageLimit || 8;
  const remaining = Math.max(0, limit - count);
  badge.textContent = `${remaining} of ${limit} left today`;
  badge.title =
    remaining > 0
      ? `${remaining} AI message${remaining === 1 ? "" : "s"} left today (Free plan), resets tomorrow`
      : "Today's free messages are used up. They reset tomorrow, or upgrade to Pro for no daily cap";
  badge.classList.toggle("usage-badge-low", remaining <= 1);
  badge.style.display = "inline-flex";
  renderLimitNote(remaining);
}

// Free plan, 1 or 2 messages left today: one soft line above the message box (the full dialog only opens when the limit is reached).
function renderLimitNote(remaining) {
  let n = document.getElementById("limit-note");
  let dismissed = false;
  try { dismissed = sessionStorage.getItem("rai_limit_note_x") === new Date().toISOString().slice(0, 10) + ":" + remaining; } catch (e) {}
  if (!(remaining > 0 && remaining <= 2) || dismissed || chatHasHelp()) { if (n) n.remove(); return; }
  const text = '<span><b>' + remaining + (remaining === 1 ? " free message" : " free messages") + ' left today.</b> Pro removes the daily limit.</span>';
  if (!n) {
    n = document.createElement("div");
    n.id = "limit-note";
    n.className = "limit-note";
    const anchor = document.getElementById("input-area");
    if (!anchor || !anchor.parentNode) return;
    anchor.parentNode.insertBefore(n, anchor);
  }
  n.innerHTML = text + '<span style="display:flex;gap:6px;align-items:center"><button type="button" class="ln-go">Try Pro free</button><button type="button" class="ln-x" aria-label="Dismiss">&#10005;</button></span>';
  n.querySelector(".ln-go").addEventListener("click", () => startCheckout("pro"));
  n.querySelector(".ln-x").addEventListener("click", () => {
    try { sessionStorage.setItem("rai_limit_note_x", new Date().toISOString().slice(0, 10) + ":" + remaining); } catch (e) {}
    n.remove();
  });
}

// The AI could not answer a message that sounds serious: the contacts must not depend on it.
function showHelpAfterFailure(message) {
  const kind = window.SafetyCheck && SafetyCheck.check(message);
  const card = kind && window.HelpCard && HelpCard.build(kind);
  if (!card) return;
  const chatDiv = document.getElementById("chat");
  chatDiv.appendChild(card);
  chatDiv.scrollTop = chatDiv.scrollHeight;
}

async function refreshPlanBadge() {
  try {
    const res = await authFetch("/api/me");
    const data = await safeJson(res);
    if (!res.ok || !data.plan) return;
    renderPlanBadge(data.plan);
    renderUsageBadge(data);
    renderVerifyBanner(data);

    // Keep the cached session in sync so other pages (and a future reload
    // of this one) don't show a stale plan until the next login.
    const token = getToken();
    if (token) setSession(token, data);
    applyQualityUI();
  } catch (err) {
    // Non-critical — the badge just stays at whatever the cached plan said.
  }
}
