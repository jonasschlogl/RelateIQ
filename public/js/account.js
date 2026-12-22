// GDPR-style data export — fetches the full JSON export from the server and
// triggers a normal browser download, without ever routing the (potentially
// large, and personal) payload through anything other than the user's own
// browser. authFetch is used directly rather than a plain <a href> so the
// auth token can be sent as a header instead of exposed in a URL.
async function downloadMyData() {
  const btn = document.getElementById("export-data-btn");
  const originalLabel = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Preparing…";
  }
  try {
    const res = await authFetch("/api/me/export");
    if (!res.ok) {
      const data = await safeJson(res);
      await showAppAlert(data.error || "Couldn't prepare your data export right now.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "relateiq-data-export.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    await showAppAlert("Couldn't connect to the server.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalLabel;
    }
  }
}

// Wires up the "Delete account" danger-zone card: a plain button reveals a
// password-confirm row (rather than a native confirm() dialog, since this
// needs an actual password input, not just a yes/no), Cancel hides it again
// with the field cleared, and the real confirm button calls DELETE
// /api/account. On success there's no account left to be authenticated
// as, so this clears the session and sends the person to the homepage
// rather than back to a dashboard that would just 401.
function setupDeleteAccount() {
  const openBtn = document.getElementById("delete-account-open-btn");
  const cancelBtn = document.getElementById("delete-account-cancel-btn");
  const confirmBtn = document.getElementById("delete-account-confirm-btn");
  const confirmBox = document.getElementById("delete-account-confirm");
  const passwordInput = document.getElementById("delete-account-password");
  const errorBox = document.getElementById("delete-account-error");
  if (!openBtn || !confirmBox) return;

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.style.display = msg ? "block" : "none";
  }

  function closeConfirm() {
    confirmBox.style.display = "none";
    if (passwordInput) passwordInput.value = "";
    showError("");
  }

  openBtn.addEventListener("click", () => {
    confirmBox.style.display = "flex";
    passwordInput?.focus();
  });

  cancelBtn?.addEventListener("click", closeConfirm);

  confirmBtn?.addEventListener("click", async () => {
    const password = passwordInput ? passwordInput.value : "";
    showError("");
    if (!password) {
      showError("Enter your password (or your email address) to confirm.");
      return;
    }

    const originalLabel = confirmBtn.textContent;
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Deleting…";

    try {
      const res = await authFetch("/api/account", {
        method: "DELETE",
        // People who log in with email codes have no password: they confirm with their email address instead.
        body: JSON.stringify(password.includes("@") ? { password, confirmEmail: password } : { password }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        showError(data.error || "Couldn't delete your account. Please try again.");
        confirmBtn.disabled = false;
        confirmBtn.textContent = originalLabel;
        return;
      }
      clearSession();
      window.location.href = "login.html";
    } catch (err) {
      console.error(err);
      showError("Couldn't connect to the server.");
      confirmBtn.disabled = false;
      confirmBtn.textContent = originalLabel;
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  requireAuth();

  document.getElementById("logout-btn")?.addEventListener("click", logout);
  document.getElementById("export-data-btn")?.addEventListener("click", downloadMyData);
  setupDeleteAccount();

  if (new URLSearchParams(window.location.search).get("upgraded") === "1") {
    showUpgradeBanner();
    window.history.replaceState({}, "", "account.html");
  }

  try {
    const meRes = await authFetch("/api/me");
    const me = await safeJson(meRes);

    document.getElementById("profile-name").textContent = me.name || me.email;
    document.getElementById("profile-email").textContent = me.email;
    const ini = document.getElementById("profile-initial"); if (ini) ini.textContent = String(me.name || me.email || "?").trim().charAt(0).toUpperCase();
    document.getElementById("profile-plan").textContent = planLabel(me.plan);
    const since = document.getElementById("profile-since"); if (since) since.textContent = formatDate(me.createdAt);
    if (me.plan === "free") {
      const usageBox = document.getElementById("usage-box");
      usageBox.style.display = "flex";
      document.getElementById("usage-count").textContent = `${me.usage?.count || 0} / ${me.usageLimit}`;
    }

    if (me.plan !== "free" && me.monthlyUsage && me.monthlyUsage.limit) {
      const usageBox = document.getElementById("usage-box");
      usageBox.style.display = "flex";
      document.getElementById("usage-label").textContent = "AI messages this month (fair-use limit)";
      document.getElementById("usage-count").textContent = `${me.monthlyUsage.used} / ${me.monthlyUsage.limit}`;
    }
    if (me.plan !== "free" && me.strongModelUsage && me.strongModelUsage.limit) {
      const box = document.getElementById("strong-usage-box");
      box.style.display = "flex";
      box.title = "Once these are used up, replies switch to our fast model until the 1st. Nothing is blocked.";
      const s = me.strongModelUsage;
      if (me.plan === "pro" && me.coachStrongUsage) {
        document.getElementById("strong-usage-label").textContent = "Advanced messages this month (Practice · Coach)";
        document.getElementById("strong-usage-count").textContent = `${s.used}/${s.limit} · ${me.coachStrongUsage.used}/${me.coachStrongUsage.limit}`;
      } else {
        document.getElementById("strong-usage-label").textContent = "Advanced-model messages this month";
        document.getElementById("strong-usage-count").textContent = `${s.used} / ${s.limit}`;
      }
    }
    renderVerifyBanner(me);

    renderBillingActions(me);

    if (me.isAdmin) {
      const adminLink = document.getElementById("nav-admin");
      if (adminLink) adminLink.style.display = "flex";
    }
  } catch (err) {
    console.error(err);
  }

  wirePushNotifications();

});

// ---------------------------------------------------------------------------
// Billing — upgrade CTA for Free users, self-serve "Manage subscription"
// (Stripe's hosted portal) for paying ones.
// ---------------------------------------------------------------------------

function showUpgradeBanner() {
  const card = document.querySelector(".profile-card");
  if (!card) return;
  const banner = document.createElement("p");
  banner.className = "success-banner";
  banner.textContent = "You're upgraded! It may take a few seconds to show up below.";
  card.prepend(banner);
}

function renderBillingActions(me) {
  const box = document.getElementById("billing-actions");
  if (!box) return;

  if (me.plan === "free") {
    box.innerHTML = `
      <button class="btn btn-gradient" id="upgrade-btn" type="button">${me.trialEligible === false ? "Upgrade to Pro" : "Start your 7-day free trial"}</button>
    `;
    document.getElementById("upgrade-btn").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Redirecting to checkout…";
      startCheckout("pro").finally(() => {
        btn.disabled = false;
        btn.textContent = original;
      });
    });
  } else if (me.hasBilling) {
    box.innerHTML = `<button class="btn btn-ghost" id="manage-billing-btn" type="button">Manage subscription</button>`;
    document.getElementById("manage-billing-btn").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Opening billing…";
      openBillingPortal().finally(() => {
        btn.disabled = false;
        btn.textContent = original;
      });
    });
  }
}

