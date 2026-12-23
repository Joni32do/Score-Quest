/* Light and dark. The choice is shared with the quest and kept apart from the progress; without one the device decides.
   A few lines in the head of both pages apply it before the first picture. */

import { h, icon } from './dom.js';

const KEY = 'scoreQuest.theme', device = matchMedia('(prefers-color-scheme: light)');
/** Colours for the drawings, which cannot read the stylesheet. */
const SKIN = {
  dark: {
    page: '#0d0f14', paper: '#f6f2e8',
    keys: { gap: '#0a0b0e', white: '#f4f1ea', held: '#cfd8dc', rail: '#3a3f49', middle: 'rgba(255,255,255,.5)', frame: '#e8eaed' },
    lane: { bg: '#12161d', row: 'rgba(255,255,255,.028)', line: 'rgba(255,255,255,.13)', now: 'rgba(255,255,255,.35)', note: '#3d5a73', on: '#4fc3f7', word: '#c7ccd4', sung: '#7b828c', here: '#fff', voice: '#e8eaed', edge: 'rgba(18,22,29,.82)', name: '#8b9099', c: '#e8eaed', cents: ['#81c784', '#c5e1a5', '#ffb74d', '#ef5350'] },
    roll: { bg: '#0f1218', past: 'rgba(255,255,255,.1)', head: '#fff', rh: '#8fd3ff', lh: '#ffcf8f', other: '#b8c0cc' },
  },
  light: {
    page: '#f6f4ef', paper: '#fffdf7',
    keys: { gap: '#aaa394', white: '#fffefa', held: '#d5dde1', rail: '#cdc7ba', middle: 'rgba(0,0,0,.4)', frame: '#3d424b' },
    lane: { bg: '#fffefa', row: 'rgba(70,55,20,.045)', line: 'rgba(70,55,20,.2)', now: 'rgba(28,31,37,.4)', note: '#a9c4d8', on: '#2a9bd6', word: '#3d424b', sung: '#8a8f98', here: '#0a0c10', voice: '#3d424b', edge: 'rgba(255,254,250,.86)', name: '#62666f', c: '#1c1f25', cents: ['#25702c', '#6c8a12', '#c06a00', '#c62f2a'] },
    roll: { bg: '#fffefa', past: 'rgba(70,55,20,.08)', head: '#1c1f25', rh: '#1b7fbd', lh: '#cf7a12', other: '#9aa1ab' },
  },
};

let choice = read();
function read() { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return choice || 'auto'; } }
const root = document.documentElement, now = () => (choice === 'auto' ? (device.matches ? 'light' : 'dark') : choice);
/** Redraws everything that listens to the 'theme' event of the window. */
function apply() {
  const t = now(), bar = document.querySelector('meta[name=theme-color]');
  if (bar) bar.content = SKIN[t].page;
  if (root.dataset.theme !== t) { root.dataset.theme = t; dispatchEvent(new Event('theme')); }
}
export const skin = () => SKIN[root.dataset.theme === 'light' ? 'light' : 'dark'];
/** 'light', 'dark', or 'auto' for whatever the device uses. */
export const themeChoice = () => choice;
export function setTheme(v) { choice = v; try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* lasts until the app is closed */ } apply(); }
/** Sun or moon, whichever the other mode is. The stylesheet picks the picture. */
export const themeButton = () => h('button', { type: 'button', class: 'icon-btn theme-btn', 'aria-label': 'Light or dark', title: 'Light or dark', onclick: () => setTheme(now() === 'light' ? 'dark' : 'light') }, icon('sun'), icon('moon'));

const again = () => { choice = read(); apply(); };
device.addEventListener?.('change', apply); addEventListener('storage', again); addEventListener('pageshow', again);
apply();
