// Builds every non-home, non-blog-article page in the current design from pages-src/ + sections of index.html.
// Runs after build-blog.mjs (it imports this file). Output: clean URLs like /partner-practice/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { page, homeSection, LANDING, esc } from "./shell.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "pages-src");
const read = (n) => fs.readFileSync(path.join(SRC, n), "utf8");
const write = (rel, html) => { const f = path.join(LANDING, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };

const URL_OF = { coach: "/coach-chat/", support: "/contact/", "blog-all": "/blog/",
  "blog-attachment": "/blog/topic/attachment-styles/", "blog-communication": "/blog/topic/communication/", "blog-conflict": "/blog/topic/conflict/",
  "blog-repair": "/blog/topic/repairing-a-relationship/", "blog-overthinking": "/blog/topic/overthinking/" };

/** Turn a modal panel into normal page content: visible, real links, no modal-only attributes. */
function panelHtml(id) {
  let h = read(`panel-${id}.html`);
  h = h.replace(/\shidden(?=[\s>])/, "");
  h = h.replace(/<button type="button" class="fm-next([^"]*)" data-go="([a-z-]+)">([\s\S]*?)<\/button>/g, (m, c, go, inner) => `<a class="fm-next${c}" href="${URL_OF[go]}">${inner}</a>`);
  h = h.replace(/href="#learn-([a-z-]+)"(\s+data-feature="[a-z-]+")?/g, (m, k) => `href="${URL_OF[k] || "/"}"`);
  h = h.replace(/\sdata-fclose/g, "").replace(/\sdata-feature="[a-z-]+"/g, "");
  h = h.replace(/href="#join"/g, 'href="https://app.relationshipaiadvice.com/register.html"').replace(/href="#faq"/g, 'href="/faq/"').replace(/href="#pricing"/g, 'href="/pricing/"');
  return h;
}
const JOIN_CTA = `<section class="sp-end"><div class="hx-wrap"><div class="sp-end-card"><h2>Your next conversation can go <em>better.</em></h2><p>Create a free account and rehearse the talk you have been putting off. No card needed.</p><a class="hx-btn" href="https://app.relationshipaiadvice.com/register.html" data-umami-event="cta-page-end">Try it free</a></div></div></section>`;

const PAGES = [
  { slug: "contact", panel: "support", title: "Contact RelationshipAI", desc: "Questions, feedback or a bug? Write to us by email or on Instagram and we will get back to you." },
  { slug: "blog/topic/attachment-styles", panel: "blog-attachment", title: "Attachment styles: articles | RelationshipAI", desc: "Articles on attachment style: the pattern you learned for getting close to people, and how you react when closeness feels uncertain." },
  { slug: "blog/topic/communication", panel: "blog-communication", title: "Communication in relationships: articles | RelationshipAI", desc: "Practical articles on communicating in a relationship: how to say hard things, apologise and be heard." },
  { slug: "blog/topic/conflict", panel: "blog-conflict", title: "Conflict in relationships: articles | RelationshipAI", desc: "Articles on arguments, recurring fights and how to handle conflict without making it worse." },
  { slug: "blog/topic/repairing-a-relationship", panel: "blog-repair", title: "Repairing a relationship: articles | RelationshipAI", desc: "Articles on rebuilding trust and repairing a relationship after a fight or a rough patch." },
  { slug: "blog/topic/overthinking", panel: "blog-overthinking", title: "Overthinking in a relationship: articles | RelationshipAI", desc: "Articles on stopping the spiral: how to stop overthinking in a relationship." },
];

// topic pages: intro, where to start and a short FAQ (with FAQPage schema), Dec 2026
const TOPIC_GUIDES = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "topic-guides.json"), "utf8"));
const escT = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function topicGuide(g) {
  return `<section class="tp-guide"><p class="tp-intro">${escT(g.intro)}</p><h2>Where to start</h2><div class="tp-start">${g.start.map((s) => `<a href="${s[0]}"><b>${escT(s[1])}</b><span>${escT(s[2])}</span></a>`).join("")}</div><h2>Quick answers</h2>${g.faq.map((f) => `<details class="tp-faq"><summary>${escT(f[0])}</summary><p>${escT(f[1])}</p></details>`).join("")}</section>`;
}
for (const p of PAGES) {
  const g = TOPIC_GUIDES[p.panel];
  if (g) { p.title = g.title; p.desc = g.desc; p.jsonld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: g.faq.map((f) => ({ "@type": "Question", name: f[0], acceptedAnswer: { "@type": "Answer", text: f[1] } })) }; }
  const cls = p.panel.startsWith("blog") ? "sp-topic" : "sp-feature";
  write(`${p.slug}/index.html`, page({ title: p.title, description: p.desc, path: `/${p.slug}/`, cls,
    jsonld: p.jsonld,
    body: `<div class="sp-panel">${g ? panelHtml(p.panel).replace('<div class="fm-foot">', topicGuide(g) + '<div class="fm-foot">') : panelHtml(p.panel)}</div>\n${p.panel.startsWith("blog") || p.panel === "support" ? "" : JOIN_CTA}` }));
}

