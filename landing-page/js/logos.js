/* One continuous pastel blob field behind the logo band and the Message check section.
   The noise field is fixed to the page (it travels with the content when you scroll); what changes is how much of it shows:
   the coverage is highest at the vertical middle of the screen and melts away towards the top and bottom edge, evenly over the
   full width. Same palette and soft dissolve as blobs.js. Reduced motion: a still picture. */
(function(){
  var sec=document.querySelector('.lg'),host=document.getElementById('try');
  if(!sec||!host||!window.requestAnimationFrame)return;
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv=document.createElement('canvas');cv.className='lgf';cv.setAttribute('aria-hidden','true');host.insertBefore(cv,host.firstChild);
  var ctx=cv.getContext('2d');if(!ctx)return;
  var PINK=[248,191,204],PEACH=[250,201,172],BUT=[251,220,154];
  var W=0,H=0,K=2.6,topY=0,hgt=0,V=null,COL=null,img=null,out=null,ready=false,tick=false,vis=false,lastKey='';
  function hash(x,y,s){var h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
  function vnoise(x,y,s){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    var a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function fbm(x,y,s,o){var sum=0,amp=1,tot=0,f=1;for(var i=0;i<o;i++){sum+=amp*vnoise(x*f,y*f,s+i*17);tot+=amp;amp*=.5;f*=2.03;}return sum/tot;}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function pageTop(el){return el.getBoundingClientRect().top+(window.pageYOffset||0);}

  function build(){
    var y0=pageTop(sec),y1=pageTop(host)+host.offsetHeight,cssW=host.clientWidth;
    if(!cssW||y1<=y0)return;
    topY=y0;hgt=y1-y0;
    cv.style.top=(y0-pageTop(host))+'px';cv.style.height=hgt+'px';
    K=cssW<761?3.2:2.6;
    W=Math.max(100,Math.round(cssW/K));H=Math.max(100,Math.round(hgt/K));cv.width=W;cv.height=H;
    img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer);V=new Float32Array(W*H);COL=new Uint32Array(W*H);
    var sc=cssW<761?150:235;                                   // blob size in css px (smaller on phones)
    for(var y=0;y<H;y++){var py=y*K,fadeT=sstep(0,.07,py/hgt),fadeB=sstep(0,.09,1-py/hgt);
      for(var x=0;x<W;x++){var i=y*W+x,px=x*K;
        var n=fbm(px/sc+3,py/sc+5,11,5);
        n=.5+(n-.5)*2.7;
        V[i]=n-(1-fadeT*fadeB)*.9;                             // nothing is cut off at the very top / bottom of the field
        var t=sstep(.3,.7,fbm(px/(sc*2.6)+7,py/(sc*2.6)+2,99,2)),c0,c1,u;
        if(t<.5){c0=PINK;c1=PEACH;u=t*2;}else{c0=PEACH;c1=BUT;u=(t-.5)*2;}
        var g=1-.05*hash(x,y,5);
        COL[i]=(Math.min(255,Math.round((c0[2]+(c1[2]-c0[2])*u)*g))<<16)|(Math.min(255,Math.round((c0[1]+(c1[1]-c0[1])*u)*g))<<8)|Math.min(255,Math.round((c0[0]+(c1[0]-c0[0])*u)*g));}}
    ready=true;lastKey='';draw();
  }
  function draw(){
    tick=false;if(!ready)return;
    var vh=window.innerHeight||800,sy=window.pageYOffset||0;
    var key=reduce?'r':(Math.round(sy)+'_'+vh);if(key===lastKey)return;lastKey=key;
    var amax=.8*255,w=.06,n=W*H,r0,r1;
    out.fill(0);
    if(reduce){r0=0;r1=H;}else{r0=Math.max(0,Math.floor((sy-topY-60)/K));r1=Math.min(H,Math.ceil((sy+vh-topY+60)/K));}
    for(var y=r0;y<r1;y++){
      var vy=y*K+topY-sy,d,c;
      if(reduce){d=(y*K-hgt*.45)/(hgt*.5);}else{d=(vy-vh*.5)/(vh*.5);}
      c=Math.exp(-d*d*1.9);                                    // 1 in the middle of the screen, ~.15 at its edges
      var thr=1.16-c*.72,lo=thr-w,inv=1/(2*w),o=y*W;
      for(var x=0;x<W;x++){var i=o+x,t=(V[i]-lo)*inv;if(t<=0)continue;if(t>1)t=1;t=t*t*(3-2*t);out[i]=COL[i]|((t*amax)<<24);}
    }
    ctx.putImageData(img,0,0);
  }
  function onScroll(){if(!tick&&vis){tick=true;requestAnimationFrame(draw);}}
  if('IntersectionObserver' in window){new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(vis)onScroll();},{rootMargin:'200px 0px'}).observe(cv);}else{vis=true;}
  window.addEventListener('scroll',onScroll,{passive:true});
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(build,180);});
  window.addEventListener('load',function(){build();setTimeout(build,600);});build();
})();