// ---------------------------------------------------------------------------
// Browser push notifications — progressive enhancement, same spirit as the
// mic buttons elsewhere: the button hides itself if the browser can't do
// push at all, and every failure path just leaves the toggle in its
// current state rather than breaking the rest of the page.
// ---------------------------------------------------------------------------

async function wirePushNotifications() {
  const btn = document.getElementById("push-toggle-btn");
  const status = document.getElementById("push-status");
  if (!btn) return;

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    btn.style.display = "none";
    if (status) status.textContent = "Not supported in this browser.";
    return;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    renderPushState(!!existing);

    btn.addEventListener("click", async () => {
      const reg2 = await navigator.serviceWorker.ready;
      const current = await reg2.pushManager.getSubscription();
      if (current) {
        await disablePush(current);
      } else {
        await enablePush(reg2);
      }
    });
  } catch (err) {
    console.error(err);
    if (status) status.textContent = "Couldn't check notification status.";
  }
}

function renderPushState(enabled) {
  const btn = document.getElementById("push-toggle-btn");
  const status = document.getElementById("push-status");
  if (!btn) return;
  if (enabled) {
    btn.textContent = "Disable notifications";
    if (status) status.textContent = "✓ Enabled on this browser";
  } else {
    btn.textContent = "Enable notifications";
    if (status) status.textContent = "";
  }
}

async function enablePush(reg) {
  const btn = document.getElementById("push-toggle-btn");
  const status = document.getElementById("push-status");
  btn.disabled = true;

  try {
    const keyRes = await fetch("/api/push/vapid-public-key");
    const keyData = await safeJson(keyRes);
    if (!keyData.publicKey) {
      status.textContent = "Notifications aren't set up on this server yet.";
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      status.textContent = "Notifications were blocked. Allow them from your browser's site settings to enable.";
      return;
    }

    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
    });

    await authFetch("/api/push/subscribe", { method: "POST", body: JSON.stringify(subscription) });
    renderPushState(true);
  } catch (err) {
    console.error(err);
    status.textContent = "Couldn't enable notifications.";
  } finally {
    btn.disabled = false;
  }
}

async function disablePush(subscription) {
  const btn = document.getElementById("push-toggle-btn");
  btn.disabled = true;
  try {
    await authFetch("/api/push/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    await subscription.unsubscribe();
    renderPushState(false);
  } catch (err) {
    console.error(err);
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function planLabel(plan) {
  return { free: "Free", pro: "Pro", premium: "Pro" }[plan] || "Free";
}

function formatDate(iso) {
  if (!iso) return "Not available";
  try {
    return new Date(iso).toLocaleDateString(window.appLocale);
  } catch (e) {
    return iso;
  }
}
