// "What your coach knows": the notes the coach keeps (memory), your pattern from
// the program, what has worked for you (playbook), and the people it knows about.
// Everything here is read from existing endpoints; "Forget" uses /api/memory.

const MEMORY_SECTIONS = [
  ["facts", "About your situation"],
  ["themes", "What keeps coming up"],
  ["patterns", "How you tend to react"],
  ["preferences", "How you like to be coached"],
  ["openThreads", "In progress"],
];

let mem = null;

document.addEventListener("DOMContentLoaded", () => {
  requireAuth();
  load();
});

async function getJson(url) {
  try {
    const res = await authFetch(url);
    if (!res.ok) return null;
    return await safeJson(res);
  } catch (e) {
    return null;
  }
}

async function load() {
  const el = document.getElementById("know-state");
  const [m, prog, partners, pb] = await Promise.all([getJson("/api/memory"), getJson("/api/program"), getJson("/api/partners"), getJson("/api/playbook")]);
  mem = m;
  el.innerHTML = [patternCard(prog), '<div id="mem-card"></div>', worksCard(pb), peopleCard(partners)].join("");
  renderMemory();
  el.querySelector("#mem-card")?.addEventListener("click", onMemClick);
}

function patternCard(data) {
  const p = data && data.program && data.program.pattern;
  if (!p || !p.name) {
    return `<section class="dashboard-card prep-card hub-card-tight"><p class="hub-sub">Your pattern</p><h2 class="prep-label">Not mapped yet</h2><p class="hub-empty">The 6-week program starts by describing the cycle between you two. <a class="hub-link" href="program.html">Start it</a></p></section>`;
  }
  const fit = data.program.patternFit;
  const fitText = fit ? { yes: "You said this fits.", partly: "You said this fits partly.", no: "You said this does not fit." }[fit.fit] : "";
  const row = (label, text) => (text ? `<p><small>${escapeHtml(label)}</small><br>${escapeHtml(text)}</p>` : "");
  return `<section class="dashboard-card prep-card hub-pattern"><p class="hub-sub" style="color:var(--butter)">Your pattern</p><h3 data-no-i18n>${escapeHtml(p.name)}</h3>
    <p data-no-i18n>${escapeHtml(p.summary)}</p>
    ${row("You", p.you)}${row("They may", p.them)}${row("What sets it off", p.trigger)}${row("Early sign", p.earlySign)}
    <p>${fitText ? escapeHtml(fitText) + " " : ""}<a class="hub-link" href="program.html">Open your program</a></p></section>`;
}

function worksCard(pb) {
  if (!pb) return "";
  const worked = (pb.worked || []).slice(0, 5);
  const didnt = (pb.didntHelp || []).slice(0, 5);
  const list = (arr) => `<ul class="hub-list">${arr.map((e) => `<li class="hub-row"><p data-no-i18n>${escapeHtml(e.text)}</p></li>`).join("")}</ul>`;
  let body = "";
  if (worked.length) body += `<p class="hub-sub">Helped</p>${list(worked)}`;
  if (didnt.length) body += `<p class="hub-sub" style="margin-top:12px">Did not help</p>${list(didnt)}`;
  if (!body) body = `<p class="hub-empty">Nothing yet. When your coach suggests something small to try, save it to your Playbook and tell it how it went.</p>`;
  return `<section class="dashboard-card prep-card hub-card-tight"><h2 class="prep-label">What works for you</h2>${body}<p class="prep-note"><a class="hub-link" href="playbook.html">Open your Playbook</a></p></section>`;
}

function peopleCard(list) {
  if (!Array.isArray(list)) return "";
  const body = list.length
    ? `<ul class="hub-list">${list
        .map((p) => {
          const learned = p.learnedProfile ? ` <span class="hub-tag">learned</span>` : "";
          const line = [p.traits, p.attachmentStyle].filter(Boolean).join(" · ");
          return `<li class="hub-row"><p><strong data-no-i18n>${escapeHtml(p.name)}</strong>${learned}${line ? `<br><span class="text-muted" data-no-i18n>${escapeHtml(line)}</span>` : ""}</p></li>`;
        })
        .join("")}</ul>`
    : `<p class="hub-empty">No one yet. Add your partner in Partner Practice and the coach can play and understand them better.</p>`;
  return `<section class="dashboard-card prep-card hub-card-tight"><h2 class="prep-label">People it knows about</h2>${body}<p class="prep-note"><a class="hub-link" href="chat.html?mode=practice">Manage in Partner Practice</a></p></section>`;
}

function renderMemory() {
  const box = document.getElementById("mem-card");
  if (!box) return;
  if (!mem) {
    box.innerHTML = "";
    return;
  }
  let inner = "";
  if (mem.empty) {
    inner = `<p class="hub-empty">${mem.updating ? "Building your notes, check back in a minute." : "Nothing remembered yet. After a few conversations, notes will appear here."}</p>`;
  } else {
    MEMORY_SECTIONS.forEach(([key, label]) => {
      const items = (mem.sections && mem.sections[key]) || [];
      if (!items.length) return;
      inner += `<p class="hub-sub" style="margin-top:10px">${escapeHtml(label)}</p><ul class="hub-list">${items
        .map((i) => `<li class="hub-row"><p data-no-i18n>${escapeHtml(i.text)}</p><button type="button" class="hub-forget" data-section="${key}" data-id="${escapeHtml(i.id)}">Forget</button></li>`)
        .join("")}</ul>`;
    });
    inner += `<div class="hub-foot"><span class="text-muted" style="font-size:13.5px">Deleting a conversation does not delete its notes. Remove them here.</span><button type="button" class="btn btn-ghost btn-sm" data-forget-all="1">Forget everything</button></div>`;
  }
  box.innerHTML = `<section class="dashboard-card prep-card hub-card-tight"><h2 class="prep-label">Notes your coach keeps</h2>${inner}</section>`;
}

async function onMemClick(e) {
  const one = e.target.closest(".hub-forget");
  const all = e.target.closest("[data-forget-all]");
  if (one) {
    one.disabled = true;
    try {
      const res = await authFetch("/api/memory/forget", { method: "POST", body: JSON.stringify({ section: one.dataset.section, id: one.dataset.id }) });
      const data = await safeJson(res);
      if (res.ok) {
        mem = data;
        renderMemory();
      } else {
        one.disabled = false;
        one.textContent = "Try again";
      }
    } catch (err) {
      one.disabled = false;
      one.textContent = "Try again";
    }
  } else if (all) {
    const go = await showAppConfirm("Forget everything RelationshipAI remembers about you? Your conversations stay, but the coach starts fresh. This can't be undone.", { confirmLabel: "Forget everything", danger: true });
    if (!go) return;
    try {
      const res = await authFetch("/api/memory/clear", { method: "POST" });
      if (res.ok) {
        mem = await safeJson(res);
        renderMemory();
      }
    } catch (err) {
      /* leave the list as it is */
    }
  }
}
