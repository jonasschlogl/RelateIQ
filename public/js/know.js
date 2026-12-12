// "What your coach knows": the notes the coach keeps (memory), with a way to forget any of them.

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
  mem = await getJson("/api/memory");
  el.innerHTML = '<div id="mem-card"></div>';
  renderMemory();
  el.querySelector("#mem-card")?.addEventListener("click", onMemClick);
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
