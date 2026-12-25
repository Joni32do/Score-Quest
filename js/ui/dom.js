/* Small helpers for building the interface. */

/** h('button', { class: 'big', onclick }, 'Text', child) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;                 // only for our own markup, never for file or user text
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return put(el, kids);
}
/** Append children. Unlike the native method it flattens lists and skips null and false. */
export function put(el, ...kids) { add(el, kids); return el; }
function add(el, kids) { for (const k of kids) { if (Array.isArray(k)) add(el, k); else if (k !== null && k !== undefined && k !== false) el.append(k); } }
export const clear = el => { el.textContent = ''; return el; };

const P = {
  today: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.800v4M16 2.800v4M9 15.200l2.200 2.200 3.900-4.200"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>', moon: '<path d="M20 14.300A8.300 8.300 0 0 1 9.700 4a8.300 8.300 0 1 0 10.300 10.300z"/>',
  note: '<ellipse cx="8.500" cy="17.500" rx="3.300" ry="2.600"/><path d="M11.800 17.500V4.500c1.200 2.700 4.700 2.700 4.700 6.500"/>', steps: '<ellipse cx="6.500" cy="17.500" rx="2.900" ry="2.300"/><ellipse cx="17.500" cy="7.500" rx="2.900" ry="2.300"/><path d="M9.800 14.500l4.400-4M11 10.500h3.200v3.200"/>', chord: '<ellipse cx="9" cy="18" rx="3" ry="2.200"/><ellipse cx="9" cy="13" rx="3" ry="2.200"/><ellipse cx="9" cy="8" rx="3" ry="2.200"/><path d="M12 18V3.500"/>',
  medal: '<circle cx="12" cy="14.500" r="6"/><path d="M8.700 9.500L5.500 3h5L12 6.500 13.500 3h5l-3.200 6.500M12 12v5"/>', shield: '<path d="M12 3l7.500 2.700v5.600c0 4.700-3.100 7.900-7.500 9.700-4.400-1.800-7.500-5-7.500-9.700V5.700z"/>',
  play: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M9 19.5v-6M15 19.5v-6"/><path d="M7.4 4.5h3.2v9H7.4zM13.4 4.5h3.2v9h-3.2z" fill="currentColor" stroke="none"/>',
  listen: '<path d="M7 10a5.2 5.2 0 1 1 10.3.9c-.4 2-2 2.900-2.700 4.400-.7 1.500-.4 3.200-1.900 4.300-1.600 1.100-3.700.4-4.300-1.300"/><path d="M9.800 10.300a2.300 2.300 0 0 1 4.500-.3c.1 1.300-1.300 1.700-1.900 2.700"/><path d="M4 6.500a9 9 0 0 0 0 7"/>',
  sing: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M8.500 21h7"/>',
  quest: '<path d="M4 20V8l3 2 2-4 3 3 3-3 2 4 3-2v12z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>',
  guitar: '<path d="M14.400 9.600l5.100-5.100M17.800 2.800l3.400 3.400"/><path d="M12.300 8.200c2.200-.2 3.700 1.300 3.500 3.500-.1 1.200-1 1.700-1.900 2.300-.8.600-.9 1.100-.9 2.100a4.800 4.800 0 1 1-5.200-5.200c1 0 1.600-.1 2.200-.9.600-.9 1.100-1.700 2.300-1.800z"/><circle cx="8.600" cy="15.400" r="1.300"/>',
  tune: '<path d="M8 3v7a4 4 0 0 0 8 0V3M12 14v7"/>', swap: '<path d="M4 8.500h14M14.500 5l3.500 3.500-3.500 3.500M20 15.500H6M9.500 12L6 15.500 9.500 19"/>',
  paste: '<path d="M9 4.500H6.500a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V6.500a2 2 0 0 0-2-2H15"/><rect x="9" y="3" width="6" height="3.600" rx="1.200"/><path d="M8.500 11.500h7M8.500 15.500h4.500"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900"/><circle cx="12" cy="12" r="6.600"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M14.500 5l-7 7 7 7"/>', next: '<path d="M9.500 5l7 7-7 7"/>',
  start: '<path d="M7.500 4.800v14.400L19 12z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3.400"/>', again: '<path d="M4.500 12a7.500 7.500 0 1 0 2.600-5.700"/><path d="M4 3.800v4h4"/>',
  loop: '<path d="M4 11V9.500a3 3 0 0 1 3-3h12M16 3.500l3 3-3 3M20 13v1.500a3 3 0 0 1-3 3H5M8 20.500l-3-3 3-3"/>', upload: '<path d="M12 15.500V4M7.500 8L12 3.500 16.500 8M4.500 14.500V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.500"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', hum: '<path d="M3 12h2.500l2-6 3.500 13 3-10 2 5H21"/>', video: '<rect x="2.500" y="5.500" width="19" height="13" rx="3.500"/><path d="M10.300 9.200v5.600l4.700-2.800z" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 3c.6 3.200 4.800 4.900 4.800 9.900A4.900 4.900 0 0 1 12 18a4.900 4.900 0 0 1-4.800-5.100c0-1.900.9-3 1.700-3.900.3 1 .8 1.600 1.500 2C10 8 10.700 5 12 3z"/><path d="M8 21h8"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z" fill="currentColor" stroke="none"/>', skip: '<path d="M5 5l9 7-9 7zM18.500 5v14"/>',
  drum: '<ellipse cx="12" cy="9" rx="8" ry="3.200"/><path d="M4 9v6.500c0 1.800 3.600 3.200 8 3.200s8-1.400 8-3.200V9M3 3l6 4M21 3l-6 4"/>', phones: '<path d="M4 15v-2.500a8 8 0 0 1 16 0V15"/><rect x="3" y="14" width="4.500" height="6.500" rx="1.800"/><rect x="16.500" y="14" width="4.500" height="6.500" rx="1.800"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>',
  tip: '<path d="M9 17.500h6M10 20.500h4M8.600 14.500a6 6 0 1 1 6.800 0c-.5.400-.7.900-.8 1.500H9.400c-.1-.600-.3-1.100-.8-1.500z"/>',
  look: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/>', book: '<path d="M4 5.500c3-1.200 5.500-1 8 .8 2.500-1.800 5-2 8-.8v13c-3-1.200-5.500-1-8 .8-2.500-1.800-5-2-8-.8zM12 6.300v13"/>', target: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1" fill="currentColor"/>', share: '<path d="M12 14.500V3M8 6.500L12 2.500l4 4M7 10.500H5.500v10h13v-10H17"/>',
};
export function icon(name, size = 24) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  return t.content.firstChild;
}
/** An icon if there is one of that name, otherwise the text itself. */
export const mark = (name, size) => (P[name] ? icon(name, size) : name);
export const button = (label, onclick, { cls = '', ico = null, ...rest } = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...rest }, ico && icon(ico, 20), label && h('span', null, label));
export const iconButton = (ico, label, onclick, cls = '') => h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': label, title: label, onclick }, icon(ico));

