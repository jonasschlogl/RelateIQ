/* Pastel blob field behind "promise / experts / privacy" (same idea as the one behind the logos and Message check):
   a noise field that travels through the section with the scroll, shown most strongly at the vertical middle of the screen and
   melting away towards its top and bottom edge, evenly over the full width. On the pinned stage the field drifts upwards in step
   with the scroll progress; where the sections simply stack it is fixed to the page. Reduced motion: still picture. */
(function(){
  var sec=document.getElementById('proof'),stick=sec&&sec.querySelector('.px-stick');
  if(!stick||!window.requestAnimationFrame)return;
  var root=document.documentElement,reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv=document.createElement('canvas');cv.className='pfx';cv.setAttribute('aria-hidden','true');stick.insertBefore(cv,stick.firstChild);
  var ctx=cv.getContext('2d');if(!ctx)return;
  var PINK=[248,191,204],PEACH=[250,201,172],BUT=[251,220,154];
  var W=0,H=0,K=2.8,hgt=0,span=0,pinned=false,V=null,COL=null,img=null,out=null,ready=false,tick=false,vis=false,lastKey='',lr0=0,lr1=0,sig='';
  function hash(x,y,s){var h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
  function vnoise(x,y,s){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    var a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function fbm(x,y,s,o){var sum=0,amp=1,tot=0,f=1;for(var i=0;i<o;i++){sum+=amp*vnoise(x*f,y*f,s+i*17);tot+=amp;amp*=.5;f*=2.03;}return sum/tot;}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function cl(x){return x<0?0:x>1?1:x;}

  function measure(){
    var vh=window.innerHeight||800;pinned=root.classList.contains('px-pin');
    if(pinned){span=Math.max(0,sec.offsetHeight-vh);hgt=vh+span;}else{span=0;hgt=stick.offsetHeight;}
    return [pinned,Math.round(hgt),stick.clientWidth].join('_');
  }
  function build(){
    sig=measure();var cssW=stick.clientWidth;if(!cssW||hgt<50)return;
    cv.style.height=hgt+'px';
    K=cssW<761?3.2:2.8;
    W=Math.max(100,Math.round(cssW/K));H=Math.max(100,Math.round(hgt/K));cv.width=W;cv.height=H;
    img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer);V=new Float32Array(W*H);COL=new Uint32Array(W*H);
    var sc=cssW<761?150:250,edge=Math.min(140,hgt*.07);
    for(var y=0;y<H;y++){var py=y*K,fade=sstep(0,edge,py)*sstep(0,edge,hgt-py);
      for(var x=0;x<W;x++){var i=y*W+x,px=x*K;
        var n=fbm(px/sc+9,py/sc+2,41,5);n=.5+(n-.5)*2.7;
        V[i]=n-(1-fade)*.9;
        var t=sstep(.3,.7,fbm(px/(sc*2.6)+4,py/(sc*2.6)+8,77,2)),c0,c1,u;
        if(t<.5){c0=BUT;c1=PINK;u=t*2;}else{c0=PINK;c1=PEACH;u=(t-.5)*2;}
        var g=1-.05*hash(x,y,5);
        COL[i]=(Math.min(255,Math.round((c0[2]+(c1[2]-c0[2])*u)*g))<<16)|(Math.min(255,Math.round((c0[1]+(c1[1]-c0[1])*u)*g))<<8)|Math.min(255,Math.round((c0[0]+(c1[0]-c0[0])*u)*g));}}
    ready=true;lastKey='';lr0=0;lr1=H;draw();
  }
  function draw(){
    tick=false;if(!ready)return;
    var vh=window.innerHeight||800,r=stick.getBoundingClientRect(),off=0;
    if(pinned&&span>0){var sr=sec.getBoundingClientRect();off=cl(-sr.top/span)*span;}
    var key=reduce?'r':(Math.round(r.top)+'_'+Math.round(off)+'_'+vh);if(key===lastKey)return;lastKey=key;
    cv.style.transform=off?'translate3d(0,'+(-off).toFixed(1)+'px,0)':'';
    var amax=.68*255,w=.06,r0,r1;
    out.fill(0);
    if(reduce){r0=0;r1=H;}else{r0=Math.max(0,Math.floor((off-r.top-60)/K));r1=Math.min(H,Math.ceil((off-r.top+vh+60)/K));if(r1<r0)r1=r0;}
    for(var y=r0;y<r1;y++){
      var d=reduce?(y*K-hgt*.5)/(hgt*.55):(r.top+y*K-off-vh*.5)/(vh*.5);
      var c=Math.exp(-d*d*1.9),thr=1.16-c*.64,lo=thr-w,inv=1/(2*w),o=y*W;
      for(var x=0;x<W;x++){var i=o+x,t=(V[i]-lo)*inv;if(t<=0)continue;if(t>1)t=1;t=t*t*(3-2*t);out[i]=COL[i]|((t*amax)<<24);}
    }
    var dy=Math.min(r0,lr0),dh=Math.max(r1,lr1)-dy;lr0=r0;lr1=r1;
    if(dh>0)ctx.putImageData(img,0,0,0,dy,W,dh);
  }
  function onScroll(){if(!tick&&vis){tick=true;requestAnimationFrame(draw);}}
  function check(){if(measure()!==sig)build();else{lastKey='';onScroll();}}
  if('IntersectionObserver' in window){new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(vis)onScroll();},{rootMargin:'200px 0px'}).observe(sec);}else{vis=true;}
  window.addEventListener('scroll',onScroll,{passive:true});
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(check,200);});
  window.addEventListener('load',function(){setTimeout(check,400);setTimeout(check,1500);});
  build();
})();
