#!/usr/bin/env python3
"""Post-process step run at the end of build-blog.mjs (idempotent): real h1 on sub-pages, JSON-LD, asset ?v bump. Usage: seo-post.py <landing-page dir>"""
import re, sys, json, html
from pathlib import Path

root = Path(sys.argv[1])
SITE = "https://relationshipaiadvice.com"
ORG = {"@type": "Organization", "@id": SITE + "/#org", "name": "RelationshipAI", "url": SITE + "/",
       "logo": SITE + "/icon-512.png", "sameAs": ["https://www.instagram.com/relationshipai_/"]}
FOUNDER = {"@type": "Person", "@id": SITE + "/about/#founder", "name": "Jonáš Schlögl", "jobTitle": "Founder", "sameAs": ["https://www.linkedin.com/in/jon%C3%A1%C5%A1-schl%C3%B6gl-a15b25453"], "image": SITE + "/img/founder/jonas-schlogl.webp", "description": "Founder of RelationshipAI. Studied social sciences at Comenius University.", "alumniOf": {"@type": "CollegeOrUniversity", "name": "Comenius University", "url": "https://uniba.sk/en/"}, "email": "relationshipai.advice@gmail.com",
           "url": SITE + "/about/", "worksFor": {"@id": SITE + "/#org"}}
changed = []

def rw(path, fn):
    p = root / path
    s = p.read_text(encoding="utf-8")
    n = fn(s)
    if n != s:
        p.write_text(n, encoding="utf-8")
        changed.append(path)

def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + '</script>'

def add_ld(s, obj):
    if "application/ld+json" in s:
        return s
    return s.replace("</head>", "  " + ld(obj) + "\n</head>", 1)

def crumbs(items):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(items)]}

# ---------- 1) h1 on sub-pages (first h2 becomes h1) ----------
H1_PAGES = ["about", "pricing", "faq", "contact", "partner-practice", "coach-chat", "message-check",
            "other-tools", "privacy", "terms"]

def to_h1(s):
    if re.search(r"<h1[\s>]", s):
        return s
    m = re.search(r"<h2(\s[^>]*)?>", s)
    if not m:
        return s
    start = m.start()
    end = s.index("</h2>", m.end())
    return s[:start] + "<h1" + (m.group(1) or "") + ">" + s[m.end():end] + "</h1>" + s[end + 5:]

for pg in H1_PAGES:
    rw(f"{pg}/index.html", to_h1)

# /start is rendered by JS: add a visually hidden h1 for crawlers and screen readers
def start_h1(s):
    if "<h1" in s:
        return s
    h = ('<h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">'
         'Find your attachment style</h1>')
    return s.replace('<body data-qz-standalone>', '<body data-qz-standalone>\n  ' + h, 1)
rw("start/index.html", start_h1)

# ---------- 2) keep styling identical: h2 selectors also match h1 ----------
SEL = re.compile(r"(^|[\s,>+~(])h2(?![\w-])", re.M)
def css_compat(s):
    # only touch selector text (before '{'), never declaration bodies
    out, i = [], 0
    for m in re.finditer(r"([^{}]+)\{", s):
        pass
    def fix_block(match):
        sel = match.group(1)
        if sel.lstrip().startswith("@") or ":is(h1,h2)" in sel:
            return match.group(0)
        return SEL.sub(lambda mm: mm.group(1) + ":is(h1,h2)", sel) + "{"
    return re.sub(r"([^{}]+)\{", fix_block, s)

for css in ["home.css", "f-skin.css", "premium.css", "polish.css", "light-pages.css", "pages.css",
            "mobile.css", "mobile-pages.css", "mobile-acc.css", "mobile-sheet.css", "sections.css",
            "light.css", "style.css", "why.css", "proof.css", "motion.css"]:
    if (root / "css" / css).exists():
        rw("css/" + css, css_compat)

for js in ["motion.js", "mobile-motion.js"]:
    rw("js/" + js, lambda s: re.sub(r"(\.hx-head|\.hx-final|\.apr-head) h2", r"\1 :is(h1,h2)", s))


# method page: its h1 <em> was unstyled before; keep that exactly
rw("method/index.html", lambda s: s if "mt-h1-keep" in s else s.replace("</head>", '  <style id="mt-h1-keep">html body main .mt-hero h1 em{color:#3b2218!important;-webkit-text-fill-color:#3b2218!important;background:none!important}</style>\n</head>', 1))

