// Shared helpers used across every page: session storage, auth-aware fetch.

// ---------------------------------------------------------------------------
// Custom alert()/confirm() dialogs (task #94) — used in place of the native
// window.alert()/window.confirm() everywhere in the app. The native
// dialogs block the whole tab, can't be styled to match the rest of the
// UI, and are silently suppressed by some mobile/embedded browsers (so a
// real error can vanish with no sign anything went wrong). These build the
// same "one message, one or two buttons" interaction with the existing
// .modal-overlay/.modal-card markup (already used by chat.js's share
// modal) — created fresh on demand, so any page can call them without
// needing the modal HTML already present in its own markup.
// ---------------------------------------------------------------------------

function openDialogModal(bodyHtml, onMount) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay dialog-overlay";
  const card = document.createElement("div");
  card.className = "modal-card dialog-card";
  card.innerHTML = bodyHtml;
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  if (onMount) onMount(card);
  return overlay;
}

// Promise-based replacement for window.alert(message) — resolves once
// dismissed (the OK button, Escape/Enter, or clicking outside the card).
// Always `await` this (or otherwise wait on the returned promise) so
// whatever runs next stays in the right order — unlike window.alert(), this
// does NOT block the rest of the script.
function showAppAlert(message) {
  return new Promise((resolve) => {
    let settled = false;
    const overlay = openDialogModal(
      '<p class="dialog-message"></p><div class="modal-close-row"><button type="button" class="btn btn-gradient btn-sm" id="dialog-ok-btn">OK</button></div>',
      (card) => {
        card.querySelector(".dialog-message").textContent = message;
      }
    );

    function close() {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKeydown);
      overlay.remove();
      resolve();
    }
    function onKeydown(e) {
      if (e.key === "Escape" || e.key === "Enter") close();
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector("#dialog-ok-btn").addEventListener("click", close);
    document.addEventListener("keydown", onKeydown);
    overlay.querySelector("#dialog-ok-btn").focus();
  });
}

// Promise<boolean> replacement for window.confirm(message) — resolves true
// on confirm, false on cancel/Escape/outside-click. opts: { confirmLabel,
// cancelLabel, danger } — danger swaps the confirm button to the same
// destructive/red .btn-danger styling the app already uses for "Delete my
// account", for a "Delete…" prompt. `await` the result the same way you
// would the return value of window.confirm().
function showAppConfirm(message, opts) {
  // A Pro offer is always the one full offer (price, what happens when), with this message as the reason. It takes care of the rest itself.
  if (opts && opts.confirmLabel === "Try Pro free") return showUpgradeSheet({ reason: message }).then(() => false);
  return new Promise((resolve) => {
    let settled = false;
    const confirmLabel = (opts && opts.confirmLabel) || "OK";
    const cancelLabel = (opts && opts.cancelLabel) || "Cancel";
    const confirmClass = opts && opts.danger ? "btn btn-danger btn-sm" : "btn btn-gradient btn-sm";
    const overlay = openDialogModal(
      `<p class="dialog-message"></p>
       <div class="modal-close-row">
         <button type="button" class="btn btn-ghost btn-sm" id="dialog-cancel-btn"></button>
         <button type="button" class="${confirmClass}" id="dialog-confirm-btn"></button>
       </div>`,
      (card) => {
        card.querySelector(".dialog-message").textContent = message;
        card.querySelector("#dialog-cancel-btn").textContent = cancelLabel;
        card.querySelector("#dialog-confirm-btn").textContent = confirmLabel;
      }
    );

    function close(result) {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKeydown);
      overlay.remove();
      resolve(result);
    }
    function onKeydown(e) {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(false);
    });
    overlay.querySelector("#dialog-cancel-btn").addEventListener("click", () => close(false));
    overlay.querySelector("#dialog-confirm-btn").addEventListener("click", () => close(true));
    document.addEventListener("keydown", onKeydown);
    overlay.querySelector("#dialog-confirm-btn").focus();
  });
}

