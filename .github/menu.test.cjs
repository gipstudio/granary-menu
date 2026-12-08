const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const html = readFileSync('index.html', 'utf8');
const menu = readFileSync('menu.js', 'utf8');

test('생성된 메뉴에 보안 정책과 표시용 파일이 있다', () => {
  const guard = html.match(/<script>(.*?)<\/script>/)[1];
  const hash = createHash('sha256').update(guard).digest('base64');
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script>'));
  assert.ok(html.includes(`'sha256-${hash}'`));
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /pretendard@v[\d.]+\/[^"]+" integrity="sha384-[\w+/]+" crossorigin="anonymous"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /<script defer src="menu\.js" data-measurement-id="G-DEPBRG5NCJ"><\/script>/);
  assert.match(html, /<link rel="stylesheet" href="menu\.css">/);
  assert.match(html, /<link rel="stylesheet" href="fonts\/special-elite\.css">/);
  for (const [asset] of html.matchAll(/(?:img|fonts)\/[\w.-]+/g)) {
    assert.ok(existsSync(asset), asset);
  }
});

function analytics({ measurementId = '', search = '', referrer = '', mobile = true } = {}){
  const window = new EventTarget();
  const document = new EventTarget();
  const link = new EventTarget();
  const appended = [];
  let time = 0;
  window.scrollY = 0;
  document.hidden = false;
  document.head = { appendChild: tag => appended.push(tag) };
  document.documentElement = { scrollHeight: 1600, clientHeight: 600 };
  document.createElement = () => ({});
  document.querySelector = () => link;
  document.referrer = referrer;
  const location = new URL('https://gipstudio.github.io/granary-menu/' + search);
  const start = menu.slice(menu.indexOf('  function startAnalytics('), menu.lastIndexOf('})();'));
  const send = runInNewContext(
    start + '\nstartAnalytics(measurementId)',
    { window, document, location, URL, URLSearchParams, measurementId,
      navigator: { userAgentData: { mobile }, userAgent: '' },
      performance: { now: () => time } }
  );
  return {
    window, document, link, appended, send,
    setTime(value){ time = value; },
    events(){ return Array.from(window.dataLayer || []).filter(command => command[0] === 'event'); }
  };
}

test('측정 ID가 비어 있으면 태그와 이벤트가 생성되지 않는다', () => {
  const state = analytics();
  state.send('menu_board_zoom');
  assert.equal(state.window.dataLayer, undefined);
  assert.equal(state.appended.length, 0);
});

test('유입 분류 및 허용한 QR 꼬리표만 집계한다', () => {
  const cases = [
    [{}, 'qr_likely'],
    [{ mobile: false }, 'direct_other'],
    [{ referrer: 'https://l.instagram.com/?private=value' }, 'instagram'],
    [{ referrer: 'https://m.search.naver.com/?private=value' }, 'naver'],
    [{ referrer: 'https://instagram.com.example.test/?private=value' }, 'other_referral'],
    [{ search: '?src=person@example.test#private' }, 'qr_likely'],
    [{ search: '?src=table1&other=private#private' }, 'qr_tagged', 'table1'],
  ];
  for (const [inputs, origin, tag] of cases) {
    const state = analytics({ measurementId: 'G-TEST123', ...inputs });
    const commands = state.window.dataLayer;
    const [, context] = commands.find(command => command[0] === 'set');
    const [, , config] = commands.find(command => command[0] === 'config');
    assert.equal(context.visit_source, origin);
    assert.equal(context.qr_source, tag);
    assert.equal(config.page_location, 'https://gipstudio.github.io/granary-menu/');
    assert.ok(['', 'https://www.instagram.com/', 'https://www.naver.com/'].includes(config.page_referrer));
    assert.equal(state.events().length, 0);
    assert.equal(commands.filter(command => command[0] === 'config').length, 1);
    assert.equal(state.appended.length, 1);
  }
});

test('스크롤은 구간별 1회, 머문 시간은 화면이 보인 구간만 보낸다', () => {
  const state = analytics({ measurementId: 'G-TEST123' });
  state.window.scrollY = 560;
  state.window.dispatchEvent(new Event('scroll'));
  state.window.scrollY = 1000;
  state.window.dispatchEvent(new Event('scroll'));
  state.window.dispatchEvent(new Event('scroll'));
  state.link.dispatchEvent(new Event('click'));
  state.setTime(1200);
  state.document.hidden = true;
  state.document.dispatchEvent(new Event('visibilitychange'));
  state.window.dispatchEvent(new Event('pagehide'));
  const events = state.events();
  assert.deepEqual(events.filter(e => e[1] === 'menu_scroll_depth').map(e => e[2].scroll_percent), [25, 50, 75, 100]);
  assert.equal(events.filter(e => e[1] === 'instagram_click').length, 1);
  assert.deepEqual(events.filter(e => e[1] === 'menu_visible_time').map(e => e[2].visible_ms), [1200]);
});