/** A row of choices where one is active. */
export function segmented(options, value, onchange, label) {
  const el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const all = options.map(([id, text]) => [id, h('button', { type: 'button', role: 'radio', onclick: () => { if (id !== value) { draw(id); onchange(id); } } }, text)]);
  const draw = v => { value = v; for (const [id, b] of all) { b.setAttribute('aria-checked', String(id === v)); b.classList.toggle('on', id === v); } };
  draw(value); put(el, all.map(x => x[1])); el.set = draw;
  return el;
}
export function toggle(label, value, onchange, hint) {
  const input = h('input', { type: 'checkbox', checked: !!value, onchange: e => onchange(e.target.checked) });
  return h('label', { class: 'toggle' }, h('span', null, label, hint && h('small', null, hint)), input, h('i'));
}

/** Fill `el` anew without losing the place: neither the scroll position nor the focus. */
export function refill(el, ...kids) {
  const list = () => [...el.querySelectorAll('button, input, summary, a')], box = el.closest('.modal'), y = box?.scrollTop, at = list().indexOf(document.activeElement);
  put(clear(el), ...kids);
  if (box) box.scrollTop = y;
  if (at >= 0) list()[at]?.focus({ preventScroll: true });
  return el;
}

let toastTimer;
/** A short message. Returns its element, to take it away earlier. */
export function toast(text, ms = 2600) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status', onclick: () => el.remove() }, text);
  document.body.append(el);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), ms);
  return el;
}