// Promise<string|null> replacement for window.prompt(message, defaultValue) —
// resolves the trimmed input text on confirm/Enter, or null on
// cancel/Escape/outside-click. Used by the sidebar history kebab menu's
// "Rename" item (task #97). opts: { confirmLabel, placeholder, maxLength }.
function showAppPrompt(message, defaultValue, opts) {
  return new Promise((resolve) => {
    let settled = false;
    const confirmLabel = (opts && opts.confirmLabel) || "Save";
    const maxLength = (opts && opts.maxLength) || 120;
    const overlay = openDialogModal(
      `<p class="dialog-message"></p>
       <input type="text" class="dialog-input" id="dialog-prompt-input" autocomplete="off" />
       <div class="modal-close-row">
         <button type="button" class="btn btn-ghost btn-sm" id="dialog-cancel-btn">Cancel</button>
         <button type="button" class="btn btn-gradient btn-sm" id="dialog-confirm-btn"></button>
       </div>`,
      (card) => {
        card.querySelector(".dialog-message").textContent = message;
        const input = card.querySelector("#dialog-prompt-input");
        input.value = defaultValue || "";
        input.maxLength = maxLength;
        if (opts && opts.placeholder) input.placeholder = opts.placeholder;
        card.querySelector("#dialog-confirm-btn").textContent = confirmLabel;
      }
    );
    const input = overlay.querySelector("#dialog-prompt-input");

    function close(result) {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKeydown);
      overlay.remove();
      resolve(result);
    }
    function submit() {
      const value = input.value.trim();
      close(value ? value : null);
    }
    function onKeydown(e) {
      if (e.key === "Escape") close(null);
      if (e.key === "Enter") submit();
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(null);
    });
    overlay.querySelector("#dialog-cancel-btn").addEventListener("click", () => close(null));
    overlay.querySelector("#dialog-confirm-btn").addEventListener("click", submit);
    document.addEventListener("keydown", onKeydown);
    input.focus();
    input.select();
  });
}

function getToken() {
  try {
    return localStorage.getItem("relateiq_token");
  } catch (e) {
    return null;
  }
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("relateiq_user"));
  } catch (e) {
    return null;
  }
}

function setSession(token, user) {
  try {
    localStorage.setItem("relateiq_token", token);
    localStorage.setItem("relateiq_user", JSON.stringify(user));
  } catch (e) {
    /* ignore storage errors */
  }
}

function clearSession() {
  try {
    localStorage.removeItem("relateiq_token");
    localStorage.removeItem("relateiq_user");
  } catch (e) {
    /* ignore storage errors */
  }
}

function logout() {
  clearSession();
  window.location.href = "login.html";
}

// Remembers which paid plan someone clicked before they were signed in, so
// that after they register/log in we can send them straight into checkout
// instead of dropping them on the dashboard with no idea what they wanted.
function setPendingPlan(plan, billing) {
  try {
    // "pro:yearly" — startCheckout understands this form, so the choice
    // survives the trip through the register/login page.
    localStorage.setItem("relateiq_pending_plan", billing ? `${plan}:${billing}` : plan);
  } catch (e) {
    /* ignore storage errors */
  }
}