const SUPABASE_ORIGIN = 'https://huznowhfdswfofccaqsb.supabase.co';
const STATUS_URL = `${SUPABASE_ORIGIN}/rest/v1/rpc/granary_menu_public_state`;
const STATUS_API_KEY = 'sb_publishable_TZOwQmgjnrXvfYGTkQiibA_Qqk32W-b';

test('CSP connect-src에만 Supabase 주소를 허용하고 innerHTML을 쓰지 않는다', () => {
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
  const directives = new Map(
    csp.split(';').map(part => part.trim()).filter(Boolean).map(part => {
      const [name, ...values] = part.split(/\s+/);
      return [name, values];
    })
  );
  assert.ok(directives.get('connect-src').includes(SUPABASE_ORIGIN));
  for (const [name, values] of directives) {
    if (name === 'connect-src') continue;
    assert.ok(!values.some(v => v.includes('supabase.co')), `${name}에 supabase.co가 포함됨`);
  }
  assert.ok(!menu.includes('innerHTML'));
});

function createMockNode(tag, className = ''){
  const classes = new Set(className ? className.split(/\s+/) : []);
  const node = {
    tagName: tag.toUpperCase(),
    children: [],
    parentNode: null,
    textContent: '',
    get className(){ return Array.from(classes).join(' '); },
    set className(value){
      classes.clear();
      for (const c of String(value).split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      contains(c){ return classes.has(c); },
      toggle(c, force){
        const next = force === undefined ? !classes.has(c) : Boolean(force);
        if (next) classes.add(c); else classes.delete(c);
        return next;
      }
    },
    appendChild(child){
      child.parentNode = node;
      node.children.push(child);
      return child;
    },
    insertBefore(child, ref){
      child.parentNode = node;
      const idx = node.children.indexOf(ref);
      if (idx === -1) node.children.push(child);
      else node.children.splice(idx, 0, child);
      return child;
    },
    removeChild(child){
      const idx = node.children.indexOf(child);
      if (idx !== -1) node.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    querySelector(selector){
      for (const child of node.children) {
        if (matches(child, selector)) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
      return null;
    }
  };
  return node;
}

function matches(node, selector){
  if (selector === 'p.name') return node.tagName === 'P' && node.classList.contains('name');
  if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
  return node.tagName === selector.toUpperCase();
}

function loadMenuStatusModule(){
  const block = menu.slice(
    menu.indexOf('  /* ---------- menu status ---------- */'),
    menu.indexOf('  function startAnalytics(')
  );
  return runInNewContext(
    block + '\n({ parseMenuState, renderStatusBadges, startMenuStatus })',
    { Map, Promise, AbortController }
  );
}

function statusHarness(names, fetchFn){
  const { startMenuStatus } = loadMenuStatusModule();
  const doc = new EventTarget();
  doc.hidden = false;
  const items = names.map(label => {
    const li = createMockNode('li', 'item has-photo');
    const txt = createMockNode('div', 'txt');
    const p = createMockNode('p', 'name');
    p.textContent = label;
    txt.appendChild(p);
    li.appendChild(txt);
    return li;
  });
  doc.querySelectorAll = sel => (sel === '.item' ? items : []);
  doc.createElement = tag => createMockNode(tag);

  const timeouts = new Map();
  const intervals = new Map();
  let nextId = 1;
  const appliedStates = [];

  const controller = startMenuStatus({
    document: doc,
    fetch: fetchFn,
    AbortController,
    setTimeout(fn, ms){ const id = nextId++; timeouts.set(id, { fn, ms }); return id; },
    clearTimeout(id){ timeouts.delete(id); },
    setInterval(fn, ms){ const id = nextId++; intervals.set(id, { fn, ms }); return id; },
    clearInterval(id){ intervals.delete(id); },
    onApply(state){ appliedStates.push(state); }
  });

  function readItem(index){
    const li = items[index];
    const badgesWrap = li.querySelector('.badges');
    return {
      name: li.querySelector('p.name').textContent,
      soldOut: li.classList.contains('is-sold-out'),
      badges: badgesWrap ? badgesWrap.children.map(b => ({ className: b.className, text: b.textContent })) : []
    };
  }

  return { doc, items, timeouts, intervals, appliedStates, controller, readItem };
}

test('상태 요청 실패·비정상 상태 코드·4초 초과 시 기존 화면을 바꾸지 않는다', async () => {
  const calls = [];
  let mode = 'reject';
  const harness = statusHarness(['Vin Chaud', 'Brownie Tiramisu'], (url, opts) => {
    calls.push({ url, opts });
    if (mode === 'reject') return Promise.reject(new Error('network error'));
    if (mode === 'http500') return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
    if (mode === 'badjson') return Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError('bad json')) });
    if (mode === 'timeout') {
      if (opts.signal.aborted) return Promise.reject(new Error('aborted'));
      return new Promise((_, reject) => {
        opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        generated_at: '2026-12-08T00:00:00Z',
        items: [{ name: 'Vin Chaud', sold_out: true, featured: null, label: null }]
      })
    });
  });

  await Promise.resolve();
  await new Promise(r => setImmediate(r));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, STATUS_URL);
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers.apikey, STATUS_API_KEY);
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].opts.body, '{}');
  assert.deepEqual(harness.readItem(0), { name: 'Vin Chaud', soldOut: false, badges: [] });
  assert.deepEqual(harness.readItem(1), { name: 'Brownie Tiramisu', soldOut: false, badges: [] });

  mode = 'http500';
  assert.equal(await harness.controller.refresh(), false);
  mode = 'badjson';
  assert.equal(await harness.controller.refresh(), false);

  mode = 'timeout';
  const pending = harness.controller.refresh();
  await Promise.resolve();
  const [timeoutEntry] = Array.from(harness.timeouts.values());
  assert.equal(timeoutEntry.ms, 4000);
  timeoutEntry.fn();
  assert.equal(await pending, false);
  assert.equal(harness.timeouts.size, 0);
  assert.deepEqual(harness.readItem(0), { name: 'Vin Chaud', soldOut: false, badges: [] });

  mode = 'ok';
  assert.equal(await harness.controller.refresh(), true);
  assert.equal(harness.readItem(0).soldOut, true);

  mode = 'reject';
  assert.equal(await harness.controller.refresh(), false);
  assert.equal(harness.readItem(0).soldOut, true);
  harness.controller.stop();
});