/** Bottom sheet, with a title row if there is a `title`. Returns { el, close }. `onclose` runs however it is dismissed. */
export function modal(content, { onclose, title = null, extra = null, tone = null } = {}) {
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, 'data-tone': tone, tabindex: '-1' }, title && h('header', { class: 'modal-head' }, h('h2', null, title), extra, iconButton('close', 'Close', () => close())), content), back = h('div', { class: 'scrim' }, box), was = document.activeElement;
  let open = true;
  const close = () => { if (!open) return; open = false; back.classList.add('out'); setTimeout(() => back.remove(), 180); document.removeEventListener('keydown', key); was?.focus?.({ preventScroll: true }); onclose?.(); };
  const key = e => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', key);
  document.body.append(back); box.focus({ preventScroll: true });
  return { el: box, close };
}
export function ask(title, text, yes = 'Yes', no = 'Cancel') {
  return new Promise(done => {
    let answer = false;
    const m = modal(h('div', { class: 'ask' }, h('h2', null, title), text && h('p', null, text), h('div', { class: 'row' }, button(no, () => m.close(), { cls: 'grow' }), button(yes, () => { answer = true; m.close(); }, { cls: 'primary grow' }))), { onclose: () => done(answer) });
  });
}

export function confetti(colors = ['#4fc3f7', '#ffb74d', '#81c784', '#b39ddb', '#f48fb1']) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 36; i++) box.append(h('i', { style: { left: Math.random() * 100 + '%', background: colors[i % colors.length], '--dx': (Math.random() * 160 - 80) + 'px', '--r': (Math.random() * 900 - 450) + 'deg', 'animation-delay': Math.random() * 0.35 + 's', 'animation-duration': 1.6 + Math.random() * 1.2 + 's' } }));
  document.body.append(box); setTimeout(() => box.remove(), 3400);
}
/** Progress ring as SVG. */
export function ring(part, { size = 96, width = 9, color = 'var(--accent)', center = '', sub = '' } = {}) {
  const r = (size - width) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, part));
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${width}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${c * p} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"${p ? '' : ' opacity="0"'}/></svg>`;
  return h('div', { class: 'ring', style: { width: size + 'px', height: size + 'px' } }, t.content.firstChild, h('div', { class: 'ring-text' }, h('b', null, center), sub && h('small', null, sub)));
}
/** Canvas that keeps its backing store in step with its size and the theme. Calls `draw(ctx, w, h)`. */
export function crisp(canvas, draw) {
  let raf = 0;
  const paint = () => {
    raf = 0;
    const w = canvas.clientWidth, hh = canvas.clientHeight, d = Math.min(3, devicePixelRatio || 1);
    if (!w || !hh) return;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(hh * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(hh * d); }
    const g = canvas.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    draw(g, w, hh);
  };
  let over = false;
  const ask = () => { if (!over) raf ||= requestAnimationFrame(paint); }, watch = new ResizeObserver(ask);
  watch.observe(canvas); addEventListener('theme', ask);
  return { draw: ask, stop() { over = true; cancelAnimationFrame(raf); watch.disconnect(); removeEventListener('theme', ask); } };
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
