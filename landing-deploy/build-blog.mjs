// Static site generator for the RelationshipAI landing page (blog + languages).
//
//   blog-posts/*.md            ->  ../landing-page/blog/index.html
//                                  ../landing-page/blog/<slug>/index.html
//   blog-posts/<code>/*.md     ->  ../landing-page/<code>/blog/...   (translated posts)
//   i18n/<code>.json           ->  ../landing-page/<code>/index.html  (translated home page)
//   + "From the blog" block on every home page, language switcher, hreflang tags
//   + ../landing-page/sitemap.xml
//
// No dependencies, plain Node. Runs automatically before every deploy
// (see "build" in wrangler.jsonc), and can also be run by hand: node build-blog.mjs
//
// English is the source. Another language is just data:
//   1. add it to i18n/langs.json
//   2. add i18n/<code>.json   ( { "English text": "Translated text", ... } )
//   3. optionally add blog-posts/<code>/<same file name>.md with translated text
// Anything that is not translated yet simply stays English.
//
// Helper commands:
//   node build-blog.mjs --extract     writes i18n/_source.json (every English text that can be translated)
//   node build-blog.mjs --check       lists missing translations per language
//
// A post is a Markdown file with a small header:
//
//   ---
//   title: How to fix a relationship
//   date: 2026-10-06
//   description: One or two sentences for Google and for the blog cards.
//   tags: relationship advice, communication
//   seo_title: optional short <title> for Google (max 60 chars, keyword first); the H1 stays `title`
//   slug: optional-url-name        (translated posts: ASCII letters, digits and dashes only)
//   draft: true                    (optional: draft posts are not published)
//   ---
//   Your text here ...

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractSegments, translateHtml } from "./i18n/translate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LANDING = process.env.LANDING_DIR || path.resolve(HERE, "../landing-page");
const POSTS_DIR = process.env.POSTS_DIR || path.join(HERE, "blog-posts");
const I18N_DIR = path.join(HERE, "i18n");

const INSTAGRAM = "https://www.instagram.com/relationshipai_/";

import { page as shellPage, checker as checkerWidget } from "./shell.mjs";
const CONFIG = {
  domain: "relationshipaiadvice.com",
  siteName: "RelationshipAI",
  umami: "62eda2bd-4092-439e-9668-755fa2ca5aea",
  staticPages: ["", "coach-chat/", "partner-practice/", "together/", "about/", "contact/", "pricing/", "faq/", "early-access/", "start/", "method/", "privacy/", "terms/", "blog/topic/attachment-styles/", "blog/topic/communication/", "blog/topic/conflict/", "blog/topic/repairing-a-relationship/", "blog/topic/overthinking/", "quiz/", "quiz/attachment-style/", "quiz/love-language/", "quiz/fight-style/", "quiz/overthinker/", "quiz/relationship-needs/", "quiz/comfort-style/", "quiz/apology-style/", "quiz/toxic-relationship/", "quiz/losing-interest/", "quiz/codependency/", "quiz/love-bombing/", "quiz/losing-feelings/", "quiz/am-i-toxic/"],
  cssVersion: "26",
  jsVersion: "21",
};
const SITE = `https://${CONFIG.domain}`;

// ---------------------------------------------------------------- English UI texts
// Every text below can be translated: add the same English text as a key in i18n/<code>.json.
const EN = {
  features: "Features",
  pricing: "Pricing",
  blog: "Blog",
  faq: "FAQ",
  cta: "Try it free",
  menu: "Menu",
  language: "Language",
  disclaimer:
    "RelationshipAI is an AI tool for personal growth and does not replace professional psychological or therapeutic care. If you're in a crisis, please contact a professional or a helpline in your country.",
  privacy: "Privacy",
  terms: "Terms",
  blogTitle: "Relationship Advice & Tips from an AI Coach | RelationshipAI Blog",
  blogDesc:
    "Practical relationship advice: how to communicate better, fix relationship problems and have the hard conversations. Inspired by the Gottman Method, attachment theory and Nonviolent Communication.",
  blogTag: "The blog",
  blogH1: "Relationship advice you can use tonight",
  blogSub: "Practical guides on communication, conflict and connection, drawing on methods real therapists use.",
  blogEmpty: "New articles are on the way.",
  bannerH2: "Ready for a clearer head?",
  bannerP: "Talk it through with Coach Chat, or sit down with your partner in Together. Free to start, no card needed.",
  readArticle: "Read article",
  minRead: "{n} min read",
  back: "← All articles",
  keepReading: "Keep reading",
  articleNote:
    "This article is general information for personal growth and not a substitute for professional advice. If you feel unsafe in your relationship, please contact a local support service or helpline.",
  ctaH2: "Want help applying this to your own relationship?",
  ctaP: "Talk it through in Coach Chat, then have the real conversation with your partner in Together. Free to start, no card needed.",
  ctaIg: "Or get daily tips on",
  homeTag: "From the blog",
  homeH2: "Relationship advice, tips & guides",
  homeP: "Fresh, practical articles on communication, conflict and connection.",
  seeAll: "See all articles",
  by: "By",
  tocTitle: "In this article",
  moreArticles: "More articles",
  shareLabel: "Share this article",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  adCoachTitle: "A coach that knows your story",
  adCoachText: "Talk it through any time, even at 2am.",
  adPracticeTitle: "Rehearse the hard talk",
  adPracticeText: "Practice with an AI that plays your partner. Completely private.",
  adNote: "Free to start · No card needed",
  adTogetherTitle: "Talk it through together",
  adTogetherText: "A live talk with your partner and a calm AI mediator.",
  ctaMore: "See how Together works",
  glance: "At a glance",
  updated: "Updated",
  sayTry: "Try saying",
  sayInstead: "Instead of",
  copy: "Copy",
  copied: "Copied",
  sayPractice: "Practice saying it",
  faqTitle: "Quick answers",
  shareTitle: "Found this useful? Share it",
  authorRole: "Founder of RelationshipAI",
  authorBio: "I'm Jonáš, founder of RelationshipAI. A calm second perspective once changed how my partner and I handle hard conversations, so I write the guide I wish I'd had: research-based, practical, and honest about its limits.",
  authorHow: "Every guide starts from peer-reviewed research and the methods couples therapists use. Every number is checked against its source ({n} in this guide), and where I add my own opinion, I say so. I'm not a therapist, and when a topic needs one, I'll tell you.",
  authorHowNoN: "Every guide starts from peer-reviewed research and the methods couples therapists use. Every number is checked against its source, and where I add my own opinion, I say so. I'm not a therapist, and when a topic needs one, I'll tell you.",
  howWeWrite: "How we write and check our articles",
  aboutAuthor: "About the author",
};
const AUTHOR = "Jonáš Schlögl";
// Pre-made narration (Kokoro TTS, generated by _generator/make_audio.py). English posts only.
const AUDIO_MAN = fs.existsSync(path.join(HERE, "audio-manifest.json")) ? JSON.parse(fs.readFileSync(path.join(HERE, "audio-manifest.json"), "utf8")) : {};
const audioOf = (ctx, p) => (!ctx.prefix && AUDIO_MAN[p.slug] && fs.existsSync(path.join(LANDING, "audio/blog", `${p.slug}.mp3`)) ? AUDIO_MAN[p.slug] : null);
// which tool the sidebar card promotes, per article (default: Coach Chat)
const AD_BY_POST = {};
const APP_SIGNUP = "https://app.relationshipaiadvice.com/register.html";

// Texts used by landing.js (the waitlist dialog and the mobile helpers).
const JS_TEXTS = [
  "What's included",
  "Hide details",
  "We open soon. Want a heads-up?",
  "RelationshipAI isn't open just yet. Leave your email and we'll write to you once, the day it opens. Your click already helps us decide how fast to open.",
  "Email address",
  "Notify me",
  'One email when we open. No spam. See our <a href="/privacy.html">privacy notice</a>.',
  "<strong>You're on the list.</strong> We'll email you once, when RelationshipAI opens. Thank you for being early.",
  "Not now",
  "Close",
  "Thank you",
  "Please enter a valid email address.",
  "Sorry, that didn't go through. Please try again in a moment.",
  "vs. AI chatbot",
  "vs. couples therapy",
  "swipe",
  "Show all {n} questions",
  "Show fewer questions",
];

// ---------------------------------------------------------------- languages
// English only: translations stay in i18n/ but are not built. To bring languages back, restore the line below.
// const LANGS = fs.existsSync(path.join(I18N_DIR, "langs.json")) ? JSON.parse(fs.readFileSync(path.join(I18N_DIR, "langs.json"), "utf8")) : [];
// Blog posts are translated only into these languages (the ones Google shows the most).
// Translated home pages stay off: the translated blogs link to the English home page.
const BLOG_LANGS = ["es", "sv", "ro", "fi", "nl"];
const TRANSLATED_HOME = false;
const LANGS = (fs.existsSync(path.join(I18N_DIR, "langs.json")) ? JSON.parse(fs.readFileSync(path.join(I18N_DIR, "langs.json"), "utf8")) : []).filter((l) => BLOG_LANGS.includes(l.code));
const EN_LANG = { code: "en", htmlLang: "en", hreflang: "en", name: "English", short: "EN", locale: "en-GB" };

