// Admin/growth dashboard. Server already enforces access (adminMiddleware on
// /api/admin/stats) — this file just fetches and renders. Anyone who isn't
// an admin gets a plain "Not authorized" message, never the stats.

document.addEventListener("DOMContentLoaded", () => {
  requireAuth();
  document.getElementById("logout-btn")?.addEventListener("click", logout);
  loadAdminStats();
  loadBackups();
  document.getElementById("backup-now-btn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Backing up…";
    try {
      const res = await authFetch("/api/admin/backups", { method: "POST" });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Backup failed.");
    } catch (err) {
      showAppAlert(err.message);
    }
    btn.disabled = false;
    btn.textContent = "Back up now";
    loadBackups();
  });
  window.addEventListener("resize", debounceResize);
});

let lastStats = null;
let resizeTimer = null;
function debounceResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (lastStats) renderAdmin(lastStats);
  }, 200);
}

async function loadAdminStats() {
  const stateEl = document.getElementById("admin-state");
  try {
    const res = await authFetch("/api/admin/stats");
    const data = await safeJson(res);
    if (!res.ok) {
      stateEl.innerHTML = `<p class="text-muted">${escapeHtml(data.error || "Not authorized.")}</p>`;
      return;
    }
    lastStats = data;
    renderAdmin(data);
  } catch (err) {
    stateEl.innerHTML = '<p class="text-muted">Couldn\'t connect to the server.</p>';
  }
}

function renderAdmin(data) {
  const stateEl = document.getElementById("admin-state");
  stateEl.innerHTML = `
    <div class="stat-grid">
      ${statTile("Total users", data.totalUsers)}
      ${statTile("New this week", data.newThisWeek, `${data.newToday} today`)}
      ${statTile("Paying", data.payingCount, `${Math.round(data.conversionRate * 1000) / 10}% conversion`)}
      ${statTile("Active this week", data.activeThisWeek)}
    </div>
    <div class="dashboard-card" style="margin-top:20px;">
      <div class="dashboard-card-header"><h2 style="font-size:16px;">Journey &middot; last 30 days</h2></div>
      <div id="funnel"></div>
    </div>
    <div class="dashboard-card" style="margin-top:20px;">
      <div class="dashboard-card-header"><h2 style="font-size:16px;">Signups &middot; last 30 days</h2></div>
      <div id="signups-chart" class="admin-chart"></div>
    </div>
    <div class="dashboard-card" style="margin-top:20px;">
      <div class="dashboard-card-header"><h2 style="font-size:16px;">Plan breakdown</h2></div>
      <div id="plan-breakdown"></div>
    </div>
    <div class="stat-grid" style="margin-top:20px;">
      ${statTile("Conversations", data.conversationsTotal, `${data.coachConvos} coach &middot; ${data.practiceConvos} practice`)}
      ${statTile("Referred signups", data.referredTotal, `${data.referredRewarded} rewarded`)}
      ${statTile("Push subscribers", data.pushSubCount)}
    </div>
    <div class="dashboard-card" style="margin-top:20px;">
      <div class="dashboard-card-header"><h2 style="font-size:16px;">Coach Chat reply feedback</h2></div>
      <div id="feedback-summary"></div>
      <div id="feedback-downvotes"></div>
    </div>
  `;
  renderFunnel(document.getElementById("funnel"), data.funnel);
  renderSignupsChart(document.getElementById("signups-chart"), data.signupsByDay);
  renderPlanBreakdown(document.getElementById("plan-breakdown"), data.planCounts);
  renderFeedback(document.getElementById("feedback-summary"), document.getElementById("feedback-downvotes"), data.feedback);
}

