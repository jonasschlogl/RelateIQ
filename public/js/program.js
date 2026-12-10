// Your program: a guided 6-week path (intake, "your pattern", a small step each
// week, a weekly check-in and a progress chart). All data lives in /api/program;
// plan limits (weeks 2 to 6 are paid) are enforced on the server, this page
// only shows them.

const GOALS = [
  ["talk_better", "Talk to each other better"],
  ["fight_less", "Fight less"],
  ["rebuild_trust", "Rebuild trust"],
  ["feel_closer", "Feel closer again"],
  ["decide", "Work out what I want"],
  ["other", "Something else"],
];
const CYCLES = [
  ["i_pursue", "I push to talk, they pull away"],
  ["i_withdraw", "I pull away, they push"],
  ["both_escalate", "We both get heated"],
  ["both_avoid", "We both go quiet"],
  ["not_sure", "Not sure"],
];
const DONE = { yes: "I did it", partly: "Partly", no: "Not this time" };

let st = { paid: false, partners: [], program: null };
let busy = false;
let intake = { goal: "talk_better", cycle: "not_sure" };

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("logout-btn")?.addEventListener("click", logout);
  requireAuth();
  load();
});

async function load() {
  const el = document.getElementById("program-state");
  try {
    const res = await authFetch("/api/program");
    const data = await safeJson(res);
    if (!res.ok) {
      el.innerHTML = `<p class="text-muted" style="text-align:center;">${escapeHtml(data.error || "Couldn't load this page.")}</p>`;
      return;
    }
    st = { paid: !!data.paid, partners: data.partners || [], program: data.program || null };
    render();
  } catch (e) {
    el.innerHTML = '<p class="text-muted" style="text-align:center;">Couldn\'t connect to the server.</p>';
  }
}

function render() {
  setHead();
  if (!st.program) renderIntake();
  else if (st.program.status === "complete") renderComplete();
  else renderHome();
}

function setHead() {
  const t = document.getElementById("pg-title");
  const l = document.getElementById("pg-lead");
  const p = st.program;
  if (!p) {
    t.textContent = "Six weeks, one step at a time";
    l.textContent = "A plan built around you and your situation, with a small step each week and a way to see whether it is working.";
  } else if (p.status === "complete") {
    t.textContent = "You finished your program";
    l.textContent = "Here is what changed, and what to do next.";
  } else {
    t.textContent = `Week ${p.currentWeek} of ${p.total}`;
    l.textContent = "One small step this week. Then you check in and the next one opens.";
  }
}

function msg(id, text) {
  const e = document.getElementById(id);
  if (!e) return;
  e.textContent = text || "";
  e.style.display = text ? "block" : "none";
}

// ---------------------------------------------------------------------------
// Intake
// ---------------------------------------------------------------------------

function chips(list, key) {
  return `<div class="pg-chips" data-key="${key}">${list
    .map(([v, label]) => `<button type="button" class="pb-choice${intake[key] === v ? " is-picked" : ""}" data-v="${v}">${escapeHtml(label)}</button>`)
    .join("")}</div>`;
}