function loadDict(code) {
  const f = path.join(I18N_DIR, `${code}.json`);
  if (!fs.existsSync(f)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(f, "utf8"));
    const d = {};
    for (const [k, v] of Object.entries(raw)) d[k.replace(/\s+/g, " ").trim()] = v;
    return d;
  } catch (e) {
    console.warn(`WARNING: i18n/${code}.json is not valid JSON, ${code} skipped: ${e.message}`);
    return null;
  }
}

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// like esc(), but leaves entities that are already there (&amp;, &#39; ...) alone
const attr = (s) => String(s).replace(/&(?!#?[a-zA-Z0-9]+;)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fmtDate = (iso, locale) => new Date(iso + "T12:00:00Z").toLocaleDateString(locale || "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function parseFrontMatter(raw) {
  const m = raw.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "").replace(/\\"/g, '"');
  }
  return { meta, body: m[2] };
}

// ------------------------------------------------------- tiny Markdown -> HTML
function inline(text) {
  let s = esc(text);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
    const external = /^https?:\/\//i.test(u) && !u.includes(CONFIG.domain);
    return `<a href="${u}"${external ? ' target="_blank" rel="noopener nofollow"' : ""}>${t}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
  return s;
}

// ----- "what to say" lines: copyable script cards
const QUOTE_RE = /^["\u201c][^"\u201c\u201d]{12,}["\u201d]\.?$/;
const SAY_RE = /^(Try|Try saying|Say|Say it simply|Instead of|You could say|Ask|Something like)\s*:\s*(["\u201c].{8,}["\u201d]\.?)$/i;
const unq = (q) => q.trim().replace(/\.$/, "").replace(/^["\u201c]|["\u201d]$/g, "");
function sayCard(q, label, actions = true) {
  const t = unq(q);
  return `<div class="say"><span class="say-k">${esc(label)}</span><p class="say-q">\u201c${inline(t)}\u201d</p>${actions ? `<div class="say-a"><button type="button" class="say-copy" data-copy="${attr(t)}" data-done="${attr(EN.copied)}">${esc(EN.copy)}</button><a class="say-try" href="/partner-practice/" data-umami-event="blog-say-practice">${esc(EN.sayPractice)} \u2192</a></div>` : ""}</div>`;
}
function swapCard(a, b) {
  const x = unq(a), y = unq(b);
  return `<div class="say say-swap"><div class="say-row say-bad"><span class="say-k">${esc(EN.sayInstead)}</span><p class="say-q">\u201c${inline(x)}\u201d</p></div><div class="say-row say-good"><span class="say-k">${esc(EN.sayTry)}</span><p class="say-q">\u201c${inline(y)}\u201d</p><div class="say-a"><button type="button" class="say-copy" data-copy="${attr(y)}" data-done="${attr(EN.copied)}">${esc(EN.copy)}</button><a class="say-try" href="/partner-practice/" data-umami-event="blog-say-practice">${esc(EN.sayPractice)} \u2192</a></div></div></div>`;
}

// lines inside a paragraph: 'Try: "..."' or 'Instead of "...", try "..."' are lifted out into cards
const INLINE_SAY = /(^|[.!?]\s+|["\u201d]\s+|\*\*\s+)((?:try(?: something like| saying)?|say(?: it simply| to your partner| something like)?|you (?:could|can) say|something like|for example)\s*:?\s*)["\u201c]([^"\u201c\u201d]{12,260})["\u201d][.,]?/i;
const INLINE_SWAP = /(^|[.!?]\s+)instead of\s*:?\s*["\u201c]([^"\u201c\u201d]{8,200})["\u201d],?\s*try(?: saying)?\s*:?\s*["\u201c]([^"\u201c\u201d]{8,260})["\u201d][.,]?/i;
function sayInline(para, depth = 0) {
  if (depth > 2) return `<p>${inline(para)}</p>`;
  const sw = para.match(INLINE_SWAP), sy = para.match(INLINE_SAY);
  const m = sw && (!sy || sw.index <= sy.index) ? sw : sy;
  if (!m) return `<p>${inline(para)}</p>`;
  const start = m.index + m[1].length, end = m.index + m[0].length;
  const before = para.slice(0, start).trim(), after = para.slice(end).trim();
  const card = m === sw ? swapCard(`"${m[2]}"`, `"${m[3]}"`) : sayCard(`"${m[3]}"`, EN.sayTry, true);
  return (before ? `<p>${inline(before)}</p>` : "") + card + (after ? sayInline(after, depth + 1) : "");
}

// ----- rich blocks inside articles
// :::chart Title            :::stats              :::tool practice         :::read
// Label | 64 | 64%          64% | of daters ...    Optional custom title    /blog/slug/ | Title | note
// source: Name, year        source: Name, year     :::                      :::
// :::                       :::
function richBlock(kind, arg, body) {
  const SRC_RE = /^(source|sources|fuente|fuentes|k\u00e4lla|k\u00e4llor|sursa|surse|l\u00e4hde|l\u00e4hteet|bron|bronnen)\s*:/i;
  const src = body.find((l) => SRC_RE.test(l));
  const rows = body.filter((l) => !SRC_RE.test(l)).map((l) => l.split("|").map((c) => c.trim()));
  const srcHtml = src ? `<figcaption class="rb-src">${inline(src.charAt(0).toUpperCase() + src.slice(1))}</figcaption>` : "";
  if (kind === "chart") {
    const max = Math.max(...rows.map((r) => parseFloat(r[1]) || 0), 1);
    const bars = rows.map((r) => {
      const v = parseFloat(r[1]) || 0;
      return `<div class="rb-bar"><span class="rb-l">${inline(r[0])}</span><span class="rb-t"><span class="rb-f" style="width:${Math.max(2, Math.round((v / max) * 100))}%"></span></span><b class="rb-v">${esc(r[2] || r[1])}</b></div>`;
    }).join("");
    return `<figure class="rb rb-chart">${arg ? `<p class="rb-h">${inline(arg)}</p>` : ""}<div class="rb-bars">${bars}</div>${srcHtml}</figure>`;
  }
  if (kind === "stats") {
    return `<figure class="rb rb-stats">${arg ? `<p class="rb-h">${inline(arg)}</p>` : ""}<div class="rb-grid">${rows.map((r) => `<div class="rb-stat"><b>${esc(r[0])}</b><span>${inline(r.slice(1).join(" | "))}</span></div>`).join("")}</div>${srcHtml}</figure>`;
  }
  if (kind === "check") {
    // :::check Title / "question | yes|no" (the answer that counts) / "0-1 | Result title | text" / :::
    const RES = /^\d+\s*(-\s*\d+|\+)$/;
    const kick = rows.find((r) => /^kicker:/i.test(r[0]));
    const qs = rows.filter((r) => !RES.test(r[0]) && !/^kicker:/i.test(r[0]));
    const rs = rows.filter((r) => RES.test(r[0]));
    const items = qs.map((r, n) => `<li data-flag="${/^n/i.test(r[1] || "yes") ? "no" : "yes"}"><span class="chk-q">${inline(r[0])}</span><span class="chk-a"><button type="button" data-v="yes" aria-pressed="false">Yes</button><button type="button" data-v="no" aria-pressed="false">No</button></span></li>`).join("");
    const results = rs.map((r) => { const m = r[0].match(/^(\d+)\s*(?:-\s*(\d+)|\+)$/); return `<div class="chk-r" data-min="${m[1]}" data-max="${m[2] || 99}" hidden><p class="chk-rh">${inline(r[1] || "")}</p><p>${inline(r.slice(2).join(" | "))}</p></div>`; }).join("");
    return `<aside class="chk" data-umami-event="blog-check"><span class="chk-k">${kick ? esc(kick[0].replace(/^kicker:\s*/i, "")) : "Quick check"}</span><p class="chk-h">${inline(arg)}</p><ol>${items}</ol><p class="chk-wait">Answer every question to see your result.</p>${results}<button type="button" class="chk-reset" hidden>Start over</button></aside>`;
  }
  if (kind === "tool") {
    const k = TOOL[arg] ? arg : "coach";
    return toolCardHtml(k, "mid", body[0] ? inline(body[0]) : "");
  }
  // read: related articles, placed mid-article
  return `<aside class="rb rb-read"><p class="rb-h">${inline(arg || "Related")}</p><ul>${rows.map((r) => `<li><a href="${attr(r[0])}">${inline(r[1] || r[0])}</a>${r[2] ? `<span>${inline(r[2])}</span>` : ""}</li>`).join("")}</ul></aside>`;
}

function markdown(src) {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const headings = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    // rich blocks: :::chart, :::stats, :::tool, :::read (closed by a line with only :::)
    const bk = line.match(/^:::(chart|stats|tool|read|check)\s*(.*)$/);
    if (bk) {
      const body = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i])) { if (lines[i].trim()) body.push(lines[i].trim()); i++; }
      i++;
      out.push(richBlock(bk[1], bk[2].trim(), body));
      continue;
    }
    // ![alt](src "caption") on its own line becomes a figure (photo, infographic or chart image)
    const im = line.match(/^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)\s*$/);
    if (im) {
      out.push(`<figure class="article-fig article-img"><img src="${attr(im[2])}" alt="${attr(im[1])}" loading="lazy" decoding="async" />${im[3] ? `<figcaption>${inline(im[3])}</figcaption>` : ""}</figure>`);
      i++; continue;
    }
    if (/^```/.test(line)) {
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
      continue;
    }
    // headings (# and ## both become h2: the post title is the only h1)
    let m = line.match(/^(#{1,4})\s+(.*)$/);
    if (m) {
      const level = m[1].length <= 2 ? 2 : m[1].length;
      const id = slugify(m[2]);
      headings.push({ level, id, text: m[2] });
      out.push(`<h${level} id="${id}">${inline(m[2])}</h${level}>`);
      i++; continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { out.push("<hr />"); i++; continue; }
    // GitHub-style table: | a | b | followed by |---|---|
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line); i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(`<div class="table-scroll"><table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      // "> **Example: ...**" becomes a scenario box, "> **Why it works**" an explainer box
      const bm = buf[0].match(/^\*\*(Example|Why (?:it|this) works)([^*]*)\*\*\s*(.*)$/i);
      if (bm) {
        const kind = /^example/i.test(bm[1]) ? "scenario" : "why";
        const title = (bm[1] + bm[2]).replace(/:\s*$/, "").trim();
        const paras = []; let cur = [bm[3]];
        for (const l of buf.slice(1)) { if (!l.trim()) { paras.push(cur.join(" ").trim()); cur = []; } else cur.push(l); }
        paras.push(cur.join(" ").trim());
        const body = paras.filter(Boolean).map((t) => {
          const q = t.match(/^(Try|Instead of)\s*:\s*(["\u201c].+["\u201d]\.?)$/i);
          return q ? sayCard(q[2], /^instead/i.test(q[1]) ? EN.sayInstead : EN.sayTry, !/^instead/i.test(q[1])) : `<p>${inline(t)}</p>`;
        }).join("");
        const ic = kind === "scenario"
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
          : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
        out.push(`<aside class="xbox x-${kind}"><p class="xbox-k">${ic}<span>${inline(title)}</span></p>${body}</aside>`);
        continue;
      }
      out.push(`<blockquote>${inline(buf.join(" "))}</blockquote>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ""));
      // a list made only of quoted lines becomes a stack of copyable lines
      if (items.length > 1 && items.every((t) => QUOTE_RE.test(t.trim()))) { out.push(`<div class="say-stack">${items.map((t) => sayCard(t.trim(), EN.sayTry, true)).join("")}</div>`); continue; }
      out.push("<ul>" + items.map((t) => `<li>${inline(t)}</li>`).join("") + "</ul>");
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push("<ol>" + items.map((t) => `<li>${inline(t)}</li>`).join("") + "</ol>");
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|>|```|\s*[-*]\s+|\s*\d+[.)]\s+|-{3,}\s*$)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { i++; continue; }
    const para = buf.join(" ").trim();
    // "Instead of: ..." followed by "Try: ..." becomes one before/after card
    const sm = para.match(SAY_RE);
    if (sm && /^instead of/i.test(sm[1])) {
      let j = i; while (j < lines.length && !lines[j].trim()) j++;
      const next = j < lines.length ? lines[j].trim().match(SAY_RE) : null;
      if (next && !/^instead of/i.test(next[1])) { out.push(swapCard(sm[2], next[2])); i = j + 1; continue; }
    }
    if (sm) { out.push(sayCard(sm[2], /^instead of/i.test(sm[1]) ? EN.sayInstead : EN.sayTry, !/^instead of/i.test(sm[1]))); continue; }
    if (QUOTE_RE.test(para) && para.length < 420) { out.push(sayCard(para, EN.sayTry, true)); continue; }
    const lab = para.match(/^\*\*([^*]{3,80})\*\*\s*(["\u201c][^"\u201c\u201d]{12,}["\u201d]\.?)$/);
    if (lab) { out.push(sayCard(lab[2], lab[1].replace(/[.:]$/, ""), true)); continue; }
    out.push(sayInline(para));
  }
  return { html: out.join("\n"), headings };
}

// ------------------------------------------------------------ blog images
// Each post has three illustrations: /img/blog/<file-name>-1.svg (also the card thumbnail and the share image),
// -2.svg and -3.svg (placed inside the article). Translated posts use the same images (same file name).
const IMG_DIR = path.join(LANDING, "img", "blog");
const IMG_V = "8"; // bump when the illustrations change (cache busting)
// photos (.jpg, from Pexels) win over the older illustrations (.svg) when both exist
const imgExt = (key) => (fs.existsSync(path.join(IMG_DIR, `${key}-1.jpg`)) ? "jpg" : "svg");
const imgFile = (key, n, ext = imgExt(key)) => `/img/blog/${key}-${n}.${ext}${ext === "png" ? "" : `?v=${IMG_V}`}`;
const hasImgs = (key) => fs.existsSync(path.join(IMG_DIR, `${key}-1.jpg`)) || fs.existsSync(path.join(IMG_DIR, `${key}-1.svg`));
// Optional alt text for in-article images (e.g. infographics): blog-posts/_figure-alts.json { "<file-name>-2": "..." }
const FIG_ALTS = (() => { try { return JSON.parse(fs.readFileSync(path.join(POSTS_DIR, "_figure-alts.json"), "utf8")); } catch (_) { return {}; } })();
const figAlt = (key, n) => String(FIG_ALTS[`${key}-${n}`] || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// WebP sources (600w and 1200w) when they exist next to the jpg; the jpg stays as fallback
const SIZES = "(max-width: 640px) 100vw, 760px";
const pic = (key, n, img, sizes = SIZES) => {
  const w = path.join(IMG_DIR, `${key}-${n}-600.webp`);
  if (imgExt(key) !== "jpg" || !fs.existsSync(w)) return img;
  return `<picture><source type="image/webp" srcset="/img/blog/${key}-${n}-600.webp?v=${IMG_V} 600w, /img/blog/${key}-${n}.webp?v=${IMG_V} 1200w" sizes="${sizes}" />${img}</picture>`;
};
const figure = (key, n) => `<figure class="article-fig">${pic(key, n, `<img src="${imgFile(key, n)}" alt="${figAlt(key, n)}" width="800" height="450" loading="lazy" decoding="async" />`)}</figure>`;
// put illustration 2 and 3 before the headings at one third and two thirds of the article
// free checker widget (English posts with `checker: <tone|apology|fight|passive>`), placed before the first H2
function withChecker(ctx, p, html) {
  if (!p.checker || ctx.prefix) return html;
  html = html.replace(/<aside class="tool-card tc-check">[\s\S]*?<\/aside>\n?/g, ""); // the live widget replaces the static Message check card
  const i = html.search(/<h2[\s>]/);
  if (i < 0) return html;
  return html.slice(0, i) + checkerWidget(p.checker.trim(), `blog-${p.checker.trim()}`) + "\n" + html.slice(i);
}
function withImages(p, ctx = {}) {
  if (!hasImgs(p.key)) return p.html;
  const at = [...p.html.matchAll(/<h2[\s>]/g)].map((m) => m.index);
  if (at.length < 3) return p.html;
  const i1 = Math.max(1, Math.round(at.length / 3)), i2 = Math.min(at.length - 1, Math.max(i1 + 1, Math.round((at.length * 2) / 3)));
  const pos = [[at[i1], 2], [at[i2], 3]].sort((a, b) => b[0] - a[0]);
  let h = p.html;
  // English-text infographics are left out of translated posts
  const skip = (n) => ctx.prefix && /infographic/i.test(FIG_ALTS[`${p.key}-${n}`] || "");
  for (const [idx, n] of pos) if (!skip(n)) h = h.slice(0, idx) + figure(p.key, n) + "\n" + h.slice(idx);
  return h;
}

// ------------------------------------------------------------ load the posts
// dir: folder with the .md files. englishByKey: used to inherit the date of a translated post.
function loadPosts(dir, englishByKey) {
  if (!fs.existsSync(dir)) return [];
  const posts = [];
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".md") || file.startsWith("_")) continue;
    try {
      const raw = fs.readFileSync(path.join(dir, file), "utf8");
      const { meta, body } = parseFrontMatter(raw);
      if (/^(true|yes|1)$/i.test(meta.draft || "")) { console.log(`skip draft: ${file}`); continue; }
      const key = file.replace(/\.md$/, "");
      const en = englishByKey && englishByKey.get(key);
      if (englishByKey && !en && fs.existsSync(path.join(POSTS_DIR, file))) { console.log(`skip translation of draft: ${file}`); continue; }
      if (englishByKey && !en) throw new Error("no English post with this file name");
      if (!meta.title) throw new Error("missing 'title:'");
      const date = meta.date || (en && en.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error("missing or invalid 'date:' (use YYYY-MM-DD)");
      const slug = slugify(meta.slug || key.replace(/^\d{4}-\d{2}-\d{2}-/, "")) || (en && en.slug);
      const { html } = markdown(body);
      const words = body.split(/\s+/).filter(Boolean).length;
      const tags = (meta.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
      const description = meta.description || body.replace(/[#*_>`\[\]()-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 155);
      const updated = /^\d{4}-\d{2}-\d{2}$/.test(meta.updated || "") ? meta.updated : null;
      posts.push({ key, slug, title: meta.title, seoTitle: meta.seo_title || null, checker: meta.checker || null, date, updated, description, tags, html, minutes: Math.max(1, Math.round(words / 210)) });
    } catch (e) {
      console.warn(`WARNING: skipped ${dir}/${file}: ${e.message}`);
    }
  }
  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
  return posts;
}

