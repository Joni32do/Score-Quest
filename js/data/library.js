/* The built-in pieces, always there. More are loaded on demand, see songs.js. All tunes are public domain; the easy
   arrangements and the pieces credited to Score Quest were written for this app. Notation: see core/song.js. */

import { fromLibrary } from '../core/song.js';

const rep = (n, s) => Array(n).fill(s).join(' | ');

/* Bach's Prelude in C: five notes per bar, each bar the same figure twice. */
const PRELUDE = `c4 e4 g4 c5 e5 C; c4 d4 a4 d5 f5 Dm7/C; b3 d4 g4 d5 f5 G7/B; c4 e4 g4 c5 e5 C; c4 e4 a4 e5 a5 Am/C; c4 d4 f#4 a4 d5 D7/C;
b3 d4 g4 d5 g5 G/B; b3 c4 e4 g4 c5 Cmaj7/B; a3 c4 e4 g4 c5 Am7; d3 a3 d4 f#4 c5 D7; g3 b3 d4 g4 b4 G; g3 bb3 e4 g4 c#5 C#dim7/G;
f3 a3 d4 a4 d5 Dm/F; f3 ab3 d4 f4 b4 Bdim7/F; e3 g3 c4 g4 c5 C/E; e3 f3 a3 c4 f4 Fmaj7/E; d3 f3 a3 c4 f4 Dm7; g2 d3 g3 b3 f4 G7;
c3 e3 g3 c4 e4 C; c3 g3 bb3 c4 e4 C7; f2 f3 a3 c4 e4 Fmaj7; f#2 c3 a3 c4 eb4 F#dim7; ab2 f3 b3 c4 d4 Bdim7/Ab; g2 f3 g3 b3 d4 G7;
g2 e3 g3 c4 e4 C/G; g2 d3 g3 c4 f4 Gsus4; g2 d3 g3 b3 f4 G7; g2 eb3 a3 c4 f#4 F#dim7/G; g2 e3 g3 c4 g4 C/G; g2 d3 g3 c4 f4 Gsus4;
g2 d3 g3 b3 f4 G7; c2 c3 g3 bb3 e4 C7`.split(';').map(r => r.trim().split(/\s+/));
const preludeHalf = ([a, b, x, y, z]) => [`r:0.5 ${x}:0.25 ${y} ${z} ${x} ${y} ${z}`, `${a}:0.25 ${b}:1.75`];