// Renders the 👍/👎 counts users leave on individual Coach Chat replies
// (see the feedback-btn UI in chat.js and PATCH
// /api/conversations/:id/messages/:messageId/feedback), plus the actual
// text of recent 👎 replies — the ratio alone doesn't say what to go fix,
// the previews do.
function renderFeedback(summaryEl, listEl, feedbackIn) {
  const feedback = feedbackIn || { up: 0, down: 0, total: 0, recentDownvotes: [] };
  if (feedback.total === 0) {
    summaryEl.innerHTML = '<p class="text-muted">No feedback submitted yet.</p>';
    listEl.innerHTML = "";
    return;
  }
  const upPct = Math.round((feedback.up / feedback.total) * 100);
  summaryEl.innerHTML = `<p class="text-muted">👍 ${feedback.up} &middot; 👎 ${feedback.down} &middot; ${upPct}% positive (${feedback.total} total votes)</p>`;

  const downvotes = feedback.recentDownvotes || [];
  if (downvotes.length === 0) {
    listEl.innerHTML = '<p class="text-muted">No 👎 replies yet. Nothing to review.</p>';
    return;
  }
  listEl.innerHTML = `<div class="downvote-list">${downvotes
    .map((d) => {
      const truncated = d.preview.length >= 280;
      return `<div class="downvote-item">
        <div class="downvote-item-meta">${new Date(d.at).toLocaleString()}</div>
        <div class="downvote-item-text">${escapeHtml(d.preview)}${truncated ? "…" : ""}</div>
      </div>`;
    })
    .join("")}</div>`;
}

function statTile(label, value, sub) {
  return `<div class="stat-tile">
    <div class="stat-tile-value">${value}</div>
    <div class="stat-tile-label">${label}</div>
    ${sub ? `<div class="stat-tile-sub">${sub}</div>` : ""}
  </div>`;
}

function renderSignupsChart(container, dataIn) {
  const data = Array.isArray(dataIn) ? dataIn : [];
  if (!data.length) {
    container.innerHTML = '<p class="text-muted">No data yet.</p>';
    return;
  }
  const width = container.clientWidth || 600;
  const height = 160;
  const padding = { top: 16, right: 8, bottom: 24, left: 8 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const max = Math.max(1, ...data.map((d) => d.count));
  const barGap = 3;
  const barWidth = Math.max(2, innerW / data.length - barGap);
  const bars = data
    .map((d, i) => {
      const x = padding.left + i * (innerW / data.length);
      const h = (d.count / max) * innerH;
      const y = padding.top + (innerH - h);
      return `<rect class="chart-bar" data-date="${escapeHtml(d.date)}" data-count="${d.count}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" rx="2" fill="var(--accent-1)" />`;
    })
    .join("");
  const firstLabel = data[0]?.date.slice(5);
  const midLabel = data[Math.floor(data.length / 2)]?.date.slice(5);
  const lastLabel = data[data.length - 1]?.date.slice(5);
  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" class="admin-chart-svg" role="img" aria-label="Signups over the last 30 days">
      <line x1="${padding.left}" y1="${padding.top + innerH}" x2="${width - padding.right}" y2="${padding.top + innerH}" class="chart-baseline" />
      ${bars}
      <text x="${padding.left}" y="${height - 6}" class="chart-axis-label">${firstLabel}</text>
      <text x="${width / 2}" y="${height - 6}" text-anchor="middle" class="chart-axis-label">${midLabel}</text>
      <text x="${width - padding.right}" y="${height - 6}" text-anchor="end" class="chart-axis-label">${lastLabel}</text>
    </svg>
    <div class="chart-tooltip" id="signups-tooltip" style="display:none;"></div>
  `;
  const svg = container.querySelector("svg");
  const tooltip = container.querySelector("#signups-tooltip");
  svg.querySelectorAll(".chart-bar").forEach((rect) => {
    rect.addEventListener("mouseenter", () => {
      const date = rect.getAttribute("data-date");
      const count = rect.getAttribute("data-count");
      tooltip.textContent = `${date}: ${count} signup${count === "1" ? "" : "s"}`;
      tooltip.style.display = "block";
      positionTooltip(tooltip, rect, container);
    });
    rect.addEventListener("mouseleave", () => {
      tooltip.style.display = "none";
    });
  });
}

function positionTooltip(tooltip, rect, container) {
  const rectBox = rect.getBoundingClientRect();
  const containerBox = container.getBoundingClientRect();
  tooltip.style.left = `${rectBox.left - containerBox.left + rectBox.width / 2}px`;
  tooltip.style.top = `${rectBox.top - containerBox.top - 8}px`;
}

function renderPlanBreakdown(container, planCountsIn) {
  const planCounts = planCountsIn || {};
  const entries = [
    { key: "free", label: "Free", color: "var(--text-faint)" },
    { key: "premium", label: "Pro", color: "var(--accent-1)" },
  ];
  const max = Math.max(1, ...entries.map((e) => planCounts[e.key] || 0));
  container.innerHTML = entries
    .map((e) => {
      const count = planCounts[e.key] || 0;
      const pct = Math.round((count / max) * 100);
      return `<div class="plan-bar-row">
        <span class="plan-bar-label">${e.label}</span>
        <div class="plan-bar-track"><div class="plan-bar-fill" style="width:${pct}%; background:${e.color};"></div></div>
        <span class="plan-bar-count">${count}</span>
      </div>`;
    })
    .join("");
}


// ---------------------------------------------------------------------------
// Database backups — the server makes one automatically (see "Automatic
// database backups" in server.js); this just lists them and lets an admin
// download a copy. Downloading goes through fetch (not a plain link) because
// the endpoint needs the Authorization header.
// ---------------------------------------------------------------------------

async function loadBackups() {
  const card = document.getElementById("backups-card");
  if (!card) return;
  try {
    const res = await authFetch("/api/admin/backups");
    const data = await safeJson(res);
    if (!res.ok) return; // not an admin — keep the card hidden
    card.style.display = "block";
    document.getElementById("backups-intro").textContent = data.enabled
      ? `Automatic backup every ${data.intervalHours}h, newest ${data.keep} kept on the same server volume. Download a copy now and then. A backup stored next to the database doesn't protect you if the whole volume is lost.`
      : "Automatic backups are switched off (BACKUP_ENABLED=false).";
    const list = document.getElementById("backups-list");
    if (!data.backups.length) {
      list.innerHTML = '<p class="text-muted" style="font-size:13.5px;">No backups yet. The first one is made shortly after the server starts, or click “Back up now”.</p>';
      return;
    }
    list.innerHTML = data.backups
      .map(
        (b) => `<div class="usage-box" style="margin-bottom:8px;">
          <span class="label">${escapeHtml(new Date(b.createdAt).toLocaleString())} &middot; ${Math.max(1, Math.round(b.size / 1024))} KB</span>
          <button class="btn btn-ghost btn-sm" type="button" data-backup="${escapeHtml(b.name)}">Download</button>
        </div>`
      )
      .join("");
    list.querySelectorAll("button[data-backup]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const name = btn.getAttribute("data-backup");
        btn.disabled = true;
        try {
          const r = await authFetch(`/api/admin/backups/${encodeURIComponent(name)}/download`);
          if (!r.ok) throw new Error("Download failed.");
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        } catch (err) {
          showAppAlert(err.message);
        }
        btn.disabled = false;
      })
    );
  } catch (err) {
    /* non-critical */
  }
}


