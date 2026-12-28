// The help card inside a chat: real contacts for the person's country, taken from help-data.js (checked by hand, never written by the AI).
// Shown when Coach marks a message as serious, or when the word list in safety.js catches it.
(function () {
  var KEY = "relateiq_help_country";
  var ZONES = { "Europe/London": "GB", "Europe/Belfast": "GB", "Europe/Dublin": "IE", "Europe/Berlin": "DE", "Europe/Busingen": "DE", "Europe/Vienna": "AT", "Europe/Zurich": "CH", "Europe/Paris": "FR", "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Africa/Ceuta": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Lisbon": "PT", "Atlantic/Madeira": "PT", "Atlantic/Azores": "PT", "Europe/Bratislava": "SK", "Europe/Prague": "CZ", "Europe/Warsaw": "PL", "Europe/Budapest": "HU", "Europe/Bucharest": "RO", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Copenhagen": "DK", "Europe/Helsinki": "FI", "Pacific/Auckland": "NZ", "Pacific/Chatham": "NZ" };
  var CA = /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton|Whitehorse|Yellowknife|Iqaluit|Glace_Bay|Goose_Bay|Thunder_Bay|Swift_Current|Dawson|Dawson_Creek|Fort_Nelson|Inuvik|Rankin_Inlet|Resolute|Cambridge_Bay|Nipigon|Rainy_River|Atikokan|Creston)$/;
  var US = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Menominee|Metlakatla|Yakutat|Indiana\/.*|Kentucky\/.*|North_Dakota\/.*)|Pacific\/Honolulu|US\/.*)$/;

  // Where the person is matters more than the language of their browser, so the time zone comes first.
  function guess() {
    var D = window.HELP_DATA;
    try { var s = localStorage.getItem(KEY); if (s && D.countries[s]) return s; } catch (e) {}
    var z = "";
    try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    if (ZONES[z]) return ZONES[z];
    if (/^Australia\//.test(z)) return "AU";
    if (CA.test(z)) return "CA";
    if (US.test(z)) return "US";
    if (z && z !== "UTC" && z.indexOf("Etc/") !== 0) return "OTHER";
    var r = ((navigator.language || "").split("-")[1] || "").toUpperCase();
    if (r === "UK") r = "GB";
    return D.countries[r] ? r : "OTHER";
  }

  function line(label, item) {
    var a = document.createElement("a");
    a.className = "hpc-row";
    a.href = "tel:" + item.tel;
    var t = document.createElement("span"); t.className = "hpc-l"; t.textContent = label;
    var n = document.createElement("b"); n.textContent = item.num;
    a.appendChild(t); a.appendChild(n);
    return a;
  }

  function build(kind) {
    var D = window.HELP_DATA;
    if (!D) return null;
    var c = D.countries[guess()] || D.countries.OTHER;
    var card = document.createElement("div");
    card.className = "help-inline";
    card.setAttribute("role", "note");
    var h = document.createElement("div");
    h.className = "hpc-h";
    h.textContent = kind === "violence" ? "You deserve to be safe" : "Talk to someone now";
    var p = document.createElement("p");
    p.textContent = kind === "violence" ? "These people help with exactly this. You can also just talk to them." : "Trained people, any time of day. You don't have to explain it perfectly.";
    card.appendChild(h); card.appendChild(p);
    var item = kind === "violence" ? c.abuse : c.crisis;
    if (item && item.v) card.appendChild(line(kind === "violence" ? "Helpline" : "Crisis line", item));
    else {
      var f = document.createElement("a");
      f.className = "hpc-row"; f.href = D.directory.url; f.target = "_blank"; f.rel = "noopener";
      var fl = document.createElement("span"); fl.className = "hpc-l"; fl.textContent = D.directory.label;
      var fb = document.createElement("b"); fb.textContent = "findahelpline.com";
      f.appendChild(fl); f.appendChild(fb); card.appendChild(f);
    }
    if (c.emergency && c.emergency.v) card.appendChild(line("In danger right now", c.emergency));
    var m = document.createElement("a");
    m.className = "hpc-more"; m.href = "help.html"; m.target = "_top"; m.textContent = "All help options, other countries";
    card.appendChild(m);
    return card;
  }

  window.HelpCard = { build: build, guess: guess };
})();
