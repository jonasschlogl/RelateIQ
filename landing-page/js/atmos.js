/* Scroll-driven background: crossfades between texture layers depending on the section in view. */
(function(){
  var MAP={try:'paper',tools:'linen',proof:'butter',testers:'paper',compare:'rose',trust:'linen',pricing:'butter',faq:'paper',join:'rose'};
  var NAMES=['paper','linen','butter','rose'];
  var root=document.createElement('div');root.className='atm';root.setAttribute('aria-hidden','true');
  var layers={};
  NAMES.forEach(function(n){var l=document.createElement('div');l.className='atm-l atm-'+n;root.appendChild(l);layers[n]=l;});
  document.body.insertBefore(root,document.body.firstChild);
  document.body.classList.add('atmos');
  var cur='';
  function show(n){if(n===cur||!layers[n])return;cur=n;NAMES.forEach(function(k){layers[k].classList.toggle('on',k===n);});}
  show('paper');
  var secs=Object.keys(MAP).map(function(id){return document.getElementById(id);}).filter(Boolean);
  if('IntersectionObserver' in window){
    var seen={};
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){seen[e.target.id]=e.isIntersecting;});
      var pick='';secs.forEach(function(s){if(seen[s.id])pick=s.id;});
      if(pick)show(MAP[pick]);
    },{rootMargin:'-42% 0px -56% 0px',threshold:0});
    secs.forEach(function(s){io.observe(s);});
  }
  var ticking=false;
  function upd(){ticking=false;root.style.setProperty('--sy',Math.round(window.pageYOffset||0));}
  window.addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(upd);}},{passive:true});
  upd();
})();
