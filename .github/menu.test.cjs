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
  assert.match(html, /<script defer src="menu\.js" data-measurement-id="(?:G-[A-Z0-9]+)?"><\/script>/);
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