function renderIntake() {
  const el = document.getElementById("program-state");
  const partnerField = st.partners.length
    ? `<label class="prep-label" for="pg-who">Who is it with? <span class="text-muted">(optional)</span></label>
       <select id="pg-who"><option value="">Not specified</option>${st.partners.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("")}</select>`
    : "";
  el.innerHTML = `
    <section class="pg-intro">
      <h2>Not a chat. A path.</h2>
      <p>Answer a few questions and you get a plan for the next six weeks:</p>
      <ul>
        <li>a short description of the pattern between you two</li>
        <li>one small step for each week, with a thing to try</li>
        <li>a check-in at the end of the week and a chart of how it is going</li>
      </ul>
    </section>
    <section class="dashboard-card prep-card">
      <label class="prep-label">What do you want most?</label>
      ${chips(GOALS, "goal")}
      <label class="prep-label" for="pg-situation">What is going on?</label>
      <textarea id="pg-situation" rows="4" maxlength="800" placeholder="e.g. We keep having the same argument about chores. I bring it up, they go quiet, and I end up angrier."></textarea>
      <label class="prep-label">How do things usually go?</label>
      ${chips(CYCLES, "cycle")}
      ${partnerField}
      <label class="prep-label" for="pg-tried">What have you already tried? <span class="text-muted">(optional)</span></label>
      <textarea id="pg-tried" rows="2" maxlength="400" placeholder="e.g. We talked once, it helped for a few days"></textarea>
      <label class="prep-label" for="pg-base">How connected do you feel right now?</label>
      <div class="pg-range"><input id="pg-base" type="range" min="1" max="10" value="5" /><output id="pg-base-out">5</output></div>
      <p class="pg-fine">1 is far apart, 10 is very close. We use it as your starting point.</p>
      <div class="form-error" id="pg-error" style="display:none;"></div>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="pg-build">Build my program</button></div>
      <p class="pg-fine">This is a coaching program, not therapy. If you ever feel unsafe, please talk to someone you trust or a local support service.</p>
    </section>`;
  el.querySelectorAll(".pg-chips").forEach((box) =>
    box.querySelectorAll(".pb-choice").forEach((b) =>
      b.addEventListener("click", () => {
        intake[box.dataset.key] = b.dataset.v;
        box.querySelectorAll(".pb-choice").forEach((x) => x.classList.toggle("is-picked", x === b));
      })
    )
  );
  const range = document.getElementById("pg-base");
  range.addEventListener("input", () => (document.getElementById("pg-base-out").textContent = range.value));
  document.getElementById("pg-build").addEventListener("click", build);
}

