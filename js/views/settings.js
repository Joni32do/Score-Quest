/* Settings, and what all sections share with them: the title row and the choice of the instrument. */

import { h, put, button, iconButton, segmented, toggle, modal, toast, ask, refill } from '../ui/dom.js';
import { themeButton, themeChoice, setTheme } from '../ui/theme.js';
import { app, store, engine, input, learn } from '../app.js';
import { hasMidi } from '../audio/input.js';

/** The top of a section: its name, light or dark, settings. A page one level below has the way `back` instead of the settings. */
export const head = (title, back = null) => h('header', { class: 'head' }, back && iconButton('back', 'Back', back), h('h1', null, title), themeButton(), !back && iconButton('gear', 'Settings', openSettings));
export const label = (text, value) => h('div', { class: 'label' }, text, value && h('b', null, value));

/** What the user plays on. `changed` runs after every change. */
export function inputChoice(changed) {
  const seg = segmented([['mic', 'Real piano'], ['touch', 'Screen'], ...(hasMidi() ? [['midi', 'MIDI']] : [])], input.preferred, async v => {
    store.settings.asked = true; store.set('input', v); changed(v);
    if (v !== 'midi') return;
    try { const n = await input.connectMidi(); toast(n.length ? `Connected: ${n.join(', ')}` : 'Plug in your keyboard. It is found by itself.', 4500); } catch (e) { toast(e.message, 5000); store.set('input', 'touch'); seg.set('touch'); changed('touch'); }
  }, 'I play on');
  return seg;
}

export function openSettings() {
  const s = store.settings, box = h('div', { class: 'ask options' });
  let open = false;
  const draw = () => refill(box,
    label('I learn'), segmented([['piano', 'Piano'], ['guitar', 'Guitar'], ['sing', 'Singing']], s.me, v => { learn(v); draw(); }, 'I learn'),
    s.me === 'piano' && [label('I play on'), inputChoice(draw)],
    label('Volume'), h('input', { type: 'range', min: 0, max: 100, value: String(Math.round(s.volume * 100)), 'aria-label': 'Volume', oninput: e => { store.set('volume', e.target.value / 100); engine.setVolume(s.volume); }, onchange: async () => { await engine.start(); await engine.load(['piano']); engine.play({ midi: 64, dur: 1, vel: 84 }); } }),
    h('div', null, toggle('Headphones', s.headphones, v => store.set('headphones', v)),
      input.preferred === 'midi' && toggle('Sound for the MIDI keyboard', s.midiSound !== false, v => store.set('midiSound', v))),
    h('details', { class: 'more', open, ontoggle: e => { open = e.target.open; } }, h('summary', null, 'More'),
      label('Appearance'), segmented([['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], themeChoice(), setTheme, 'Appearance'),
      label('Daily goal'), segmented([[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30 min']], store.state.goal, v => { store.state.goal = v; store.save(); }, 'Daily goal in minutes'),
      h('div', { class: 'row' }, button('Save backup', save, { ico: 'share', cls: 'grow' }), button('Load backup', load, { ico: 'upload', cls: 'grow' })),
      button('Show the hints again', () => { store.state.tips = {}; store.save(); toast('The hints are back.'); }, { ico: 'tip' }),
      button('Delete all progress', async () => { if (await ask('Delete all progress?', 'Points, streak and results are gone for good, also in the Quest. Your MIDI files stay.', 'Delete')) { store.reset(); m.close(); } }, { cls: 'quiet danger' }),
      h('p', { class: 'note' }, 'Everything stays on this device. Sounds: FluidR3 by Frank Wen, MIT licence. Music symbols: Noto Music, SIL Open Font Licence. Tunes: public domain.')));
  async function save() {
    const name = `score-quest-${new Date().toISOString().slice(0, 10)}.json`, file = new File([store.exportText()], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* closed by the user */ } return; }
    const a = h('a', { href: URL.createObjectURL(file), download: name }); put(document.body, a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function load() {
    const el = h('input', { type: 'file', style: { display: 'none' }, oncancel: () => el.remove(), onchange: async () => { el.remove(); try { store.importText(await el.files[0].text()); m.close(); toast('Backup loaded.'); } catch { toast('That is not a Score Quest backup.'); } } });
    put(document.body, el); el.click();
  }
  draw();
  const m = modal(box, { title: 'Settings', onclose: () => app.refresh() });
}
