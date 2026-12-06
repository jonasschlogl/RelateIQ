// Prepare a talk: one guided path for a conversation you are dreading.
// 1) say what it is, 2) see how it may land and what to open with (Pro talk
// plan), 3) rehearse it in Partner Practice, 4) come back and note how it went.
// It only uses existing APIs (/api/talks, /api/partners, /api/conversations),
// so plan limits are enforced on the server as everywhere else.

let prepState = { plan: "free", partners: [], talks: [] };
let prepBusy = false;

const OUTCOMES = {
  went_well: "It went well",
  mixed: "Mixed",
  didnt_go_well: "It was hard",
  not_yet: "Not yet",
};

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("logout-btn")?.addEventListener("click", logout);
  requireAuth();
  load();
});

async function load() {
  const el = document.getElementById("prep-state");
  try {
    const [meRes, partnersRes, talksRes] = await Promise.all([authFetch("/api/me"), authFetch("/api/partners"), authFetch("/api/talks")]);
    const me = await safeJson(meRes);
    const partners = await safeJson(partnersRes);
    const talks = await safeJson(talksRes);
    if (!meRes.ok) {
      el.innerHTML = `<p class="text-muted" style="text-align:center;">${escapeHtml(me.error || "Couldn't load this page.")}</p>`;
      return;
    }
    prepState = {
      plan: me.plan || "free",
      partners: Array.isArray(partners) ? partners.map((p) => ({ id: p.id, name: p.name })) : [],
      talks: talksRes.ok && Array.isArray(talks.talks) ? talks.talks : [],
    };
    renderStart({ topic: (new URLSearchParams(window.location.search).get("topic") || "").slice(0, 600) });
  } catch (e) {
    el.innerHTML = '<p class="text-muted" style="text-align:center;">Couldn\'t connect to the server.</p>';
  }
}

function isPro() {
  return prepState.plan === "premium";
}

function partnerName(id) {
  const p = prepState.partners.find((x) => x.id === id);
  return p ? p.name : "";
}