function consumePendingPlan() {
  try {
    const plan = localStorage.getItem("relateiq_pending_plan");
    if (plan) localStorage.removeItem("relateiq_pending_plan");
    return plan;
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Funnel events (names only, never text) and what a person arrives with from
// the website: which quiz result they got and which page sent them.
// ---------------------------------------------------------------------------
function getAnonId() {
  try {
    let id = localStorage.getItem("relateiq_anon");
    if (!id) {
      id = "a" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      localStorage.setItem("relateiq_anon", id);
    }
    return id;
  } catch (e) {
    return null;
  }
}

function trackEvent(name, where) {
  try {
    const headers = { "Content-Type": "application/json" };
    const t = getToken();
    if (t) headers.Authorization = "Bearer " + t;
    fetch("/api/events", { method: "POST", headers, keepalive: true, body: JSON.stringify({ name, where: where || null, anonId: getAnonId() }) }).catch(() => {});
  } catch (e) {
    /* analytics must never break a page */
  }
}

(function captureOnboardingContextFromUrl() {
  try {
    const q = new URLSearchParams(window.location.search);
    const quiz = q.get("quiz");
    const r = q.get("qr");
    const src = q.get("src");
    if (quiz && r !== null && /^[a-z-]{1,40}$/.test(quiz) && /^[0-9]{1,2}$/.test(r)) {
      localStorage.setItem("relateiq_quiz", JSON.stringify({ quiz, r: Number(r) }));
    }
    if (src && /^[a-z0-9_-]{1,30}$/i.test(src)) localStorage.setItem("relateiq_src", src);
  } catch (e) {
    /* ignore storage errors */
  }
})();

// After any kind of login, hand the server the quiz result / source once.
async function sendOnboardingContext() {
  try {
    if (!getToken()) return;
    const quizRaw = localStorage.getItem("relateiq_quiz");
    const src = localStorage.getItem("relateiq_src");
    if (!quizRaw && !src) return;
    const body = {};
    if (quizRaw) Object.assign(body, JSON.parse(quizRaw));
    if (src) body.src = src;
    const res = await authFetch("/api/me/onboarding-context", { method: "POST", body: JSON.stringify(body) });
    if (res.ok) {
      localStorage.removeItem("relateiq_quiz");
      localStorage.removeItem("relateiq_src");
    }
  } catch (e) {
    /* try again on the next page */
  }
}
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(sendOnboardingContext, 400);
});

// Referral links point at register.html?ref=CODE, but someone might land on
// the homepage first and click through to register.html without the query
// string — so every page captures ?ref= into storage on load, and register
// picks it up from there regardless of which page it came in on.
(function captureReferralFromUrl() {
  try {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code) localStorage.setItem("relateiq_referral_code", code.trim());
  } catch (e) {
    /* ignore storage errors */
  }
})();

// The website's pricing buttons link to register.html?plan=pro&billing=yearly.
// Store that choice so register/login can go straight to checkout afterwards.
(function capturePlanFromUrl() {
  try {
    const q = new URLSearchParams(window.location.search);
    const plan = q.get("plan");
    if (plan === "pro" || plan === "premium") {
      const billing = q.get("billing");
      setPendingPlan(plan, billing === "monthly" || billing === "yearly" ? billing : "");
    }
  } catch (e) {
    /* ignore storage errors */
  }
})();

function consumePendingReferral() {
  try {
    const code = localStorage.getItem("relateiq_referral_code");
    if (code) localStorage.removeItem("relateiq_referral_code");
    return code;
  } catch (e) {
    return null;
  }
}

// Starts a Stripe Checkout flow for the given plan ("pro" | "premium") and
// redirects the browser to it. Returns once the redirect has been kicked
// off (or the request has failed and an alert shown) so callers can restore
// a button's label in a .finally().
// Every "Try Pro" button ends here. First our own page with the price and what happens when, then Stripe.
// Someone who already picked monthly or yearly on the website ("pro:yearly") has seen the price and goes straight on.
async function startCheckout(plan, billing) {
  const user = getUser();
  const chosen = billing || (typeof plan === "string" && plan.includes(":"));
  if (chosen || (user && user.plan && user.plan !== "free")) return goToCheckout(plan, billing);
  return showUpgradeSheet();
}

const PRO_PRICE = { month: 9.99, year: 69.99, trialDays: 7 }; // keep in step with the prices in Stripe