export const LIBRARY = [
  {
    id: 'march', title: 'Five-Finger March', composer: 'Score Quest', level: 1, group: 'kids', time: [4, 4], key: { sf: 0 }, bpm: 96, style: 'march',
    about: 'Both hands stay in one place. Thumb on C in the right hand, little finger on C in the left.',
    rh: 'c4:1 d4 e4 f4 | g4:2 g4 | f4:1 e4 d4 f4 | e4:2 c4 | c4:1 d4 e4 f4 | g4:2 e4 | d4:1 f4 e4 d4 | c4:4',
    lh: 'c3:4 | e3 | g3 | c3 | c3 | e3 | g3 | c3',
    chords: 'C | C | G7 | C | C | C | G7 | C',
  },
  {
    id: 'jacques', title: 'Frère Jacques', composer: 'French round', level: 1, group: 'kids', time: [4, 4], key: { sf: 0 }, bpm: 104, style: 'folk', sing: true,
    about: 'A round. With the band on, a flute follows you two bars behind.',
    rh: 'c4:1 d4 e4 c4 | c4 d4 e4 c4 | e4 f4 g4:2 | e4:1 f4 g4:2 | g4:0.5 a4 g4 f4 e4:1 c4 | g4:0.5 a4 g4 f4 e4:1 c4 | c4 g3 c4:2 | c4:1 g3 c4:2',
    lh: rep(7, 'c3:2 g2') + ' | c3:4',
    chords: rep(8, 'C'), canon: { delay: 8, shift: 12, program: 73 },
    lyrics: 'Frè-re Jac-ques, Frè-re Jac-ques, dor-mez vous? dor-mez vous? Son-nez les ma-ti-nes, son-nez les ma-ti-nes, din, din, don, din, din, don.',
  },
  {
    id: 'ode', title: 'Ode to Joy', composer: 'Ludwig van Beethoven', level: 2, group: 'classical', time: [4, 4], key: { sf: 0 }, bpm: 108, style: 'march', sing: true, lang: 'de',
    about: 'From the finale of the Ninth Symphony, 1824. Almost every step goes to the next key.',
    rh: 'e4:1 e4 f4 g4 | g4 f4 e4 d4 | c4 c4 d4 e4 | e4:1.5 d4:0.5 d4:2 | e4:1 e4 f4 g4 | g4 f4 e4 d4 | c4 c4 d4 e4 | d4:1.5 c4:0.5 c4:2 | ' +
        'd4:1 d4 e4 c4 | d4 e4:0.5 f4 e4:1 c4 | d4 e4:0.5 f4 e4:1 d4 | c4 d4 g3:2 | e4:1 e4 f4 g4 | g4 f4 e4 d4 | c4 c4 d4 e4 | d4:1.5 c4:0.5 c4:2',
    lh: '[c3,g3]:4 | [b2,g3] | [c3,g3] | [c3,g3]:2 [b2,g3] | [c3,g3]:4 | [b2,g3] | [c3,g3] | [b2,g3]:2 [c3,g3] | [b2,g3] [c3,g3] | [b2,g3] [c3,g3] | ' +
        '[b2,g3] [g#2,e3] | a2:1 [d3,f#3] g2:2 | [c3,g3]:4 | [b2,g3] | [c3,g3] | [b2,g3]:2 [c3,g3]',
    chords: 'C | G7 | C | C G7 | C | G7 | C | G7 C | G7 C | G7 C | G7 E7 | Am:1 D7:1 G7:2 | C | G7 | C | G7 C',
    lyrics: 'Freu-de schö-ner Göt-ter-fun-ken Toch-ter aus E-ly-si-um, wir be-tre-ten feu-er-trun-ken, Himm-li-sche, dein Hei-lig-tum! ' +
            'Dei-ne Zau-ber bin-den _ wie-der, was die _ Mo-de streng ge-teilt; al-le Men-schen wer-den Brü-der, wo dein sanf-ter Flü-gel weilt.',
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle', composer: 'French tune, varied by Mozart', level: 2, group: 'kids', time: [4, 4], key: { sf: 0 }, bpm: 100, style: 'folk', sing: true,
    about: 'Mozart wrote twelve variations on it (K. 265). The left hand rocks between bass and chord.',
    rh: 'c4:1 c4 g4 g4 | a4 a4 g4:2 | f4:1 f4 e4 e4 | d4 d4 c4:2 | g4:1 g4 f4 f4 | e4 e4 d4:2 | g4:1 g4 f4 f4 | e4 e4 d4:2 | c4:1 c4 g4 g4 | a4 a4 g4:2 | f4:1 f4 e4 e4 | d4 d4 c4:2',
    lh: 'c3:1 g3 e3 g3 | c3 a3 c3 g3 | c3 a3 c3 g3 | b2 g3 c3 e3 | c3 g3 c3 a3 | c3 g3 b2 g3 | c3 g3 c3 a3 | c3 g3 b2 g3 | c3 g3 e3 g3 | c3 a3 c3 g3 | c3 a3 c3 g3 | b2 g3 c3:2',
    chords: 'C | F C | F C | G7 C | C F | C G7 | C F | C G7 | C | F C | F C | G7 C',
    lyrics: 'Twin-kle, twin-kle, lit-tle star, how I won-der what you are. Up a-bove the world so high, like a dia-mond in the sky. Twin-kle, twin-kle, lit-tle star, how I won-der what you are.',
  },
  {
    id: 'jingle', title: 'Jingle Bells', composer: 'James Lord Pierpont', level: 2, group: 'christmas', time: [4, 4], key: { sf: 0 }, bpm: 152, style: 'march', sing: true,
    about: 'Written in 1857. The refrain fits under five fingers.',
    rh: 'e4:1 e4 e4:2 | e4:1 e4 e4:2 | e4:1 g4 c4:1.5 d4:0.5 | e4:4 | f4:1 f4 f4:1.5 f4:0.5 | f4:1 e4 e4 e4:0.5 e4 | e4:1 d4 d4 e4 | d4:2 g4 | ' +
        'e4:1 e4 e4:2 | e4:1 e4 e4:2 | e4:1 g4 c4:1.5 d4:0.5 | e4:4 | f4:1 f4 f4:1.5 f4:0.5 | f4:1 e4 e4 e4:0.5 e4 | g4:1 g4 f4 d4 | c4:4',
    lh: 'c3:2 g3 | c3 g3 | c3 g3 | c3 g3 | f3 c3 | c3 g3 | d3 a2 | g2 b2 | c3 g3 | c3 g3 | c3 g3 | c3 g3 | f3 c3 | c3 g3 | g2 b2 | c3:4',
    chords: 'C | C | C | C | F | C | D7 | G7 | C | C | C | C | F | C | G7 | C',
    lyrics: 'Jin-gle bells, jin-gle bells, jin-gle all the way! Oh, what fun it is to ride in a one-horse o-pen sleigh, hey! ' +
            'Jin-gle bells, jin-gle bells, jin-gle all the way! Oh, what fun it is to ride in a one-horse o-pen sleigh.',
  },
  {
    id: 'saints', title: 'When the Saints Go Marching In', composer: 'Traditional', level: 2, group: 'folk', time: [4, 4], key: { sf: 0 }, bpm: 168, style: 'swing', sing: true,
    about: 'A New Orleans standard. It starts on beat two, so count in.',
    rh: 'c4:1 e4 f4 | g4:4 | r:1 c4 e4 f4 | g4:4 | r:1 c4 e4 f4 | g4:2 e4 | c4 e4 | d4:4 | r:1 e4 e4 d4 | c4:3 c4:1 | e4:2 g4:1 g4 | g4 f4:3 | r:2 e4:1 f4 | g4:2 e4 | c4 d4 | c4:4',
    lh: 'r:3 | c3:2 g2 | c3 g2 | c3 g2 | c3 g2 | c3 g2 | c3 g2 | g2 d3 | g2 d3 | c3 g2 | c3 bb2 | f2 c3 | f2 c3 | c3 g2 | c3 g2 | c3:4',
    chords: 'C | C | C | C | C | C | G7 | G7 | C | C7 | F | F | C | C G7 | C',
    lyrics: 'Oh, when the saints go march-ing in, oh, when the saints go march-ing in, oh Lord, I want to be in that num-ber, when the saints go march-ing in.',
  },
  {
    id: 'birthday', title: 'Happy Birthday', composer: 'Patty and Mildred Hill', level: 3, group: 'kids', time: [3, 4], key: { sf: -1 }, bpm: 108, style: 'waltz', sing: true,
    about: 'The one everybody will ask you to play. Watch for B flat.',
    rh: 'c4:0.75 c4:0.25 | d4:1 c4 f4 | e4:2 c4:0.75 c4:0.25 | d4:1 c4 g4 | f4:2 c4:0.75 c4:0.25 | c5:1 a4 f4 | e4 d4 bb4:0.75 bb4:0.25 | a4:1 f4 g4 | f4:2 r:1',
    lh: 'r:1 | f2 [c3,a3] [c3,a3] | c3 [e3,bb3] [e3,bb3] | c3 [e3,bb3] [e3,bb3] | f2 [c3,a3] [c3,a3] | f2 [c3,a3] [c3,a3] | bb2 [d3,f3] [d3,f3] | c3 [f3,a3] [e3,bb3] | f2 [c3,a3] r',
    chords: 'F | C7 | C7 | F | F | Bb | F:2 C7:1 | F',
    lyrics: 'Hap-py birth-day to you, hap-py birth-day to you, hap-py birth-day, dear mae-stro, hap-py birth-day to you!',
  },
  {
    id: 'amazing', title: 'Amazing Grace', composer: 'Tune "New Britain", words by John Newton', level: 3, group: 'folk', time: [3, 4], key: { sf: 1 }, bpm: 84, style: 'waltz', sing: true,
    about: 'Only five different notes: a pentatonic melody. Let the long notes ring.',
    rh: 'd4:1 | g4:2 b4:0.5 g4 | b4:2 a4:1 | g4:2 e4:1 | d4:2 d4:1 | g4:2 b4:0.5 g4 | b4:2 a4:1 | d5~:3 | d5:2 b4:1 | d5:1.5 b4:0.5 d5 b4 | g4:2 d4:1 | e4:1.5 g4:0.5 g4 e4 | d4:2 d4:1 | ' +
        'g4:2 b4:0.5 g4 | b4:2 a4:1 | g4~:3 | g4:2',
    lh: 'r:1 | g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,b3] | c3 [e3,g3] [e3,g3] | g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,b3] | d3 [f#3,a3] [f#3,a3] | d3 [f#3,a3] [f#3,a3] | ' +
        'g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,b3] | c3 [e3,g3] [e3,g3] | g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,b3] | g2 [d3,b3] [d3,f#3] | g2 [d3,b3] [d3,b3] | g2:2',
    chords: 'G | G | C | G | G | G | D7 | D7 | G | G | C | G | G | G:2 D7:1 | G | G:2',
    lyrics: 'A-ma-zing _ grace, how sweet the sound that saved a _ wretch like me. I once _ was _ lost, but now _ am _ found, was blind, but _ now I see.',
  },
  {
    id: 'silent', title: 'Silent Night', composer: 'Franz Xaver Gruber', level: 3, group: 'christmas', time: [6, 8], key: { sf: 0 }, bpm: 66, style: 'lullaby', sing: true, lang: 'de',
    about: 'First sung on Christmas Eve 1818 in Oberndorf near Salzburg. The left hand rocks in threes.',
    rh: 'g4:0.75 a4:0.25 g4:0.5 e4:1.5 | g4:0.75 a4:0.25 g4:0.5 e4:1.5 | d5:1 d5:0.5 b4:1.5 | c5:1 c5:0.5 g4:1.5 | a4:1 a4:0.5 c5:0.75 b4:0.25 a4:0.5 | g4:0.75 a4:0.25 g4 g4 e4:1.5 | ' +
        'a4:1 a4:0.5 c5:0.75 b4:0.25 a4:0.5 | g4:0.75 a4:0.25 g4:0.5 e4:1.5 | d5:1 d5:0.5 f5:0.75 d5:0.25 b4:0.5 | c5:1.5 e5 | c5:0.75 g4:0.25 e4:0.5 g4:0.75 f4:0.25 d4:0.5 | c4:3',
    lh: 'c3:0.5 e3 g3 c3 e3 g3 | c3 e3 g3 c3 e3 g3 | b2 f3 g3 b2 f3 g3 | c3 e3 g3 c3 e3 g3 | c3 f3 a3 c3 f3 a3 | c3 e3 g3 c3 e3 g3 | c3 f3 a3 c3 f3 a3 | c3 e3 g3 c3 e3 g3 | ' +
        'b2 f3 g3 b2 f3 g3 | c3 e3 g3 c3 e3 g3 | g2 c3 e3 g2 b2 f3 | c3:3',
    chords: 'C | C | G7 | C | F | C | F | C | G7 | C | C G7 | C',
    lyrics: 'Stil- _ le Nacht, hei-li-ge Nacht! Al-les schläft, ein-sam wacht nur das trau- _ te, hoch-hei-li-ge Paar. Hol-der Kna-be im lo-cki-gen Haar, schlaf in himm-li-scher Ruh, _ schlaf _ in himm-li-scher Ruh.',
  },
  {
    id: 'tannenbaum', title: 'O Tannenbaum', composer: 'German folk song', level: 3, group: 'christmas', time: [3, 4], key: { sf: -1 }, bpm: 104, style: 'waltz', sing: true, lang: 'de',
    about: 'The outer lines match, the middle one climbs higher: A A B A.',
    rh: 'c4:1 | f4:0.75 f4:0.25 f4:1 g4 | a4:0.75 a4:0.25 a4:1.5 a4:0.5 | g4 a4 bb4:1 e4 | g4 f4 c4 | f4:0.75 f4:0.25 f4:1 g4 | a4:0.75 a4:0.25 a4:1.5 a4:0.5 | g4 a4 bb4:1 e4 | g4 f4 r:0.5 c5 | ' +
        'c5 a4 d5:1.5 c5:0.5 | c5 bb4 bb4:1.5 bb4:0.5 | bb4 g4 c5:1.5 bb4:0.5 | bb4 a4 a4:1 c4 | f4:0.75 f4:0.25 f4:1 g4 | a4:0.75 a4:0.25 a4:1.5 a4:0.5 | g4 a4 bb4:1 e4 | g4 f4',
    lh: 'r:1 | f2 [c3,a3] [c3,a3] | f2 [c3,a3] [c3,a3] | c3 [e3,bb3] [e3,bb3] | c3 [f3,a3] r | f2 [c3,a3] [c3,a3] | f2 [c3,a3] [c3,a3] | c3 [e3,bb3] [e3,bb3] | c3 [f3,a3] r | ' +
        'f2 [c3,a3] [c3,a3] | c3 [e3,bb3] [e3,bb3] | c3 [e3,bb3] [e3,bb3] | f2 [c3,a3] r | f2 [c3,a3] [c3,a3] | f2 [c3,a3] [c3,a3] | c3 [e3,bb3] [e3,bb3] | c3 f2',
    chords: 'F | F | C7 | C7:1 F:2 | F | F | C7 | C7:1 F:2 | F | C7 | C7 | F | F | F | C7 | C7:1 F:1',
    lyrics: 'O Tan-nen-baum, o Tan-nen-baum, wie treu sind dei-ne Blät-ter! O Tan-nen-baum, o Tan-nen-baum, wie treu sind dei-ne Blät-ter! Du grünst nicht nur zur Som-mer-zeit, nein, auch im Win-ter, wenn es schneit. ' +
            'O Tan-nen-baum, o Tan-nen-baum, wie treu sind dei-ne Blät-ter!',
  },
  {
    id: 'wish', title: 'We Wish You a Merry Christmas', composer: 'English carol', level: 3, group: 'christmas', time: [3, 4], key: { sf: -1 }, bpm: 144, style: 'waltz', sing: true,
    about: 'The same idea three times, one step higher each time.',
    rh: 'c4:1 | f4 f4:0.5 g4 f4 e4 | d4:1 d4 d4 | g4 g4:0.5 a4 g4 f4 | e4:1 c4 c4 | a4 a4:0.5 bb4 a4 g4 | f4:1 d4 c4:0.5 c4 | d4:1 g4 e4 | f4:2 c4:1 | ' +
        'f4 f4 f4 | e4:2 e4:1 | f4 e4 d4 | c4:2 g4:1 | a4 g4 f4 | c5 c4 c4:0.5 c4 | d4:1 g4 e4 | f4:2',
    lh: 'r:1 | f2 [c3,a3] [c3,a3] | bb2 [d3,f3] [d3,f3] | g2 [b2,f3] [b2,f3] | c3 [e3,g3] [e3,g3] | a2 [c#3,g3] [c#3,g3] | d3 [f3,a3] [f3,a3] | g2 [d3,bb3] [c3,e3] | f2 [c3,a3] r | ' +
        'f2 [c3,a3] [c3,a3] | c3 [e3,g3] [e3,g3] | g2 [b2,f3] [b2,f3] | c3 [e3,g3] [e3,g3] | f2 [c3,a3] [c3,a3] | c3 [e3,g3] [e3,bb3] | g2 [d3,bb3] [c3,e3] | f2:2',
    chords: 'F | Bb | G7 | C | A7 | Dm | Gm:2 C7:1 | F | F | C | G7 | C | F | C7 | Gm:2 C7:1 | F:2',
    lyrics: 'We wish you a mer-ry Christ-mas, we wish you a mer-ry Christ-mas, we wish you a mer-ry Christ-mas and a hap-py New Year! Good ti-dings we bring to you and your kin, good ti-dings for Christ-mas and a hap-py New Year!',
  },
  {
    id: 'lullaby', title: 'Lullaby (Guten Abend, gut\' Nacht)', composer: 'Johannes Brahms', level: 3, group: 'classical', time: [3, 4], key: { sf: 0 }, bpm: 80, style: 'lullaby', sing: true, lang: 'de',
    about: 'Op. 49 No. 4, written in 1868 for a friend\'s newborn son. Here in C.',
    rh: 'e4:0.5 e4 | g4:2 e4:0.5 e4 | g4:2 e4:0.5 g4 | c5:1 b4:1.5 a4:0.5 | a4:1 g4 d4:0.5 e4 | f4:1 d4 d4:0.5 e4 | f4:2 d4:0.5 f4 | b4 a4 g4:1 b4 | c5:2 c4:0.5 c4 | ' +
        'c5:2 a4:0.5 f4 | g4:2 e4:0.5 c4 | f4:1 g4 a4 | g4:2 c4:0.5 c4 | c5:2 a4:0.5 f4 | g4:2 e4:0.5 c4 | f4:1 e4 d4 | c4:2',
    lh: 'r:1 | c3 [e3,g3] [e3,g3] | c3 [e3,g3] [e3,g3] | c3 [b2,g3] [b2,g3] | d3 [b2,g3] [b2,g3] | g2 [b2,f3] [b2,f3] | g2 [b2,f3] [b2,f3] | g2 [b2,f3] [b2,f3] | c3 [e3,g3] [e3,g3] | ' +
        'f2 [c3,a3] [c3,a3] | c3 [e3,g3] [e3,g3] | g2 [b2,f3] [b2,f3] | c3 [e3,g3] [e3,g3] | f2 [c3,a3] [c3,a3] | c3 [e3,g3] [e3,g3] | g2 [b2,f3] [b2,f3] | c3:2',
    chords: 'C | C | C:1 G:2 | Dm:1 G7:2 | G7 | G7 | G7 | C | F | C | G7 | C | F | C | G7 | C:2',
    lyrics: 'Gu-ten A-bend, gut\' Nacht, mit _ Ro-sen be-dacht, _ mit _ Näg-lein be- _ steckt, schlupf _ un- _ ter die Deck\': Mor-gen früh, wenn Gott will, wirst du wie-der ge-weckt, Mor-gen früh, wenn Gott will, wirst du wie-der ge-weckt.',
  },
  {
    id: 'lantern', title: 'Paper Lantern', composer: 'Score Quest', level: 4, group: 'folk', time: [4, 4], key: { sf: 0 }, bpm: 92, style: 'pop',
    about: 'A pop ballad built on four chords you know from hundreds of songs. Best with the band.',
    rh: 'e4:1 g4:0.5 g4 a4:1 g4 | d4:2 r:1 d4:0.5 e4 | c4:1 e4:0.5 e4 g4:1 e4 | a4:3 r:1 | g4 e4:0.5 e4 g4:1 c5 | b4:2 r:1 g4:0.5 a4 | a4:1 g4:0.5 f4 e4:1 d4 | c4:3 r:1 | ' +
        'c5:1.5 a4:0.5 c5:1 a4 | b4:1.5 g4:0.5 b4:1 d5 | c5 b4:0.5 a4 g4:1 e4 | a4:2 r:1 g4 | a4:1.5 f4:0.5 a4:1 c5 | b4 a4:0.5 g4 d4:1 g4 | e4:0.5 d4 c4:1 d4 g4 | c4:4',
    lh: 'c3:1 g3 e3 g3 | b2 g3 d3 g3 | a2 e3 c3 e3 | a2 f3 c3 f3 | c3 g3 e3 g3 | b2 g3 d3 g3 | f2 c3 g2 d3 | c3 g3 e3 g3 | ' +
        'a2 f3 c3 f3 | b2 g3 d3 g3 | c3 g3 b2 e3 | a2 e3 c3 e3 | a2 f3 c3 f3 | b2 g3 d3 g3 | c3 g3 b2 g3 | c3:4',
    chords: 'C | G | Am | F | C | G | F G | C | F | G | C Em | Am | F | G | C G | C',
  },
  {
    id: 'morning', title: 'Morning Mood', composer: 'Edvard Grieg', level: 4, group: 'classical', time: [6, 8], key: { sf: 0 }, bpm: 84, style: 'lullaby',
    about: 'The sunrise from Peer Gynt, 1875, here in C. A pentatonic melody, like a shepherd\'s pipe.',
    rh: 'g5:0.5 e5 d5 c5 d5 e5 | g5 e5 d5 c5 d5:0.25 e5 d5 e5 | g5:0.5 e5 g5 a5 e5 a5 | g5 e5 d5 c5:1.5 | g4:0.5 e4 d4 c4 d4 e4 | g4 e4 d4 c4 d4:0.25 e4 d4 e4 | g4:0.5 e4 g4 a4 e4 a4 | g4 e4 d4 c4:1.5',
    lh: '[c3,g3]:3 | [c3,g3] | [a2,e3] | [g2,d3]:1.5 [c3,g3] | [c3,g3]:3 | [c3,g3] | [a2,e3] | [g2,d3]:1.5 [c3,g3]',
    chords: 'C | C | Am | G C | C | C | Am | G C',
  },
  {
    id: 'auld', title: 'Auld Lang Syne', composer: 'Scottish, words by Robert Burns', level: 4, group: 'folk', time: [4, 4], key: { sf: -1 }, bpm: 96, style: 'folk', sing: true,
    about: 'For New Year\'s Eve. Long-short, long-short: keep the dotted rhythm crisp.',
    rh: 'c4:1 | f4:1.5 f4:0.5 f4:1 a4 | g4:1.5 f4:0.5 g4:1 a4 | f4:1.5 f4:0.5 a4:1 c5 | d5:3 d5:1 | c5:1.5 a4:0.5 a4:1 f4 | g4:1.5 f4:0.5 g4:1 a4 | f4:1.5 d4:0.5 d4:1 c4 | f4:3 d5:1 | ' +
        'c5:1.5 a4:0.5 a4:1 f4 | g4:1.5 f4:0.5 g4:1 d5 | c5:1.5 a4:0.5 a4:1 c5 | d5:3 d5:1 | c5:1.5 a4:0.5 a4:1 f4 | g4:1.5 f4:0.5 g4:1 a4 | f4:1.5 d4:0.5 d4:1 c4 | f4:3',
    lh: 'r:1 | f2:2 [c3,a3] | c3 [e3,bb3] | f2 [c3,a3] | bb2 [d3,f3] | f2 [c3,a3] | c3 [e3,bb3] | bb2 c3 | f2 [c3,a3] | f2 [c3,a3] | c3 [e3,bb3] | f2 [c3,a3] | bb2 [d3,f3] | f2 [c3,a3] | c3 [e3,bb3] | bb2 c3 | f2:3',
    chords: 'F | C7 | F | Bb | F | C7 | Bb C7 | F | F | C7 | F | Bb | F | C7 | Bb C7 | F:3',
    lyrics: 'Should auld ac-quain-tance be for-got and nev-er brought to mind? Should auld ac-quain-tance be for-got and days of auld lang syne? ' +
            'For auld _ lang _ syne, my dear, for auld _ lang _ syne, we\'ll take a cup o\' kind-ness yet for auld _ lang _ syne.',
  },
  {
    id: 'greensleeves', title: 'Greensleeves', composer: 'English, 16th century', level: 4, group: 'folk', time: [6, 8], key: { sf: 0, minor: true }, bpm: 88, style: 'lullaby', sing: true,
    about: 'Registered in London in 1580. A minor, with G sharp leading back home.',
    rh: 'a4:0.5 | c5:1 d5:0.5 e5:0.75 f5:0.25 e5:0.5 | d5:1 b4:0.5 g4:0.75 a4:0.25 b4:0.5 | c5:1 a4:0.5 a4:0.75 g#4:0.25 a4:0.5 | b4:1 g#4:0.5 e4:1 a4:0.5 | c5:1 d5:0.5 e5:0.75 f5:0.25 e5:0.5 | ' +
        'd5:1 b4:0.5 g4:0.75 a4:0.25 b4:0.5 | c5:0.75 b4:0.25 a4:0.5 g#4:0.75 f#4:0.25 g#4:0.5 | a4:1 a4:0.5 a4:1.5 | g5 g5:0.75 f#5:0.25 e5:0.5 | d5:1 b4:0.5 g4:0.75 a4:0.25 b4:0.5 | ' +
        'c5:1 a4:0.5 a4:0.75 g#4:0.25 a4:0.5 | b4:1 g#4:0.5 e4:1.5 | g5 g5:0.75 f#5:0.25 e5:0.5 | d5:1 b4:0.5 g4:0.75 a4:0.25 b4:0.5 | c5:0.75 b4:0.25 a4:0.5 g#4:0.75 f#4:0.25 g#4:0.5 | a4:1.5 a4:1',
    lh: 'r:0.5 | a2 e3 a3 c4 a3 e3 | g2 d3 g3 b3 g3 d3 | a2 e3 a3 c4 a3 e3 | e2 b2 e3 g#3 e3 b2 | a2 e3 a3 c4 a3 e3 | g2 d3 g3 b3 g3 d3 | a2 e3 a3 e2 b2 g#3 | a2 e3 a3 c4:1.5 | ' +
        'c3:0.5 g3 c4 e4 c4 g3 | g2 d3 g3 b3 g3 d3 | a2 e3 a3 c4 a3 e3 | e2 b2 e3 g#3 e3 b2 | c3 g3 c4 e4 c4 g3 | g2 d3 g3 b3 g3 d3 | a2 e3 a3 e2 b2 g#3 | a2 e3 a3 c4:1',
    chords: 'Am | G | Am | E | Am | G | Am E | Am | C | G | Am | E | C | G | Am E | Am:2.5',
    lyrics: 'A-las, my love, _ you do me wrong _ to cast me off _ dis-cour-teous-ly, for I have lov- _ ed you so long, _ de-light- _ ing in _ your com-pa-ny. ' +
            'Green-sleeves _ was all my joy, _ _ Green-sleeves was _ my de- _ light, Green-sleeves was my heart of gold, _ and who but my la- _ dy Green-sleeves.',
  },
  {
    id: 'canon', title: 'Canon in D', composer: 'Johann Pachelbel', level: 4, group: 'classical', time: [4, 4], key: { sf: 2 }, bpm: 58, style: 'strings',
    about: 'Eight bass notes repeat from start to end. The melody above gets busier each time.',
    rh: 'r:4 | r:4 | f#5:1 e5 d5 c#5 | b4 a4 b4 c#5 | d5 c#5 b4 a4 | g4 f#4 g4 e4 | d4:0.5 f#4 a4 g4 f#4 d4 f#4 e4 | d4 b3 d4 a4 g4 b4 a4 g4 | f#4 d4 e4 c#5 d5 f#5 a5 a4 | b4 g4 a4 f#4 d4 d5 d5:0.75 c#5:0.25 | d5:4',
    lh: rep(5, 'd3:1 a2 b2 f#2 | g2 d2 g2 a2') + ' | d3:4',
    chords: rep(5, 'D A Bm F#m | G D G A') + ' | D',
  },
  {
    id: 'blues', title: 'Kitchen Table Blues', composer: 'Score Quest', level: 5, group: 'oldies', time: [4, 4], key: { sf: 0 }, bpm: 112, style: 'swing',
    about: 'Twelve bars, three chords. E flat slides into E: the blue note.',
    rh: 'eb4:0.5 e4 g4:1 a4:0.5 g4 e4:1 | c4:2 r | eb4:0.5 e4 g4:1 a4:0.5 g4 e4:1 | c5:2 bb4:1 g4 | ab4:0.5 a4 c5:1 d5:0.5 c5 a4:1 | f4:2 r | eb4:0.5 e4 g4:1 a4:0.5 g4 e4:1 | c4:2 r | ' +
        'd4:0.5 f4 g4:1 b4:0.5 a4 g4:1 | c5:0.5 a4 f4:1 eb4:0.5 d4 c4:1 | eb4:0.5 e4 g4:1 a4:0.5 g4 e4:1 | c4:2 g4:1 c5',
    lh: [...'CCCCFFCCGFC'].map(c => ({ C: '[c3,g3]:1 [c3,a3] [c3,g3] [c3,a3]', F: '[f2,c3]:1 [f2,d3] [f2,c3] [f2,d3]', G: '[g2,d3]:1 [g2,e3] [g2,d3] [g2,e3]' })[c]).join(' | ') + ' | [c3,g3]:2 [g2,d3]:1 c3',
    chords: 'C7 | C7 | C7 | C7 | F7 | F7 | C7 | C7 | G7 | F7 | C7 | C7',
  },
  {
    id: 'mountain', title: 'In the Hall of the Mountain King', composer: 'Edvard Grieg', level: 5, group: 'classical', time: [4, 4], key: { sf: 2, minor: true }, bpm: 116, style: 'march',
    about: 'Peer Gynt sneaks past the trolls. Start slowly: every run should be faster than the last.',
    rh: 'b3:0.5 c#4 d4 e4 f#4 d4 f#4:1 | e#4:0.5 c#4 e#4:1 e4:0.5 c4 e4:1 | b3:0.5 c#4 d4 e4 f#4 d4 f#4 b4 | a4 f#4 d4 f#4 a4:2 | ' +
        'f#4:0.5 g#4 a#4 b4 c#5 a#4 c#5:1 | d5:0.5 a#4 d5:1 c#5:0.5 a#4 c#5:1 | f#4:0.5 g#4 a#4 b4 c#5 a#4 c#5:1 | d5:0.5 a#4 d5:1 c#5:2 | ' +
        'b3:0.5 c#4 d4 e4 f#4 d4 f#4:1 | e#4:0.5 c#4 e#4:1 e4:0.5 c4 e4:1 | b3:0.5 c#4 d4 e4 f#4 d4 f#4 a4 | b4:4',
    lh: 'b2:1 f#2 b2 f#2 | c#3 g#2 c3 g2 | b2 f#2 b2 f#2 | d3 a2 d3 a2 | f#2 c#3 f#2 c#3 | f#2 d3 f#2 c#3 | f#2 c#3 f#2 c#3 | f#2 d3 f#2 c#3 | b2 f#2 b2 f#2 | c#3 g#2 c3 g2 | b2 f#2 b2 f#2 | b2:4',
    chords: 'Bm | C# C | Bm | D | F# | F# | F# | F# | Bm | C# C | Bm | Bm',
  },
  {
    id: 'minuet', title: 'Minuet in G', composer: 'Christian Petzold (from Bach\'s notebook)', level: 5, group: 'classical', time: [3, 4], key: { sf: 1 }, bpm: 116, style: 'waltz',
    about: 'Copied into the notebook for Anna Magdalena Bach in 1725. For 250 years people thought Bach wrote it.',
    rh: 'd5:1 g4:0.5 a4 b4 c5 | d5:1 g4 g4 | e5 c5:0.5 d5 e5 f#5 | g5:1 g4 g4 | c5 d5:0.5 c5 b4 a4 | b4:1 c5:0.5 b4 a4 g4 | f#4:1 g4:0.5 a4 b4 g4 | a4:3 | ' +
        'd5:1 g4:0.5 a4 b4 c5 | d5:1 g4 g4 | e5 c5:0.5 d5 e5 f#5 | g5:1 g4 g4 | c5 d5:0.5 c5 b4 a4 | b4:1 c5:0.5 b4 a4 g4 | a4:1 b4:0.5 a4 g4 f#4 | g4:3',
    lh: '[g3,b3,d4]:2 a3:1 | b3:3 | c4 | b3 | a3 | g3 | d4:1 b3 g3 | d4 d3:0.5 c4 b3 a3 | b3:2 a3:1 | g3 b3 g3 | c4:3 | b3:1 c4:0.5 b3 a3 g3 | a3:2 f#3:1 | g3:2 b3:1 | c4 d4 d3 | g3:2 g2:1',
    chords: 'G | G | C | G | Am | G | D:1 G:2 | D | G | G | C | G | D7 | G | Am:1 D7:2 | G',
  },
  {
    id: 'gymnopedie', title: 'Gymnopédie No. 1', composer: 'Erik Satie', level: 5, group: 'classical', time: [3, 4], key: { sf: 2 }, bpm: 66, style: 'none',
    about: 'Slow and painful, wrote Satie in 1888. Two chords sway under a floating melody. This is the opening.',
    rh: 'r:3 | r | r | r | r:1 f#5 a5 | g5 f#5 c#5 | b4 c#5 d5 | a4:3 | f#4~ | f#4~ | f#4~ | f#4 | r:1 f#5 a5 | g5 f#5 c#5 | b4 c#5 d5 | a4:3',
    lh: rep(4, 'g2:1 [b3,d4,f#4]:2 | d2:1 [a3,c#4,f#4]:2') + ' | ' + rep(2, 'g2:1 [b3,d4]:2 | d2:1 [a3,c#4]:2') + ' | ' + rep(2, 'g2:1 [b3,d4,f#4]:2 | d2:1 [a3,c#4,f#4]:2'),
    chords: rep(8, 'Gmaj7 | Dmaj7'),
  },
  {
    id: 'elise', title: 'Für Elise', composer: 'Ludwig van Beethoven', level: 6, group: 'classical', time: [3, 8], key: { sf: 0, minor: true }, bpm: 66, style: 'none',
    about: 'Bagatelle WoO 59, dated 27 April 1810. The hands hand over in the middle of every bar.',
    rh: 'e5:0.25 d#5 | e5 d#5 e5 b4 d5 c5 | a4:0.5 r:0.25 c4 e4 a4 | b4:0.5 r:0.25 e4 g#4 b4 | c5:0.5 r:0.25 e4 e5 d#5 | e5 d#5 e5 b4 d5 c5 | a4:0.5 r:0.25 c4 e4 a4 | b4:0.5 r:0.25 e4 c5 b4 | a4:1',
    lh: 'r:0.5 | r:1.5 | a2:0.25 e3 a3 r:0.75 | e2:0.25 e3 g#3 r:0.75 | a2:0.25 e3 a3 r:0.75 | r:1.5 | a2:0.25 e3 a3 r:0.75 | e2:0.25 e3 g#3 r:0.75 | a2:0.25 e3 a3:0.5',
    chords: '- | Am | E | Am | - | Am | E | Am:1',
  },
  {
    id: 'entertainer', title: 'The Entertainer', composer: 'Scott Joplin', level: 7, group: 'classical', time: [4, 4], key: { sf: 0 }, bpm: 132, style: 'ragtime',
    about: 'A ragtime from 1902: the left hand marches, the right hand arrives early. "Not fast," Joplin wrote.',
    rh: 'd4:0.5 d#4 | e4 c5:1 e4:0.5 c5:1 e4:0.5 c5~ | c5:2.5 c5:0.5 d5 d#5 | e5 c5 d5 e5:1 b4:0.5 d5:1 | c5:3 d4:0.5 d#4 | e4 c5:1 e4:0.5 c5:1 e4:0.5 c5~ | c5:3 a4:0.5 g4 | f#4 a4 c5 e5:1 d5:0.5 c5 a4 | d5:3 d4:0.5 d#4 | ' +
        'e4 c5:1 e4:0.5 c5:1 e4:0.5 c5~ | c5:2.5 c5:0.5 d5 d#5 | e5 c5 d5 e5:1 b4:0.5 d5:1 | c5:3 c5:0.5 d5 | e5 c5 d5 e5:1 c5:0.5 d5 c5 | e5 c5 d5 e5:1 c5:0.5 d5 c5 | e5 c5 d5 e5:1 b4:0.5 d5:1 | c5:3',
    lh: 'r:1 | c3 [e3,g3] bb2 [e3,g3] | a2 [c3,f3] g2 [c3,e3] | g2 [c3,e3] g2 [b2,f3] | c3 [e3,g3] c3 r | c3 [e3,g3] bb2 [e3,g3] | a2 [c3,f3] g2 [c3,e3] | d3 [f#3,a3] a2 [f#3,a3] | g2 [b2,f3] b2 [d3,g3] | ' +
        'c3 [e3,g3] bb2 [e3,g3] | a2 [c3,f3] g2 [c3,e3] | g2 [c3,e3] g2 [b2,f3] | c3 [e3,g3] c3 r | c3 [e3,g3] bb2 [e3,g3] | a2 [c3,f3] ab2 [c3,f3] | g2 [c3,e3] g2 [b2,f3] | c3 g2 c3',
    chords: 'C C7 | F C | C G7 | C | C C7 | F C | D7 | G7 | C C7 | F C | C G7 | C | C C7 | F Fm | C G7 | C:3',
  },
  {
    id: 'prelude', title: 'Prelude in C', composer: 'Johann Sebastian Bach', level: 6, group: 'classical', time: [4, 4], key: { sf: 0 }, bpm: 66, style: 'none',
    about: 'BWV 846, from The Well-Tempered Clavier (1722). One chord per bar, broken the same way 32 times.',
    rh: PRELUDE.map(r => { const h = preludeHalf(r)[0]; return h + ' ' + h; }).join(' | ') +
        ' | r:0.5 f3:0.25 a3 c4 f4 c4 a3 c4 a3 f3 a3 f3 d3 f3 d3 | r:0.5 g4:0.25 b4 d5 f5 d5 b4 d5 b4 g4 b4 d4 f4 e4 d4 | [e4,g4,c5]:4',
    lh: PRELUDE.map(r => { const h = preludeHalf(r)[1]; return h + ' ' + h; }).join(' | ') + ' | c2:0.25 c3:3.75 | c2:0.25 b2:3.75 | [c2,c3]:4',
    chords: PRELUDE.map(r => r[5]).join(' | ') + ' | F/C | G7/C | C',
  },
];

const cache = new Map();
export function getPiece(id) {
  if (!cache.has(id)) {
    const d = LIBRARY.find(p => p.id === id);
    if (!d) return null;
    cache.set(id, fromLibrary(d));
  }
  return cache.get(id);
}