# ---------- 3) JSON-LD ----------
def home_ld(s):
    s2 = re.sub(r'<script type="application/ld\+json">\{"@context":"https://schema.org","@graph":\[\{"@type":"Organization".*?</script>',
                lambda m: ld({"@context": "https://schema.org", "@graph": [
                    dict(ORG, foundingDate="2026", description="RelationshipAI is a private AI relationship coach: talk things through, check a message before you send it, and rehearse hard conversations.",
                         founder={"@id": SITE + "/about/#founder"},
                         contactPoint={"@type": "ContactPoint", "contactType": "customer support", "email": "relationshipai.advice@gmail.com", "availableLanguage": ["en"]}),
                    FOUNDER,
                    {"@type": "WebSite", "@id": SITE + "/#website", "name": "RelationshipAI", "url": SITE + "/", "publisher": {"@id": SITE + "/#org"}, "inLanguage": "en"},
                    {"@type": "WebApplication", "name": "RelationshipAI", "url": SITE + "/", "applicationCategory": "LifestyleApplication",
                     "operatingSystem": "Web", "browserRequirements": "Requires JavaScript",
                     "description": "AI relationship coach with Coach Chat, Message check and Partner Practice. Free plan available.",
                     "publisher": {"@id": SITE + "/#org"},
                     "offers": [{"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "EUR"}]}]}),
                s, count=1, flags=re.S)
    return s2
rw("index.html", home_ld)

def about_ld(s):
    return add_ld(s, {"@context": "https://schema.org", "@graph": [
        {"@type": "AboutPage", "@id": SITE + "/about/#page", "dateModified": "2026-12-02", "url": SITE + "/about/", "name": "About RelationshipAI",
         "about": {"@id": SITE + "/#org"}, "mainEntity": {"@id": SITE + "/about/#founder"}},
        dict(ORG, foundingDate="2026", founder={"@id": SITE + "/about/#founder"}), FOUNDER,
        crumbs([("RelationshipAI", SITE + "/"), ("About", SITE + "/about/")])]})
rw("about/index.html", about_ld)

def pricing_ld(s):
    return add_ld(s, {"@context": "https://schema.org", "@graph": [
        {"@type": "WebApplication", "name": "RelationshipAI", "url": SITE + "/", "applicationCategory": "LifestyleApplication",
         "operatingSystem": "Web", "publisher": {"@id": SITE + "/#org"},
         "offers": [
             {"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "EUR", "url": SITE + "/pricing/"},
             {"@type": "Offer", "name": "Pro monthly", "price": "9.99", "priceCurrency": "EUR", "url": SITE + "/pricing/"},
             {"@type": "Offer", "name": "Pro yearly", "price": "69.99", "priceCurrency": "EUR", "url": SITE + "/pricing/"}]},
        ORG, crumbs([("RelationshipAI", SITE + "/"), ("Pricing", SITE + "/pricing/")])]})
rw("pricing/index.html", pricing_ld)

def faq_ld(s):
    qa = re.findall(r'<details class="faq-item"[^>]*>\s*<summary>(.*?)</summary>\s*(.*?)</details>', s, re.S)
    def clean(t):
        return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", t))).strip()
    ents = [{"@type": "Question", "name": clean(q), "acceptedAnswer": {"@type": "Answer", "text": clean(a)}} for q, a in qa]
    return add_ld(s, {"@context": "https://schema.org", "@graph": [
        {"@type": "FAQPage", "mainEntity": ents},
        crumbs([("RelationshipAI", SITE + "/"), ("FAQ", SITE + "/faq/")])]})
rw("faq/index.html", faq_ld)

rw("contact/index.html", lambda s: add_ld(s, {"@context": "https://schema.org", "@graph": [
    {"@type": "ContactPage", "url": SITE + "/contact/", "name": "Contact RelationshipAI", "about": {"@id": SITE + "/#org"}},
    dict(ORG, contactPoint={"@type": "ContactPoint", "contactType": "customer support", "email": "relationshipai.advice@gmail.com"}),
    crumbs([("RelationshipAI", SITE + "/"), ("Contact", SITE + "/contact/")])]}))

TOOLS = {"partner-practice": "Partner Practice", "coach-chat": "Coach Chat", "message-check": "Message check", "other-tools": "More tools"}
for slug, name in TOOLS.items():
    def f(s, slug=slug, name=name):
        t = re.search(r"<title>([^<]*)</title>", s).group(1).split(" | ")[0]
        return add_ld(s, {"@context": "https://schema.org", "@graph": [
            {"@type": "WebPage", "url": f"{SITE}/{slug}/", "name": html.unescape(t), "isPartOf": {"@id": SITE + "/#website"}},
            crumbs([("RelationshipAI", SITE + "/"), (name, f"{SITE}/{slug}/")])]})
    rw(f"{slug}/index.html", f)


# ---------- 4) cache-bust: pages that link the changed css/js get a new ?v= ----------
mod_assets = ["css/" + c for c in ["home.css", "f-skin.css", "premium.css", "polish.css", "light-pages.css", "pages.css",
              "mobile.css", "sections.css", "light.css", "style.css", "proof.css"]] + ["js/motion.js", "js/mobile-motion.js"]
SKIP = ("blog/", "es/", "sv/", "ro/", "fi/", "nl/", "node_modules/")
import os
def _pages():
    for dp, dns, fns in os.walk(root):
        rel_dir = os.path.relpath(dp, root)
        dns[:] = [d for d in dns if not (rel_dir == "." and d + "/" in SKIP) and not re.search(r" \d+$", d) and d not in ("node_modules", ".git")]
        if "index.html" in fns:
            yield Path(dp) / "index.html"
for f in _pages():
    rel = str(f.relative_to(root))
    try:
        t = f.read_text(encoding="utf-8")
    except OSError:
        continue
    n = t
    for a in set(mod_assets):
        n = re.sub(r'((?:/)?' + re.escape(a) + r')\?v=([\w.]+?)(?:h1)?(?=["\'&])', r'\1?v=\2h1', n)
    if n != t:
        f.write_text(n, encoding="utf-8")
        changed.append(rel + " (asset versions)")

print("changed:", len(changed))
for c in changed:
    print(" ", c)
