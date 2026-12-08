/* Hero tree: heart leaves grow + glow lights up with the scroll position (same idea as blobs.js:
   progress is read from scroll, fully reversible). Finished tree without JS / with reduced motion. */
(function(){
  var cut=document.querySelector('.hcut'),pin=document.querySelector('.hc-pin');if(!cut||!pin)return;
  var leaves=[].slice.call(cut.querySelectorAll('.lf')),glow=cut.querySelector('.hc-glow'),ff=cut.querySelector('.hc-ff');
  if(!leaves.length)return;
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var ts=leaves.map(function(l){return parseFloat(l.getAttribute('data-t'))||0;});
  cut.classList.add('hc-js');pin.classList.add('on');
  function sstep(a,b,x){var t=(x-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
  function backOut(t){var c=1.9;t=t-1;return 1+(c+1)*t*t*t+c*t*t;}      // slight overshoot, like a leaf popping out
  var last=-1,tick=false;
  function draw(){
    tick=false;
    if(cut.offsetParent===null)return;                                   // hidden on phones
    var vh=window.innerHeight||800,y=-pin.getBoundingClientRect().top;   // scroll distance since the hero started to stick
    var p=y/(vh*.5);p=p<0?0:p>1?1:p;
    if(Math.abs(p-last)<.0015)return;last=p;
    for(var i=0;i<leaves.length;i++){
      var k=(p-ts[i])/.3;k=k<0?0:k>1?1:k;
      var s=k<=0?0:backOut(k),st=leaves[i].style;
      if(k<=0){st.opacity='0';st.transform='scale(0)';}
      else{st.opacity=String(Math.min(1,k*2.2));st.transform='scale('+s.toFixed(3)+') rotate('+((1-k)*-40).toFixed(1)+'deg)';}
    }
    var g=sstep(.12,1,p);
    glow.style.opacity=g.toFixed(3);glow.style.transform='scale('+(.88+.12*g).toFixed(3)+')';
    ff.style.opacity=sstep(.4,1,p).toFixed(3);
  }
  function onScroll(){if(!tick){tick=true;requestAnimationFrame(draw);}}
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll);
  draw();
})();