// ------------------------------------------------------------------ context per language
// ctx = { lang, T(englishText) -> text, prefix ("" or "/sv"), posts, locale }
function makeCtx(lang, dict, posts) {
  const T = (en) => {
    if (!dict) return en;
    const k = en.replace(/\s+/g, " ").trim();
    const v = dict[k];
    return typeof v === "string" && v ? v : en;
  };
  const prefix = lang.code === "en" ? "" : `/${lang.code}`;
  const hasHome = lang.code === "en" || (TRANSLATED_HOME && !!dict);
  return { lang, dict, T, prefix, homePrefix: hasHome ? prefix : "", hasHome, posts, locale: lang.locale };
}

let ctxList = []; // languages that are live (have a dictionary or posts)

// ------------------------------------------------------------------ language switcher
const GLOBE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z"/></svg>`;
const liveLangs = () => [EN_LANG, ...ctxList.map((c) => c.lang)];

// targets: { [code]: url } for every language incl. "en"
function switcher(current, targets, ctx) { return ""; } // language switcher disabled (English only)
function switcherOld(current, targets, ctx) {
  const items = liveLangs()
    .filter((l) => targets[l.code])
    .map(
      (l) =>
        `<li><a href="${targets[l.code]}" hreflang="${l.hreflang}" lang="${l.htmlLang}"${l.code === current.code ? ' aria-current="true"' : ""} data-umami-event="lang-${l.code}">${l.name}</a></li>`
    )
    .join("");
  return `<details class="lang-switch"><summary aria-label="${attr(ctx.T(EN.language))}">${GLOBE}<span>${current.short}</span></summary><ul class="lang-list">${items}</ul></details>`;
}

