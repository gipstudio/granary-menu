(function(){
  if (window.top !== window.self) return;

  const measurementId = document.currentScript.dataset.measurementId;
  const trackEvent = startAnalytics(measurementId);
  var data = JSON.parse(document.getElementById('menu-data').textContent);
  var doc = document.documentElement;
  var nav = document.querySelector('.tabs');
  var bar = document.querySelector('.tabs-inner');
  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  var sections = tabs.map(function(t){ return document.getElementById(t.getAttribute('data-target')); });

  /* ---------- category tabs ---------- */
  var current = -1, held = false, holdT = 0;
  function setActive(i){
    if (i === current) return;
    current = i;
    tabs.forEach(function(t, j){ t.setAttribute('aria-current', j === i ? 'true' : 'false'); });
    var t = tabs[i];
    if (t) bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' });
  }
  function spy(){
    if (held || !sections.length) return;
    var line = nav.offsetHeight + 120, idx = 0;
    for (var i = 0; i < sections.length; i++) if (sections[i].getBoundingClientRect().top <= line) idx = i;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) idx = sections.length - 1;
    setActive(idx);
  }
  tabs.forEach(function(t, i){
    t.addEventListener('click', function(e){
      e.preventDefault();
      if (i !== current) trackEvent('menu_category_switch', { menu_category: sections[i].querySelector('h2').textContent });
      held = true; setActive(i);
      var top = sections[i].getBoundingClientRect().top + window.scrollY - nav.offsetHeight + 1;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });
  ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function(ev){
    window.addEventListener(ev, function(){ held = false; }, { passive: true }); // a tab tap re-arms it in its click handler
  });
  var raf = 0;
  window.addEventListener('scroll', function(){
    if (held){ clearTimeout(holdT); holdT = setTimeout(function(){ held = false; }, 200); return; } // release once the tab's smooth scroll settles
    if (!raf) raf = requestAnimationFrame(function(){ raf = 0; spy(); });
  }, { passive: true });
  function edge(){ nav.classList.toggle('at-end', bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 2); }
  bar.addEventListener('scroll', edge, { passive: true });
  window.addEventListener('resize', edge);
  edge();
  spy();

  /* a #cN deep link: jump there once, then drop the hash so closing an overlay doesn't jump back to it */
  if (location.hash && !(history.state && history.state.ov))
    window.addEventListener('load', function(){ history.replaceState(null, '', location.pathname + location.search); });

  /* ---------- overlays ---------- */
  var opened = null, opener = null, closing = false;
  function show(el, from){
    opener = from || null;
    el.hidden = false; doc.classList.add('noscroll'); opened = el;
    history.pushState({ ov: el.id }, '');
    var c = el.querySelector('[data-close]'); if (c) c.focus({ preventScroll: true });
  }
  function hide(){
    closing = false;
    if (!opened) return;
    opened.hidden = true; opened.classList.remove('zoomed'); opened = null;
    doc.classList.remove('noscroll');
    if (opener) opener.focus({ preventScroll: true });
  }
  function requestClose(){
    if (closing) return;
    if (history.state && history.state.ov){ closing = true; history.back(); } else hide();
  }
  window.addEventListener('popstate', function(e){
    if (e.state && e.state.ov && !opened){ history.back(); return; } // came Forward onto a closed overlay's entry
    hide();
  });
  if (history.state && history.state.ov) history.back(); // reloaded/restored with an overlay open: drop its leftover entry
  [].forEach.call(document.querySelectorAll('[data-close]'), function(b){ b.addEventListener('click', requestClose); });

  /* ---------- photo viewer ---------- */
  var viewer = document.getElementById('viewer'), track = document.getElementById('vtrack');
  var counter = document.getElementById('vcount');
  var prev = viewer.querySelector('.prev'), next = viewer.querySelector('.next');
  var slides = data.slides || [], built = false, idx = 0;
  function build(){
    slides.forEach(function(s){
      var fig = document.createElement('figure'); fig.className = 'slide';
      var box = document.createElement('div'); box.className = 'imgbox';
      box.setAttribute('data-thumb', s.thumb);
      box.style.setProperty('--ar', s.w + '/' + s.h);
      var img = document.createElement('img'); img.alt = s.name; img.decoding = 'async';
      box.appendChild(img);
      var cap = document.createElement('figcaption');
      var n = document.createElement('span'); n.className = 'vname'; n.textContent = s.name;
      var m = document.createElement('span'); m.className = 'vmeta'; m.textContent = [s.variant || s.opt, s.price].filter(Boolean).join('  ·  ');
      cap.appendChild(n); cap.appendChild(m);
      fig.appendChild(box); fig.appendChild(cap); track.appendChild(fig);
    });
    built = true;
  }
  function load(i){
    for (var k = i - 1; k <= i + 2; k++){
      var f = track.children[k]; if (!f) continue;
      var img = f.querySelector('img');
      if (!img.getAttribute('src')){
        var box = img.parentNode; box.style.backgroundImage = 'url("' + box.getAttribute('data-thumb') + '")';
        img.style.opacity = 0;
        img.onload = function(){ this.style.opacity = 1; this.parentNode.style.backgroundImage = 'none'; };
        img.src = slides[k].src;
      }
    }
  }
  function update(){
    var cs = slides[idx]; counter.textContent = cs && cs.n > 1 ? cs.k + ' / ' + cs.n : '';
    prev.disabled = idx === 0; next.disabled = idx === slides.length - 1;
    load(idx);
  }
  function jump(i){ track.scrollLeft = i * track.clientWidth; }
  function go(i){
    i = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
  }
  track.addEventListener('scroll', function(){
    var i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    if (i !== idx){ idx = i; update(); }
  }, { passive: true });
  prev.addEventListener('click', function(){ go(idx - 1); });
  next.addEventListener('click', function(){ go(idx + 1); });
  window.addEventListener('resize', function(){ if (opened === viewer) jump(idx); });
  function openViewer(i, from){
    if (!built) build();
    show(viewer, from);
    trackEvent('menu_item_photo_open', { menu_item: slides[i].name });
    idx = i; jump(i); update();
    requestAnimationFrame(function(){ jump(i); });
  }
  [].forEach.call(document.querySelectorAll('.thumb'), function(b){
    b.addEventListener('click', function(){ openViewer(+b.getAttribute('data-slide'), b); });
  });
  [].forEach.call(document.querySelectorAll('.item.has-photo .txt'), function(t){
    t.addEventListener('click', function(){ var b = t.parentNode.querySelector('.thumb'); if (b) b.click(); });
  });

  /* ---------- menu board ---------- */
  var board = document.getElementById('board'), bscroll = document.getElementById('bscroll'), bimg = document.getElementById('bimg');
  var bbtn = document.getElementById('boardBtn');
  if (bbtn && data.board){
    bbtn.addEventListener('click', function(){
      if (!bimg.getAttribute('src')){ bimg.width = data.board.w; bimg.height = data.board.h; bimg.src = data.board.src; }
      show(board, bbtn); bscroll.scrollTop = 0; bscroll.scrollLeft = 0;
    });
    bimg.addEventListener('click', function(e){
      var r = bimg.getBoundingClientRect();
      var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (board.classList.toggle('zoomed')) trackEvent('menu_board_zoom');
      var br = bscroll.getBoundingClientRect();
      bscroll.scrollLeft = bimg.offsetLeft + fx * bimg.offsetWidth - (e.clientX - br.left);
      bscroll.scrollTop = bimg.offsetTop + fy * bimg.offsetHeight - (e.clientY - br.top);
    });
    /* keep the zoomed spot in view when the phone rotates (resize runs before the scroll clamp) */
    var bfx = .5, bfy = .5;
    bscroll.addEventListener('scroll', function(){
      if (!board.classList.contains('zoomed')) return;
      bfx = (bscroll.scrollLeft + bscroll.clientWidth / 2 - bimg.offsetLeft) / bimg.offsetWidth;
      bfy = (bscroll.scrollTop + bscroll.clientHeight / 2 - bimg.offsetTop) / bimg.offsetHeight;
    }, { passive: true });
    window.addEventListener('resize', function(){
      if (board.hidden || !board.classList.contains('zoomed')) return;
      bscroll.scrollLeft = bimg.offsetLeft + bfx * bimg.offsetWidth - bscroll.clientWidth / 2;
      bscroll.scrollTop = bimg.offsetTop + bfy * bimg.offsetHeight - bscroll.clientHeight / 2;
    });
  }

  document.addEventListener('keydown', function(e){
    if (!opened) return;
    if (e.key === 'Escape') requestClose();
    else if (opened === viewer && e.key === 'ArrowRight') go(idx + 1);
    else if (opened === viewer && e.key === 'ArrowLeft') go(idx - 1);
  });

  function startAnalytics(measurementId){
    if (!/^G-[A-Z0-9]+$/.test(measurementId)) return function(){};

    const source = new URLSearchParams(location.search).get('src');
    const qrSource = /^table[1-9][0-9]{0,3}$/.test(source) ? source : '';
    let referrerHost = '';
    try {
      referrerHost = new URL(document.referrer).hostname;
    } catch {} // Direct visits do not carry a referrer.
    const isInstagram = /(^|\.)instagram\.com$/.test(referrerHost);
    const isNaver = /(^|\.)(naver\.com|naver\.me)$/.test(referrerHost);
    const isMobile = navigator.userAgentData?.mobile ||
      /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
    let visitSource = isMobile ? 'qr_likely' : 'direct_other';
    if (document.referrer) visitSource = 'other_referral';
    if (isInstagram) visitSource = 'instagram';
    if (isNaver) visitSource = 'naver';
    if (qrSource) visitSource = 'qr_tagged';

    // Replace raw URLs with the menu path and, for known sources, a fixed origin.
    const pageContext = {
      page_location: location.origin + location.pathname,
      page_referrer: isInstagram ? 'https://www.instagram.com/' : isNaver ? 'https://www.naver.com/' : ''
    };
    const visitContext = { visit_source: visitSource };
    if (qrSource) visitContext.qr_source = qrSource;

    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', measurementId, {
      ...pageContext,
      cookie_path: new URL('./', location.href).pathname,
      cookie_flags: 'SameSite=Lax;Secure',
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    function send(name, details){
      gtag('event', name, { ...pageContext, ...visitContext, ...details, send_to: measurementId });
    }
    send('page_view');

    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
    document.head.appendChild(tag);

    document.querySelector('footer a').addEventListener('click', function(){
      send('instagram_click');
    });

    const milestones = [25, 50, 75, 100];
    let nextMilestone = 0;
    window.addEventListener('scroll', function(){
      const root = document.documentElement;
      const scrollable = root.scrollHeight - root.clientHeight;
      if (scrollable <= 0 || nextMilestone === milestones.length) return;
      const depth = scrollable - window.scrollY <= 1 ? 100 : window.scrollY / scrollable * 100;
      while (nextMilestone < milestones.length && depth >= milestones[nextMilestone]){
        send('menu_scroll_depth', { scroll_percent: milestones[nextMilestone++] });
      }
    }, { passive: true });

    // Report only time spent visible and avoid double counting on pagehide.
    let visibleSince = document.hidden ? null : performance.now();
    function reportVisibleTime(){
      if (visibleSince === null) return;
      const visibleMs = Math.round(performance.now() - visibleSince);
      visibleSince = null;
      if (visibleMs > 0) send('menu_visible_time', { visible_ms: visibleMs });
    }
    document.addEventListener('visibilitychange', function(){
      if (document.hidden) reportVisibleTime();
      else if (visibleSince === null) visibleSince = performance.now();
    });
    window.addEventListener('pagehide', reportVisibleTime);
    window.addEventListener('pageshow', function(){
      if (!document.hidden && visibleSince === null) visibleSince = performance.now();
    });
    return send;
  }
})();
