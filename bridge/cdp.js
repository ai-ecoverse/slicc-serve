const IMPLICIT_SUBMIT_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'date',
  'month',
  'week',
  'time',
  'datetime-local',
  'number',
]);

export class UnsupportedError extends Error {
  constructor(method) {
    super(`Cherry: unsupported CDP method '${method}'`);
    this.name = 'CherryUnsupportedError';
    this.code = -32601;
  }
}

function toRemoteObject(value) {
  if (value === null) return { type: 'object', subtype: 'null', value: null };
  if (typeof value === 'undefined') return { type: 'undefined' };
  if (typeof value === 'number') return { type: 'number', value };
  if (typeof value === 'boolean') return { type: 'boolean', value };
  if (typeof value === 'string') return { type: 'string', value };
  return { type: 'object', description: String(value) };
}

function createNodeIds() {
  const nodeIds = new WeakMap();
  const nodesById = new Map();
  let nextNodeId = 1;
  const idFor = (node) => {
    let id = nodeIds.get(node);
    if (id === undefined) {
      id = nextNodeId++;
      nodeIds.set(node, id);
      nodesById.set(id, node);
    }
    return id;
  };
  return { idFor, nodesById };
}

async function runtimeEvaluate(params, evalInRealm) {
  const expression = String(params.expression ?? '');
  try {
    const value = evalInRealm(expression);
    const resolved = value instanceof Promise ? await value : value;
    return { result: toRemoteObject(resolved) };
  } catch (err) {
    return {
      result: { type: 'object', subtype: 'error' },
      exceptionDetails: {
        text: err instanceof Error ? err.message : String(err),
        exception: { type: 'object', description: String(err) },
      },
    };
  }
}

function domQuerySelector(params, nodesById, idFor) {
  const root = nodesById.get(Number(params.nodeId)) ?? document;
  const selector = String(params.selector ?? '');
  const el = root.querySelector?.(selector) ?? null;
  return { nodeId: el ? idFor(el) : 0 };
}

function domGetBoxModel(params, nodesById) {
  const r = nodesById.get(Number(params.nodeId))?.getBoundingClientRect?.();
  if (!r) throw new UnsupportedError('DOM.getBoxModel(no-rect)');
  const quad = [r.left, r.top, r.right, r.top, r.right, r.bottom, r.left, r.bottom];
  return { model: { content: quad, width: r.width, height: r.height } };
}

function dispatchMouseEvent(params) {
  const x = Number(params.x ?? 0);
  const y = Number(params.y ?? 0);
  const target = document.elementFromPoint(x, y);
  if (target && params.type === 'mousePressed') {
    target.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })
    );
  }
  return {};
}

function stringParam(value) {
  return typeof value === 'string' ? value : undefined;
}

function numericParam(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function keyCodeOf(params) {
  const vk =
    numericParam(params.windowsVirtualKeyCode) ?? numericParam(params.nativeVirtualKeyCode);
  if (vk !== undefined) return vk;
  const key = stringParam(params.key);
  const text = stringParam(params.text);
  if (key === 'Enter' || text === '\r') return 13;
  if (key && key.length === 1) return key.charCodeAt(0);
  return 0;
}

function keypressCharCode(params, keyCode) {
  const text = stringParam(params.text);
  if (text !== undefined && text !== '') return text.charCodeAt(0);
  return keyCode;
}

function keyboardEvent(type, params) {
  const key = stringParam(params.key) ?? '';
  const code = stringParam(params.code) ?? key;
  const keyCode = keyCodeOf(params);
  const charCode = type === 'keypress' ? keypressCharCode(params, keyCode) : 0;
  const event = new KeyboardEvent(type, {
    key,
    code,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  Object.defineProperties(event, {
    keyCode: { configurable: true, enumerable: true, get: () => keyCode },
    which: { configurable: true, enumerable: true, get: () => keyCode },
    charCode: { configurable: true, enumerable: true, get: () => charCode },
  });
  return event;
}

function dispatchKey(target, type, params) {
  return target.dispatchEvent(keyboardEvent(type, params));
}

function isSubmitButton(el) {
  if (el instanceof HTMLButtonElement) return el.type === 'submit';
  if (el instanceof HTMLInputElement) return el.type === 'submit' || el.type === 'image';
  return false;
}

function defaultSubmitter(form) {
  for (const el of form.elements) {
    if (isSubmitButton(el) && !el.disabled) return el;
  }
  return undefined;
}

function implicitSubmit(target) {
  if (isSubmitButton(target)) {
    target.click();
    return;
  }
  if (!(target instanceof HTMLInputElement) || !IMPLICIT_SUBMIT_INPUT_TYPES.has(target.type)) {
    return;
  }
  const form = target.form;
  if (!form) return;
  const submitter = defaultSubmitter(form);
  if (typeof form.requestSubmit === 'function') {
    if (submitter) form.requestSubmit(submitter);
    else form.requestSubmit();
    return;
  }
  if (submitter) {
    submitter.click();
    return;
  }
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function dispatchKeyEvent(params) {
  const active = document.activeElement ?? document.body;
  if (!active) return {};
  const type = stringParam(params.type) ?? '';
  const isDown = type === 'keyDown' || type === 'rawKeyDown';
  if (type === 'char') {
    dispatchKey(active, 'keypress', params);
    return {};
  }
  if (type === 'keyUp') {
    dispatchKey(active, 'keyup', params);
    return {};
  }
  if (!isDown) return {};
  const text = stringParam(params.text);
  const isEnter = params.key === 'Enter' || text === '\r' || keyCodeOf(params) === 13;
  const downAllowed = dispatchKey(active, 'keydown', params);
  let pressAllowed = true;
  if (downAllowed && text !== undefined && text !== '') {
    pressAllowed = dispatchKey(active, 'keypress', params);
  }
  if (downAllowed && pressAllowed && isEnter) implicitSubmit(active);
  return {};
}

async function captureScreenshot() {
  const { default: html2canvas } = await import('html2canvas-pro');
  const canvas = await html2canvas(document.body);
  const data = canvas.toDataURL('image/png').split(',')[1] ?? '';
  return { data };
}

function pageNavigate(params) {
  location.assign(String(params.url ?? ''));
  return { frameId: 'cherry-frame', loaderId: 'cherry-loader' };
}

export function createCdpHandler() {
  const evalInRealm = eval;
  const { idFor, nodesById } = createNodeIds();
  const methods = {
    'Runtime.evaluate': (params) => runtimeEvaluate(params, evalInRealm),
    'DOM.getDocument': async () => ({
      root: { nodeId: idFor(document), nodeName: '#document', childNodeCount: 1 },
    }),
    'DOM.querySelector': async (params) => domQuerySelector(params, nodesById, idFor),
    'DOM.getBoxModel': async (params) => domGetBoxModel(params, nodesById),
    'Input.dispatchMouseEvent': async (params) => dispatchMouseEvent(params),
    'Input.dispatchKeyEvent': async (params) => dispatchKeyEvent(params),
    'Page.captureScreenshot': () => captureScreenshot(),
    'Page.navigate': async (params) => pageNavigate(params),
    'Target.createTarget': async () => ({ targetId: 'cherry-opened' }),
  };
  return async (method, params) => {
    const runner = Object.hasOwn(methods, method) ? methods[method] : undefined;
    if (!runner) throw new UnsupportedError(method);
    return runner(params);
  };
}