function alternatesHtml(targets) {
  const links = [];
  for (const l of liveLangs()) if (targets[l.code]) links.push(`<link rel="alternate" hreflang="${l.hreflang}" href="${SITE}${targets[l.code]}" />`);
  if (targets.en) links.push(`<link rel="alternate" hreflang="x-default" href="${SITE}${targets.en}" />`);
  return links.length > 2 ? links.join("\n  ") : "";
}

// URL of the same page in every language: kind = "home" | "blog" | "post". Missing = null.
function targetsFor(kind, key, all) {
  const t = {};
  for (const c of all) {
    const p = c.prefix;
    if (kind === "home") t[c.lang.code] = c.hasHome ? `${p}/` : null;
    else if (kind === "blog") t[c.lang.code] = c.posts.length || c.lang.code === "en" ? `${p}/blog/` : null;
    else {
      const post = c.posts.find((x) => x.key === key);
      t[c.lang.code] = post ? `${p}/blog/${post.slug}/` : null;
    }
  }
  return t;
}
// For the switcher a language with no matching page links to its blog index or home instead
function switcherTargets(kind, key, all) {
  const exact = targetsFor(kind, key, all);
  const fallback = {};
  for (const c of all) {
    fallback[c.lang.code] =
      exact[c.lang.code] || (kind === "post" && c.posts.length ? `${c.prefix}/blog/` : c.hasHome ? `${c.prefix}/` : null);
  }
  return { exact, fallback };
}

// ------------------------------------------------------------------ templates
function navHtml(ctx, targets) {
  const { T, prefix, homePrefix } = ctx;
  return `  <header class="site-nav">
    <a href="${homePrefix}/" class="brand"><img class="brand-mark" src="/logo-tile.svg" alt="" width="38" height="38" style="display:inline-block;vertical-align:middle;margin:-5px 10px 0 0" />Relationship<span>AI</span></a>
    <button class="nav-toggle" id="nav-toggle" aria-label="${attr(T(EN.menu))}">☰</button>
    <nav class="nav-links" id="nav-menu">
      <a href="${homePrefix}/#features">${T(EN.features)}</a>
      <a href="${homePrefix}/#pricing">${T(EN.pricing)}</a>
      <a href="${prefix}/blog/">${T(EN.blog)}</a>
      <a href="${homePrefix}/#faq">${T(EN.faq)}</a>
      ${switcher(ctx.lang, targets, ctx)}
      <a href="#" class="btn btn-gradient btn-sm" data-cta data-umami-event="cta-blog-nav">${T(EN.cta)}</a>
    </nav>
  </header>`;
}

function footerHtml(ctx) {
  const { T, prefix } = ctx;
  return `  <footer class="site-footer">
    <p class="footer-disclaimer">
      ${T(EN.disclaimer)}
    </p>
    <p class="footer-copy">© ${new Date().getUTCFullYear()} ${CONFIG.siteName} · <a href="${prefix}/blog/">${T(EN.blog)}</a> · <a href="${INSTAGRAM}" target="_blank" rel="noopener noreferrer" aria-label="Instagram @relationshipai_" data-umami-event="click-instagram-footer"><img src="/img/instagram.svg" alt="" width="20" height="20" style="display:inline-block;vertical-align:-5px;margin-right:7px;border-radius:6px;flex-shrink:0" />@relationshipai_</a> · <a href="/privacy.html">${T(EN.privacy)}</a> · <a href="/terms.html">${T(EN.terms)}</a></p>
  </footer>
  <a href="#" class="floating-cta" id="floating-cta" data-cta data-umami-event="cta-blog-floating">${T(EN.cta)}</a>`;
}

// the dictionary for landing.js (only the texts it needs)
function jsDict(ctx) {
  if (!ctx.dict) return "";
  const o = {};
  for (const k of JS_TEXTS) { const v = ctx.T(k); if (v !== k) o[k] = v; }
  return Object.keys(o).length ? `<script>window.RAI_T=${JSON.stringify(o).replace(/</g, "\\u003c")};</script>\n  ` : "";
}

function page(ctx, { title, description, path: pagePath, type = "website", body, jsonld, image = `${SITE}/og-image.png?v=2`, altTargets }) {
  let h = shellPage({ title, description, path: pagePath, type, body, jsonld, image, cls: "sp-blog" });
  // language of the page + hreflang links to the same page in the other languages
  h = h.replace(/<html lang="[^"]*"/, `<html lang="${ctx.lang.htmlLang}"`);
  // the mobile app card must sit outside <main class="sp-main"> (its stacking context is below the footer), so it can stay pinned on screen
  const mob = h.match(/\n\s*<div class="ad-card ad-mobile">[\s\S]*?<\/small>\s*<\/div>\s*<\/div>/);
  if (mob) { h = h.replace(mob[0], ""); const i = h.lastIndexOf("</main>"); h = h.slice(0, i + 7) + "\n" + mob[0] + h.slice(i + 7); }
  const alts = altTargets ? alternatesHtml(altTargets) : "";
  if (alts && alts.split("\n").length > 2) h = h.replace(/(<link rel="canonical"[^>]*>)/, `$1\n  ${alts}`);
  return h;
}

const card = (ctx, p) => `<a class="post-card" href="${ctx.prefix}/blog/${p.slug}/">
  ${hasImgs(p.key) ? `<span class="post-thumb">${pic(p.key, 1, `<img src="${imgFile(p.key, 1)}" alt="" width="800" height="450" loading="lazy" decoding="async" />`, "(max-width: 640px) 100vw, 400px")}</span>\n  ` : ""}  <div class="post-card-top">${p.tags[0] ? `<span class="post-tag">${esc(p.tags[0])}</span>` : "<span></span>"}<span class="post-meta">${fmtDate(p.date, ctx.locale)} · ${ctx.T(EN.minRead).replace("{n}", p.minutes)}</span></div>
  <h3>${esc(p.title)}</h3>
  <p>${esc(p.description)}</p>
  <span class="post-more">${ctx.T(EN.readArticle)} <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
</a>`;

// one author box under every article: who writes, how, and how it is checked (Jonas, 26 Nov 2026: one box, personal and trustworthy)
const authorBox = (ctx, avatar, p) => {
  const { T } = ctx;
  const nSrc = (p.html.match(/<h2 id="sources">[\s\S]*$/i)?.[0].match(/<li>/g) || []).length;
  const when = fmtDate(p.updated || p.date, ctx.locale);
  const how = nSrc ? T(EN.authorHow).replace("{n}", nSrc) : T(EN.authorHowNoN);
  return `<aside class="author-box" aria-label="${attr(T(EN.aboutAuthor))}">
            <a href="/about/" class="author-box-img" aria-hidden="true" tabindex="-1">${avatar}</a>
            <div>
              <p class="author-box-name"><a href="/about/" rel="author">${AUTHOR}</a><span>${T(EN.authorRole)}</span></p>
              <p>${T(EN.authorBio)}</p>
              <p class="author-box-check">${how}</p>
              <p class="author-box-foot"><span>${p.updated ? T("Last reviewed") : T("Published")} ${when}</span><a href="/method/#how-we-write" data-umami-event="blog-method-link">${T(EN.howWeWrite)} \u2192</a></p>
            </div>
          </aside>`;
};
const ctaBox = (ctx, event) => `<div class="article-cta">
  <h2>${ctx.T(EN.ctaH2)}</h2>
  <p>${ctx.T(EN.ctaP)}</p>
  <div class="cta-row"><a href="https://app.relationshipaiadvice.com/register.html" class="btn btn-gradient" data-umami-event="${event}">${ctx.T(EN.cta)} \u2192</a><a class="cta-more" href="/together/" data-umami-event="${event}-together">${ctx.T(EN.ctaMore)}</a></div>
</div>`;

