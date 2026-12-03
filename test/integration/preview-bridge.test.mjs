import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { buildBridge } from '../../scripts/build-bridge.mjs';

const bundle = await buildBridge();
const WS_URL = 'wss://x.sliccy.now/__slicc/bridge';
const TAG = `<script data-slicc-token="tok-1" data-slicc-ws="${WS_URL}"></script>`;

const mocked = new WeakSet();

function tab(t, { head = TAG, body = '', open = true, failures = 0, initial = 0 } = {}) {
  if (!mocked.has(t)) {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    mocked.add(t);
  }
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('error', (...args) => errors.push(args.map(String).join(' ')));
  const dom = new JSDOM(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`, {
    url: 'https://x.sliccy.now/app/',
    runScripts: 'outside-only',
    virtualConsole,
  });
  const { window } = dom;
  t.after(() => window.close());
  const sockets = [];
  const beacons = [];
  let visibility = 'visible';
  let failing = failures;
  Object.defineProperty(window.document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
  class FakeWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    constructor(url) {
      if (failing > 0) {
        failing -= 1;
        throw new Error('constructor failed');
      }
      this.url = url;
      this.readyState = sockets.length === 0 ? initial : FakeWebSocket.CONNECTING;
      this.sent = [];
      this.closes = 0;
      this.listeners = new Map();
      sockets.push(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    send(data) {
      this.sent.push(data);
    }
    close() {
      this.closes += 1;
      this.readyState = FakeWebSocket.CLOSED;
    }
    async fire(type, init = {}) {
      const event = { currentTarget: this, ...init };
      await Promise.all([...(this.listeners.get(type) ?? [])].map((fn) => fn(event)));
    }
    open() {
      this.readyState = FakeWebSocket.OPEN;
      return this.fire('open');
    }
    drop(code = 1006, reason = '') {
      this.readyState = FakeWebSocket.CLOSED;
      return this.fire('close', { code, reason });
    }
    message(data) {
      return this.fire('message', { data });
    }
    pings() {
      return this.sent.filter((m) => m === 'ping').length;
    }
  }
  window.WebSocket = FakeWebSocket;
  window.setTimeout = globalThis.setTimeout;
  window.clearTimeout = globalThis.clearTimeout;
  window.setInterval = globalThis.setInterval;
  window.clearInterval = globalThis.clearInterval;
  window.navigator.sendBeacon = (url, data) => {
    beacons.push({ url, data });
    return true;
  };
  window.eval(bundle);
  const page = {
    window,
    document: window.document,
    sockets,
    beacons,
    errors,
    get ws() {
      return sockets.at(-1);
    },
    tick: (ms) => t.mock.timers.tick(ms),
    fail(n) {
      failing = n;
    },
    hide() {
      visibility = 'hidden';
      window.document.dispatchEvent(new window.Event('visibilitychange'));
    },
    show() {
      visibility = 'visible';
      window.document.dispatchEvent(new window.Event('visibilitychange'));
    },
    pagehide: () => window.dispatchEvent(new window.Event('pagehide')),
    pageshow: () => window.dispatchEvent(new window.Event('pageshow')),
    async call(method, params, id = 1) {
      const before = page.ws.sent.length;
      await page.ws.message(JSON.stringify({ t: 'cdp.req', id, method, params }));
      const reply = page.ws.sent.slice(before).find((m) => m.startsWith('{'));
      return reply === undefined ? undefined : JSON.parse(reply);
    },
  };
  return open && sockets.length > 0 ? page.ws.open().then(() => page) : Promise.resolve(page);
}

test('the bootstrap opens the socket named by its script tag and installs window.slicc first', async (t) => {
  const page = await tab(t, { open: false });
  assert.equal(page.sockets.length, 1);
  assert.equal(page.ws.url, WS_URL);
  assert.equal(typeof page.window.slicc.emit, 'function');
  assert.equal(page.window.__slicc, page.window.slicc);
  assert.deepEqual(page.ws.sent, []);
});

test('the last tagged script wins, and a page without a token or socket URL gets no bridge', async (t) => {
  const last = await tab(t, {
    head: `${TAG}<script data-slicc-token="tok-2" data-slicc-ws="wss://y.sliccy.now/__slicc/bridge"></script>`,
  });
  assert.equal(last.ws.url, 'wss://y.sliccy.now/__slicc/bridge');
  for (const head of [
    '',
    `<script data-slicc-token="" data-slicc-ws="${WS_URL}"></script>`,
    '<script data-slicc-token="tok" data-slicc-ws=""></script>',
  ]) {
    const page = await tab(t, { head });
    assert.equal(page.sockets.length, 0);
    assert.equal(page.window.slicc, undefined);
  }
});

test('a socket that fails to construct is logged and leaves no bridge', async (t) => {
  const page = await tab(t, { failures: 1 });
  assert.equal(page.sockets.length, 0);
  assert.equal(page.window.slicc, undefined);
  assert.match(page.errors.join('\n'), /\[preview-bridge\] bootstrap failed:/);
});

test('cdp.req frames get cdp.res answers, and unknown methods are -32601', async (t) => {
  const page = await tab(t);
  page.document.title = 'Shop';
  const sent = page.ws.sent.length;
  await page.ws.message(
    JSON.stringify({
      t: 'cdp.req',
      id: 1,
      method: 'Runtime.evaluate',
      params: { expression: '1+1' },
    })
  );
  assert.equal(
    page.ws.sent[sent],
    '{"t":"cdp.res","id":1,"result":{"result":{"type":"number","value":2}}}'
  );
  assert.deepEqual(await page.call('Runtime.evaluate', { expression: 'document.title' }), {
    t: 'cdp.res',
    id: 1,
    result: { result: { type: 'string', value: 'Shop' } },
  });
  for (const method of [
    'Totally.Unsupported',
    'Network.enable',
    'toString',
    'constructor',
    'hasOwnProperty',
    '__proto__',
  ]) {
    assert.deepEqual(await page.call(method, {}, 2), {
      t: 'cdp.res',
      id: 2,
      error: { code: -32601, message: `Cherry: unsupported CDP method '${method}'` },
    });
  }
  assert.deepEqual(
    (await page.call('Target.createTarget', { url: 'https://example.com/' })).result,
    {
      targetId: 'cherry-opened',
    }
  );
  assert.deepEqual(page.errors, []);
});

test('Runtime.evaluate maps values to remote objects, awaits promises and reports exceptions', async (t) => {
  const page = await tab(t);
  const value = async (expression) => (await page.call('Runtime.evaluate', { expression })).result;
  assert.deepEqual(await value('null'), {
    result: { type: 'object', subtype: 'null', value: null },
  });
  assert.deepEqual(await value('undefined'), { result: { type: 'undefined' } });
  assert.deepEqual(await value('true'), { result: { type: 'boolean', value: true } });
  assert.deepEqual(await value('Promise.resolve(40 + 2)'), {
    result: { type: 'number', value: 42 },
  });
  assert.deepEqual(await value('({ a: 1 })'), {
    result: { type: 'object', description: '[object Object]' },
  });
  assert.deepEqual(await page.call('Runtime.evaluate', {}), {
    t: 'cdp.res',
    id: 1,
    result: { result: { type: 'undefined' } },
  });
  assert.deepEqual(await value('throw new Error("boom")'), {
    result: { type: 'object', subtype: 'error' },
    exceptionDetails: { text: 'boom', exception: { type: 'object', description: 'Error: boom' } },
  });
  assert.deepEqual(await value('Promise.reject("nope")'), {
    result: { type: 'object', subtype: 'error' },
    exceptionDetails: { text: 'nope', exception: { type: 'object', description: 'nope' } },
  });
  await page.call('Runtime.evaluate', { expression: 'var leaked = 7' });
  assert.equal(page.window.leaked, 7);
});

test('DOM.getDocument, DOM.querySelector and DOM.getBoxModel answer from the page', async (t) => {
  const page = await tab(t, { body: '<main><button id="b">Hi</button></main>' });
  const doc = (await page.call('DOM.getDocument', {})).result;
  assert.deepEqual(doc, { root: { nodeId: 1, nodeName: '#document', childNodeCount: 1 } });
  assert.deepEqual((await page.call('DOM.getDocument', {})).result, doc);
  const main = (await page.call('DOM.querySelector', { nodeId: 1, selector: 'main' })).result;
  assert.deepEqual(main, { nodeId: 2 });
  assert.deepEqual((await page.call('DOM.querySelector', { nodeId: 2, selector: '#b' })).result, {
    nodeId: 3,
  });
  assert.deepEqual((await page.call('DOM.querySelector', { nodeId: 99, selector: '#b' })).result, {
    nodeId: 3,
  });
  assert.deepEqual(
    (await page.call('DOM.querySelector', { nodeId: 1, selector: '#none' })).result,
    {
      nodeId: 0,
    }
  );
  assert.equal((await page.call('DOM.querySelector', { nodeId: 1 })).error.code, 12);
  page.document.querySelector('#b').getBoundingClientRect = () => ({
    left: 10,
    top: 20,
    right: 110,
    bottom: 60,
    width: 100,
    height: 40,
  });
  assert.deepEqual((await page.call('DOM.getBoxModel', { nodeId: 3 })).result, {
    model: { content: [10, 20, 110, 20, 110, 60, 10, 60], width: 100, height: 40 },
  });
  assert.deepEqual((await page.call('DOM.getBoxModel', { nodeId: 42 })).error, {
    code: -32601,
    message: "Cherry: unsupported CDP method 'DOM.getBoxModel(no-rect)'",
  });
});

test('Input.dispatchMouseEvent clicks the element under the point on mousePressed only', async (t) => {
  const page = await tab(t, { body: '<button id="b">Hi</button>' });
  const button = page.document.querySelector('#b');
  const clicks = [];
  button.addEventListener('click', (e) =>
    clicks.push([e.clientX, e.clientY, e.bubbles, e.cancelable])
  );
  let target = button;
  page.document.elementFromPoint = () => target;
  assert.deepEqual(
    (await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 5, y: 6 })).result,
    {}
  );
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 6 });
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed' });
  target = null;
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1, y: 1 });
  assert.deepEqual(clicks, [
    [5, 6, true, true],
    [0, 0, true, true],
  ]);
});

function keys(page, target) {
  const seen = [];
  for (const type of ['keydown', 'keypress', 'keyup']) {
    target.addEventListener(type, (e) =>
      seen.push({
        type,
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        which: e.which,
        charCode: e.charCode,
      })
    );
  }
  return seen;
}

test('Input.dispatchKeyEvent types into the focused element with legacy key codes', async (t) => {
  const page = await tab(t, { body: '<input id="i"><textarea id="ta"></textarea>' });
  const input = page.document.querySelector('#i');
  input.focus();
  const seen = keys(page, input);
  await page.call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'a',
    code: 'KeyA',
    text: 'a',
    windowsVirtualKeyCode: 65,
  });
  await page.call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
  });
  await page.call('Input.dispatchKeyEvent', { type: 'char', text: 'b' });
  await page.call('Input.dispatchKeyEvent', { type: 'char', key: 'c' });
  await page.call('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'x',
    nativeVirtualKeyCode: 88,
  });
  await page.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'q' });
  await page.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft' });
  await page.call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'z',
    text: 'Z',
    windowsVirtualKeyCode: Number.NaN,
  });
  await page.call('Input.dispatchKeyEvent', { type: 'mystery', key: 'a' });
  await page.call('Input.dispatchKeyEvent', {});
  assert.deepEqual(seen, [
    { type: 'keydown', key: 'a', code: 'KeyA', keyCode: 65, which: 65, charCode: 0 },
    { type: 'keypress', key: 'a', code: 'KeyA', keyCode: 65, which: 65, charCode: 97 },
    { type: 'keyup', key: 'a', code: 'KeyA', keyCode: 65, which: 65, charCode: 0 },
    { type: 'keypress', key: '', code: '', keyCode: 0, which: 0, charCode: 98 },
    { type: 'keypress', key: 'c', code: 'c', keyCode: 99, which: 99, charCode: 99 },
    { type: 'keydown', key: 'x', code: 'x', keyCode: 88, which: 88, charCode: 0 },
    { type: 'keydown', key: 'q', code: 'q', keyCode: 113, which: 113, charCode: 0 },
    { type: 'keydown', key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 0, which: 0, charCode: 0 },
    { type: 'keydown', key: 'z', code: 'z', keyCode: 122, which: 122, charCode: 0 },
    { type: 'keypress', key: 'z', code: 'z', keyCode: 122, which: 122, charCode: 90 },
  ]);
  input.blur();
  const body = keys(page, page.document.body);
  await page.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'b' });
  assert.deepEqual(
    body.map((e) => [e.type, e.key]),
    [['keyup', 'b']]
  );
});

async function form(t, fields, { requestSubmit = true } = {}) {
  const page = await tab(t, {
    body: `<form id="f">${fields}</form><div id="d" tabindex="0"></div>`,
  });
  const f = page.document.querySelector('#f');
  const submits = [];
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    submits.push(e.submitter?.id ?? null);
  });
  if (!requestSubmit) f.requestSubmit = undefined;
  const enter = async (selector, extra = {}) => {
    page.document.querySelector(selector).focus();
    await page.call('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      text: '\r',
      ...extra,
    });
  };
  return { page, f, submits, enter };
}

test('Enter submits a form the way Chrome does, with its default submitter', async (t) => {
  const a = await form(
    t,
    '<input id="q" type="search"><button id="off" disabled>x</button><button id="go">Go</button><textarea id="ta"></textarea><input id="cb" type="checkbox"><button id="plain" type="button">p</button>'
  );
  await a.enter('#q');
  await a.enter('#q', { windowsVirtualKeyCode: undefined, text: undefined });
  await a.enter('#q', { key: undefined, code: undefined, windowsVirtualKeyCode: undefined });
  await a.enter('#q', { key: 'x', text: undefined });
  await a.enter('#go');
  await a.enter('#ta');
  await a.enter('#cb');
  await a.enter('#plain');
  assert.deepEqual(a.submits, ['go', 'go', 'go', 'go', 'go']);

  const b = await form(t, '<input id="q" type="email"><input id="s" type="submit">');
  await b.enter('#q');
  assert.deepEqual(b.submits, ['s']);

  const image = await form(t, '<input id="img" type="image">');
  await image.enter('#img');
  assert.deepEqual(image.submits, ['img']);

  const c = await form(t, '<input id="q">');
  await c.enter('#q');
  assert.deepEqual(c.submits, [null]);
  await c.enter('#d');
  assert.deepEqual(c.submits, [null]);

  const orphan = await tab(t, { body: '<input id="o">' });
  orphan.document.querySelector('#o').focus();
  assert.deepEqual(
    (await orphan.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter' })).result,
    {}
  );
});

test('Enter without requestSubmit clicks the default submitter or fires submit', async (t) => {
  const a = await form(t, '<input id="q"><input id="s" type="submit">', { requestSubmit: false });
  const clicked = [];
  a.page.document.querySelector('#s').addEventListener('click', (e) => {
    e.preventDefault();
    clicked.push('s');
  });
  await a.enter('#q');
  assert.deepEqual(clicked, ['s']);
  assert.deepEqual(a.submits, []);

  const b = await form(t, '<input id="q" type="password">', { requestSubmit: false });
  await b.enter('#q');
  assert.deepEqual(b.submits, [null]);
});

test('a cancelled keydown or keypress keeps Enter from submitting', async (t) => {
  for (const type of ['keydown', 'keypress']) {
    const a = await form(t, '<input id="q"><button id="go">Go</button>');
    a.page.document.querySelector('#q').addEventListener(type, (e) => e.preventDefault());
    await a.enter('#q');
    assert.deepEqual(a.submits, [], type);
  }
});

test('window.slicc.emit goes over the open socket, and as a beacon while it is not open', async (t) => {
  const page = await tab(t);
  page.window.slicc.emit('clicked', { id: 3 });
  assert.deepEqual(JSON.parse(page.ws.sent.at(-1)), {
    t: 'emit',
    name: 'clicked',
    detail: { id: 3 },
  });
  assert.deepEqual(page.beacons, []);
  page.ws.readyState = 3;
  page.window.slicc.emit('gone');
  assert.deepEqual(page.beacons, [{ url: '/__slicc/emit', data: '{"t":"emit","name":"gone"}' }]);
  page.ws.readyState = undefined;
  page.window.slicc.emit('legacy', 1);
  assert.equal(page.ws.sent.at(-1), '{"t":"emit","name":"legacy","detail":1}');
  page.ws.readyState = 1;
  page.ws.send = () => {
    throw new Error('socket broke');
  };
  page.window.slicc.emit('broken');
  assert.equal(page.beacons.at(-1).data, '{"t":"emit","name":"broken"}');
});

test('window.slicc.on hands the detail of window events to its callback', async (t) => {
  const page = await tab(t);
  const got = [];
  page.window.slicc.on('my-evt', (d) => got.push(d));
  page.window.dispatchEvent(new page.window.CustomEvent('my-evt', { detail: { x: 42 } }));
  page.window.dispatchEvent(new page.window.CustomEvent('other', { detail: 1 }));
  assert.deepEqual(got, [{ x: 42 }]);
});

test('non-cdp.req frames are ignored, bad JSON is logged, and pong is silent', async (t) => {
  const page = await tab(t);
  await page.ws.message(JSON.stringify({ t: 'other' }));
  await page.ws.message('pong');
  assert.deepEqual(page.errors, []);
  await page.ws.message('not-json{');
  assert.match(page.errors.join('\n'), /\[preview-bridge\] message handler failed:/);
  assert.deepEqual(page.ws.sent, []);
  await page.ws.fire('message', {
    currentTarget: {},
    data: JSON.stringify({ t: 'cdp.req', id: 1, method: 'x' }),
  });
  assert.deepEqual(page.ws.sent, []);
});

test('an answer to a socket that closed meanwhile is dropped', async (t) => {
  const page = await tab(t);
  page.ws.readyState = 3;
  assert.equal(await page.call('Runtime.evaluate', { expression: '1' }), undefined);
  assert.deepEqual(page.ws.sent, []);
});

test('the keepalive is the literal ping every 30 s once the socket is open', async (t) => {
  const page = await tab(t, { open: false });
  page.tick(60_000);
  assert.equal(page.ws.pings(), 0);
  await page.ws.open();
  page.tick(29_999);
  assert.equal(page.ws.pings(), 0);
  page.tick(1);
  assert.deepEqual(page.ws.sent, ['ping']);
  page.tick(60_000);
  assert.equal(page.ws.pings(), 3);
  await page.ws.fire('open', { currentTarget: {} });
  page.tick(30_000);
  assert.equal(page.ws.pings(), 4);
  await page.ws.fire('error', { currentTarget: {} });
  assert.deepEqual(page.errors, []);
  await page.ws.fire('error');
  assert.match(page.errors.join('\n'), /\[preview-bridge\] WebSocket error:/);
});

test('a socket that is already open or already closed at boot keeps alive or reconnects', async (t) => {
  const open = await tab(t, { open: false, initial: 1 });
  open.tick(30_000);
  assert.deepEqual(open.sockets[0].sent, ['ping']);
  const closed = await tab(t, { open: false, initial: 3 });
  closed.tick(999);
  assert.equal(closed.sockets.length, 1);
  closed.tick(1);
  assert.equal(closed.sockets.length, 2);
});

test('unexpected closes reconnect forever with backoff capped at 16 s, logging constructor failures', async (t) => {
  const page = await tab(t);
  const first = page.ws;
  await first.drop();
  const delays = [1_000, 2_000, 4_000, 8_000, 16_000, 16_000, 16_000];
  for (const [index, delay] of delays.entries()) {
    page.tick(delay - 1);
    assert.equal(page.sockets.length, index + 1);
    page.tick(1);
    assert.equal(page.sockets.length, index + 2);
    assert.equal(page.ws.url, WS_URL);
    page.ws.readyState = 3;
    await page.ws.drop();
  }
  const count = page.sockets.length;
  page.fail(2);
  page.tick(16_000);
  page.tick(16_000);
  assert.equal(page.sockets.length, count);
  assert.equal(page.errors.filter((e) => e.includes('WebSocket reconnect failed:')).length, 2);
  page.tick(15_999);
  assert.equal(page.sockets.length, count);
  page.tick(1);
  assert.equal(page.sockets.length, count + 1);
  assert.equal(first.pings(), 0);
});

test('a reconnect that opens again resets the backoff only after the hub answers', async (t) => {
  const page = await tab(t);
  await page.ws.drop();
  page.tick(1_000);
  assert.equal(page.sockets.length, 2);
  await page.ws.open();
  await page.ws.drop();
  page.tick(1_999);
  assert.equal(page.sockets.length, 2);
  page.tick(1);
  assert.equal(page.sockets.length, 3);
  await page.ws.open();
  await page.ws.message('pong');
  await page.ws.drop();
  page.tick(1_000);
  assert.equal(page.sockets.length, 4);
  await page.ws.open();
  await page.call('Runtime.evaluate', { expression: '1' });
  await page.ws.drop();
  page.tick(1_000);
  assert.equal(page.sockets.length, 5);
  const stale = page.sockets[0];
  await stale.fire('close', { currentTarget: stale, code: 1006 });
  page.tick(16_000);
  assert.equal(page.sockets.length, 5);
});

for (const reason of ['closed by leader', 'preview revoked']) {
  test(`a 1000 close with "${reason}" is final, whatever the page does next`, async (t) => {
    const page = await tab(t);
    await page.ws.drop(1000, reason);
    page.tick(60_000);
    page.pagehide();
    page.pageshow();
    page.hide();
    page.show();
    page.tick(60_000);
    assert.equal(page.sockets.length, 1);
    assert.deepEqual(page.ws.sent, []);
  });
}

for (const [code, reason] of [
  [1006, ''],
  [1000, 'other normal close'],
  [4000, 'closed by leader'],
]) {
  test(`a ${code} close with "${reason}" reconnects after 1 s`, async (t) => {
    const page = await tab(t);
    await page.ws.drop(code, reason);
    page.tick(1_000);
    assert.equal(page.sockets.length, 2);
  });
}

test('hiding the tab pings, and showing it again pings and resumes', async (t) => {
  const page = await tab(t);
  page.hide();
  assert.deepEqual(page.ws.sent, ['ping']);
  page.show();
  assert.deepEqual(page.ws.sent, ['ping', 'ping']);
  page.tick(30_000);
  assert.equal(page.ws.pings(), 3);
  page.show();
  assert.equal(page.ws.pings(), 3);
});

test('pagehide closes the socket and nothing reconnects until the tab is visible again', async (t) => {
  const page = await tab(t);
  const first = page.ws;
  page.hide();
  page.pagehide();
  assert.equal(first.closes, 1);
  await first.fire('close', { code: 1006 });
  page.tick(60_000);
  assert.equal(page.sockets.length, 1);
  page.show();
  assert.equal(page.sockets.length, 2);
  assert.deepEqual(page.ws.sent, []);
  await page.ws.open();
  assert.deepEqual(page.ws.sent, ['ping']);
  page.show();
  assert.equal(page.sockets.length, 2);
});

test('pagehide cancels a pending reconnect, and pageshow reconnects at once', async (t) => {
  const page = await tab(t);
  await page.ws.drop();
  page.pagehide();
  page.tick(60_000);
  assert.equal(page.sockets.length, 1);
  page.pageshow();
  assert.equal(page.sockets.length, 2);
  page.tick(60_000);
  assert.equal(page.sockets.length, 2);
});

test('a BFCache restore reconnects once and pings once, even with a visibilitychange too', async (t) => {
  const page = await tab(t);
  page.pagehide();
  page.pageshow();
  page.show();
  assert.equal(page.sockets.length, 2);
  await page.ws.open();
  assert.deepEqual(page.ws.sent, ['ping']);
  page.tick(30_000);
  assert.equal(page.ws.pings(), 2);
});

test('pageshow while the replacement is still connecting pings once it opens', async (t) => {
  const page = await tab(t);
  page.pagehide();
  page.pageshow();
  const second = page.ws;
  page.pagehide();
  assert.equal(second.closes, 1);
  second.readyState = 0;
  page.pageshow();
  assert.equal(page.sockets.length, 2);
  await second.open();
  assert.deepEqual(second.sent, ['ping']);
});

test('pagehide while the socket is connecting closes it, and a closed one is left alone', async (t) => {
  const page = await tab(t, { open: false });
  page.pagehide();
  assert.equal(page.ws.closes, 1);
  page.pageshow();
  const second = page.ws;
  second.readyState = 2;
  page.pagehide();
  assert.equal(second.closes, 0);
});

test('a replacement socket that is closed right away is retried', async (t) => {
  const page = await tab(t);
  const Base = page.window.WebSocket;
  page.window.WebSocket = class extends Base {
    constructor(url) {
      super(url);
      this.readyState = 3;
    }
  };
  page.pagehide();
  page.pageshow();
  assert.equal(page.sockets.length, 2);
  page.tick(1_000);
  assert.equal(page.sockets.length, 3);
});
