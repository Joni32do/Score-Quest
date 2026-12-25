/* The first screen: one question, then straight into the first lesson. */

import { h, put, clear, icon, iconButton } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { app, store, engine, learn } from '../app.js';
import { AREAS } from '../core/guide.js';
import { experience } from '../core/coach.js';
import { hasMidi } from '../audio/input.js';
import { startSession } from '../session.js';

const choice = (ico, title, text, onclick) => h('button', { type: 'button', class: 'card go choice', onclick }, h('span', { class: 'badge-ico big' }, icon(ico, 34)), h('span', { class: 't' }, h('b', null, title), h('small', null, text)));

export function welcomeView(root) {
  const { state } = store, fresh = !experience(state) && !Object.keys(state.pieces).length;
  const page = (title, back, ...kids) => put(clear(root), h('header', { class: 'head' }, back && iconButton('back', 'Back', back), h('span', { class: 'grow' }), themeButton()), h('div', { class: 'welcome' }, h('h1', null, title), ...kids));
  const begin = me => { learn(me); app.go('today'); if (fresh) startSession(); };                       // somebody who has practised before knows the way
  const ask = () => page('What would you like to learn?', null, ['piano', 'guitar', 'sing'].map(id => { const a = AREAS.find(x => x.id === id); return choice(a.ico, a.title, a.text, () => { engine.start(); if (id === 'piano' && fresh && !store.settings.asked) keys(); else begin(id); }); }));
  const keys = () => {
    const on = kind => () => { engine.start(); store.settings.input = kind; store.settings.asked = true; begin('piano'); };
    page('What do you play on?', ask, choice('sing', 'Real piano', 'The app listens', on('mic')), choice('play', 'Screen', 'Tap the keys', on('touch')), hasMidi() && choice('upload', 'MIDI keyboard', 'By cable or Bluetooth', on('midi')));
  };
  ask();
}
