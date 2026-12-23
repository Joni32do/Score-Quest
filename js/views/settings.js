/* Settings: goal, sound, input, backup. */

import { h, put, clear, button, segmented, toggle, modal, toast, ask } from '../ui/dom.js';
import { app, store, engine, input, awake } from '../app.js';
import { hasMidi } from '../audio/input.js';

export function openSettings() {
  const s = store.settings, box = h('div', { class: 'ask options' });
  const label = (t, b) => h('div', { class: 'label', style: { margin: 0 } }, t, b && h('b', null, b));
  const draw = () => put(clear(box), h('h2', null, 'Settings'),
    label('Daily goal'), segmented([[5, '5 min'], [10, '10'], [15, '15'], [20, '20'], [30, '30']], store.state.goal, v => { store.state.goal = v; store.save(); }, 'Daily goal'),
    label('Volume'), h('input', { type: 'range', min: 0, max: 100, value: String(Math.round(s.volume * 100)), 'aria-label': 'Volume', oninput: e => { store.set('volume', e.target.value / 100); engine.setVolume(s.volume); }, onchange: async () => { await engine.start(); await engine.load(['piano']); engine.play({ midi: 64, dur: 1, vel: 84 }); } }),
    label('I play on'), segmented([['mic', 'Real piano'], ['touch', 'Screen'], ...(hasMidi() ? [['midi', 'MIDI']] : [])], input.preferred, async v => { store.settings.asked = true; store.set('input', v); if (v === 'midi') try { const n = await input.connectMidi(); toast(n.length ? `Connected: ${n.join(', ')}` : 'No MIDI keyboard found yet.'); } catch (e) { toast(e.message, 5000); store.set('input', 'touch'); draw(); } }, 'Input'),
    h('div', null, toggle('I use headphones', s.headphones, v => store.set('headphones', v), 'With headphones the microphone hears only you. That makes every rating better.'),
      hasMidi() && toggle('Sound for the MIDI keyboard', s.midiSound !== false, v => store.set('midiSound', v), 'Turn it off if your keyboard has its own sound.')),
    label('Your progress'), h('p', { class: 'note' }, 'It is stored on this device only. Save a backup before you delete the app or change phones.'),
    h('div', { class: 'row' }, button('Save backup', save, { ico: 'share' }), button('Load backup', load, { ico: 'upload' })),
    button('Delete all progress', async () => { if (await ask('Delete all progress?', 'Points, streak and results on this device are gone for good. Your MIDI files stay.', 'Delete')) { store.reset(); m.close(); app.refresh(); } }, { cls: 'quiet danger' }),
    h('p', { class: 'note' }, 'Sounds: FluidR3 by Frank Wen, MIT licence. Music symbols: Noto Music, SIL Open Font Licence. Tunes: public domain. Nothing you play or sing leaves this device.'));
  async function save() {
    const name = `score-quest-${new Date().toISOString().slice(0, 10)}.json`, file = new File([store.exportText()], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch { /* closed by the user */ } return; }
    const a = h('a', { href: URL.createObjectURL(file), download: name }); put(document.body, a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function load() {
    const el = h('input', { type: 'file', style: { display: 'none' }, onchange: async () => { try { store.importText(await el.files[0].text()); m.close(); app.refresh(); toast('Backup loaded.'); } catch { toast('That is not a Score Quest backup.'); } el.remove(); } });
    put(document.body, el); el.click();
  }
  draw();
  const m = modal(box, { onclose: () => app.refresh() });
}