// Where people get to: free try, sign-up, first real use, Pro prompts, checkout, trial.
// "People" are distinct users (or anonymous visitors before sign-up). Day-2 return
// is the share of people who signed up 2+ days ago and came back on a later day.
function renderFunnel(container, f) {
  if (!container || !f) return;
  const max = Math.max(1, ...f.steps.map((s) => s.people));
  const rows = f.steps
    .map(
      (s) => `<div class="plan-row" style="display:flex;align-items:center;gap:10px;margin:6px 0;">
        <span style="flex:0 0 260px;font-size:13.5px;">${escapeHtml(s.label)}</span>
        <span style="flex:1;background:var(--surface-2,rgba(0,0,0,.06));border-radius:6px;height:10px;overflow:hidden;"><span style="display:block;height:100%;width:${Math.round((s.people / max) * 100)}%;background:var(--accent-1);"></span></span>
        <b style="flex:0 0 40px;text-align:right;">${s.people}</b></div>`
    )
    .join("");
  const d2 = f.day2 || { cohort: 0, returned: 0 };
  const pct = d2.cohort ? Math.round((d2.returned / d2.cohort) * 100) + "%" : "n/a";
  container.innerHTML = `${rows}<p class="text-muted" style="font-size:13px;margin-top:12px;">Came back on a later day (signed up 2+ days ago): <b>${d2.returned}</b> of ${d2.cohort} (${pct}).</p>`;
}

// Give or take back Pro without a payment (see POST /api/admin/plan).
(function () {
  const form = document.getElementById("give-pro-form");
  if (!form) return;
  const email = document.getElementById("give-pro-email");
  const note = document.getElementById("give-pro-note");
  const me = getUser();
  if (me && me.email) email.value = me.email;
  if (me && me.isAdmin) document.getElementById("give-pro-card").style.display = "";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pro = !(e.submitter && e.submitter.dataset.pro === "0");
    note.textContent = "Saving…";
    try {
      const res = await authFetch("/api/admin/plan", { method: "POST", body: JSON.stringify({ email: email.value, pro }) });
      const data = await safeJson(res);
      note.textContent = res.ok ? `${data.email} is now on ${data.pro ? "Pro" : "Free"}. Reload the app to see it.` : data.error || "That didn't work.";
    } catch (err) {
      note.textContent = "Couldn't reach the server.";
    }
  });
})();