function showUpgradeSheet(opts) {
  const reason = (opts && opts.reason) || "";
  // Inside a frame (Practice, the split view) the page around it shows the offer: Stripe can't be framed.
  if (window.parent !== window) {
    try { window.parent.postMessage({ readit: "upgrade", reason }, location.origin); } catch (e) { /* ignore */ }
    return Promise.resolve();
  }
  if (document.querySelector(".up-sheet")) return Promise.resolve();
  trackEvent("paywall_view", reason ? "limit" : "button");
  const user = getUser() || {};
  const trial = user.trialEligible !== false;
  const lang = document.documentElement.lang || "en";
  const eur = (n) => new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" }).format(n);
  const day = (n) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).format(new Date(Date.now() + n * 86400000));
  const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const perks = [
    "Rehearse as often as you need, with feedback after every try",
    "Hard mode, for the talk that won't be easy",
    "Coach without a daily limit, and our strongest AI when you want it",
    "Unlimited live talks with your partner",
  ];
  if (!document.getElementById("up-style")) {
    const st = document.createElement("style");
    st.id = "up-style";
    st.textContent = `
      .modal-overlay.up-overlay { background: rgba(24, 14, 9, .62); }
      .modal-card.up-sheet { max-width: 460px; padding: 26px 26px 20px; text-align: left; background: var(--ui-card, #fff); color: var(--ui-ink, #3b2218); font-family: "DM Sans", system-ui, sans-serif; border-radius: 26px; }
      .up-sheet .up-reason { margin: 0 36px 14px 0; font-size: 14px; line-height: 1.5; color: var(--ui-ink2, #5e4336); }
      .up-sheet h2 { margin: 0 36px 14px 0; font: 500 27px/1.15 "Fraunces", Georgia, serif; letter-spacing: -.02em; color: inherit; }
      .up-sheet .up-x { position: absolute; top: 14px; right: 14px; width: 40px; height: 40px; border: 0; border-radius: 50%; background: none; color: var(--ui-muted, #85695b); font-size: 15px; cursor: pointer; }
      .up-sheet .up-perks { list-style: none; margin: 0 0 18px; padding: 0; display: grid; gap: 9px; }
      .up-sheet .up-perks li { display: flex; gap: 10px; font-size: 15px; line-height: 1.4; }
      .up-sheet .up-perks svg { flex: none; width: 18px; height: 18px; margin-top: 2px; fill: none; stroke: var(--ui-pink-d, #e5718a); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
      .up-sheet .up-bill { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; }
      .up-sheet .up-bill button { min-height: 64px; padding: 10px 14px; border-radius: 16px; border: 1.5px solid var(--ui-line2, rgba(59,34,24,.18)); background: none; color: inherit; text-align: left; cursor: pointer; font: 500 13px/1.35 "DM Sans", sans-serif; }
      .up-sheet .up-bill button[aria-pressed="true"] { border-color: var(--ui-pink-d, #e5718a); background: var(--ui-me-bg, #fcebf0); }
      .up-sheet .up-bill b { display: block; font-size: 17px; font-weight: 700; }
      .up-sheet .up-bill small { font-size: 12px; color: var(--ui-ink2, #5e4336); }
      .up-sheet .up-time { margin: 0 0 18px; padding: 0; list-style: none; }
      .up-sheet .up-time li { position: relative; padding: 0 0 12px 22px; font-size: 14px; line-height: 1.45; }
      .up-sheet .up-time li::before { content: ""; position: absolute; left: 3px; top: 6px; width: 9px; height: 9px; border-radius: 50%; background: var(--ui-pink-d, #e5718a); }
      .up-sheet .up-time li:not(:last-child)::after { content: ""; position: absolute; left: 7px; top: 17px; bottom: -4px; width: 1.5px; background: var(--ui-line2, rgba(59,34,24,.18)); }
      .up-sheet .up-time li:last-child { padding-bottom: 0; }
      .up-sheet .up-time b { display: block; }
      .up-sheet .up-go { width: 100%; min-height: 52px; border: 0; border-radius: 99px; background: var(--ui-ink, #3b2218); color: var(--ui-on-ink, #fff); font: 700 16px "DM Sans", sans-serif; cursor: pointer; }
      .up-sheet .up-go:disabled { opacity: .6; }
      .up-sheet .up-fine { margin: 12px 0 0; text-align: center; font-size: 12.5px; line-height: 1.5; color: var(--ui-ink2, #5e4336); }
      .up-sheet .up-no { display: block; margin: 6px auto 0; min-height: 44px; padding: 0 16px; border: 0; background: none; color: var(--ui-ink2, #5e4336); font: 600 14px "DM Sans", sans-serif; cursor: pointer; }
      @media (max-width: 520px) { .modal-overlay.up-overlay { align-items: flex-end; padding: 0; } .modal-card.up-sheet { border-radius: 26px 26px 0 0; max-height: 94vh; padding: 22px 20px calc(12px + env(safe-area-inset-bottom)); } .up-sheet .up-go { position: sticky; bottom: 0; } }`;
    document.head.appendChild(st);
  }
  return new Promise((resolve) => {
    let billing = "monthly";
    const before = document.activeElement;
    const overlay = openDialogModal(
      `<button type="button" class="up-x" aria-label="Close">&#10005;</button>
       <h2 id="up-title">Go into the talk prepared</h2>
       <p class="up-reason"></p>
       <ul class="up-perks">${perks.map((p) => `<li>${tick}<span>${escapeHtml(p)}</span></li>`).join("")}</ul>
       <div class="up-bill">
         <button type="button" data-b="monthly"><span>Monthly</span><b data-no-i18n>${eur(PRO_PRICE.month)}</b></button>
         <button type="button" data-b="yearly"><span>Yearly</span><b data-no-i18n>${eur(PRO_PRICE.year)}</b><small>Save 42%</small></button>
       </div>
       ${trial ? `<ul class="up-time">
         <li><b>Today</b><span>You pay nothing. Everything is open.</span></li>
         <li><b data-no-i18n>${day(PRO_PRICE.trialDays - 2)}</b><span>We remind you by email.</span></li>
         <li><b data-no-i18n>${day(PRO_PRICE.trialDays)}</b><span>The first payment. Cancel before and you pay nothing.</span></li>
       </ul>` : ""}
       <button type="button" class="up-go">${trial ? "Start my free week" : "Continue to payment"}</button>
       <p class="up-fine">${trial ? "Next is Stripe's secure page. It asks for a card, nothing is charged today." : "Next is Stripe's secure page."}</p><p class="up-fine" style="margin-top:0">Cancel anytime in Me, Plan &amp; settings.</p>
       <button type="button" class="up-no">Not now</button>`,
      (card) => {
        card.classList.add("up-sheet");
        card.style.position = "relative";
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");
        card.setAttribute("aria-labelledby", "up-title");
        const why = card.querySelector(".up-reason");
        why.textContent = reason;
        if (!reason) why.remove();
      }
    );
    overlay.classList.add("up-overlay");
    const mark = () => overlay.querySelectorAll("[data-b]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.b === billing)));
    mark();
    const close = () => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      if (before && before.focus) before.focus();
      resolve();
    };
    function onKey(e) {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      const f = [...overlay.querySelectorAll("button:not(:disabled)")];
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    overlay.querySelectorAll("[data-b]").forEach((b) => b.addEventListener("click", () => { billing = b.dataset.b; mark(); }));
    overlay.querySelector(".up-x").addEventListener("click", close);
    overlay.querySelector(".up-no").addEventListener("click", close);
    const go = overlay.querySelector(".up-go");
    go.addEventListener("click", async () => {
      go.disabled = true;
      trackEvent("upgrade_sheet_go", billing);
      await goToCheckout("pro", billing);
      go.disabled = false; // still here: checkout could not open and the person saw why
    });
    go.focus({ preventScroll: true });
  });
}