// -------------------------------------------------------------------- output
function write(rel, content) {
  const f = path.join(LANDING, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}

function blogIndexPage(ctx, all) {
  const { T, posts } = ctx;
  const { exact, fallback } = switcherTargets("blog", null, all);
  return page(ctx, {
    title: T(EN.blogTitle),
    description: T(EN.blogDesc),
    path: `${ctx.prefix}/blog/`,
    targets: fallback,
    altTargets: exact,
    body: `  <main>
    <section class="blog-hero">
      <div class="container">
        <span class="section-tag">${T(EN.blogTag)}</span>
        <h1>${T(EN.blogH1)}</h1>
        <p>${T(EN.blogSub)}</p>
      </div>
    </section>
    <section class="blog-list">
      <div class="container">
        ${posts.length ? `<div class="post-grid">${posts.map((p) => card(ctx, p)).join("\n")}</div>` : `<p class="blog-empty">${T(EN.blogEmpty)}</p>`}
      </div>
    </section>
    <section>
      <div class="cta-banner">
        <h2>${T(EN.bannerH2)}</h2>
        <p>${T(EN.bannerP)}</p>
        <a href="https://app.relationshipaiadvice.com/register.html" class="btn" data-umami-event="cta-blog-banner">${T(EN.cta)}</a>
      </div>
    </section>
  </main>`,
    jsonld: { "@context": "https://schema.org", "@type": "Blog", name: `${CONFIG.siteName} Blog`, url: `${SITE}${ctx.prefix}/blog/`, inLanguage: ctx.lang.htmlLang },
  });
}

// ----- article enhancements: at-a-glance box, early tool card, FAQ accordion, callouts
const TOOL = {
  coach: { k: "Coach Chat", href: "/coach-chat/", title: "Talk it through with a coach",
    text: "Tell it what happened and get calm, concrete next steps. Private, any time, even at 2am.",
    note: "Free: 8 messages a day, no card needed",
    demo: [["me", "We had the same fight again and I don\u2019t know what to say."], ["ai", "Let\u2019s slow it down. What did you most want them to hear?", "Coach"]] },
  practice: { k: "Partner Practice", href: "/partner-practice/", title: "Rehearse it before the real talk",
    text: "An AI plays your partner, in character, so you can try different ways to say it. Then you get a short debrief and a readiness score.",
    note: "Free: 1 practice talk a month, no card needed",
    demo: [["me", "I felt hurt when you cancelled again."], ["pt", "Here we go. I have been swamped, okay?", "Alex (AI)"], ["me", "I\u2019m not blaming you. I just miss us."]] },
  together: { k: "Together", href: "/together/", title: "Have this talk together, with a calm mediator",
    text: "Invite your partner to a live talk. You take turns, the AI mediator says back what it heard, and you end with one small step.",
    note: "Free: 1 live talk a month, no card needed",
    demo: [["me", "I feel alone with the housework. I\u2019m worn out."], ["ai", "I hear: you feel alone with it, and tired. Alex, what comes up for you?", "Mediator (AI)"], ["pt", "I didn\u2019t know. I work late and thought we were fine.", "Alex"]] },
};
// mid-article card per post (slug without date); posts not listed keep Coach Chat
const MID_TOGETHER = ["relationship-problems-that-keep-coming-back", "how-to-fix-a-relationship", "relationship-advice-communication-habits", "deep-questions-to-ask-your-partner", "how-to-rebuild-trust-after-a-fight", "holidays-with-your-partners-family", "how-to-talk-about-money-with-your-partner", "long-distance-relationship-tips", "love-languages", "how-to-rebuild-trust-after-cheating", "how-to-keep-the-spark-alive", "how-to-ask-your-partner-to-move-in-together", "mental-load-in-a-relationship", "relationship-after-baby", "how-to-fight-fair-in-a-relationship", "my-wife-is-always-angry-at-me"];
const MID_PRACTICE = ["how-to-apologize-to-your-partner", "breadcrumbing", "clear-coding-dating", "meeting-your-partners-parents", "situationship", "signs-your-partner-is-losing-interest", "what-to-say-when-you-hurt-your-partners-feelings", "my-boyfriend-gets-defensive", "silent-treatment-vs-needing-space", "my-girlfriend-says-i-dont-care", "my-boyfriend-takes-hours-to-text-back", "my-boyfriend-never-plans-dates", "my-boyfriend-is-always-on-his-phone", "my-boyfriend-never-apologizes", "my-girlfriend-says-shes-fine", "how-to-talk-to-your-partner-about-sex", "my-boyfriend-has-trust-issues-from-a-previous-relationship", "how-to-apologize-to-your-wife", "how-to-apologize-to-your-husband", "signs-your-husband-is-losing-interest", "how-to-explain-relationship-anxiety-to-your-partner", "my-husband-doesnt-help-with-anything", "should-i-get-back-with-my-ex", "relationship-check-in-questions", "my-girlfriend-gets-mad-over-small-things", "sleep-divorce", "emotional-cheating", "my-girlfriend-doesnt-care-about-me", "my-boyfriend-never-texts-first"];
const SENSITIVE = ["signs-of-a-toxic-relationship", "gaslighting-in-a-relationship", "jealousy-in-a-relationship", "love-bombing", "how-to-rebuild-trust-after-cheating", "should-i-break-up-with-my-partner", "how-to-get-over-a-breakup", "codependent-relationship"];
const midKindOf = (key) => { const s = key.replace(/^\d{4}-\d{2}-\d{2}-/, ""); return MID_TOGETHER.includes(s) ? "together" : MID_PRACTICE.includes(s) ? "practice" : ""; };
// cards are built in English; localizeUi translates them for posts in other languages
function toolCardHtml(k, where, customTitle = "") {
  const t = TOOL[k];
  const demo = t.demo.map(([who, txt, label]) => `<div class="tc-b ${who}">${label ? `<small>${label}</small>` : ""}${txt}</div>`).join("");
  return `<aside class="tool-card tc-${k}${where === "mid" ? " tc-mid" : ""}"><div class="tc-copy"><span class="tc-k">${t.k}</span><p class="tc-h">${customTitle || t.title}</p><p class="tc-p">${t.text}</p><div class="tc-cta"><a class="btn" href="${APP_SIGNUP}" data-umami-event="cta-blog-${where}-${k}">Try it free \u2192</a><a class="tc-more" href="${t.href}" data-umami-event="blog-${where}-how-${k}">How it works</a></div><small>${t.note}</small></div><div class="tc-demo" aria-hidden="true">${demo}</div></aside>`;
}
function toolCard(p) {
  return toolCardHtml(AD_BY_POST[p.key] || "coach", "inline");
}
// "Add as preferred source" box: lets readers see our articles first in Google's Top Stories
const G_LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
function prefSource() {
  return `<aside class="pref-src"><div class="ps-copy"><p class="ps-h">Make Google show you more of this.</p><p class="ps-p">Add RelationshipAI as a preferred source and see our new guides first in your Google feed.</p></div><a class="ps-btn" href="https://www.google.com/preferences/source?q=${CONFIG.domain}" target="_blank" rel="noopener" data-umami-event="blog-preferred-source">${G_LOGO}<span>Add as preferred source</span></a></aside>`;
}
function enhance(p) {
  let h = p.html;
  // FAQ: an H2 like "Quick answers" / "FAQ" followed by H3 questions becomes an accordion
  const faq = [];
  // The FAQ heading varies per post, so besides the known labels we also take the last H2
  // whose section is nothing but 3+ question H3s.
  let faqRe = /(<h2 id="[^"]+">[^<]*(?:quick answers|faq|frequently asked|common questions|respuestas rápidas|preguntas frecuentes|snabba svar|vanliga frågor|răspunsuri rapide|întrebări frecvente|nopeat vastaukset|usein kysyt|snelle antwoorden|veelgestelde vragen)[^<]*<\/h2>)([\s\S]*?)(?=<h2[\s>]|<p><em>|$)/i;
  if (!faqRe.test(h)) {
    const secs = [...h.matchAll(/<h2 id="([^"]+)">[\s\S]*?<\/h2>\s*([\s\S]*?)(?=<h2[\s>]|$)/g)].filter((m) => { const qs = m[2].match(/<h3[^>]*>[\s\S]*?<\/h3>/g) || []; return m[2].trim().startsWith("<h3") && qs.length >= 3 && qs.every((q) => /\?\s*<\/h3>$/.test(q)); });
    if (secs.length) faqRe = new RegExp(`(<h2 id="${secs[secs.length - 1][1]}">[\\s\\S]*?<\\/h2>)([\\s\\S]*?)(?=<h2[\\s>]|<p><em>|$)`);
  }
  h = h.replace(faqRe, (m, head, body) => {
    const parts = body.split(/(?=<h3[\s>])/);
    const pre = parts[0].startsWith("<h3") ? "" : parts.shift();
    const items = parts.map((x) => {
      const q = (x.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [, ""])[1];
      const a = x.replace(/<h3[^>]*>[\s\S]*?<\/h3>/, "").trim();
      faq.push({ q: stripTags(q), a: stripTags(a) });
      return `<details class="faq-item"><summary>${q}</summary><div class="faq-a">${a}</div></details>`;
    });
    return `${head}${pre}<div class="faq-list">${items.join("")}</div>\n`;
  });
  // callouts
  h = h.replace(/(<h2 id="[^"]+">A note on safety<\/h2>)([\s\S]*?)(?=<h2[\s>]|<p><em>|$)/i, '<section class="callout callout-safety">$1$2</section>\n');
  h = h.replace(/(<h2 id="sources">Sources<\/h2>)([\s\S]*?)$/i, '<section class="sources-box">$1$2</section>');
  // at a glance: numbered headings (## 1. / ### 1.)
  const nums = [...h.matchAll(/<h([23]) id="([^"]+)">\s*(\d+)[.)]\s*([\s\S]*?)<\/h\1>/g)].map((m) => ({ id: m[2], n: m[3], text: stripTags(m[4]) }));
  const glance = nums.length >= 3 ? `<nav class="glance" aria-label="${attr(EN.glance)}"><p class="glance-k">${EN.glance}</p><ol>${nums.map((x) => `<li><a href="#${x.id}">${esc(x.text)}</a></li>`).join("")}</ol></nav>` : "";
  const first = h.search(/<h2[\s>]/);
  const mk = midKindOf(p.key);
  if (mk) h = h.replace(/<aside class="tool-card tc-coach tc-mid">[\s\S]*?<\/aside>/, toolCardHtml(mk, "mid"));
  // sensitive topics: no product card inside the article (sidebar and closing box stay)
  if (SENSITIVE.includes(p.key.replace(/^\d{4}-\d{2}-\d{2}-/, ""))) h = h.replace(/<aside class="tool-card[^"]*tc-mid">[\s\S]*?<\/aside>/, "");
  // no product card before the reader has read anything (Dec 2026): the mid-article card is enough
  const insert = prefSource() + glance;
  h = first > 0 ? h.slice(0, first) + insert + "\n" + h.slice(first) : insert + h;
  return { html: h, faq };
}
const SHARE_IC = {"fb": "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z", "x": "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z", "li": "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z", "pin": "M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z", "ig": "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077", "wa": "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z", "tg": "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z", "rd": "M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z", "gm": "M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z"};
function askAi(p, url, T = (x) => x) {
  const q = encodeURIComponent(`Read this article from RelationshipAI and summarize the key advice, then help me apply it to my situation: ${url}`);
  const a = (k, name, href) => `<a class="ai-btn ai-${k}" href="${href}" target="_blank" rel="noopener noreferrer" data-umami-event="ask-ai-${k}">${name}</a>`;
  return `<div class="ask-ai"><p>${T("Ask AI about this article")}</p><div class="ai-row">${a("chatgpt", "ChatGPT", `https://chatgpt.com/?q=${q}`)}${a("claude", "Claude", `https://claude.ai/new?q=${q}`)}${a("perplexity", "Perplexity", `https://www.perplexity.ai/search?q=${q}`)}</div></div>`;
}
function shareBar(p, url, T = (x) => x) {
  const u = encodeURIComponent(url), t = encodeURIComponent(p.title);
  const img = hasImgs(p.key) ? encodeURIComponent(`${SITE}${imgFile(p.key, 1)}`) : "";
  const link = '<svg viewBox="0 0 24 24" aria-hidden="true" class="sb-stroke"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SHARE_IC[k]}"/></svg>`;
  const b = (k, href, label, extra = "") => `<a class="sb-btn sb-${k}" ${href ? `href="${href}" target="_blank" rel="noopener noreferrer"` : 'href="#" role="button"'} aria-label="${label}" title="${label}" ${extra} data-umami-event="share-${k}">${k === "link" ? link : svg(k)}</a>`;
  const mail = `https://mail.google.com/mail/?view=cm&fs=1&su=${t}&body=${encodeURIComponent(p.title + "\n\n")}${u}`;
  return `<div class="share-bar"><p>${T(EN.shareTitle)}</p><div class="sb-row">${[
    b("link", "", "Copy link", `data-copy="${attr(url)}" data-done="${attr(T(EN.linkCopied))}" data-toast="${attr(T(EN.linkCopied))}"`),
    b("fb", `https://www.facebook.com/sharer/sharer.php?u=${u}`, "Share on Facebook"),
    b("x", `https://x.com/intent/post?url=${u}&text=${t}`, "Share on X"),
    b("li", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, "Share on LinkedIn"),
    b("pin", `https://www.pinterest.com/pin/create/button/?url=${u}&media=${img}&description=${t}`, "Save on Pinterest"),
    b("ig", "", "Share on Instagram", `data-copy="${attr(url)}" data-done="${attr(T(EN.linkCopied))}" data-toast="Link copied. Paste it into your Instagram story or DM."`),
    b("wa", `https://wa.me/?text=${t}%20${u}`, "Share on WhatsApp"),
    b("tg", `https://t.me/share/url?url=${u}&text=${t}`, "Share on Telegram"),
    b("rd", `https://www.reddit.com/submit?url=${u}&title=${t}`, "Share on Reddit"),
    b("gm", mail, "Send with Gmail"),
  ].join("")}</div><span class="sb-toast" role="status" aria-live="polite"></span></div>`;
}

// ----- article extras: table of contents, sidebar card, share icons
const stripTags = (h) => h.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
function tocOf(p) {
  return [...p.html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], text: stripTags(m[2]) }));
}
function adCard(ctx, p, extra = "") {
  const { T } = ctx;
  const kind = midKindOf(p.key) || AD_BY_POST[p.key] || "coach", t = TOOL[kind];
  const K = kind[0].toUpperCase() + kind.slice(1);
  const demo = t.demo.slice(0, 2).map(([who, txt, label]) => `<div class="tc-b ${who}">${label ? `<small>${T(label)}</small>` : ""}${T(txt)}</div>`).join("");
  return `<div class="ad-card ad-${kind} ${extra}">
          <div class="ad-body">
            <span class="ad-ic" aria-hidden="true"></span>
            <span class="ad-k">${T(t.k)}</span>
            <h3>${T(EN[`ad${K}Title`])}</h3>
            <p>${T(EN[`ad${K}Text`])}</p>
            <div class="ad-demo" aria-hidden="true">${demo}</div>
            <a href="${APP_SIGNUP}" class="btn btn-gradient" data-umami-event="cta-blog-${extra ? "mobile-bar" : "sidebar"}-${kind}">${T(EN.cta)}</a>
            <small>${T(t.note)}</small>
          </div>
        </div>`;
}
function shareRow(ctx, p, url) {
  const { T } = ctx;
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="19" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  return `<div class="share">
          <button type="button" class="share-btn" data-share="${attr(url)}" data-title="${attr(p.title)}" data-done="${attr(T(EN.linkCopied))}" aria-label="${attr(T(EN.shareLabel))}" title="${attr(T(EN.shareLabel))}" data-umami-event="share-article">${icon}</button>
        </div>`;
}

// English UI strings inside the article body (cards, labels, buttons) -> the post's language
function localizeUi(h, ctx) {
  if (!ctx.dict) return h;
  const T = ctx.T;
  h = h.replace(/<aside class="tool-card[\s\S]*?<\/aside>/g, (card) => card.replace(/>([^<>]*\p{L}[^<>]*)</gu, (m, txt) => `>${T(txt)}<`));
  h = h.replace(/(<aside class="chk"[\s\S]*?<\/aside>)/g, (c) => c.replace(/(<button[^>]*>|<span class="chk-k">|<p class="chk-wait">)([^<]+)(<)/g, (m, a, txt, b) => a + T(txt) + b));
  h = h.replace(/(<span class="say-k">)([^<]+)(<\/span>)/g, (m, a, txt, b) => a + T(txt) + b);
  h = h.replace(/(class="say-copy"[^>]*data-done=")([^"]*)("[^>]*>)([^<]+)(<)/g, (m, a, d, b, txt, c) => a + T(d) + b + T(txt) + c);
  h = h.replace(/(class="say-try"[^>]*>)([^<]+?)( \u2192<)/gu, (m, a, txt, b) => a + T(txt) + b);
  h = h.replace(/(<p class="glance-k">)([^<]+)(<)/g, (m, a, txt, b) => a + T(txt) + b);
  return h;
}

function postPage(ctx, p0, all) {
  const { T, posts } = ctx;
  const enh = enhance(p0);
  const p = { ...p0, html: localizeUi(enh.html, ctx) };
  const others = posts.filter((x) => x.slug !== p.slug).slice(0, 3);
  const { exact, fallback } = switcherTargets("post", p.key, all);
  const url = `${SITE}${ctx.prefix}/blog/${p.slug}/`;
  const toc = tocOf(p);
  const tocList = toc.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join("");
  const avatar = fs.existsSync(path.join(LANDING, "img", "founder", "jonas-schlogl.webp"))
    ? `<img class="avatar" src="/img/founder/jonas-schlogl-128.webp" alt="${attr(AUTHOR)}" width="64" height="64" style="object-fit:cover" />`
    : `<img class="avatar" src="/logo-tile.svg" alt="" width="64" height="64" />`;
  const ogFile = path.join(IMG_DIR, `${p.key}-og.jpg`);
  const ogPng = fs.existsSync(ogFile) && !ctx.prefix ? `${SITE}/img/blog/${p.key}-og.jpg?v=${IMG_V}` : imgExt(p.key) === "jpg" && hasImgs(p.key) ? `${SITE}${imgFile(p.key, 1, "jpg")}` : hasImgs(p.key) && fs.existsSync(path.join(IMG_DIR, `${p.key}-1.png`)) ? `${SITE}${imgFile(p.key, 1, "png")}` : null;
  return page(ctx, {
    title: p.seoTitle || `${p.title} | ${CONFIG.siteName}`,
    description: p.description,
    path: `${ctx.prefix}/blog/${p.slug}/`,
    type: "article",
    image: ogPng || undefined,
    targets: fallback,
    altTargets: exact,
    body: `  <main>
    <article class="article">
      <div class="container article-layout">
        <div class="article-wrap article-main">
          <a href="${ctx.prefix}/blog/" class="article-back">${T(EN.back)}</a>
          <div class="article-tags">${p.tags.map((t) => `<span class="post-tag">${esc(t)}</span>`).join("")}</div>
          <h1>${esc(p.title)}</h1>
          <div class="article-byline">
            <a href="/about/" class="avatar-link" aria-label="About us">${avatar}</a>
            <p>${T(EN.by)} <a href="/about/" class="author" data-umami-event="click-author">${AUTHOR}</a><span class="dot">·</span>${p.updated ? `${T(EN.updated)} ${fmtDate(p.updated, ctx.locale)}` : fmtDate(p.date, ctx.locale)}<span class="dot">·</span>${T(EN.minRead).replace("{n}", p.minutes)}</p>
          </div>
          ${ctx.prefix ? "" : (() => { const au = audioOf(ctx, p); if (!au) return ""; /* no recorded narration = no Listen button (no browser voice fallback) */ return `<button type="button" class="listen-btn" data-lang="${ctx.prefix ? ctx.locale : "en-US"}"${au ? ` data-audio="/audio/blog/${p.slug}.mp3?v=${au.hash.slice(0, 6)}"` : ""} hidden data-umami-event="blog-listen"><span class="lb-ic" aria-hidden="true">▶</span><span class="lb-t">${T("Listen to this article")}</span><span class="lb-m">${au ? Math.max(1, Math.round(au.dur / 60)) : Math.max(2, Math.round((p.minutes * 210) / 160))} min</span>${au ? `<span class="lb-bar" aria-hidden="true"><i></i></span>` : ""}</button>${au ? `<button type="button" class="listen-rate" hidden aria-label="Playback speed">1×</button>` : ""}`; })()}
          ${toc.length > 2 ? `<details class="toc-mobile"><summary>${T(EN.tocTitle)}</summary><ol>${tocList}</ol></details>` : ""}
          ${hasImgs(p.key) ? `<figure class="article-fig article-hero">${pic(p.key, 1, `<img src="${imgFile(p.key, 1)}" alt="${figAlt(p.key, 1) || attr(p.title)}" width="800" height="450" decoding="async" fetchpriority="high" />`)}</figure>` : ""}
          <div class="article-body">
${withChecker(ctx, p, withImages(p, ctx))}
          </div>
          ${authorBox(ctx, avatar, p)}
          ${ctaBox(ctx, "cta-blog-article")}
          ${shareBar(p, url, T)}
          ${askAi(p, url, T)}
        </div>
        <aside class="article-aside">
          ${toc.length > 2 ? `<nav class="toc" aria-label="${attr(T(EN.tocTitle))}"><p class="toc-title">${T(EN.tocTitle)}</p><ol>${tocList}</ol></nav>` : ""}
          ${adCard(ctx, p)}
        </aside>
      </div>
    </article>
    ${others.length ? `<section class="blog-list more-posts">
      <div class="container">
        <div class="more-head">
          <h2>${T(EN.moreArticles)}</h2>
        </div>
        <div class="post-grid">${others.map((x) => card(ctx, x)).join("\n")}</div>
      </div>
    </section>` : ""}
  </main>
  ${adCard(ctx, p, "ad-mobile")}`,
    jsonld: { "@context": "https://schema.org", "@graph": [articleLd(ctx, p, url, ogPng), breadcrumbLd(ctx, p, url), ...(enh.faq.length ? [{ "@type": "FAQPage", mainEntity: enh.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : [])] },
  });
}
function methodBox(ctx, p) {
  const { T } = ctx;
  const nSrc = (p.html.match(/<h2 id="sources">[\s\S]*$/i)?.[0].match(/<li>/g) || []).length;
  const when = fmtDate(p.updated || p.date, ctx.locale);
  const li = [
    "We start from peer-reviewed studies and established couples therapy methods, such as the Gottman Method, attachment research and Nonviolent Communication.",
    nSrc ? `Numbers and study results are linked to their sources (${nSrc} in this guide).` : "Numbers and study results are linked to their sources.",
    "Examples and scenarios are illustrative composites, not real people or clients.",
    p.updated ? "Drafted with AI assistance, then checked against the cited sources before publishing." : "Drafted with AI assistance, based on the sources listed below.",
  ];
  return `<aside class="method-box" aria-label="${attr(T("About this guide"))}">
            <div class="mb-head">
              <img class="mb-av" src="/logo-tile.svg" alt="" width="44" height="44" />
              <div><p class="mb-k">${T("About this guide")}</p><p class="mb-by">${T("Written by")} <a href="/about/">${AUTHOR}</a>, ${T("founder of RelationshipAI")}</p></div>
            </div>
            <p class="mb-t">${T("How we make our guides")}</p>
            <ul>${li.map((t) => `<li>${T(t)}</li>`).join("")}</ul>
            <p class="mb-foot"><span>${p.updated ? T("Last reviewed") : T("Published")} ${when}</span><a href="/method/" data-umami-event="blog-method-link">${T("Our method")} \u2192</a></p>
          </aside>`;
}
function breadcrumbLd(ctx, p, url) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: CONFIG.siteName, item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: ctx.T(EN.blog), item: `${SITE}${ctx.prefix}/blog/` },
      { "@type": "ListItem", position: 3, name: p.title, item: url },
    ],
  };
}
function articleLd(ctx, p, url, ogPng) {
  return {
      "@type": "Article", headline: p.title, description: p.description,
      datePublished: p.date, dateModified: p.updated || p.date, mainEntityOfPage: url,
      inLanguage: ctx.lang.htmlLang,
      image: ogPng || `${SITE}/og-image.png?v=2`,
      author: { "@type": "Person", name: AUTHOR, url: `${SITE}/about/`, jobTitle: "Founder", image: `${SITE}/img/founder/jonas-schlogl.webp`, worksFor: { "@type": "Organization", name: CONFIG.siteName, url: `${SITE}/` }, sameAs: ["https://www.linkedin.com/in/jon%C3%A1%C5%A1-schl%C3%B6gl-a15b25453"] },
      publisher: { "@type": "Organization", name: CONFIG.siteName, sameAs: [INSTAGRAM], logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png` } },
  };
}

