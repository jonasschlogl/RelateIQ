// "Ask your partner": create a link with one question, see the answers.
// The partner's page is invite.html (public, no account).

let state = { questions: [], invites: [] };
let chosen = 0; // index into questions, -1 = write my own

document.addEventListener("DOMContentLoaded", () => {
  requireAuth();
  load();
});

const linkFor = (token) => `${window.location.origin}/invite.html?t=${token}`;
const fmt = (iso) => {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch (e) {
    return "";
  }
};

async function load() {
  const el = document.getElementById("ask-state");
  try {
    const res = await authFetch("/api/invites");
    const data = await safeJson(res);
    if (!res.ok) {
      el.innerHTML = `<p class="text-muted" style="text-align:center;">${escapeHtml(data.error || "Couldn't load this page.")}</p>`;
      return;
    }
    state = data;
    render();
    if (state.invites.some((i) => i.unseen)) authFetch("/api/invites/seen", { method: "POST" }).catch(() => {});
  } catch (e) {
    el.innerHTML = '<p class="text-muted" style="text-align:center;">Couldn\'t load this page.</p>';
  }
}

function render() {
  const el = document.getElementById("ask-state");
  const chips = state.questions
    .map((q, i) => `<button type="button" class="pb-choice${chosen === i ? " is-picked" : ""}" data-q="${i}" aria-pressed="${chosen === i}">${escapeHtml(q)}</button>`)
    .join("");
  const list = state.invites.length
    ? state.invites.map(card).join("")
    : `<p class="hub-empty">Nothing sent yet.</p>`;
  el.innerHTML = `
    <section class="dashboard-card prep-card">
      <h2 class="prep-label">Pick a question</h2>
      <div class="prep-outcome" style="margin:0" role="group" aria-label="Questions">${chips}
        <button type="button" class="pb-choice${chosen === -1 ? " is-picked" : ""}" data-q="-1" aria-pressed="${chosen === -1}">Write my own</button></div>
      ${chosen === -1 ? `<input type="text" id="ask-own" maxlength="200" placeholder="Your question" aria-label="Your question" />` : ""}
      <div class="form-error" id="ask-error" style="display:none;"></div>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="ask-create">Create the link</button></div>
      <p class="prep-note" style="font-size:14px">Your partner sees your first name and the question. You see their answer, and the name and closeness score if they add them. Nothing else is shared.</p>
    </section>
    <section class="dashboard-card prep-card"><h2 class="prep-label">Sent</h2>${list}</section>`;

  el.querySelectorAll("[data-q]").forEach((b) =>
    b.addEventListener("click", () => {
      chosen = Number(b.dataset.q);
      render();
      if (chosen === -1) document.getElementById("ask-own")?.focus();
    })
  );
  document.getElementById("ask-create").addEventListener("click", create);
  el.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copy(b)));
  el.querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => nativeShare(b)));
  el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => remove(b)));
}

function card(i) {
  if (i.answered) {
    const who = i.from ? escapeHtml(i.from) : "Your partner";
    return `<div class="hub-row" style="flex-direction:column"><p><strong data-no-i18n>${escapeHtml(i.question)}</strong></p>
      <div class="hub-answer"><p data-no-i18n>${escapeHtml(i.answer)}</p><small>${who} · ${escapeHtml(fmt(i.answeredAt))}${i.connection ? ` · feels ${i.connection}/10 close` : ""}</small></div>
      <button type="button" class="hub-forget" data-del="${escapeHtml(i.id)}">Remove</button></div>`;
  }
  const url = linkFor(i.token);
  const canShare = typeof navigator !== "undefined" && navigator.share;
  return `<div class="hub-row" style="flex-direction:column"><p><strong data-no-i18n>${escapeHtml(i.question)}</strong><br><span class="text-muted">Waiting · sent ${escapeHtml(fmt(i.createdAt))}</span></p>
    <div class="hub-copy-row" style="width:100%"><input type="text" readonly value="${escapeHtml(url)}" aria-label="Link" onfocus="this.select()" />
      <button type="button" class="btn btn-ghost btn-sm" data-copy="${escapeHtml(url)}">Copy link</button>
      ${canShare ? `<button type="button" class="btn btn-ghost btn-sm" data-share="${escapeHtml(url)}" data-q="">Share…</button>` : ""}
      <button type="button" class="hub-forget" data-del="${escapeHtml(i.id)}">Remove</button></div></div>`;
}

async function create() {
  const btn = document.getElementById("ask-create");
  const err = document.getElementById("ask-error");
  err.style.display = "none";
  const own = chosen === -1 ? (document.getElementById("ask-own")?.value || "").trim() : "";
  if (chosen === -1 && own.length < 8) {
    err.textContent = "Write a slightly longer question.";
    err.style.display = "block";
    return;
  }
  btn.disabled = true;
  try {
    const res = await authFetch("/api/invites", { method: "POST", body: JSON.stringify({ question: chosen === -1 ? own : state.questions[chosen] }) });
    const data = await safeJson(res);
    if (!res.ok) {
      err.textContent = data.error || "Couldn't create that.";
      err.style.display = "block";
      btn.disabled = false;
      return;
    }
    state.invites.unshift(data);
    chosen = 0;
    render();
  } catch (e) {
    err.textContent = "Couldn't create that. Please try again.";
    err.style.display = "block";
    btn.disabled = false;
  }
}

async function copy(btn) {
  const url = btn.dataset.copy;
  try {
    await navigator.clipboard.writeText(url);
    btn.textContent = "Copied";
  } catch (e) {
    const input = btn.parentElement.querySelector("input");
    if (input) input.select();
    btn.textContent = "Select and copy";
  }
  setTimeout(() => (btn.textContent = "Copy link"), 1800);
}

async function nativeShare(btn) {
  try {
    await navigator.share({ title: "A question for you", text: "I'd like to hear your answer to one question. It takes a minute, no account needed.", url: btn.dataset.share });
  } catch (e) {
    /* cancelled */
  }
}

async function remove(btn) {
  const ok = await showAppConfirm("Remove this? The link stops working and the answer is deleted.", { confirmLabel: "Remove", danger: true });
  if (!ok) return;
  try {
    const res = await authFetch(`/api/invites/${btn.dataset.del}`, { method: "DELETE" });
    if (res.ok) {
      state.invites = state.invites.filter((i) => i.id !== btn.dataset.del);
      render();
    }
  } catch (e) {
    /* leave it */
  }
}
