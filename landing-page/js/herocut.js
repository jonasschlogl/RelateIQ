/* Hero tree: pastel leaves (pink / peach / butter, the palette of the dissolve blobs) sit only on the branches of
   the tree. They pop out one by one while scrolling, from the trunk up to the tips, and the glow lights up with them.
   Progress comes from the scroll position and is fully reversible. Reduced motion shows the finished tree,
   without JS the bare tree is shown. */
(function(){
  var cut=document.querySelector('.hcut'),pin=document.querySelector('.hc-pin');if(!cut||!pin)return;
  var cv=cut.querySelector('.hc-fol'),glow=cut.querySelector('.hc-glow'),box=cut.querySelector('.hc-in');
  if(!cv||!box||!glow||!cv.getContext)return;
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx=cv.getContext('2d');
  var SW=479,SH=574,EX=90,EY=100,TW=SW+EX,TH=SH+EY;   // scene size in source px; canvas reaches a bit beyond it
  var PINK=[246,176,196],PEACH=[250,196,160],BUT=[250,222,150];
  var leaves=[],scale=1,ready=false,p=reduce?1:0,last=-1,tick=false,maskImg=null;

  function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function cl(x){return x<0?0:x>1?1:x;}
  function backOut(t){var c=1.8;t=t-1;return 1+(c+1)*t*t*t+c*t*t;}

  function plan(){                                   // find the branches in the artwork and put leaves on them
    var oc=document.createElement('canvas');oc.width=SW;oc.height=SH;var o=oc.getContext('2d');
    o.drawImage(maskImg,0,0,SW,SH);var a=o.getImageData(0,0,SW,SH).data,n=SW*SH,d=new Float32Array(n),i,x,y;
    for(i=0;i<n;i++)d[i]=a[i*4+3]>128?1e4:0;                      // distance to the nearest background pixel (inside the tree)
    for(y=0;y<SH;y++)for(x=0;x<SW;x++){i=y*SW+x;if(!d[i])continue;var v=d[i];
      if(x>0&&d[i-1]+1<v)v=d[i-1]+1;if(y>0){if(d[i-SW]+1<v)v=d[i-SW]+1;if(x>0&&d[i-SW-1]+1.41<v)v=d[i-SW-1]+1.41;if(x<SW-1&&d[i-SW+1]+1.41<v)v=d[i-SW+1]+1.41;}d[i]=v;}
    for(y=SH-1;y>=0;y--)for(x=SW-1;x>=0;x--){i=y*SW+x;if(!d[i])continue;var w=d[i];
      if(x<SW-1&&d[i+1]+1<w)w=d[i+1]+1;if(y<SH-1){if(d[i+SW]+1<w)w=d[i+SW]+1;if(x<SW-1&&d[i+SW+1]+1.41<w)w=d[i+SW+1]+1.41;if(x>0&&d[i+SW-1]+1.41<w)w=d[i+SW-1]+1.41;}d[i]=w;}
    var R=rng(11),cand=[];
    for(y=70;y<322;y++)for(x=20;x<SW-4;x++){i=y*SW+x;
      if(d[i]>0&&d[i]<=9.5&&!(x<215&&y>282))cand.push(i);}
    for(i=cand.length-1;i>0;i--){var j=Math.floor(R()*(i+1)),t=cand[i];cand[i]=cand[j];cand[j]=t;}
    var G=7,gw=Math.ceil(SW/G),grid={},cnt=0;
    for(var c=0;c<cand.length&&cnt<760;c++){i=cand[c];x=i%SW;y=(i-x)/SW;
      var gx=(x/G)|0,gy=(y/G)|0,ok=true;
      for(var u=-1;u<=1&&ok;u++)for(var s=-1;s<=1;s++){var l=grid[(gy+u)*gw+gx+s];if(l){for(var q=0;q<l.length;q++){var dx=l[q][0]-x,dy=l[q][1]-y;if(dx*dx+dy*dy<6.8*6.8){ok=false;break;}}}if(!ok)break;}
      if(!ok)continue;
      (grid[gy*gw+gx]=grid[gy*gw+gx]||[]).push([x,y]);cnt++;
      // outward direction = away from the inside of the tree
      var gxv=(d[i+1]||0)-(d[i-1]||0),gyv=(d[i+SW]||0)-(d[i-SW]||0),ang=Math.atan2(-gyv,-gxv);
      if(!gxv&&!gyv)ang=R()*6.283;
      ang+=(R()-.5)*1.7;
      var len=15+R()*11,t2=R();
      var col=t2<.5?mix(PINK,PEACH,t2*2):mix(PEACH,BUT,(t2-.5)*2),g=.94+.1*R();
      leaves.push({x:x+Math.cos(ang)*len*.34,y:y+Math.sin(ang)*len*.34,a:ang,l:len,w:len*(.42+R()*.1),
        c:'rgb('+Math.round(col[0]*g)+','+Math.round(col[1]*g)+','+Math.round(col[2]*g)+')',
        o:cl((322-y)/250)+R()*.1});
    }
    leaves.sort(function(a,b){return a.o-b.o;});
  }
  function mix(a,b,u){return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];}

  function size(){
    var cw=box.clientWidth,ch=box.clientHeight;if(!cw||!ch)return false;
    var r=Math.min(window.devicePixelRatio||1,1.5);
    cv.width=Math.round(cw*TW/SW*r);cv.height=Math.round(ch*TH/SH*r);
    cv.style.width=(TW/SW*100)+'%';cv.style.height=(TH/SH*100)+'%';
    scale=cv.width/TW;return true;
  }
  function draw(){
    tick=false;if(!ready)return;
    if(Math.abs(p-last)<.001)return;last=p;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
    for(var i=0;i<leaves.length;i++){var L=leaves[i];
      var k=cl((p-.6*L.o)/.4);if(k<=0)continue;
      var s=backOut(k),al=cl(k*2.4)*.92;
      ctx.setTransform(scale,0,0,scale,(L.x+EX)*scale,(L.y+EY)*scale);
      ctx.rotate(L.a+(1-k)*-.9);ctx.scale(s,s);ctx.globalAlpha=al;
      ctx.fillStyle=L.c;ctx.beginPath();
      ctx.moveTo(-L.l/2,0);ctx.quadraticCurveTo(0,-L.w,L.l/2,0);ctx.quadraticCurveTo(0,L.w,-L.l/2,0);ctx.fill();
      ctx.globalAlpha=al*.3;ctx.strokeStyle='rgba(140,60,70,1)';ctx.lineWidth=.7;
      ctx.beginPath();ctx.moveTo(-L.l/2,0);ctx.lineTo(L.l/2*.8,0);ctx.stroke();
    }
    ctx.globalAlpha=1;
    var g=sstep(.1,1,p);
    glow.style.opacity=g.toFixed(3);glow.style.transform='scale('+(.88+.12*g).toFixed(3)+')';
  }
  function progress(){var vh=window.innerHeight||800;p=cl(-pin.getBoundingClientRect().top/(vh*.5));}
  function onScroll(){if(reduce||!ready)return;progress();if(!tick){tick=true;requestAnimationFrame(draw);}}

  cut.classList.add('hc-js');if(!reduce)pin.classList.add('on');
  glow.style.opacity=reduce?'1':'0';
  var url=(getComputedStyle(cut).backgroundImage||'').replace(/^url\(["']?/,'').replace(/["']?\)$/,'');
  if(!url||url==='none')return;
  var im=new Image();im.onload=function(){maskImg=im;plan();ready=size();if(!reduce)progress();last=-1;draw();};im.src=url;
  window.addEventListener('scroll',onScroll,{passive:true});
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){if(maskImg){ready=size();last=-1;if(!reduce)progress();draw();}},180);});
})();