function homeBlock(ctx) {
  const { T, posts } = ctx;
  if (!posts.length) return "";
  return `<section id="blog" class="blog-latest">
      <div class="container">
        <div class="section-head">
          <span class="section-tag">${T(EN.homeTag)}</span>
          <h2>${T(EN.homeH2)}</h2>
          <p>${T(EN.homeP)}</p>
        </div>
        <div class="post-grid">${posts.slice(0, 3).map((p) => card(ctx, p)).join("\n")}</div>
        <p class="blog-all"><a href="${ctx.prefix ? `${ctx.prefix}/blog/` : "/blog/"}" class="btn btn-ghost">${T(EN.seeAll)}</a> <a href="${INSTAGRAM}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost" aria-label="Instagram @relationshipai_" data-umami-event="click-instagram-blog-home"><img src="/img/instagram.svg" alt="" width="20" height="20" style="display:inline-block;vertical-align:-5px;margin-right:7px;border-radius:6px;flex-shrink:0" />@relationshipai_</a></p>
      </div>
    </section>`;
}

const BLOCK_RE = /<!--BLOG-LATEST-->[\s\S]*?<!--\/BLOG-LATEST-->/;
const ALTS_RE = /<!--LANG-ALTS-->[\s\S]*?<!--\/LANG-ALTS-->/;
const SWITCH_RE = /<!--LANG-SWITCH-->[\s\S]*?<!--\/LANG-SWITCH-->/;