async function build() {
  if (busy) return;
  msg("pg-error", "");
  const situation = document.getElementById("pg-situation").value.trim();
  if (situation.length < 10) {
    msg("pg-error", "Tell me a little more about what's going on.");
    return;
  }
  busy = true;
  const btn = document.getElementById("pg-build");
  btn.disabled = true;
  btn.textContent = "Putting your plan together…";
  try {
    const res = await authFetch("/api/program", {
      method: "POST",
      body: JSON.stringify({
        goal: intake.goal,
        cycle: intake.cycle,
        situation,
        tried: document.getElementById("pg-tried").value.trim(),
        baseline: Number(document.getElementById("pg-base").value),
        partnerProfileId: document.getElementById("pg-who")?.value || null,
        restart: !!intake.restart,
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      msg("pg-error", data.error || "Couldn't build your program right now. Please try again.");
      return;
    }
    intake.restart = false;
    st.program = data;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (e) {
    msg("pg-error", "Couldn't connect to the server.");
  } finally {
    busy = false;
    const b = document.getElementById("pg-build");
    if (b) {
      b.disabled = false;
      b.textContent = "Build my program";
    }
  }
}

// ---------------------------------------------------------------------------
// Program home
// ---------------------------------------------------------------------------

function weekStrip(p) {
  return `<div class="pg-weeks" aria-label="Weeks">${p.weeks
    .map((w) => {
      const done = w.n < p.currentWeek;
      const now = w.n === p.currentWeek;
      const locked = !!w.locked;
      return `<div class="pg-wk${done ? " is-done" : ""}${now ? " is-now" : ""}${locked ? " is-locked" : ""}"><small>Week</small>${w.n}</div>`;
    })
    .join("")}</div>`;
}

function patternBlock(p) {
  const pt = p.pattern || {};
  const fit = p.patternFit && p.patternFit.fit;
  const fitBtn = (v, label) => `<button type="button" class="pb-choice${fit === v ? " is-picked" : ""}" data-fit="${v}">${label}</button>`;
  return `
    <section class="prep-block prep-read pg-pattern">
      <small>Your pattern</small>
      <h2>${escapeHtml(pt.name || "")}</h2>
      <p>${escapeHtml(pt.summary || "")}</p>
      <div class="pg-pattern-grid">
        ${pt.you ? `<div><b>What you tend to do</b><span>${escapeHtml(pt.you)}</span></div>` : ""}
        ${pt.them ? `<div><b>What they may be doing</b><span>${escapeHtml(pt.them)}</span></div>` : ""}
        ${pt.trigger ? `<div><b>What sets it off</b><span>${escapeHtml(pt.trigger)}</span></div>` : ""}
        ${pt.earlySign ? `<div><b>Notice it early</b><span>${escapeHtml(pt.earlySign)}</span></div>` : ""}
      </div>
      <div class="pg-fit"><span class="pg-fit-q">Does this sound like you?</span>${fitBtn("yes", "Yes")}${fitBtn("partly", "Partly")}${fitBtn("no", "Not really")}
        <div class="pg-fit-note" id="pg-fit-note" ${fit === "partly" || fit === "no" ? "" : "hidden"}>
          <textarea id="pg-fit-text" rows="2" maxlength="400" placeholder="What's different? It helps when you talk it through in Coach Chat.">${escapeHtml((p.patternFit && p.patternFit.note) || "")}</textarea>
          <div class="prep-actions"><button type="button" class="btn btn-ghost btn-sm" id="pg-fit-save">Save</button><span class="pg-fit-saved" id="pg-fit-saved"></span></div>
        </div>
      </div>
      <p class="pg-fine" style="color:var(--cream);margin-top:12px;">This is a guess based on what you wrote, not a diagnosis.</p>
    </section>`;
}

function weekBlock(p) {
  const w = p.weeks.find((x) => x.n === p.currentWeek);
  if (!w) return "";
  if (w.locked) {
    return `<section class="dashboard-card prep-card pg-locked">
      <h2 class="prep-h">Week ${w.n}: ${escapeHtml(w.title)} <span class="pb-lock">Pro</span></h2>
      <p class="text-muted">Week 1 is free. Pro opens weeks 2 to 6, each with its own step, a thing to try and a check-in.</p>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="pg-upgrade">See Pro</button></div>
    </section>`;
  }
  const topic = encodeURIComponent((w.aim || w.title || "").slice(0, 200));
  return `
    <section class="prep-block pg-week">
      <small>This week</small>
      <h2>${escapeHtml(w.title)}</h2>
      <p>${escapeHtml(w.aim || "")}</p>
      ${w.steps && w.steps.length ? `<ol class="pg-steps">${w.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>` : ""}
      <div class="pg-home"><b>Try this</b><p>${escapeHtml(w.homework || "")}</p></div>
      ${w.say ? `<div class="pg-say"><p>${escapeHtml(w.say)}</p><button type="button" class="btn btn-ghost btn-sm" data-copy="${escapeHtml(w.say)}">Copy</button></div>` : ""}
      <div class="pg-tools">
        <a href="prep.html?topic=${topic}">Prepare the talk</a>
        <a href="message.html">Check a message</a>
        <a href="chat.html?upset=1">We just had a fight</a>
        <a href="chat.html?new=1">Talk it through</a>
      </div>
    </section>`;
}

function checkinBlock(p) {
  const w = p.weeks.find((x) => x.n === p.currentWeek);
  if (!w || w.locked) return "";
  const last = [...p.log].reverse().find((e) => e.connection) || null;
  const start = last ? last.connection : (p.intake && p.intake.baseline) || 5;
  const lastWeek = p.currentWeek === p.total;
  return `
    <section class="dashboard-card prep-card pg-check">
      <h2 class="prep-h">End of the week check-in</h2>
      <p class="text-muted">Do this when the week is over. It opens week ${lastWeek ? "6's summary" : p.currentWeek + 1}.</p>
      <label class="pg-label2">How did this week's step go?</label>
      <div class="pg-chips" id="pg-done">${Object.entries(DONE).map(([v, l]) => `<button type="button" class="pb-choice" data-v="${v}">${l}</button>`).join("")}</div>
      <label class="pg-label2" for="pg-conn">How connected do you feel now?</label>
      <div class="pg-range"><input id="pg-conn" type="range" min="1" max="10" value="${start}" /><output id="pg-conn-out">${start}</output></div>
      <label class="pg-label2" for="pg-conf">Tense moments or arguments this week</label>
      <div><input id="pg-conf" type="number" min="0" max="14" value="0" /></div>
      <label class="pg-label2" for="pg-note">Anything you noticed? <span class="text-muted">(optional)</span></label>
      <textarea id="pg-note" rows="2" maxlength="500"></textarea>
      <div class="form-error" id="pg-error" style="display:none;"></div>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="pg-save">${lastWeek ? "Finish the program" : "Save and open next week"}</button></div>
    </section>`;
}

function chartHtml(p) {
  const total = p.total;
  const base = p.intake && p.intake.baseline ? p.intake.baseline : null;
  const pts = [{ i: 0, label: "Start", v: base }];
  for (let n = 1; n <= total; n++) {
    const e = p.log.find((x) => x.week === n);
    pts.push({ i: n, label: "W" + n, v: e && e.connection ? e.connection : null });
  }
  const have = pts.filter((x) => x.v);
  if (have.length < 2) {
    return `<section class="prep-block pg-chart-card"><h2>Connection over time</h2><p class="pg-sub">Your first check-in adds the next point. The starting point is ${base ? base + " out of 10" : "not set"}.</p></section>`;
  }
  const box = document.getElementById("program-state");
  const W = Math.max(300, Math.min(560, (box && box.clientWidth ? box.clientWidth : 560) - 48)), H = 210, L = 30, R = 18, T = 18, B = 34;
  const x = (i) => L + (i * (W - L - R)) / total;
  const y = (v) => T + ((10 - v) * (H - T - B)) / 9;
  const grid = [2, 4, 6, 8, 10].map((g) => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="rgba(59,34,24,.12)" stroke-width="1" /><text class="pg-axis" x="${L - 8}" y="${y(g) + 4}" text-anchor="end">${g}</text>`).join("");
  const xl = pts.map((q) => `<text class="pg-axis" x="${x(q.i)}" y="${H - 10}" text-anchor="middle">${q.label}</text>`).join("");
  const path = have.map((q, k) => `${k ? "L" : "M"}${x(q.i).toFixed(1)} ${y(q.v).toFixed(1)}`).join(" ");
  const dots = have
    .map((q, k) => {
      const lab = k === 0 || k === have.length - 1 ? `<text x="${x(q.i)}" y="${y(q.v) - 11}" text-anchor="middle">${q.v}</text>` : "";
      return `<circle cx="${x(q.i)}" cy="${y(q.v)}" r="5" fill="#f58fab" stroke="#3b2218" stroke-width="2"><title>${q.label}: ${q.v} out of 10</title></circle>${lab}`;
    })
    .join("");
  const first = have[0].v, lastV = have[have.length - 1].v;
  const delta = lastV - first;
  const sub = delta > 0 ? `Up ${delta} since you started (${first} to ${lastV}).` : delta < 0 ? `Down ${Math.abs(delta)} since you started (${first} to ${lastV}). That's useful to know, not a failure.` : `About the same as when you started (${first}).`;
  const rows = pts
    .map((q) => {
      const e = q.i ? p.log.find((z) => z.week === q.i) : null;
      return `<tr><td>${q.i ? "Week " + q.i : "Start"}</td><td>${q.v || "-"}</td><td>${e && e.conflicts != null ? e.conflicts : "-"}</td><td>${e ? escapeHtml(DONE[e.done] || "") : "-"}</td></tr>`;
    })
    .join("");
  return `<section class="prep-block pg-chart-card">
    <h2>Connection over time</h2>
    <p class="pg-sub">${escapeHtml(sub)} Based on your own ratings.</p>
    <svg class="pg-chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Connection rating from 1 to 10 at the start and after each week">${grid}${xl}<path d="${path}" fill="none" stroke="#3b2218" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />${dots}</svg>
    <details><summary>Show as a table</summary><table><thead><tr><th>When</th><th>Connection</th><th>Tense moments</th><th>Step</th></tr></thead><tbody>${rows}</tbody></table></details>
  </section>`;
}

function roadmap(p) {
  return `<section class="prep-block">
    <small>The six weeks</small>
    <ul class="pg-road">${p.weeks
      .map((w) => {
        const state = w.n < p.currentWeek ? "Done" : w.n === p.currentWeek ? "Now" : w.locked ? "Pro" : "Next";
        return `<li class="${w.locked ? "is-locked" : ""}"><span class="n">${w.n}</span><span>${escapeHtml(w.title)}</span><span class="s">${state}</span></li>`;
      })
      .join("")}</ul>
  </section>`;
}

function renderHome() {
  const p = st.program;
  const el = document.getElementById("program-state");
  el.innerHTML = `${weekStrip(p)}${weekBlock(p)}${checkinBlock(p)}${patternBlock(p)}${chartHtml(p)}${roadmap(p)}
    <p class="pg-restart"><button type="button" id="pg-restart">Start a new program</button></p>`;
  wireCommon(el);
  wireCheckin(el);
  wireFit(el);
}

function wireCommon(el) {
  document.getElementById("pg-upgrade")?.addEventListener("click", () => startCheckout("premium"));
  document.getElementById("pg-restart")?.addEventListener("click", restart);
  el.querySelectorAll("button[data-copy]").forEach((b) =>
    b.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copy);
        b.textContent = "Copied";
        setTimeout(() => (b.textContent = "Copy"), 1500);
      } catch (e) {
        /* ignore */
      }
    })
  );
}

function wireCheckin(el) {
  const box = document.getElementById("pg-done");
  if (!box) return;
  let done = "";
  box.querySelectorAll(".pb-choice").forEach((b) =>
    b.addEventListener("click", () => {
      done = b.dataset.v;
      box.querySelectorAll(".pb-choice").forEach((x) => x.classList.toggle("is-picked", x === b));
    })
  );
  const r = document.getElementById("pg-conn");
  r.addEventListener("input", () => (document.getElementById("pg-conn-out").textContent = r.value));
  document.getElementById("pg-save").addEventListener("click", async () => {
    if (busy) return;
    msg("pg-error", "");
    if (!done) {
      msg("pg-error", "Pick how this week's step went.");
      return;
    }
    busy = true;
    const btn = document.getElementById("pg-save");
    btn.disabled = true;
    try {
      const res = await authFetch("/api/program/checkin", {
        method: "POST",
        body: JSON.stringify({
          week: st.program.currentWeek,
          done,
          connection: Number(r.value),
          conflicts: Number(document.getElementById("pg-conf").value) || 0,
          note: document.getElementById("pg-note").value.trim(),
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        msg("pg-error", data.error || "Couldn't save that.");
        return;
      }
      st.program = data;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      msg("pg-error", "Couldn't connect to the server.");
    } finally {
      busy = false;
      btn.disabled = false;
    }
  });
}

function wireFit(el) {
  el.querySelectorAll("[data-fit]").forEach((b) =>
    b.addEventListener("click", async () => {
      const fit = b.dataset.fit;
      el.querySelectorAll("[data-fit]").forEach((x) => x.classList.toggle("is-picked", x === b));
      document.getElementById("pg-fit-note").hidden = fit === "yes";
      if (fit === "yes") await saveFit(fit, "");
    })
  );
  document.getElementById("pg-fit-save")?.addEventListener("click", async () => {
    const picked = el.querySelector("[data-fit].is-picked");
    await saveFit(picked ? picked.dataset.fit : "partly", document.getElementById("pg-fit-text").value.trim());
    const s = document.getElementById("pg-fit-saved");
    if (s) s.textContent = "Saved";
  });
}

async function saveFit(fit, note) {
  try {
    const res = await authFetch("/api/program/pattern-fit", { method: "POST", body: JSON.stringify({ fit, note }) });
    const data = await safeJson(res);
    if (res.ok) st.program = data;
  } catch (e) {
    /* ignore */
  }
}

async function restart() {
  const ok = await showAppConfirm("Start a new program? Your current plan and check-ins will be replaced.", { confirmLabel: "Start new", cancelLabel: "Keep this one" });
  if (!ok) return;
  intake.restart = true;
  st.program = null;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------------------------------------------------------------------------
// Finished
// ---------------------------------------------------------------------------

function renderComplete() {
  const p = st.program;
  const el = document.getElementById("program-state");
  const did = p.log.filter((e) => e.done === "yes").length;
  const withScore = p.log.filter((e) => e.connection);
  const first = p.intake && p.intake.baseline;
  const last = withScore.length ? withScore[withScore.length - 1].connection : null;
  const line = first && last ? `Your connection rating went from ${first} to ${last}.` : "";
  el.innerHTML = `
    <section class="prep-block prep-read pg-done">
      <small>Program complete</small>
      <h2>${escapeHtml((p.pattern && p.pattern.name) || "Well done")}</h2>
      <p>You did the step in ${did} of ${p.total} weeks. ${escapeHtml(line)}</p>
    </section>
    ${chartHtml(p)}
    <section class="dashboard-card prep-card">
      <h2 class="prep-h">What next?</h2>
      <p class="text-muted">If something still feels stuck, a real therapist can go deeper than an app can. You can bring a summary of your chats to them.</p>
      <div class="prep-actions">
        <button type="button" class="btn btn-gradient" id="pg-restart2">Start a new program</button>
        <a class="btn btn-ghost" href="chat.html?new=1">Keep talking in Coach Chat</a>
      </div>
    </section>`;
  document.getElementById("pg-restart2").addEventListener("click", restart);
}