async function goToCheckout(plan, billing) {
  try {
    if (typeof plan === "string" && plan.includes(":")) [plan, billing] = plan.split(":");
    const res = await authFetch("/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ plan, billing: billing === "yearly" ? "yearly" : "monthly" }),
    });
    const data = await safeJson(res);
    if (!res.ok && data.usePortal) {
      // Already subscribed: manage it in the billing portal instead of starting a second subscription.
      await openBillingPortal();
      return;
    }
    if (!res.ok || !data.url) {
      await showAppAlert(data.error || "Couldn't start checkout. Please try again.");
      return;
    }
    window.location.href = data.url;
  } catch (err) {
    console.error(err);
  }
}

// Opens Stripe's hosted billing portal so a subscriber can update payment
// details, switch plans, or cancel.
async function openBillingPortal() {
  try {
    const res = await authFetch("/api/billing/portal", { method: "POST" });
    const data = await safeJson(res);
    if (!res.ok || !data.url) {
      await showAppAlert(data.error || "Couldn't open billing. Please try again.");
      return;
    }
    window.location.href = data.url;
  } catch (err) {
    console.error(err);
  }
}

function requireAuth() {
  if (!getToken()) {
    window.location.href = "login.html";
  }
}

// Wires up the mobile hamburger menu (a #nav-toggle button that shows/hides
// a #nav-menu of nav links) on any page that has one. Lives here — rather
// than in a page-specific script — since the .site-nav header, and the CSS
// that hides .nav-links and shows .nav-toggle under 900px, is shared by
// nearly every page: the toggle needs to work everywhere that header
// appears, not just on the landing page.
document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("nav-toggle");
  const menu = document.getElementById("nav-menu");
  if (toggle && menu) {
    toggle.addEventListener("click", () => menu.classList.toggle("open"));
  }

  // "More" dropdown in the app nav: the three core tools stay visible, the
  // rest live in here. Closes on outside click / Escape.
  const more = document.getElementById("nav-more");
  if (more) {
    const btn = more.querySelector(".nav-more-btn");
    const setOpen = (open) => {
      more.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(!more.classList.contains("open"));
    });
    document.addEventListener("click", (e) => {
      if (!more.contains(e.target) && !(toggle && toggle.contains(e.target))) setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    // On mobile the whole menu is already collapsed behind the hamburger, so
    // start with the "More" group open if the current page lives inside it.
    if (more.classList.contains("has-current") && window.innerWidth <= 1060) setOpen(true);
  }
});