test('메뉴 이름이 앞뒤 공백 제거 후 정확히 일치할 때만 품절·추천을 적용한다', async () => {
  const payload = {
    generated_at: '2026-12-08T00:00:00Z',
    items: [
      { name: 'Vin Chaud', sold_out: true, featured: null, label: null },
      { name: 'Brownie Tiramisu', sold_out: false, featured: 'today', label: '오늘의 추천' },
      { name: 'Matcha Latte', sold_out: false, featured: 'season', label: null },
      { name: 'Milk Tea', sold_out: false, featured: 'today', label: '<b>특선</b>' },
      { name: 'americano', sold_out: true, featured: null, label: null },
      { name: 'America', sold_out: true, featured: null, label: null },
      { name: 'Americano Hot', sold_out: true, featured: null, label: null }
    ]
  };
  const harness = statusHarness(
    ['  Vin Chaud  ', 'Brownie Tiramisu', 'Matcha Latte', 'Milk Tea', 'Americano'],
    () => Promise.resolve({ ok: true, json: () => Promise.resolve(payload) })
  );
  await harness.controller.refresh();

  assert.deepEqual(harness.readItem(0), {
    name: '  Vin Chaud  ',
    soldOut: true,
    badges: [{ className: 'badge badge-sold-out', text: '품절' }]
  });
  assert.deepEqual(harness.readItem(1), {
    name: 'Brownie Tiramisu',
    soldOut: false,
    badges: [{ className: 'badge badge-today', text: '오늘의 추천' }]
  });
  assert.deepEqual(harness.readItem(2), {
    name: 'Matcha Latte',
    soldOut: false,
    badges: [{ className: 'badge badge-season', text: '시즌' }]
  });
  assert.deepEqual(harness.readItem(3), {
    name: 'Milk Tea',
    soldOut: false,
    badges: [{ className: 'badge badge-today', text: '<b>특선</b>' }]
  });
  assert.deepEqual(harness.readItem(4), {
    name: 'Americano',
    soldOut: false,
    badges: []
  });
  assert.equal(harness.appliedStates.length >= 1, true);
  assert.deepEqual(
    harness.items.map(li => li.querySelector('p.name').textContent.trim()),
    ['Vin Chaud', 'Brownie Tiramisu', 'Matcha Latte', 'Milk Tea', 'Americano']
  );
  harness.controller.stop();
});

