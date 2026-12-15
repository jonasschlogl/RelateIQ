// The partner's side of "Ask your partner": one question, one answer, no account.
// Public page. It shows who is asking, the question, and exactly what happens
// to the answer, before anything is sent.

document.addEventListener("DOMContentLoaded", load);

const root = () => document.getElementById("invite-state");
const token = () => new URLSearchParams(window.location.search).get("t") || "";

function note(title, text) {
  root().innerHTML = `<div class="tool-header"><h1>${escapeHtml(title)}</h1><p class="text-muted">${escapeHtml(text)}</p></div>`;
}

async function load() {
  if (!token()) return note("Nothing to show", "This link is missing its code.");
  try {
    const res = await fetch(`/api/public/invites/${encodeURIComponent(token())}`);
    const data = await safeJson(res);
    if (!res.ok) return note("Link not available", data.error || "This link isn't available.");
    if (data.answered) return note("Already answered", "This question has already been answered. Thank you.");
    render(data);
  } catch (e) {
    note("Something went wrong", "Couldn't load this right now. Please try again.");
  }
}

function render(data) {
  const from = escapeHtml(data.from || "Someone");
  root().innerHTML = `
    <div class="tool-header">
      <span class="section-tag">A question for you</span>
      <h1>${from} would like to hear from you</h1>
      <p class="text-muted">One question. Take a minute. You don't need an account.</p>
    </div>
    <section class="dashboard-card prep-card">
      <h2 class="prep-label" data-no-i18n>${escapeHtml(data.question)}</h2>
      <textarea id="inv-answer" rows="5" maxlength="800" placeholder="Write in your own words…" aria-label="Your answer"></textarea>
      <label class="prep-label" style="font-size:17px" for="inv-conn">How close do you feel to ${from} right now? <span class="text-muted">(optional)</span></label>
      <div class="hub-copy-row" style="align-items:center">
        <input id="inv-conn" type="range" min="1" max="10" value="5" style="flex:1 1 220px" aria-describedby="inv-conn-val" />
        <output id="inv-conn-val" style="font-weight:700;min-width:2ch">5</output>
        <label style="font-size:14px"><input id="inv-conn-on" type="checkbox" /> include</label>
      </div>
      <input id="inv-name" type="text" maxlength="30" placeholder="Your first name (optional)" aria-label="Your first name" />
      <p class="prep-note" style="font-size:14px">${from} will see your answer and the name you type, nothing else. Nothing is posted anywhere. RelationshipAI does not ask for your email.</p>
      <div class="form-error" id="inv-error" style="display:none;"></div>
      <div class="prep-actions"><button type="button" class="btn btn-gradient" id="inv-send">Send my answer</button></div>
    </section>`;
  const conn = document.getElementById("inv-conn");
  conn.addEventListener("input", () => {
    document.getElementById("inv-conn-val").textContent = conn.value;
    document.getElementById("inv-conn-on").checked = true;
  });
  document.getElementById("inv-send").addEventListener("click", () => send(data));
}

async function send(data) {
  const btn = document.getElementById("inv-send");
  const err = document.getElementById("inv-error");
  err.style.display = "none";
  const answer = document.getElementById("inv-answer").value.trim();
  if (answer.length < 2) {
    err.textContent = "Write a few words first.";
    err.style.display = "block";
    return;
  }
  btn.disabled = true;
  try {
    const res = await fetch(`/api/public/invites/${encodeURIComponent(token())}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        answer,
        connection: document.getElementById("inv-conn-on").checked ? Number(document.getElementById("inv-conn").value) : null,
        name: document.getElementById("inv-name").value.trim(),
      }),
    });
    const out = await safeJson(res);
    if (!res.ok) {
      err.textContent = out.error || "Couldn't send that. Please try again.";
      err.style.display = "block";
      btn.disabled = false;
      return;
    }
    root().innerHTML = `<div class="tool-header"><span class="section-tag">Sent</span><h1>Thank you</h1><p class="text-muted">${escapeHtml(data.from || "They")} will see what you wrote. That was kind of you.</p></div>
      <p class="prep-note" style="text-align:center"><a class="hub-link" href="https://relationshipaiadvice.com/">What is RelationshipAI?</a></p>`;
  } catch (e) {
    err.textContent = "Couldn't send that. Please check your connection and try again.";
    err.style.display = "block";
    btn.disabled = false;
  }
}