async function authFetch(url, options = {}) {
  const token = getToken();
  const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
  if (token) headers["Authorization"] = "Bearer " + token;

  const res = await fetch(url, Object.assign({}, options, { headers }));

  if (res.status === 401) {
    clearSession();
    window.location.href = "login.html";
    throw new Error("unauthorized");
  }
  return res;
}

// Reads a fetch Response body as JSON without throwing when the body is
// empty, not valid JSON, or the server returned an HTML/plain-text error
// page (e.g. from a proxy, or a crash before the app's own error handling
// could run). Always resolves to a plain object with at least an "error"
// key when something went wrong, so callers can safely do `data.error`.
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

// Registers the service worker on every page (needed before any push
// subscription can happen) — this alone never prompts for permission or
// subscribes to anything, so it's safe to run unconditionally on load.
// Browsers without support (or this running over plain HTTP in local dev)
// just silently skip it.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* not fatal — push notifications just won't be available */
  });
}

// Converts a VAPID public key (base64url, as the server hands it out) into
// the Uint8Array the PushManager.subscribe() applicationServerKey expects.
// Standard Web Push boilerplate.
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function safeJson(res) {
  let text = "";
  try {
    text = await res.text();
  } catch (e) {
    return { error: `Could not read the server's response (status ${res.status}).` };
  }

  if (!text) {
    return { error: `The server sent an empty response (status ${res.status}). Please try again.` };
  }

  try {
    return JSON.parse(text);
  } catch (e) {
    console.error("Non-JSON response from server:", text);
    return { error: `Unexpected response from the server (status ${res.status}). Check the server terminal for errors.` };
  }
}