test('이상한 응답·칸이 빠진 행·201개 응답은 통째로 거부하고 정상 200개는 적용한다', () => {
  const { parseMenuState } = loadMenuStatusModule();
  const invalidPayloads = [
    null,
    'text',
    123,
    [],
    {},
    { items: null },
    { items: 'bad' },
    { items: ['bad'] },
    { items: [{ sold_out: true, featured: null, label: null }] },
    { items: [{ name: 'Vin Chaud', featured: null, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: undefined, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: null, label: undefined }] },
    { items: [{ name: 123, sold_out: true, featured: null, label: null }] },
    { items: [{ name: '   ', sold_out: true, featured: null, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: 'true', featured: null, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: 'best', label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: '', label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: 1, label: null }] },
    { items: [{ name: 'Vin Chaud', sold_out: true, featured: 'today', label: 123 }] }
  ];
  for (const bad of invalidPayloads) {
    assert.equal(parseMenuState(bad), null);
  }

  const exact200 = Array.from({ length: 200 }, (_, i) => ({
    name: i === 199 ? 'Vin Chaud' : `Item ${i}`,
    sold_out: true,
    featured: null,
    label: null
  }));
  const parsed200 = parseMenuState({ generated_at: '2026-12-08T00:00:00Z', items: exact200 });
  assert.equal(parsed200.size, 200);
  assert.equal(parsed200.get('Vin Chaud').soldOut, true);

  const over200 = exact200.concat({
    name: 'Americano',
    sold_out: true,
    featured: null,
    label: null
  });
  assert.equal(over200.length, 201);
  assert.equal(parseMenuState({ generated_at: '2026-12-08T00:00:00Z', items: over200 }), null);
});

test('칸 누락·featured 오값·깨진 행 섞임·201개 응답은 전체를 버리고 마지막 정상 화면을 유지한다', async () => {
  const { parseMenuState } = loadMenuStatusModule();
  const badUpdates = [
    {
      items: [
        { name: 'Brownie Tiramisu', sold_out: false, featured: 'today', label: '오늘의 추천' },
        { name: 'Vin Chaud', sold_out: 'true', featured: null, label: null }
      ]
    },
    {
      items: [
        { name: 'Brownie Tiramisu', sold_out: false }
      ]
    },
    {
      items: [
        { name: 'Brownie Tiramisu', sold_out: false, featured: 'today' }
      ]
    },
    {
      items: [
        { name: 'Brownie Tiramisu', sold_out: false, featured: 'today', label: '오늘의 추천' },
        { name: 'Vin Chaud', sold_out: true, featured: 'unknown', label: null }
      ]
    },
    {
      items: [
        { name: 'Brownie Tiramisu', sold_out: false, featured: 'today', label: '오늘의 추천' },
        'broken-row'
      ]
    },
    {
      items: Array.from({ length: 201 }, (_, i) => ({
        name: `Item ${i}`,
        sold_out: false,
        featured: null,
        label: null
      }))
    }
  ];
  for (const bad of badUpdates) {
    assert.equal(parseMenuState(bad), null);
  }

  let response = {
    generated_at: '2026-12-08T00:00:00Z',
    items: [
      { name: 'Vin Chaud', sold_out: true, featured: null, label: null },
      { name: 'Brownie Tiramisu', sold_out: false, featured: 'today', label: '오늘의 추천' }
    ]
  };
  const harness = statusHarness(['Vin Chaud', 'Brownie Tiramisu'], () =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(response) })
  );
  assert.equal(await harness.controller.refresh(), true);
  const expectedVin = {
    name: 'Vin Chaud',
    soldOut: true,
    badges: [{ className: 'badge badge-sold-out', text: '품절' }]
  };
  const expectedBrownie = {
    name: 'Brownie Tiramisu',
    soldOut: false,
    badges: [{ className: 'badge badge-today', text: '오늘의 추천' }]
  };
  assert.deepEqual(harness.readItem(0), expectedVin);
  assert.deepEqual(harness.readItem(1), expectedBrownie);

  for (const bad of badUpdates) {
    response = bad;
    assert.equal(await harness.controller.refresh(), false);
    assert.deepEqual(harness.readItem(0), expectedVin);
    assert.deepEqual(harness.readItem(1), expectedBrownie);
  }
  harness.controller.stop();
});

test('화면이 다시 보일 때와 보이는 동안 60초마다 상태를 갱신한다', async () => {
  let count = 0;
  const harness = statusHarness(['Vin Chaud'], () => {
    count++;
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ items: [] }) });
  });
  await new Promise(r => setImmediate(r));
  assert.equal(count, 1);
  assert.equal(harness.intervals.size, 1);
  const [poll] = Array.from(harness.intervals.values());
  assert.equal(poll.ms, 60000);

  poll.fn();
  await new Promise(r => setImmediate(r));
  assert.equal(count, 2);

  harness.doc.hidden = true;
  harness.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(harness.intervals.size, 0);

  harness.doc.hidden = false;
  harness.doc.dispatchEvent(new Event('visibilitychange'));
  await new Promise(r => setImmediate(r));
  assert.equal(count, 3);
  assert.equal(harness.intervals.size, 1);
  harness.controller.stop();
});
