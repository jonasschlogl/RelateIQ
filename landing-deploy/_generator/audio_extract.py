import re,sys,glob,os
from bs4 import BeautifulSoup
SKIP="aside, figure, .chk, .say, .tool-card, .glance, .pref-src, .rb, .sources-box, details"
def extract(path):
    s=BeautifulSoup(open(path),"html.parser")
    out=[]
    h1=s.select_one(".article-main h1")
    if h1: out.append(("h",h1.get_text(" ",strip=True)))
    body=s.select_one(".article-body")
    skip=set(id(x) for sel in SKIP.split(",") for x in body.select(sel.strip()))
    for el in body.find_all(["h2","h3","p","li","blockquote"]):
        if any(id(p) in skip for p in [el,*el.parents]): continue
        if el.name=="li" and el.find("p"): continue
        if el.name in("p","li") and el.find_parent("blockquote"): continue
        t=re.sub(r"\s+"," ",el.get_text(" ",strip=True)).strip()
        t=re.sub(r"\s+([,.!?;:])",r"\1",t)
        if t and not t.startswith("http"): out.append(("h" if el.name in("h2","h3") else "p",t))
    # drop sources section
    res=[];cut=False
    for k,t in out:
        if k=="h" and re.match(r"^(Sources|References)\b",t,re.I): cut=True
        elif k=="h": cut=False
        if not cut: res.append((k,t))
    return res
if __name__=="__main__":
    tot=0
    for f in sorted(glob.glob("landing-page/blog/*/index.html")):
        slug=f.split("/")[2]
        if slug in("topic","page"): continue
        r=extract(f); w=sum(len(t.split()) for _,t in r); tot+=w
        print(slug,w)
    print("TOTAL",tot)