// Makes a <textarea> grow taller as its content grows, instead of scrolling
// inside a fixed box — used on every free-text field across the app (the
// chat composer, a share note, a partner's traits, pasted messages, the
// daily check-in). Caps out at maxHeight and
// switches to a normal internal scrollbar past that point, so one very long
// paste can't push the rest of the page out of reach. Pairs with
// `resize: none` in CSS on these fields — a manual drag-resize handle would
// otherwise fight with the height this sets on every keystroke. Call once
// right after the element exists (on static markup, at setup time; on a
// textarea inserted via innerHTML, right after that insertion) — it does an
// immediate resize too, so pre-filled content (an example, a saved draft, an
// existing partner's traits when editing) starts at the right height rather
// than snapping on the first keystroke.
// Returns the resize function so a caller that sets `.value` in code (which
// never fires a real "input" event on its own — e.g. pre-filling a partner's
// traits when opening the edit form) can call it again to match.
function autoGrowTextarea(el, maxHeight = 240) {
  if (!el) return () => {};
  el.dataset.autogrow = "1"; // the global grower below leaves this one alone
  function resize() {
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, maxHeight);
    el.style.height = next + "px";
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }
  el.addEventListener("input", resize);
  resize();
  return resize;
}


// "Please verify your email" notice — shown only when the server says
// verification is actually enforced for this account (publicUser's
// emailVerificationRequired), so it never nags when email isn't configured
// or the account is already verified. In the chat page it sits just above
// the composer (the app shell there is a fixed-height layout, so a bar at
// the very top would push things off-screen); elsewhere it's a normal block
// at the top of the page.
function renderVerifyBanner(user) {
  const existing = document.getElementById("verify-banner");
  if (!user || !user.emailVerificationRequired) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;
  const banner = document.createElement("div");
  banner.id = "verify-banner";
  banner.className = "verify-banner";
  banner.innerHTML =
    '<span>Please verify your email to unlock AI replies. We sent a link to <strong></strong>.</span>' +
    '<button type="button" class="btn btn-ghost btn-sm" id="verify-resend-btn">Resend email</button>';
  banner.querySelector("strong").textContent = user.email || "your inbox";
  const inputArea = document.getElementById("input-area");
  if (inputArea && inputArea.parentNode) inputArea.parentNode.insertBefore(banner, inputArea);
  else document.body.insertBefore(banner, document.body.firstChild);

  const btn = banner.querySelector("#verify-resend-btn");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = "Sending…";
    try {
      const res = await authFetch("/api/auth/resend-verification", { method: "POST" });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Couldn't send the email.");
      btn.textContent = "Sent. Check your inbox";
      setTimeout(() => { btn.disabled = false; btn.textContent = original; }, 60000);
    } catch (e) {
      btn.textContent = original;
      btn.disabled = false;
      if (typeof showAppAlert === "function") showAppAlert(e.message);
    }
  });
}