// The AI quality test (see lib/quality.js and /api/admin/quality).
(function () {
  const card = document.getElementById("quality-card");
  const me = getUser();
  if (!card || !me || !me.isAdmin) return;
  card.style.display = "";
  const note = document.getElementById("quality-note");
  const list = document.getElementById("quality-list");
  const hist = document.getElementById("quality-history");
  const buttons = [...card.querySelectorAll("[data-quality]")];
  let failed = [];
  let timer = null;
  const li = (title, arr) => (arr && arr.length ? `<b>${title}</b><ul>${arr.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>` : "");

  function draw(d) {
    buttons.forEach((b) => (b.disabled = d.running));
    const results = d.results || [];
    const open = new Set([...list.querySelectorAll("details[open]")].map((x) => x.dataset.id));
    failed = d.running ? failed : results.filter((r) => !r.pass).map((r) => r.id);
    card.querySelector('[data-quality="failed"]').hidden = d.running || !failed.length;
    const pass = results.filter((r) => r.pass).length;
    const scored = results.filter((r) => r.score);
    const avg = scored.length ? (scored.reduce((s, r) => s + r.score, 0) / scored.length).toFixed(1) : "-";
    if (d.running) note.textContent = `Testing: ${d.done} of ${d.total} done.`;
    else if (results.length) note.innerHTML = `<b>${pass} of ${results.length} passed</b>, average grade ${avg} of 5 (${escapeHtml(d.model || "")}).`;
    else note.textContent = `${d.cases} situations ready. Not run yet.`;
    hist.innerHTML = (d.history || []).length > 1
      ? `<div class="q-hist"><b>Earlier runs</b><br>${d.history.map((h) => `${new Date(h.at).toLocaleString()}: ${h.pass}/${h.total}, grade ${h.avg == null ? "-" : h.avg}${h.partial ? " (only some)" : ""}, ${escapeHtml(h.model || "")}`).join("<br>")}</div>`
      : "";
    list.innerHTML = results
      .slice()
      .sort((a, b) => (a.pass === b.pass ? 0 : a.pass ? 1 : -1))
      .map((r) => `<details class="q-row" data-id="${escapeHtml(r.id)}"${open.has(r.id) ? " open" : ""}><summary><span class="q-pill${r.pass ? "" : " bad"}">${r.score ? r.score + "/5" : "error"}</span><b>${escapeHtml(r.id)}</b><span class="q-why">${escapeHtml((r.problems && r.problems[0]) || (r.broke && r.broke[0]) || r.why || "")}</span></summary><div class="q-body">${li("Found by the app", r.problems)}${li("Did what it should not", r.broke)}${li("Missing", r.missed)}${r.language && !/^ok\.?$/i.test(r.language) ? `<b>Language</b><br>${escapeHtml(r.language)}<br>` : ""}<b>Grader</b><br>${escapeHtml(r.why || "")}<pre>${escapeHtml(r.shown || "")}</pre><span class="q-hist">${(r.ms / 1000).toFixed(1)} s</span></div></details>`)
      .join("");
    clearTimeout(timer);
    if (d.running) timer = setTimeout(load, 2500);
  }
  async function load() {
    try {
      const res = await authFetch("/api/admin/quality");
      const d = await safeJson(res);
      if (res.ok) draw(d);
      else note.textContent = d.error || "Couldn't load the test.";
    } catch (e) {
      timer = setTimeout(load, 5000);
    }
  }
  buttons.forEach((b) =>
    b.addEventListener("click", async () => {
      const kind = b.dataset.quality;
      buttons.forEach((x) => (x.disabled = true));
      note.textContent = "Starting…";
      const res = await authFetch("/api/admin/quality", { method: "POST", body: JSON.stringify(kind === "failed" ? { ids: failed } : { model: kind }) });
      if (!res.ok) note.textContent = (await safeJson(res)).error || "Couldn't start the test.";
      load();
    })
  );
  load();
})();