// about
write("about/index.html", page({ title: "About RelationshipAI | Founded by Jonáš Schlögl", description: "RelationshipAI was founded by Jonáš Schlögl, who studied social sciences at Comenius University and wanted calm, structured help for the hardest conversations, available at 2am.", path: "/about/", cls: "sp-about",
  body: `<div class="sp-wrap">${read("about.html").replace('href="#join"', 'href="https://app.relationshipaiadvice.com/register.html"').replace('href="method.html"', 'href="/method/"').replace(/\sdata-close/g, "")}</div>` }));

// legal + method (existing copy, new shell)
const LEGAL = { method: ["Our Method | RelationshipAI", "The research RelationshipAI's coaching is grounded in (the Gottman Method, attachment theory, and Nonviolent Communication) with sources, not just name-dropping.", "sp-method"],
  privacy: ["Privacy Policy | RelationshipAI", "How RelationshipAI collects, uses and protects your information, including your conversations and partner profiles. Plain language, no selling of data, no AI training on your chats.", "sp-legal"],
  terms: ["Terms of Service | RelationshipAI", "The rules for using RelationshipAI: what the service is and isn't, your account, acceptable use, plans and billing, and limits of liability.", "sp-legal"] };
for (const [k, [t, d, c]] of Object.entries(LEGAL)) write(`${k}/index.html`, page({ title: t, description: d, path: `/${k}/`, cls: c, body: read(`${k}.html`) }));

// sections lifted from the home page, so they never drift apart
for (const [slug, id, title, desc] of [
  ["pricing", "pricing", "Pricing | RelationshipAI", "Start free. Upgrade when it helps. Pro with a 7-day free trial, billed monthly or yearly."],
  ["faq", "faq", "FAQ | RelationshipAI", "Answers to common questions about RelationshipAI: privacy, therapy, partners, plans and more."],
  ["early-access", "join", "Try RelationshipAI free | RelationshipAI", "Create a free RelationshipAI account in about a minute. No card needed."],
]) {
  let sec = homeSection(id);
  if (!sec) { console.warn(`pages: section #${id} not found in index.html`); continue; }
  sec = sec.replace(/href="#join"/g, 'href="https://app.relationshipaiadvice.com/register.html"').replace(/href="#faq"/g, 'href="/faq/"');
  write(`${slug}/index.html`, page({ title, description: desc, path: `/${slug}/`, cls: `sp-sec sp-${slug}`, body: sec }));
}
console.log(`pages: ${PAGES.length + 1 + Object.keys(LEGAL).length + 3} pages written`);

// feature pages: Coach Chat, Partner Practice, Together
await import("./build-features.mjs");

// free quizzes (/quiz/)
await import("./build-quiz.mjs");

// free tool pages (/tools/): quick check teaser, the full check lives in the app
await import("./build-tools.mjs");

// 404 page (Cloudflare serves it for missing paths, see not_found_handling in wrangler.jsonc); t.js sends a page-404 event.
write("404.html", page({ title: "Page not found | RelationshipAI", description: "This page does not exist anymore.", path: "/404.html", noindex: true, cls: "sp-about",
  body: `<section class="sp-hero"><div class="wrap"><h1 class="sp-h1">This page is <em>gone.</em></h1><p class="sp-lead">It may have moved, or the link was mistyped. Here is where most people find what they need.</p>
  <p><a class="hx-btn" href="/blog/" data-umami-event="404-blog">Read the blog</a> <a class="hx-btn" href="/quiz/" data-umami-event="404-quiz">Take a free quiz</a> <a class="hx-btn" href="/" data-umami-event="404-home">Go home</a></p></div></section>` }).replace("<html lang=\"en\">", "<html lang=\"en\" data-page=\"404\">"));