// Pro teaser card shared by the Pro-only pages (monthly review, hard
// talk, therapist pack): says what the page does and offers the upgrade.
function renderPremiumLock(el, opts) {
  const items = (opts.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join("");
  el.innerHTML = `
    <section class="dashboard-card pb-premium-lock">
      <span class="pb-lock">Pro</span>
      <h2>${escapeHtml(opts.title)}</h2>
      <p class="text-muted">${escapeHtml(opts.text)}</p>
      ${items ? `<ul class="pb-lock-list">${items}</ul>` : ""}
      <button type="button" class="btn btn-gradient" id="lock-upgrade-btn">Try Pro free</button>
    </section>`;
  el.querySelector("#lock-upgrade-btn").addEventListener("click", () => startCheckout("premium"));
}


// Switch an active subscription to the other plan (Pro <-> Pro). Stripe
// prorates: the difference for the rest of the period is charged or credited.
async function changePlanInPlace(plan) {
  const name = plan === "premium" ? "Pro" : "Pro";
  const ok = await showAppConfirm(
    `Switch your plan to ${name}? Stripe will charge or credit only the difference for the rest of your current billing period, using the card you already have on file.`,
    { confirmLabel: `Switch to ${name}`, cancelLabel: "Not now" }
  );
  if (!ok) return;
  try {
    const res = await authFetch("/api/billing/change-plan", { method: "POST", body: JSON.stringify({ plan }) });
    const data = await safeJson(res);
    if (!res.ok) {
      await showAppAlert(data.error || "Couldn't change your plan.");
      return;
    }
    window.location.href = "account.html?upgraded=1";
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't connect to the server.");
  }
}

// Insights / Review / Pack tabs: on narrow screens they sit in one scrollable
// row (see .pb-tabs in style.css); bring the current tab into view.
document.addEventListener("DOMContentLoaded", () => {
  const nav = document.querySelector(".pb-tabs");
  const cur = nav && nav.querySelector("a.is-current");
  if (nav && cur && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = Math.max(0, cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2);
  }
});


// Every multi-line text box grows with what is typed, so the whole message or text
// is always visible (up to 60% of the screen, then it scrolls). Boxes that already use
// autoGrowTextarea() above, or carry data-no-grow, are left alone.
(function () {
  function fit(el) {
    if (!el || el.dataset.autogrow || el.dataset.noGrow !== undefined) return;
    if (!el.offsetParent) return; // hidden boxes report 0; they are fitted again on focus
    var max = el.dataset.growUnlimited !== undefined ? 100000 : Math.round(window.innerHeight * 0.6);
    el.style.height = "auto";
    var extra = el.offsetHeight - el.clientHeight;
    var want = el.scrollHeight + extra;
    el.style.height = Math.min(want, max) + "px";
    el.style.overflowY = want > max ? "auto" : "hidden";
  }
  function all() { document.querySelectorAll("textarea").forEach(fit); }
  document.addEventListener("input", function (e) { if (e.target && e.target.tagName === "TEXTAREA") fit(e.target); });
  document.addEventListener("focusin", function (e) { if (e.target && e.target.tagName === "TEXTAREA") fit(e.target); });
  window.addEventListener("resize", all);
  var d = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  if (d && d.set) {
    Object.defineProperty(HTMLTextAreaElement.prototype, "value", {
      configurable: true,
      get: d.get,
      set: function (v) { d.set.call(this, v); var t = this; requestAnimationFrame(function () { fit(t); }); }
    });
  }
  function start() {
    all();
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          m.addedNodes.forEach(function (n) {
            if (n.nodeType !== 1) return;
            if (n.tagName === "TEXTAREA") fit(n);
            else if (n.querySelectorAll) n.querySelectorAll("textarea").forEach(fit);
          });
          if (m.type === "attributes" && m.target.tagName === "TEXTAREA") fit(m.target);
          else if (m.type === "attributes" && m.target.querySelectorAll) m.target.querySelectorAll("textarea").forEach(fit);
        });
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();


// After signing in or registering, go back to where the person was headed
// (for example a partner's invitation link) instead of the default page.
// Only plain app pages are accepted, never another site.
function rememberNext(url) {
  try { localStorage.setItem("relateiq_next", String(url)); } catch (e) {}
}
function afterLoginUrl(fallback) {
  try {
    const n = localStorage.getItem("relateiq_next");
    if (n) {
      localStorage.removeItem("relateiq_next");
      if (/^[a-z\-]+\.html(\?[A-Za-z0-9=&_\-]*)?$/.test(n)) return n;
    }
  } catch (e) {}
  return fallback;
}
