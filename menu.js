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
  var wrap = document.querySelector('.wrap');
  var opened = null, opener = null, closing = false;
  function show(el, from){
    if (opened === el || closing) return;
    if (from && (!opened || wrap?.contains(from))) opener = from;
    if (opened){
      opened.hidden = true;
      opened.classList.remove('zoomed');
      history.replaceState({ ov: el.id }, '');
    } else {
      history.pushState({ ov: el.id }, '');
      if (wrap) wrap.inert = true;
    }
    el.hidden = false; doc.classList.add('noscroll'); opened = el;
    var c = el.querySelector('[data-close]'); if (c) c.focus({ preventScroll: true });
  }
  function hide(){
    closing = false;
    if (!opened) return;
    opened.hidden = true; opened.classList.remove('zoomed'); opened = null;
    doc.classList.remove('noscroll');
    if (wrap) wrap.inert = false;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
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
  var slides = data.slides || [], built = false, idx = 0, menuStatus = null;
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
    if (menuStatus) applySlideStatuses(menuStatus.getState());
  }
  function applySlideStatuses(stateMap){
    if (!built || !stateMap) return;
    var slideEls = track.querySelectorAll('.slide');
    for (var i = 0; i < slideEls.length; i++){
      var fig = slideEls[i];
      var vname = fig.querySelector('.vname');
      var name = vname ? vname.textContent.trim() : '';
      var status = name ? stateMap.get(name) || null : null;
      fig.classList.toggle('is-sold-out', !!(status && status.soldOut));
      var cap = fig.querySelector('figcaption');
      if (cap) renderStatusBadges(document, cap, status, 'vbadges', null);
    }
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
    if (!Number.isInteger(i) || i < 0 || i >= slides.length) return;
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

  menuStatus = startMenuStatus({ onApply: applySlideStatuses });

  /* ---------- menu status ---------- */
  function parseMenuState(payload){
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    if (!Array.isArray(payload.items)) return null;
    var maxItems = 200;
    if (payload.items.length > maxItems) return null;
    var hasOwn = Object.prototype.hasOwnProperty;
    var map = new Map();
    for (var i = 0; i < payload.items.length; i++){
      var item = payload.items[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      if (!hasOwn.call(item, 'name') || !hasOwn.call(item, 'sold_out') ||
          !hasOwn.call(item, 'featured') || !hasOwn.call(item, 'label')) return null;
      if (typeof item.name !== 'string') return null;
      var name = item.name.trim();
      if (!name) return null;
      if (typeof item.sold_out !== 'boolean') return null;
      var featured = item.featured;
      if (featured !== null && featured !== 'today' && featured !== 'season') return null;
      var label = item.label;
      if (label !== null && typeof label !== 'string') return null;
      var badgeLabel = null;
      if (featured){
        var trimmedLabel = label ? label.trim() : '';
        badgeLabel = trimmedLabel || (featured === 'today' ? '오늘의 추천' : '시즌');
      }
      if (!item.sold_out && !featured){
        map.delete(name);
        continue;
      }
      map.set(name, { soldOut: item.sold_out, featured: featured, label: badgeLabel });
    }
    return map;
  }

  function renderStatusBadges(docRef, parent, status, extraClass, beforeNode){
    var existing = parent.querySelector('.badges');
    if (existing) parent.removeChild(existing);
    if (!status || (!status.soldOut && !status.featured)) return;
    var wrap = docRef.createElement('div');
    wrap.className = extraClass ? 'badges ' + extraClass : 'badges';
    if (status.soldOut){
      var soldBadge = docRef.createElement('span');
      soldBadge.className = 'badge badge-sold-out';
      soldBadge.textContent = '품절';
      wrap.appendChild(soldBadge);
    }
    if (status.featured && status.label){
      var featBadge = docRef.createElement('span');
      featBadge.className = 'badge badge-' + status.featured;
      featBadge.textContent = status.label;
      wrap.appendChild(featBadge);
    }
    if (beforeNode) parent.insertBefore(wrap, beforeNode);
    else parent.appendChild(wrap);
  }

  function startMenuStatus(options){
    var STATUS_URL = 'https://huznowhfdswfofccaqsb.supabase.co/rest/v1/rpc/granary_menu_public_state';
    var STATUS_API_KEY = 'sb_publishable_TZOwQmgjnrXvfYGTkQiibA_Qqk32W-b';
    var STATUS_TIMEOUT_MS = 4000;
    var STATUS_POLL_MS = 60000;
    var STATUS_RESUME_MS = 10_000;

    var docRef = options && options.document || document;
    var fetchFn = options && options.fetch || (typeof fetch === 'function' ? fetch : null);
    var AbortCtrl = options && options.AbortController || (typeof AbortController === 'function' ? AbortController : null);
    var setTimer = options && options.setTimeout || setTimeout;
    var clearTimer = options && options.clearTimeout || clearTimeout;
    var setPoll = options && options.setInterval || setInterval;
    var clearPoll = options && options.clearInterval || clearInterval;
    var onApply = options && options.onApply;

    var latestState = null;
    var pollId = null;
    var seq = 0;
    var lastFetchedAt = -Infinity;

    function applyToDom(stateMap){
      latestState = stateMap;
      var items = docRef.querySelectorAll ? docRef.querySelectorAll('.item') : [];
      for (var i = 0; i < items.length; i++){
        var el = items[i];
        var nameEl = el.querySelector('p.name');
        var name = nameEl ? nameEl.textContent.trim() : '';
        var status = name ? stateMap.get(name) || null : null;
        el.classList.toggle('is-sold-out', !!(status && status.soldOut));
        var txt = el.querySelector('.txt');
        if (txt) renderStatusBadges(docRef, txt, status, '', nameEl);
      }
      if (onApply) onApply(stateMap);
    }

    function refresh(){
      if (!fetchFn) return Promise.resolve(false);
      lastFetchedAt = performance.now();
      var mySeq = ++seq;
      var controller = AbortCtrl ? new AbortCtrl() : null;
      var timerId = controller ? setTimer(function(){ controller.abort(); }, STATUS_TIMEOUT_MS) : null;
      var fetchOpts = {
        method: 'POST',
        headers: {
          apikey: STATUS_API_KEY,
          'Content-Type': 'application/json'
        },
        body: '{}'
      };
      if (controller) fetchOpts.signal = controller.signal;
      return Promise.resolve().then(function(){
        return fetchFn(STATUS_URL, fetchOpts);
      }).then(function(res){
        if (!res || !res.ok) return null;
        return res.json();
      }).then(function(payload){
        if (mySeq !== seq) return false;
        var parsed = parseMenuState(payload);
        if (!parsed) return false;
        applyToDom(parsed);
        return true;
      }).catch(function(){
        return false;
      }).then(function(applied){
        if (timerId !== null) clearTimer(timerId);
        return applied;
      });
    }

    function stopPolling(){
      if (pollId !== null){
        clearPoll(pollId);
        pollId = null;
      }
    }

    function startPolling(){
      if (pollId !== null || docRef.hidden) return;
      pollId = setPoll(function(){
        if (!docRef.hidden) refresh();
      }, STATUS_POLL_MS);
    }

    docRef.addEventListener('visibilitychange', function(){
      if (docRef.hidden){
        stopPolling();
      } else {
        if (performance.now() - lastFetchedAt >= STATUS_RESUME_MS) refresh();
        startPolling();
      }
    });

    refresh();
    startPolling();

    return {
      refresh: refresh,
      getState: function(){ return latestState; },
      stop: stopPolling
    };
  }

  function startAnalytics(measurementId){
    if (!/^G-[A-Z0-9]+$/.test(measurementId)) return function(){};

    const storageKey = 'granary_analytics_opt_out';
    const disableKey = 'ga-disable-' + measurementId;
    let optedOut = false;
    try {
      optedOut = window.localStorage.getItem(storageKey) === '1';
    } catch {} // 저장소가 차단된 경우 현재 페이지에서 설정을 유지한다.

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

    let tagLoaded = false;
    function gtag(){ window.dataLayer.push(arguments); }
    function loadTag(){
      window.dataLayer = window.dataLayer || [];
      gtag('consent', 'default', {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
      gtag('js', new Date());
      gtag('set', visitContext);
      gtag('config', measurementId, {
        ...pageContext,
        cookie_path: new URL('./', location.href).pathname,
        cookie_flags: 'SameSite=Lax;Secure',
        allow_google_signals: false,
        allow_ad_personalization_signals: false
      });
      const tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
      document.head.appendChild(tag);
      tagLoaded = true;
    }
    function send(name, details){
      if (optedOut) return;
      gtag('event', name, { ...pageContext, ...visitContext, ...details, send_to: measurementId });
    }

    if (!optedOut) loadTag();
    const footerLink = document.querySelector('footer a');
    if (footerLink) footerLink.addEventListener('click', function(){
      send('instagram_click');
    });

    const milestones = [25, 50, 75, 100];
    let nextMilestone = 0;
    window.addEventListener('scroll', function(){
      if (optedOut) return;
      const root = document.documentElement;
      const scrollable = root.scrollHeight - root.clientHeight;
      if (scrollable <= 0 || nextMilestone === milestones.length) return;
      const depth = scrollable - window.scrollY <= 1 ? 100 : window.scrollY / scrollable * 100;
      while (nextMilestone < milestones.length && depth >= milestones[nextMilestone]){
        send('menu_scroll_depth', { scroll_percent: milestones[nextMilestone++] });
      }
    }, { passive: true });

    // Report only time spent visible and avoid double counting on pagehide.
    let visibleSince = optedOut || document.hidden ? null : performance.now();
    function reportVisibleTime(){
      if (visibleSince === null) return;
      const visibleMs = Math.round(performance.now() - visibleSince);
      visibleSince = null;
      if (visibleMs > 0) send('menu_visible_time', { visible_ms: visibleMs });
    }
    document.addEventListener('visibilitychange', function(){
      if (document.hidden) reportVisibleTime();
      else if (!optedOut && visibleSince === null) visibleSince = performance.now();
    });
    window.addEventListener('pagehide', reportVisibleTime);
    window.addEventListener('pageshow', function(){
      if (!optedOut && !document.hidden && visibleSince === null) visibleSince = performance.now();
    });

    const toggle = document.getElementById('analytics-toggle');
    if (toggle){
      function updateToggle(){
        toggle.textContent = optedOut ? '방문 통계 다시 켜기' : '방문 통계 끄기';
      }
      toggle.addEventListener('click', function(){
        optedOut = !optedOut;
        try {
          if (optedOut) window.localStorage.setItem(storageKey, '1');
          else window.localStorage.removeItem(storageKey);
        } catch {} // 저장에 실패해도 현재 페이지의 선택은 적용한다.

        window[disableKey] = optedOut;
        if (tagLoaded) gtag('consent', 'update', { analytics_storage: optedOut ? 'denied' : 'granted' });
        else if (!optedOut) loadTag();
        visibleSince = optedOut || document.hidden ? null : performance.now();
        updateToggle();
      });
      updateToggle();
      toggle.hidden = false;
    }
    return send;
  }
})();
