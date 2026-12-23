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
  today: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  play: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M9 19.5v-6M15 19.5v-6"/><path d="M7.4 4.5h3.2v9H7.4zM13.4 4.5h3.2v9h-3.2z" fill="currentColor" stroke="none"/>',
  listen: '<path d="M7 10a5.2 5.2 0 1 1 10.3.9c-.4 2-2 2.900-2.700 4.400-.7 1.500-.4 3.200-1.900 4.300-1.600 1.100-3.700.4-4.300-1.300"/><path d="M9.800 10.300a2.300 2.300 0 0 1 4.500-.3c.1 1.300-1.300 1.700-1.900 2.700"/><path d="M4 6.500a9 9 0 0 0 0 7"/>',
  sing: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M8.500 21h7"/>',
  quest: '<path d="M4 20V8l3 2 2-4 3 3 3-3 2 4 3-2v12z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900"/><circle cx="12" cy="12" r="6.600"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M14.500 5l-7 7 7 7"/>', next: '<path d="M9.500 5l7 7-7 7"/>',
  start: '<path d="M7.500 4.800v14.400L19 12z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3.400"/>', again: '<path d="M4.500 12a7.500 7.500 0 1 0 2.600-5.700"/><path d="M4 3.800v4h4"/>',
  loop: '<path d="M4 11V9.500a3 3 0 0 1 3-3h12M16 3.500l3 3-3 3M20 13v1.500a3 3 0 0 1-3 3H5M8 20.500l-3-3 3-3"/>', upload: '<path d="M12 15.500V4M7.500 8L12 3.500 16.500 8M4.500 14.500V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.500"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', hum: '<path d="M3 12h2.500l2-6 3.500 13 3-10 2 5H21"/>', video: '<rect x="2.500" y="5.500" width="19" height="13" rx="3.500"/><path d="M10.300 9.200v5.600l4.700-2.800z" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 3c.6 3.200 4.800 4.900 4.800 9.900A4.900 4.900 0 0 1 12 18a4.900 4.900 0 0 1-4.800-5.100c0-1.900.9-3 1.700-3.900.3 1 .8 1.600 1.500 2C10 8 10.700 5 12 3z"/><path d="M8 21h8"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z" fill="currentColor" stroke="none"/>', skip: '<path d="M5 5l9 7-9 7zM18.500 5v14"/>',
  drum: '<ellipse cx="12" cy="9" rx="8" ry="3.200"/><path d="M4 9v6.500c0 1.800 3.600 3.200 8 3.200s8-1.400 8-3.200V9M3 3l6 4M21 3l-6 4"/>', phones: '<path d="M4 15v-2.500a8 8 0 0 1 16 0V15"/><rect x="3" y="14" width="4.500" height="6.500" rx="1.800"/><rect x="16.500" y="14" width="4.500" height="6.500" rx="1.800"/>',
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
  const draw = v => { clear(el); for (const [id, text] of options) el.append(h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === v), class: id === v ? 'on' : '', onclick: () => { if (id !== v) { draw(id); onchange(id); } } }, text)); };
  draw(value); el.set = draw;
  return el;
}
export function toggle(label, value, onchange, hint) {
  const input = h('input', { type: 'checkbox', checked: !!value, onchange: e => onchange(e.target.checked) });
  return h('label', { class: 'toggle' }, h('span', null, label, hint && h('small', null, hint)), input, h('i'));
}

let toastTimer;
export function toast(text, ms = 2600) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(el);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), ms);
}

/** Bottom sheet. Returns { el, close }. `onclose` runs however it is dismissed. */
export function modal(content, { onclose, cls = '', dismiss = true } = {}) {
  const box = h('div', { class: 'modal ' + cls, role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, content), back = h('div', { class: 'scrim' }, box), was = document.activeElement;
  let open = true;
  const close = () => { if (!open) return; open = false; back.classList.add('out'); setTimeout(() => back.remove(), 180); document.removeEventListener('keydown', key); was?.focus?.({ preventScroll: true }); onclose?.(); };
  const key = e => { if (e.key === 'Escape' && dismiss) close(); };
  back.addEventListener('click', e => { if (e.target === back && dismiss) close(); });
  document.addEventListener('keydown', key);
  document.body.append(back); box.focus({ preventScroll: true });
  return { el: box, close };
}
export function ask(title, text, yes = 'Yes', no = 'Cancel') {
  return new Promise(done => {
    let answer = false;
    const m = modal(h('div', { class: 'ask' }, h('h3', null, title), h('p', null, text), h('div', { class: 'row end' }, button(no, () => m.close(), { cls: 'quiet' }), button(yes, () => { answer = true; m.close(); }, { cls: 'primary' }))), { onclose: () => done(answer) });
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
/** Canvas that keeps its backing store in step with its size. Calls `draw(ctx, w, h)`. */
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
  const ask = () => { raf ||= requestAnimationFrame(paint); }, watch = new ResizeObserver(ask);
  watch.observe(canvas);
  return { draw: ask, now: paint, stop() { cancelAnimationFrame(raf); watch.disconnect(); } };
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
