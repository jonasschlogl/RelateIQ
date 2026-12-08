/* Dissolve blobs (own implementation). Every .bx[data-seed] gets a canvas.
   noise field n(x,y)  +  threshold th(scroll)  ->  organic soft-edged patches in pink / peach / butter.
   - plain box: one swell while the box travels through the viewport
   - data-track="#id": the box lives in a pinned stage; the scroll progress of that stage is cut into slices
     (data-slices) and every slice gets its own patches that swell and melt away before the next one. */
(function(){
  var boxes=[].slice.call(document.querySelectorAll('.bx[data-seed]'));
  if(!boxes.length||!window.requestAnimationFrame)return;
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PINK=[248,191,204],PEACH=[250,201,172],BUT=[251,220,154];
  var ALPHA=.66;

  function hash(x,y,s){var h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;
    h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
  function vnoise(x,y,s){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
    var u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    var a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function fbm(x,y,s,oct){var sum=0,amp=1,tot=0,f=1;for(var i=0;i<oct;i++){sum+=amp*vnoise(x*f,y*f,s+i*17);tot+=amp;amp*=.5;f*=2.03;}return sum/tot;}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function clamp01(x){return x<0?0:x>1?1:x;}

  function Box(el){
    this.el=el;this.seed=parseInt(el.getAttribute('data-seed'),10)||1;
    this.mode=el.getAttribute('data-mode')||'a';
    var tr=el.getAttribute('data-track');this.track=tr?document.querySelector(tr):null;
    var sl=(el.getAttribute('data-slices')||'0,1').split(',').map(parseFloat);this.slices=sl;      // e.g. 0,.26,.62,1
    this.nf=this.track?sl.length-1:1;
    this.cv=document.createElement('canvas');el.appendChild(this.cv);
    this.ctx=this.cv.getContext('2d');this.key=-1;this.cur=-1;this.ready=false;this.visible=false;this.build();
  }
  Box.prototype.field=function(W,H,cssW,cssH,seed){
    var nz=new Float32Array(W*H),col=new Uint32Array(W*H),isB=this.mode==='b';
    var pal=isB?[BUT,PINK,PEACH]:[PINK,PEACH,BUT];
    var rot=((seed/53)|0)%3;pal=[pal[rot%3],pal[(rot+1)%3],pal[(rot+2)%3]];   // other colour order per slice
    var fx=isB?1.15:1.7,fy=isB?2.6:1.7,sx=cssW/1000,sy=cssH/1000;
    for(var y=0;y<H;y++){var yy=y/H,fadeV=sstep(0,.14,yy)*sstep(0,.14,1-yy);
      for(var x=0;x<W;x++){var xx=x/W,i=y*W+x;
        var n=fbm(xx*sx*fx*2.2,yy*sy*fy*2.2,seed,5);
        n=.5+(n-.5)*2.7;
        var dx=(xx-.5)/.34,dy=(yy-.5)/.42;
        n-=.2*Math.exp(-(dx*dx+dy*dy));               // calmer middle, patches hug the sides
        n*=.35+.65*fadeV;                              // nothing is cut off at the box edges
        nz[i]=n;
        var t=fbm(xx*sx*.9+7.3,yy*sy*.9+3.1,seed+99,2);t=sstep(.32,.68,t);
        var c0,c1,u;if(t<.5){c0=pal[0];c1=pal[1];u=t*2;}else{c0=pal[1];c1=pal[2];u=(t-.5)*2;}
        var g=1-.05*hash(x,y,seed+5);                  // faint paper grain
        col[i]=((Math.round((c0[2]+(c1[2]-c0[2])*u)*g))<<16)|((Math.round((c0[1]+(c1[1]-c0[1])*u)*g))<<8)|Math.round((c0[0]+(c1[0]-c0[0])*u)*g);
      }}
    return {nz:nz,col:col};
  };
  Box.prototype.build=function(){
    var el=this.el,cssW=el.clientWidth,cssH=el.clientHeight;if(!cssW||!cssH)return;
    if(window.innerWidth<=900){this.ready=false;return;}          // phones: static picture from CSS, no canvas
    var k=cssW<761?2.2:2.6;
    var W=Math.max(120,Math.round(cssW/k)),H=Math.max(120,Math.round(cssH/k));
    this.W=W;this.H=H;this.cv.width=W;this.cv.height=H;
    this.img=this.ctx.createImageData(W,H);this.out=new Uint32Array(this.img.data.buffer);
    this.fields=[];for(var f=0;f<this.nf;f++)this.fields.push(this.field(W,H,cssW,cssH,this.seed+f*53));
    this.ready=true;this.key=-1;this.draw();
  };
  /* -> {f: which patch set, t: 0..1 progress inside its slice} */
  Box.prototype.state=function(){
    var vh=window.innerHeight||800,r;
    if(this.track&&document.documentElement.classList.contains('px-pin')){
      r=this.track.getBoundingClientRect();var span=this.track.offsetHeight-vh;
      if(span>0){var p=clamp01(-r.top/span),s=this.slices,f=0;
        while(f<this.nf-1&&p>=s[f+1])f++;
        var t=clamp01((p-s[f])/(s[f+1]-s[f]));
        // grows all the way through the pinned scroll and is at 100% when it ends,
        // then melts away while the stage leaves the screen for the next section
        var rise=sstep(0,.94,p),out=clamp01((vh-r.bottom)/vh);
        return {f:f,t:t,cov:rise*(1-out)};}
    }
    r=this.el.getBoundingClientRect();var tt=clamp01((vh-r.top)/(vh+r.height));
    return {f:0,t:tt,cov:Math.pow(Math.sin(Math.PI*tt),1.25)};
  };
  Box.prototype.draw=function(st){
    if(!this.ready){this.build();if(!this.ready)return;}
    st=st||this.state();
    var key=st.f+st.t+st.cov*3;if(Math.abs(key-this.key)<.0006)return;this.key=key;
    var bump=st.cov;
    var thMin=this.mode==='b'?.43:.47;
    var th=1.12-bump*(1.12-thMin),w=.055;
    var lo=th-w,inv=1/(2*w),F=this.fields[Math.min(st.f,this.fields.length-1)],nz=F.nz,col=F.col,out=this.out,n=nz.length,amax=ALPHA*255;
    for(var i=0;i<n;i++){var t=(nz[i]-lo)*inv;
      if(t<=0){out[i]=0;continue;}
      if(t>1)t=1;t=t*t*(3-2*t);
      out[i]=col[i]|((t*amax)<<24);
    }
    this.ctx.putImageData(this.img,0,0);
    var z=1+.1*(1-st.t),dy=(st.t-.5)*-.06*this.el.clientHeight;   // parallax zoom + drift
    this.cv.style.transform='translate3d(0,'+dy.toFixed(1)+'px,0) scale('+z.toFixed(4)+')';
  };

  var items=boxes.map(function(b){return new Box(b);});
  var active=[],tick=false;
  function frame(){tick=false;for(var i=0;i<active.length;i++)active[i].draw();}
  function onScroll(){if(!tick){tick=true;requestAnimationFrame(frame);}}
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){var it=items[boxes.indexOf(e.target)];if(it)it.visible=e.isIntersecting;});
      active=items.filter(function(i){return i.visible;});onScroll();
    },{rootMargin:'120px 0px'});
    boxes.forEach(function(b){io.observe(b);});
  }else{active=items;}
  if(reduce){items.forEach(function(it){it.draw({f:0,t:.5,cov:1});});}
  else{window.addEventListener('scroll',onScroll,{passive:true});}
  var rt;function rebuildAll(){clearTimeout(rt);rt=setTimeout(function(){items.forEach(function(it){it.build();});onScroll();},180);}
  window.addEventListener('resize',rebuildAll);
  if('ResizeObserver' in window){var ro=new ResizeObserver(function(es){es.forEach(function(e){var it=items[boxes.indexOf(e.target)];
      var w=e.target.clientWidth,h=e.target.clientHeight;if(!it||!w||!h)return;
      if(!it.ready||Math.abs(w-(it.cw||0))>2||Math.abs(h-(it.ch||0))>2){it.cw=w;it.ch=h;it.build();onScroll();}});});
    boxes.forEach(function(b){ro.observe(b);});}
  window.addEventListener('load',function(){items.forEach(function(it){it.build();});});
  window.__bx=items;
})();
