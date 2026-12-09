#!/usr/bin/env python3
"""Zluci CSS home stranky do landing-page/css/bundle.css (zdrojove subory ostavaju).
Pouzitie (z priecinka RelationshipAI):  python3 landing-deploy/bundle-css.py
Po kazdej uprave niektoreho z tychto CSS spusti znova a commitni css/bundle.css + index.html."""
import re, hashlib, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'landing-page')
names = "home premium f-skin start logos try experts hero-quotes testers light mobile mobile-acc mobile-sheet polish motion sections why proof flagvid atmos herocut heroquote herocouple mobile-flat".split()

def mini(s):
    out = []; i = 0; n = len(s); ws = False
    while i < n:
        c = s[i]
        if c == '/' and s[i+1:i+2] == '*':
            j = s.find('*/', i+2); i = n if j < 0 else j+2; continue
        if c in '"\'':
            j = i+1
            while j < n and s[j] != c:
                if s[j] == '\\': j += 1
                j += 1
            out.append(s[i:j+1]); i = j+1; ws = False; continue
        if s.startswith('url(', i) and s[i+4:i+5] not in '"\'':
            j = s.find(')', i); out.append(s[i:j+1]); i = j+1; ws = False; continue
        if c in ' \t\r\n':
            ws = True; i += 1; continue
        if ws and out:
            prev = out[-1][-1]
            if not (prev in '{};,:>' or c in '{};,>'):
                out.append(' ')
        ws = False
        out.append(c); i += 1
    return ''.join(out).replace(';}', '}')

parts = [mini(open(os.path.join(root, 'css', n + '.css'), encoding='utf-8').read()) for n in names]
b = '\n'.join(parts)
open(os.path.join(root, 'css', 'bundle.css'), 'w', encoding='utf-8').write(b)
h = hashlib.md5(b.encode()).hexdigest()[:8]
p = os.path.join(root, 'index.html')
s = open(p, encoding='utf-8').read()
s2 = re.sub(r'css/bundle\.css\?v=[\w]+', 'css/bundle.css?v=' + h, s)
if s2 != s: open(p, 'w', encoding='utf-8').write(s2)
print('bundle', len(b), 'bytes, v=' + h)