function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch (e) {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Step 1: what is the conversation?
// ---------------------------------------------------------------------------

function renderStart(prefill) {
  const el = document.getElementById("prep-state");
  const v = prefill || {};
  const partnerField = prepState.partners.length
    ? `<label class="prep-label" for="prep-who">Who is it with?</label>
       <select id="prep-who">
         ${prepState.partners.map((p) => `<option value="${escapeHtml(p.id)}"${v.partnerId === p.id ? " selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
       </select>`
    : `<p class="prep-note">To rehearse a talk, add the person first. It takes a minute, and you can start the plan now. <a href="chat.html?mode=practice">Add someone</a></p>`;
  el.innerHTML = `
    <section class="dashboard-card prep-card">
      <label class="prep-label" for="prep-topic">What do you need to talk about?</label>
      <textarea id="prep-topic" rows="4" maxlength="600" placeholder="e.g. I want to tell Sam I feel like I'm doing most of the planning and I'm getting tired of it">${escapeHtml(v.topic || "")}</textarea>
      ${partnerField}
      <label class="prep-label" for="prep-hope">What do you hope happens? <span class="text-muted">(optional)</span></label>
      <textarea id="prep-hope" rows="2" maxlength="400" placeholder="e.g. We find a way to share it more evenly">${escapeHtml(v.hope || "")}</textarea>
      <div class="form-error" id="prep-error" style="display:none;"></div>
      <div class="prep-actions">
        <button type="button" class="btn btn-gradient" id="prep-go">Get ready</button>
      </div>
    </section>
    <div id="prep-talks"></div>`;
  document.getElementById("prep-go").addEventListener("click", onGetReady);
  renderTalks();
}

function prepError(msg) {
  const e = document.getElementById("prep-error");
  if (!e) return;
  e.textContent = msg || "";
  e.style.display = msg ? "block" : "none";
}

function readStart() {
  return {
    topic: document.getElementById("prep-topic").value.trim(),
    partnerId: document.getElementById("prep-who")?.value || "",
    hope: document.getElementById("prep-hope").value.trim(),
  };
}

async function onGetReady() {
  if (prepBusy) return;
  prepError("");
  const input = readStart();
  if (input.topic.length < 8) {
    prepError("Tell me a bit more about what you need to talk about.");
    return;
  }
  if (!isPro()) {
    renderFree(input);
    return;
  }
  prepBusy = true;
  const btn = document.getElementById("prep-go");
  btn.disabled = true;
  btn.textContent = "Thinking…";
  try {
    const res = await authFetch("/api/talks", {
      method: "POST",
      body: JSON.stringify({
        topic: input.topic,
        hope: input.hope,
        partnerProfileId: input.partnerId || null,
        withName: partnerName(input.partnerId) || undefined,
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      if (data.upgrade) {
        prepState.plan = "free";
        renderFree(input);
        return;
      }
      prepError(data.error || "Couldn't build a plan right now. Please try again.");
      return;
    }
    prepState.talks = [data, ...prepState.talks.filter((t) => t.id !== data.id)];
    renderPlan(data);
  } catch (e) {
    prepError("Couldn't connect to the server.");
  } finally {
    prepBusy = false;
    btn.disabled = false;
    btn.textContent = "Get ready";
  }
}

// ---------------------------------------------------------------------------
// Step 2 + 3: the plan, then rehearse
// ---------------------------------------------------------------------------

function copyBtn(text) {
  return `<button type="button" class="btn btn-ghost btn-sm" data-copy="${escapeHtml(text)}">Copy</button>`;
}

function listHtml(items) {
  return `<ul class="prep-list">${items.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`;
}

function renderPlan(talk) {
  const el = document.getElementById("prep-state");
  const plan = talk.plan || {};
  const inputs = talk.inputs || {};
  const withName = inputs.withName && inputs.withName !== "them" ? inputs.withName : "";
  const reactions = Array.isArray(plan.reactions) ? plan.reactions : [];
  el.innerHTML = `
    <div class="prep-steps" aria-label="Steps">
      <span class="prep-step is-done">1 Talk</span><span class="prep-step is-on">2 Plan</span><span class="prep-step">3 Rehearse</span><span class="prep-step">4 After</span>
    </div>
    <section class="prep-block prep-read">
      <small>What it's really about</small>
      <p>${escapeHtml(plan.summary || talk.title || "")}</p>
      ${plan.goal ? `<p class="prep-goal"><b>Aim for:</b> ${escapeHtml(plan.goal)}</p>` : ""}
    </section>
    ${
      reactions.length
        ? `<section class="prep-block prep-react">
        <small>How ${withName ? escapeHtml(withName) : "they"} might react</small>
        ${reactions.map((r) => `<div class="prep-reaction"><p class="prep-they">${escapeHtml(r.reaction)}</p><p class="prep-you"><b>You:</b> ${escapeHtml(r.respond)}</p></div>`).join("")}
      </section>`
        : ""
    }
    ${
      plan.opening
        ? `<section class="prep-block prep-open">
        <div class="prep-open-head"><small>Start with this</small>${copyBtn(plan.opening)}</div>
        <p class="prep-quote">${escapeHtml(plan.opening)}</p>
      </section>`
        : ""
    }
    ${plan.keyPoints && plan.keyPoints.length ? `<section class="prep-block"><small>Then get across</small>${listHtml(plan.keyPoints)}</section>` : ""}
    ${
      (plan.avoid && plan.avoid.length) || plan.ifHeated
        ? `<section class="prep-block prep-avoid"><small>Steer clear of</small>${plan.avoid && plan.avoid.length ? listHtml(plan.avoid) : ""}${plan.ifHeated ? `<p class="prep-heated"><b>If it heats up:</b> ${escapeHtml(plan.ifHeated)}</p>` : ""}</section>`
        : ""
    }
    <section class="dashboard-card prep-card prep-next">
      <h2 class="prep-h">Want to say it out loud first?</h2>
      <p class="text-muted">${withName ? `${escapeHtml(withName)} is played by the AI, using what you've told me.` : "The AI plays the other person, using what you've told me."} It takes about five minutes.</p>
      <div class="form-error" id="prep-error" style="display:none;"></div>
      <div class="prep-actions">
        <button type="button" class="btn btn-gradient" id="prep-rehearse">Rehearse it</button>
        <button type="button" class="btn btn-ghost" id="prep-again">Start over</button>
      </div>
    </section>
    <div id="prep-talks"></div>`;
  wireCopy(el);
  document.getElementById("prep-again").addEventListener("click", () => renderStart());
  document.getElementById("prep-rehearse").addEventListener("click", () =>
    rehearse({ partnerId: inputs.partnerProfileId || "", topic: inputs.topic || talk.title || "", talkId: talk.id })
  );
  renderTalks(talk.id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderFree(input) {
  const el = document.getElementById("prep-state");
  el.innerHTML = `
    <div class="prep-steps" aria-label="Steps">
      <span class="prep-step is-done">1 Talk</span><span class="prep-step is-on">2 Plan</span><span class="prep-step">3 Rehearse</span><span class="prep-step">4 After</span>
    </div>
    <section class="dashboard-card prep-card prep-locked">
      <h2 class="prep-h">Your plan for this talk <span class="pb-lock">Pro</span></h2>
      <p class="text-muted">With Pro you get how the other person may react and what to say if they do, a first sentence in your own voice, and what to steer clear of. You can still rehearse it below.</p>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="prep-upgrade">See Pro</button></div>
    </section>
    <section class="dashboard-card prep-card prep-next">
      <h2 class="prep-h">Say it out loud first</h2>
      <p class="text-muted">The AI plays the other person so you can try the first words before the real thing. Your first rehearsal is free.</p>
      <div class="form-error" id="prep-error" style="display:none;"></div>
      <div class="prep-actions">
        <button type="button" class="btn btn-gradient" id="prep-rehearse">Rehearse it</button>
        <button type="button" class="btn btn-ghost" id="prep-again">Start over</button>
      </div>
    </section>`;
  document.getElementById("prep-upgrade").addEventListener("click", () => startCheckout("premium"));
  document.getElementById("prep-again").addEventListener("click", () => renderStart(input));
  document.getElementById("prep-rehearse").addEventListener("click", () => rehearse({ partnerId: input.partnerId, topic: input.topic, talkId: null }));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function rehearse({ partnerId, topic, talkId }) {
  if (prepBusy) return;
  prepError("");
  if (!partnerId) {
    prepError("Add the person you're talking to first, so I know who to play.");
    const err = document.getElementById("prep-error");
    if (err) err.insertAdjacentHTML("beforeend", ' <a href="chat.html?mode=practice">Add someone</a>');
    return;
  }
  prepBusy = true;
  const btn = document.getElementById("prep-rehearse");
  btn.disabled = true;
  btn.textContent = "Opening…";
  try {
    const res = await authFetch("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ mode: "practice", partnerProfileId: partnerId, scenario: String(topic).slice(0, 300) }),
    });
    const conv = await safeJson(res);
    if (!res.ok) {
      if (conv.upgradeRequired) {
        const go = await showAppConfirm(conv.error || "Your free rehearsal is used. Pro has unlimited rehearsals.", { confirmLabel: "See Pro", cancelLabel: "Not now" });
        if (go) startCheckout("premium");
      } else {
        prepError(conv.error || "Couldn't start the rehearsal.");
      }
      return;
    }
    if (talkId) {
      try {
        await authFetch(`/api/talks/${talkId}/link`, { method: "POST", body: JSON.stringify({ conversationId: conv.id }) });
      } catch (e) {
        /* the rehearsal still opens */
      }
    }
    window.location.href = `chat.html?c=${encodeURIComponent(conv.id)}`;
  } catch (e) {
    prepError("Couldn't connect to the server.");
  } finally {
    prepBusy = false;
    btn.disabled = false;
    btn.textContent = "Rehearse it";
  }
}

function wireCopy(root) {
  root.querySelectorAll("button[data-copy]").forEach((b) =>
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

// ---------------------------------------------------------------------------
// Step 4: how did it go (your earlier talks, Pro)
// ---------------------------------------------------------------------------

function renderTalks(exceptId) {
  const box = document.getElementById("prep-talks");
  if (!box) return;
  const list = prepState.talks.filter((t) => t.id !== exceptId).slice(0, 5);
  if (!isPro() || !list.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = `
    <section class="prep-block prep-history">
      <small>Your earlier talks</small>
      ${list
        .map((t) => {
          const done = t.status === "done" && t.outcome;
          const who = t.inputs && t.inputs.withName && t.inputs.withName !== "them" ? t.inputs.withName : "";
          return `<div class="prep-talk" data-id="${escapeHtml(t.id)}">
            <button type="button" class="prep-talk-open" data-open="${escapeHtml(t.id)}">
              <span class="prep-talk-title">${escapeHtml(t.title || "Talk")}</span>
              <span class="prep-talk-meta">${who ? escapeHtml(who) + " · " : ""}${escapeHtml(fmtDate(t.createdAt))}${done ? " · " + escapeHtml(OUTCOMES[t.outcome] || "") : ""}</span>
            </button>
            ${
              done
                ? ""
                : `<div class="prep-outcome" role="group" aria-label="How did it go?"><span class="prep-outcome-q">How did it go?</span>
                ${["went_well", "mixed", "didnt_go_well"].map((k) => `<button type="button" class="pb-choice" data-outcome="${k}" data-talk="${escapeHtml(t.id)}">${OUTCOMES[k]}</button>`).join("")}</div>`
            }
          </div>`;
        })
        .join("")}
    </section>`;
  box.querySelectorAll("[data-open]").forEach((b) =>
    b.addEventListener("click", () => {
      const t = prepState.talks.find((x) => x.id === b.dataset.open);
      if (t) renderPlan(t);
    })
  );
  box.querySelectorAll("[data-outcome]").forEach((b) =>
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        const res = await authFetch(`/api/talks/${b.dataset.talk}/outcome`, { method: "POST", body: JSON.stringify({ outcome: b.dataset.outcome }) });
        const data = await safeJson(res);
        if (res.ok) {
          prepState.talks = prepState.talks.map((t) => (t.id === data.id ? data : t));
          renderTalks(exceptId);
        }
      } catch (e) {
        b.disabled = false;
      }
    })
  );
}
