/* Inspired-by logos: a deep cocoa blob (noise field + threshold, as in blobs.js) swells behind the white logos while
   the row travels through the screen and melts away again when it leaves. Logos fade in with it.
   Without JS the blob is a plain rounded pill, with reduced motion the finished blob is shown. */
(function(){
  var sec=document.querySelector('.lg');if(!sec)return;
  var box=sec.querySelector('.lg-box'),cv=sec.querySelector('.lg-cv'),row=sec.querySelector('.lg-row');
  if(!box||!cv||!cv.getContext)return;
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx=cv.getContext('2d'),A_=[59,34,24],B_=[104,50,50],C_=[140,76,50],W=0,H=0,V=null,COL=null,img=null,out=null,ready=false,last=-1,tick=false,vis=false;
  function hash(x,y,s){var h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
  function vnoise(x,y,s){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    var a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function fbm(x,y,s,o){var sum=0,amp=1,tot=0,f=1;for(var i=0;i<o;i++){sum+=amp*vnoise(x*f,y*f,s+i*17);tot+=amp;amp*=.5;f*=2.03;}return sum/tot;}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function cl(x){return x<0?0:x>1?1:x;}
  function build(){
    var cw=cv.clientWidth,ch=cv.clientHeight;if(!cw||!ch)return;
    var k=2.4;W=Math.max(120,Math.round(cw/k));H=Math.max(60,Math.round(ch/k));cv.width=W;cv.height=H;
    img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer);V=new Float32Array(W*H);COL=new Uint32Array(W*H);
    var sx=cw/1000,sy=ch/1000;
    for(var y=0;y<H;y++)for(var x=0;x<W;x++){var i=y*W+x,xx=x/W,yy=y/H;
      var ex=(xx-.5)/.5,ey=(yy-.5)/.5,d=Math.pow(Math.abs(ex),6)+ey*ey;
      var A=cl(1-.6*d);                                     // wide plateau over the logos, falling off towards the edge
      var nn=fbm(xx*sx*5.5+2,yy*sy*5.5+4,5,4);
      V[i]=A+(nn-.5)*.7*(1-A)+(nn-.5)*.1;
      var t=sstep(.3,.7,fbm(xx*sx*1.4+7,yy*sy*1.4+3,99,2)),c0,c1,u;
      if(t<.5){c0=A_;c1=B_;u=t*2;}else{c0=B_;c1=C_;u=(t-.5)*2;}
      var g=1-.05*hash(x,y,3);
      COL[i]=(Math.min(255,Math.round((c0[2]+(c1[2]-c0[2])*u)*g))<<16)|(Math.min(255,Math.round((c0[1]+(c1[1]-c0[1])*u)*g))<<8)|Math.min(255,Math.round((c0[0]+(c1[0]-c0[0])*u)*g));}
    ready=true;last=-1;draw();
  }
  function cov(){
    if(reduce)return 1;
    var vh=window.innerHeight||800,r=sec.getBoundingClientRect(),tt=cl((vh-r.top)/(vh+r.height));
    return sstep(.1,.42,tt)*(1-sstep(.78,1,tt));              // swells in, stays while the row is on screen, melts away when it leaves
  }
  function draw(){
    tick=false;if(!ready)return;var c=cov();if(Math.abs(c-last)<.002)return;last=c;
    var thr=1.18-c*.9,w=.08,lo=thr-w,inv=1/(2*w),n=out.length,amax=.97*255;
    for(var i=0;i<n;i++){var t=(V[i]-lo)*inv;if(t<=0){out[i]=0;continue;}if(t>1)t=1;t=t*t*(3-2*t);out[i]=COL[i]|((t*amax)<<24);}
    ctx.putImageData(img,0,0);
    row.style.opacity=sstep(.2,.6,c).toFixed(3);
  }
  function onScroll(){if(!tick&&vis){tick=true;requestAnimationFrame(draw);}}
  sec.classList.add('lg-js');row.style.opacity=reduce?'1':'0';
  if('IntersectionObserver' in window){new IntersectionObserver(function(es){vis=es[0].isIntersecting;onScroll();},{rootMargin:'160px 0px'}).observe(sec);}else{vis=true;}
  window.addEventListener('scroll',onScroll,{passive:true});
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){build();},180);});
  window.addEventListener('load',build);build();
})();