function altsBlock(all) {
  const { exact } = switcherTargets("home", null, all);
  return `<!--LANG-ALTS-->\n  ${alternatesHtml(exact)}\n  <!--/LANG-ALTS-->`;
}
function switchBlock(ctx, all) {
  const { fallback } = switcherTargets("home", null, all);
  return `<!--LANG-SWITCH-->${switcher(ctx.lang, fallback, ctx)}<!--/LANG-SWITCH-->`;
}

function localizeHome(enHome, ctx, all, stats) {
  const L = ctx.lang;
  // 1. cut the generated blocks out, so their English texts are not counted as missing
  let h = enHome.replace(BLOCK_RE, "<!--BLOGSLOT-->").replace(ALTS_RE, "<!--ALTSLOT-->").replace(SWITCH_RE, "<!--SWITCHSLOT-->");
  // 2. translate every text
  h = translateHtml(h, ctx.dict || {}, stats);
  // 3. language specific head
  h = h.replace(/<html lang="en">/, `<html lang="${L.htmlLang}">`);
  h = h.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${SITE}/${L.code}/$2`);
  h = h.replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${SITE}/${L.code}/$2`);
  h = h.replace(/(<meta property="og:type" content="website" \/>)/, `$1\n  <meta property="og:locale" content="${L.locale.replace("-", "_")}" />`);
  h = h.replace(/("@type":"WebSite","name":"RelationshipAI","url":"[^"]*")/, `$1,"inLanguage":"${L.htmlLang}"`);
  // 4. relative file paths only work from "/", so make them absolute
  h = h.replace(/\b(href|src)="(?!https?:|\/|#|mailto:|tel:|data:)([^"]*)"/g, (all0, a, v) => (v === "index.html" ? `${a}="${ctx.prefix}/"` : `${a}="/${v}"`));
  h = h.replace(/href="\/blog\/"/g, `href="${ctx.posts.length ? ctx.prefix : ""}/blog/"`);
  // 5. generated blocks
  h = h.replace("<!--BLOGSLOT-->", `<!--BLOG-LATEST-->\n    ${homeBlock(ctx)}\n    <!--/BLOG-LATEST-->`);
  h = h.replace("<!--ALTSLOT-->", altsBlock(all));
  h = h.replace("<!--SWITCHSLOT-->", switchBlock(ctx, all));
  // 6. texts for landing.js
  h = h.replace(/(<script src="\/js\/landing\.js)/, `${jsDict(ctx)}$1`);
  return h;
}

// every English text that can be translated (home page + blog templates + landing.js)
function sourceTexts(enHome) {
  const base = enHome.replace(BLOCK_RE, "").replace(ALTS_RE, "").replace(SWITCH_RE, "");
  const list = extractSegments(base);
  const seen = new Set(list);
  const add = (s) => { const k = s.replace(/\s+/g, " ").trim(); if (k && !seen.has(k)) { seen.add(k); list.push(k); } };
  Object.values(EN).forEach(add);
  JS_TEXTS.forEach(add);
  return list;
}

function build() {
  if (!fs.existsSync(LANDING)) { console.error(`landing dir not found: ${LANDING}`); process.exit(0); }

  const enPosts = loadPosts(POSTS_DIR);
  console.log(`blog: ${enPosts.length} published post(s) in English`);
  const enByKey = new Map(enPosts.map((p) => [p.key, p]));

  // which languages are live
  const all = [makeCtx(EN_LANG, null, enPosts)];
  for (const L of LANGS) {
    const dict = loadDict(L.code);
    const posts = loadPosts(path.join(POSTS_DIR, L.code), enByKey);
    if (!dict && !posts.length) continue;
    all.push(makeCtx(L, dict, posts));
  }
  ctxList = all.slice(1);

  // links between articles: point /blog/<english-slug>/ to the translated article when there is one
  for (const ctx of ctxList) {
    for (const p of ctx.posts) {
      p.html = p.html.replace(/href="\/blog\/([a-z0-9-]+)\/"/g, (m, slug) => {
        const en = enPosts.find((x) => x.slug === slug);
        const tr = en && ctx.posts.find((x) => x.key === en.key);
        return tr ? `href="${ctx.prefix}/blog/${tr.slug}/"` : m;
      });
    }
  }
  console.log(`languages live: en${ctxList.map((c) => ", " + c.lang.code).join("")}`);

  // clean old generated folders (so deleted/renamed posts disappear)
  fs.rmSync(path.join(LANDING, "blog"), { recursive: true, force: true });
  for (const L of LANGS) fs.rmSync(path.join(LANDING, L.code), { recursive: true, force: true });

  // blogs (English first, then every language)
  for (const ctx of all) {
    const base = ctx.prefix ? `${ctx.prefix.slice(1)}/` : "";
    if (ctx.lang.code === "en" || ctx.posts.length) {
      write(`${base}blog/index.html`, blogIndexPage(ctx, all));
      for (const p of ctx.posts) write(`${base}blog/${p.slug}/index.html`, postPage(ctx, p, all));
    }
  }

  // English home page
  const homeFile = path.join(LANDING, "index.html");
  let enHome = fs.existsSync(homeFile) ? fs.readFileSync(homeFile, "utf8") : "";
  if (enHome) {
    if (BLOCK_RE.test(enHome)) enHome = enHome.replace(BLOCK_RE, `<!--BLOG-LATEST-->\n    ${homeBlock(all[0])}\n    <!--/BLOG-LATEST-->`);
    // (no blog section on the home page anymore: the blog lives in the footer only)
    if (!ALTS_RE.test(enHome) || !SWITCH_RE.test(enHome)) console.warn("WARNING: LANG-ALTS / LANG-SWITCH markers not found in index.html");
    enHome = enHome.replace(ALTS_RE, altsBlock(all)).replace(SWITCH_RE, switchBlock(all[0], all));
    fs.writeFileSync(homeFile, enHome);

    // translated home pages
    for (const ctx of ctxList) {
      if (!ctx.dict || !ctx.hasHome) continue;
      const stats = { hit: 0, miss: new Set() };
      write(`${ctx.lang.code}/index.html`, localizeHome(enHome, ctx, all, stats));
      const missing = [...stats.miss];
      console.log(`  ${ctx.lang.code}: ${stats.hit} texts translated, ${missing.length} missing, ${ctx.posts.length} post(s)`);
      if (missing.length && process.env.SHOW_MISSING) missing.slice(0, 20).forEach((m) => console.log(`      - ${m.slice(0, 90)}`));
    }
  }

  // sitemap, with language alternates
  const alt = (targets) => {
    const out = [];
    for (const c of all) if (targets[c.lang.code]) out.push(`    <xhtml:link rel="alternate" hreflang="${c.lang.hreflang}" href="${SITE}${targets[c.lang.code]}"/>`);
    if (targets.en) out.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${targets.en}"/>`);
    return out.length > 2 ? "\n" + out.join("\n") + "\n  " : "";
  };
  const urls = [];
  const homeT = targetsFor("home", null, all);
  for (const c of all) if (homeT[c.lang.code]) urls.push(`  <url><loc>${SITE}${homeT[c.lang.code]}</loc>${alt(homeT)}</url>`);
  for (const p of CONFIG.staticPages.filter(Boolean)) urls.push(`  <url><loc>${SITE}/${p}</loc></url>`);
  const blogT = targetsFor("blog", null, all);
  for (const c of all) if (blogT[c.lang.code]) urls.push(`  <url><loc>${SITE}${blogT[c.lang.code]}</loc>${alt(blogT)}</url>`);
  for (const c of all) {
    for (const p of c.posts) {
      const t = targetsFor("post", p.key, all);
      urls.push(`  <url><loc>${SITE}${t[c.lang.code]}</loc><lastmod>${p.updated || p.date}</lastmod>${alt(t)}</url>`);
    }
  }
  write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);

  // llms.txt: a plain list of the site and every English guide, for AI assistants and search agents (Dec 2026)
  {
    const en = all.find((c) => !c.prefix) || all[0];
    const lines = [
      "# RelationshipAI",
      "",
      "> AI relationship coach and research-based relationship guides. Built on the Gottman Method, attachment theory and Nonviolent Communication. Written by Jonáš Schlögl. Not therapy.",
      "",
      "## Product",
      `- [Coach Chat](${SITE}/coach-chat/): talk through a fight or a worry and get calm, concrete next steps`,
      `- [Partner Practice](${SITE}/partner-practice/): rehearse a hard conversation with an AI that plays your partner`,
      `- [Together](${SITE}/together/): a live, guided talk with your partner and an AI mediator`,
      "",
      "## Topics",
      ...[["conflict", "Conflict"], ["communication", "Communication"], ["repairing-a-relationship", "Repairing a relationship"], ["attachment-styles", "Attachment styles"], ["overthinking", "Overthinking"]].map(([t, n]) => `- [${n}](${SITE}/blog/topic/${t}/)`),
      "",
      "## Guides",
      ...en.posts.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => `- [${p.title}](${SITE}/blog/${p.slug}/): ${p.description}`),
      "",
    ];
    write("llms.txt", lines.join("\n"));
  }

  // redirects for the translated blogs: /<lang>/blog/<english-slug>/ (old URLs, guessed links) go to the
  // translated article when there is one, otherwise to the English article. Rewritten on every build.
  {
    const rf = path.join(LANDING, "_redirects");
    if (fs.existsSync(rf)) {
      const en = all.find((c) => c.lang.code === "en");
      const lines = [];
      for (const c of all) {
        if (c.lang.code === "en") continue;
        lines.push(`/${c.lang.code}/blog/topic/  /blog/  301`, `/${c.lang.code}/blog/topic  /blog/  301`);
        for (const p of en.posts) {
          const tr = c.posts.find((x) => x.key === p.key);
          const target = tr ? `${c.prefix}/blog/${tr.slug}/` : `/blog/${p.slug}/`;
          const src = `${c.prefix}/blog/${p.slug}/`;
          if (src !== target) lines.push(`${src}  ${target}  301`);
        }
      }
      const BEGIN = "# BEGIN generated by build-blog.mjs (translated blog redirects, do not edit by hand)";
      const END = "# END generated by build-blog.mjs";
      let txt = fs.readFileSync(rf, "utf8");
      const block = `${BEGIN}\n${lines.join("\n")}\n${END}\n`;
      const i = txt.indexOf(BEGIN), j = txt.indexOf(END);
      if (i >= 0 && j > i) txt = txt.slice(0, i) + block + txt.slice(j + END.length + 1);
      else txt = block + txt;
      fs.writeFileSync(rf, txt);
    }
  }

  // helper commands
  if (process.argv.includes("--extract")) {
    const src = sourceTexts(enHome);
    fs.writeFileSync(path.join(I18N_DIR, "_source.json"), JSON.stringify(src, null, 1) + "\n");
    console.log(`i18n/_source.json: ${src.length} texts`);
  }
  if (process.argv.includes("--check")) {
    const src = sourceTexts(enHome);
    for (const ctx of ctxList) {
      const miss = src.filter((k) => !ctx.dict || typeof ctx.dict[k] !== "string" || !ctx.dict[k]);
      console.log(`${ctx.lang.code}: ${src.length - miss.length}/${src.length} translated`);
      miss.slice(0, 40).forEach((m) => console.log(`   - ${m.slice(0, 100)}`));
    }
  }
}

try { build(); } catch (e) { console.error("site build failed (site will deploy without these changes):", e); }
try { await import("./build-pages.mjs"); } catch (e) { console.error("pages build failed:", e); }
// Final step: real <h1>, JSON-LD and asset versions on the generated pages (idempotent, see seo-post.py)
try {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  execFileSync("python3", [fileURLToPath(new URL("./seo-post.py", import.meta.url)), fileURLToPath(new URL("../landing-page", import.meta.url))], { stdio: ["ignore", "ignore", "inherit"] });
  console.log("seo post-process: done");
} catch (e) { console.error("seo post-process skipped:", e.message); }

