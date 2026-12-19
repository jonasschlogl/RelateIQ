# Narration for English blog posts with Kokoro TTS (voice af_heart).
# Setup: pip install kokoro-onnx soundfile beautifulsoup4; download kokoro-v1.0.onnx and voices-v1.0.bin
# from github.com/thewh1teagle/kokoro-onnx releases (model-files-v1.0) into $KOKORO_DIR (default /tmp/kokoro).
# Run from the repo root after node build-blog.mjs:  python3 landing-deploy/_generator/make_audio.py slugs.txt
# Only posts whose text changed are re-generated (hash in landing-deploy/audio-manifest.json). Then build-blog again.
import sys,os,json,hashlib,re,subprocess,time
import numpy as np, soundfile as sf
sys.path.insert(0,os.path.dirname(__file__))
from audio_extract import extract
from kokoro_onnx import Kokoro
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),"../.."))
OUT=f"{REPO}/landing-page/audio/blog"; MAN=f"{REPO}/landing-deploy/audio-manifest.json"
VOICE="af_heart"; VER="1"
os.makedirs(OUT,exist_ok=True)
man=json.load(open(MAN)) if os.path.exists(MAN) else {}
k=Kokoro(os.environ.get("KOKORO_DIR","/tmp/kokoro")+"/kokoro-v1.0.onnx",os.environ.get("KOKORO_DIR","/tmp/kokoro")+"/voices-v1.0.bin")
def fix(t):
    t=t.replace("RelationshipAI","Relationship A.I.").replace(" AI "," A.I. ").replace("AI's","A.I.'s")
    t=re.sub(r"^(\d+)\.\s",r"\1. ",t)
    t=t.replace("&"," and ").replace("vs."," versus ").replace(" vs "," versus ")
    return t
order=[l.strip() for l in open(sys.argv[1])] if len(sys.argv)>1 else sorted(d for d in os.listdir(f"{REPO}/landing-page/blog") if os.path.exists(f"{REPO}/landing-page/blog/{d}/index.html") and d not in ("topic","page"))
deadline=time.time()+float(os.environ.get("BUDGET","6600"))
for slug in order:
    if not slug: continue
    p=f"{REPO}/landing-page/blog/{slug}/index.html"
    if not os.path.exists(p): continue
    items=extract(p); h=hashlib.sha1((VER+VOICE+json.dumps(items)).encode()).hexdigest()[:12]
    if man.get(slug,{}).get("hash")==h and os.path.exists(f"{OUT}/{slug}.mp3"): continue
    if time.time()>deadline: print("budget out",flush=True); break
    t0=time.time(); parts=[]; sr=24000
    for i,(kind,t) in enumerate(items):
        a,sr=k.create(fix(t),voice=VOICE,speed=1.0,lang="en-us")
        if kind=="h" and i>0: parts.append(np.zeros(int(sr*0.45),dtype=np.float32))
        parts.append(a.astype(np.float32))
        parts.append(np.zeros(int(sr*(0.6 if kind=="h" else 0.35)),dtype=np.float32))
    audio=np.concatenate(parts); wav=f"/tmp/{slug}.wav"; sf.write(wav,audio,sr)
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",wav,"-ac","1","-ar","24000","-c:a","libmp3lame","-b:a","40k",f"{OUT}/{slug}.mp3"],check=True); os.remove(wav)
    man[slug]={"hash":h,"dur":round(len(audio)/sr),"voice":VOICE}
    json.dump(man,open(MAN,"w"),indent=1,sort_keys=True)
    print(slug,man[slug]["dur"],"s in",round(time.time()-t0),"s",flush=True)
print("done",flush=True)
