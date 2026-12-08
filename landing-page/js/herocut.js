/* Hero tree: foliage in the same "dissolve blob" style as blobs.js (noise field + threshold -> soft organic
   patches in pink / peach / butter). The patches hug the branches and swell with the scroll, bottom of the
   crown first; the glow lights up with them. Progress comes from the scroll position, fully reversible.
   Without JS the bare tree is shown, with reduced motion the finished foliage. */
(function(){
  var cut=document.querySelector('.hcut'),pin=document.querySelector('.hc-pin');if(!cut||!pin)return;
  var cv=cut.querySelector('.hc-fol'),glow=cut.querySelector('.hc-glow'),ff=cut.querySelector('.hc-ff'),box=cut.querySelector('.hc-in');
  if(!cv||!box||!cv.getContext)return;
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx=cv.getContext('2d'),PINK=[248,191,204],PEACH=[250,201,172],BUT=[251,220,154],ALPHA=.78;
  var SW=479,SH=574,EX=90,EY=100,TW=SW+EX,TH=SH+EY;   // scene size in source px; the canvas reaches EX/EY px beyond it so patches are never cut
  var W=0,H=0,idx=null,V=null,COL=null,ORD=null,img=null,out=null,ready=false,last=-1,tick=false,p=reduce?1:0,maskImg=null;

  function hash(x,y,s){var h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1442695041))|0;
    h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
  function vnoise(x,y,s){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    var a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function fbm(x,y,s,o){var sum=0,amp=1,tot=0,f=1;for(var i=0;i<o;i++){sum+=amp*vnoise(x*f,y*f,s+i*17);tot+=amp;amp*=.5;f*=2.03;}return sum/tot;}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function cl(x){return x<0?0:x>1?1:x;}

  function build(){
    var cw=box.clientWidth,ch=box.clientHeight;if(!cw||!ch||!maskImg)return;
    var k=2.2,tw=cw*TW/SW,th=ch*TH/SH;W=Math.max(120,Math.round(tw/k));H=Math.max(120,Math.round(th/k));
    cv.style.width=(TW/SW*100)+'%';cv.style.height=(TH/SH*100)+'%';
    cv.width=W;cv.height=H;img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer);
    // tree mask -> distance to the nearest tree pixel (chamfer), in grid px
    var oc=document.createElement('canvas');oc.width=W;oc.height=H;var oct=oc.getContext('2d');
    oct.drawImage(maskImg,W*EX/TW,H*EY/TH,W*SW/TW,H*SH/TH);var a=oct.getImageData(0,0,W,H).data,n=W*H,d=new Float32Array(n),i,x,y;
    for(i=0;i<n;i++)d[i]=a[i*4+3]>128?0:1e4;
    for(y=0;y<H;y++)for(x=0;x<W;x++){i=y*W+x;var v=d[i];
      if(x>0&&d[i-1]+1<v)v=d[i-1]+1;if(y>0){if(d[i-W]+1<v)v=d[i-W]+1;if(x>0&&d[i-W-1]+1.41<v)v=d[i-W-1]+1.41;if(x<W-1&&d[i-W+1]+1.41<v)v=d[i-W+1]+1.41;}d[i]=v;}
    for(y=H-1;y>=0;y--)for(x=W-1;x>=0;x--){i=y*W+x;var v2=d[i];
      if(x<W-1&&d[i+1]+1<v2)v2=d[i+1]+1;if(y<H-1){if(d[i+W]+1<v2)v2=d[i+W]+1;if(x<W-1&&d[i+W+1]+1.41<v2)v2=d[i+W+1]+1.41;if(x>0&&d[i+W-1]+1.41<v2)v2=d[i+W-1]+1.41;}d[i]=v2;}
    var list=[];V=new Float32Array(n);COL=new Uint32Array(n);ORD=new Float32Array(n);
    var sx=TW/W,sy=TH/H;
    for(y=0;y<H;y++){var ys=y*sy-EY,crown=1-sstep(285,325,ys);if(crown<=0)continue;
      for(x=0;x<W;x++){i=y*W+x;var xs=x*sx-EX,ds=d[i]*sx;
        var A=Math.exp(-ds/15)+.32*Math.exp(-ds/36);
        var nn=fbm(xs/34,ys/34,7,5);nn=.5+(nn-.5)*2.6;
        V[i]=(A*crown)*1.0+(nn-.5)*1.05;
        if(V[i]<.2)continue;                                    // never visible: skip
        ORD[i]=cl((322-ys)/250);
        var t=sstep(.3,.7,fbm(xs/50+7.3,ys/50+3.1,106,2)),c0,c1,u;
        if(t<.5){c0=PINK;c1=PEACH;u=t*2;}else{c0=PEACH;c1=BUT;u=(t-.5)*2;}
        var g=1-.05*hash(x,y,12);
        COL[i]=((Math.round((c0[2]+(c1[2]-c0[2])*u)*g))<<16)|((Math.round((c0[1]+(c1[1]-c0[1])*u)*g))<<8)|Math.round((c0[0]+(c1[0]-c0[0])*u)*g);
        list.push(i);}}
    idx=Int32Array.from(list);ready=true;last=-1;draw();
  }
  function draw(){
    tick=false;if(!ready){return;}
    if(Math.abs(p-last)<.0012)return;last=p;
    var amax=ALPHA*255,w=.07,n=out.length,i,j;
    for(i=0;i<n;i++)out[i]=0;
    for(j=0;j<idx.length;j++){i=idx[j];
      var pl=cl((p-.62*ORD[i])/.38),thr=1.95-pl*1.4,t=(V[i]-(thr-w))/(2*w);
      if(t<=0)continue;if(t>1)t=1;t=t*t*(3-2*t);
      out[i]=COL[i]|((t*amax)<<24);}
    ctx.putImageData(img,0,0);
    var g=sstep(.1,1,p);
    glow.style.opacity=g.toFixed(3);glow.style.transform='scale('+(.88+.12*g).toFixed(3)+')';
    ff.style.opacity=sstep(.4,1,p).toFixed(3);
  }
  function progress(){
    var vh=window.innerHeight||800,y=-pin.getBoundingClientRect().top;
    p=cl(y/(vh*.5));
  }
  function onScroll(){if(reduce||!ready)return;progress();if(!tick){tick=true;requestAnimationFrame(draw);}}

  cut.classList.add('hc-js');if(!reduce)pin.classList.add('on');
  glow.style.opacity=reduce?'1':'0';ff.style.opacity=reduce?'1':'0';
  var url=(getComputedStyle(cut).backgroundImage||'').replace(/^url\(["']?/,'').replace(/["']?\)$/,'');
  if(!url||url==='none')return;
  var im=new Image();im.onload=function(){maskImg=im;build();if(!reduce)progress();last=-1;draw();};im.src=url;
  window.addEventListener('scroll',onScroll,{passive:true});
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){build();onScroll();},180);});
})();
