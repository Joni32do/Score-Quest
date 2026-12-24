#!/usr/bin/env node
/* Builds the songs that are loaded on demand: songs/<id>.json, and the list of them in js/data/songs.js.

   Only needed to add or correct songs; the results are committed. All sources are free:
   - The Public Domain Song Anthology by David Berger and Chuck Israels, CC0. One MusicXML file per song with
     melody, words and chords: https://doi.org/10.18130/V3/C4RD06
   - Songs written down for this app, most of them German, in songs_own.mjs.
   - The Mutopia Project, MIDI files of piano pieces, only those marked "Public Domain", and of guitar pieces, which may
     also be "Creative Commons Attribution": those name their typesetter in the app. https://www.mutopiaproject.org
   - Guitar scores by Conway, CC0, as MIDI files made with LilyPond: https://github.com/yawnoc/guitar

       node tools/build_songs.mjs <folder with the MusicXML files> <folder with the MIDI files>

   The site can be opened everywhere, so a song must be free in Europe too: every writer of the tune and of the
   words has been dead for 70 years. The anthology checks only the American rule. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromLibrary, parseNotes, skyline, beatToSec } from '../js/core/song.js';
import { readMidi, assignHands } from '../js/core/midi.js';
import { analyse, difficulty } from '../js/core/analysis.js';
import { contour } from '../js/core/identify.js';
import { spell } from '../js/core/theory.js';
import { part, different, isHard, levelOf } from '../js/core/guitar.js';
import { onStrings, tabLevel } from '../js/core/pluck.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { THEMES } from '../js/data/themes.js';
import { GERMAN, ENGLISH } from './songs_own.mjs';

/* --- what is built ----------------------------------------------------------------------------
   Songs: group, file, title, composer or origin, beats (quarters) per minute, band, extras. The notes behind them
   are the years in which the composer and the writers of the words died.
   Extras: words and tune = corrections of misprints; text = all the words anew, where there were too many; route = the order of the bars if it is not the printed one;
   stop = only so many bars; last = how many notes the last bar keeps, where an upbeat to the next verse follows in print;
   key = the key signature where the source has a wrong one. */

const SONGS = [
  ['christmas', 'DECK THE HALLS', 'Deck the Halls', 'Welsh carol', 138, 'march', { words: [['ap-par-rel', 'ap-par-el']] }],
  ['christmas', 'JOY TO THE WORLD', 'Joy to the World', 'Lowell Mason', 92, 'march', { words: [["ev'- _ 'ry", "ev- _ 'ry"]] }],      // 1872; Isaac Watts 1748
  ['christmas', 'FIRST NOEL, The', 'The First Noel', 'English carol', 104, 'waltz', { words: [['No- _ el the', 'No- _ el, the']] }],
  ['christmas', 'HARK! THE HERALD ANGELS SING', 'Hark! The Herald Angels Sing', 'Felix Mendelssohn', 112, 'march', { words: [["th'an gel-ic", "th'an-gel-ic"]] }],      // 1847; Charles Wesley 1788
  ['christmas', 'ADESTE FIDELES', 'O Come, All Ye Faithful', 'John Francis Wade', 108, 'strings', { words: [['O Come', 'O come']] }],      // 1786; Frederick Oakeley 1880
  ['christmas', 'GOD REST YE MERRY GENTLEMEN', 'God Rest Ye Merry, Gentlemen', 'English carol', 120, 'folk'],
  ['christmas', 'GOOD KING WENCESLAS', 'Good King Wenceslas', 'Medieval tune', 126, 'march'],      // John Mason Neale 1866
  ['christmas', 'AWAY IN A MANGER', 'Away in a Manger', 'William J. Kirkpatrick', 92, 'lullaby'],      // 1921
  ['christmas', 'O LITTLE TOWN OF BETHLEHEM', 'O Little Town of Bethlehem', 'Lewis Redner', 96, 'strings'],      // 1908; Phillips Brooks 1893
  ['christmas', 'ANGELS WE HAVE HEARD ON HIGH', 'Angels We Have Heard on High', 'French carol', 112, 'folk', { words: [['Sweet-y', 'Sweet-ly'], ['Joy-ous', 'joy-ous'], ['ri-a.', 'ri-a']] }],      // James Chadwick 1882
  ['christmas', 'GO TELL IT ON THE MOUNTAIN', 'Go Tell It on the Mountain', 'Spiritual', 108, 'swing', { route: '1-16 1-8' }],      // John Wesley Work 1925
  ['christmas', 'IT CAME UPON A MIDNIGHT CLEAR', 'It Came Upon the Midnight Clear', 'Richard Storrs Willis', 96, 'lullaby'],      // 1900; Edmund Sears 1876
  ['christmas', 'CAROL OF THE BELLS', 'Carol of the Bells', 'Mykola Leontovych', 168, 'strings'],      // 1921; the English words are not free

  ['folk', 'LONDONDERRY AIR', 'Danny Boy', 'Irish folk song', 72, 'strings'],      // Frederic Weatherly 1929
  ['folk', 'SCARBOROUGH FAIR', 'Scarborough Fair', 'English folk song', 116, 'lullaby'],
  ['folk', 'HOME ON THE RANGE', 'Home on the Range', 'Daniel E. Kelley', 108, 'waltz'],      // 1905; Brewster Higley 1911
  ['folk', 'LOCH LOMOND', 'Loch Lomond', 'Scottish folk song', 88, 'folk'],
  ['folk', 'MY BONNIE LIES OVER THE OCEAN', 'My Bonnie Lies over the Ocean', 'Scottish folk song', 138, 'waltz'],
  ['folk', 'RED RIVER VALLEY', 'Red River Valley', 'North American folk song', 112, 'folk'],
  ['folk', 'OH MY DARLING CLEMENTINE', 'Oh My Darling, Clementine', 'American folk song', 126, 'waltz', { words: [['daught-ter', 'daugh-ter'], ['for-ty-nin-er', 'for-ty‑-nin-er']] }],
  ['folk', 'LA CUCARACHA', 'La Cucaracha', 'Mexican folk song', 138, 'waltz', { words: [["de'a-trás", 'de‿a-trás'], ["cuan-do'en tr'en", 'cuan-do‿en-tra‿en']] }],
  ['folk', 'SANTA LUCIA', 'Santa Lucia', 'Teodoro Cottrau', 84, 'lullaby', { route: '1-8 1-8 9-16 9-14 17-18', words: [["mar-e luc-cic-a l'as-tro d'ar-gen-to.", "ma-re luc-ci-ca l'a-stro d'ar-gen-to,"], ['Pla-cid-aè', 'pla-ci-da‿è'], ['pros-per-oil ven-to', 'pro-spe-ro‿è‿il ven-to.'], ["Ven-i-teall'-a", "Ve-ni-te‿all'-a"], ['mi _ a;', 'mi- _ a,']] }],      // 1879
  ['folk', 'WALTZING MATILDA', 'Waltzing Matilda', 'Christina Macpherson', 150, 'lullaby', { key: { sf: -1 } }],      // 1936; Banjo Paterson 1941
  ['folk', 'ALOHA OE', 'Aloha ʻOe', 'Queen Liliʻuokalani', 84, 'folk', { words: [["'oe", 'ʻoe'], ['o-na-no na', 'o-na-o-na'], ['i-ka li-po A fond', 'i ka li-po. One fond'], ["em-brace, A ho'i a'e au Un-til", 'em-brace, a hoʻi aʻe au, un-til']] }],      // 1917
  ['folk', 'DOWN BY THE RIVERSIDE', 'Down by the Riverside', 'Spiritual', 160, 'swing', { words: [['riv-er, side', 'riv-er-side'], ['sleep-y head Down', 'sword and shield down'], ['stud-dy', 'stud-y']] }],
  ['folk', 'SWING LOW, SWEET CHARIOT', 'Swing Low, Sweet Chariot', 'Spiritual', 84, 'folk', { route: '1-16 1-8', last: 1, words: [['Com-ing', 'com-ing']] }],
  ['folk', 'AURA LEE', 'Aura Lee', 'The tune of “Love Me Tender”', 92, 'folk'],      // George R. Poulton 1867; W. W. Fosdick 1862
  ['folk', 'BEAUTIFUL DREAMER', 'Beautiful Dreamer', 'Stephen Foster', 92, 'lullaby', { words: [['Dream-er wake', 'dream-er, wake'], ['Dream-er queen', 'dream-er, queen'], ['Dream-er a-wake', 'dream-er, a-wake'], ['dew-drop are', 'dew-drops are'], ['for Thee', 'for thee'], ['woo Thee', 'woo thee']] }],      // 1864
  ['folk', 'SIMPLE GIFTS', 'Simple Gifts', 'Joseph Brackett', 112, 'folk', { words: [['be, and When', 'be, and when']] }],      // 1882
  ['folk', 'DOWN IN THE VALLEY', 'Down in the Valley', 'American folk song', 112, 'waltz', { words: [['blow dear', 'blow, dear']] }],
  ['folk', 'WAYFARING STRANGER', 'Wayfaring Stranger', 'American folk song', 84, 'folk', { words: [["journ'-ying", 'jour-n’ying'], ['fath-er', 'fa-ther']] }],
  ['folk', 'STREETS OF LAREDO', 'The Streets of Laredo', 'Frank H. Maynard', 116, 'waltz', { words: [['Lar-e-do', 'La-re-do'], ['"Then', '“Then'], ['wrong."', 'wrong.”']] }],      // 1926
  ['folk', 'SHE_LL BE COMIN_', 'She’ll Be Comin’ ’Round the Mountain', 'American folk song', 104, 'march'],
  ['folk', 'WHEN JOHNNY COMES MARCHING HOME', 'When Johnny Comes Marching Home', 'Patrick Gilmore', 162, 'march'],      // 1892
  ['folk', 'MICHAEL, ROW THE BOAT ASHORE', 'Michael, Row the Boat Ashore', 'Spiritual', 108, 'folk'],
  ['folk', 'ON TOP OF OLD SMOKY', 'On Top of Old Smoky', 'American folk song', 112, 'waltz', { words: [[' ——', '']] }],
  ['folk', 'JOSHUA FIT THE BATTLE OF JERICHO', 'Joshua Fit the Battle of Jericho', 'Spiritual', 144, 'swing'],
  ['folk', 'GO DOWN, MOSES', 'Go Down, Moses', 'Spiritual', 76, 'strings', { key: { sf: -2, minor: true }, words: [["'Way", 'way']] }],
  ['folk', 'SOMETIMES I FEEL LIKE A MOTHERLESS CHILD', 'Sometimes I Feel Like a Motherless Child', 'Spiritual', 60, 'strings'],
  ['folk', 'NOBODY KNOWS THE TROUBLE I_VE SEEN', 'Nobody Knows the Trouble I’ve Seen', 'Spiritual', 80, 'folk', { words: [['al-most in the', 'al-most to the']] }],
  ['folk', 'MY LOVE IS LIKE A RED, RED ROSE', 'A Red, Red Rose', 'Scottish, words by Robert Burns', 72, 'folk', { words: [['red, red, rose', 'red, red rose'], ["That's", "that's"]] }],      // 1796
  ['folk', 'COMIN_ THRO_ THE RYE', 'Comin’ Thro’ the Rye', 'Scottish, words by Robert Burns', 84, 'folk', { words: [["bo-dy Com-in'", "bo-dy com-in'"], ["me When", "me when"]] }],      // 1796
  ['folk', 'JOHN HENRY', 'John Henry', 'American folk song', 138, 'swing', { words: [["Dad-dy's", "dad-dy's"], ['"This', '“This'], ['of me."', 'of me.”']] }],
  ['folk', 'BLOW THE MAN DOWN', 'Blow the Man Down', 'Sea shanty', 160, 'waltz'],
  ['folk', 'BATTLE HYMN OF THE REPUBLIC', 'Battle Hymn of the Republic', 'William Steffe', 104, 'march'],      // 1890; Julia Ward Howe 1910
  ['folk', 'YANKEE DOODLE', 'Yankee Doodle', 'American folk song', 176, 'march', { words: [['step, And', 'step, and']] }],
  ['folk', 'LITTLE BROWN JUG', 'Little Brown Jug', 'Joseph Winner', 92, 'folk'],      // 1918
  ['folk', 'LA PALOMA', 'La Paloma', 'Sebastián Yradier', 66, 'folk', { stop: 51, last: 1, tune: [['f5:7/12 e5:1/12', 'f5:0.5 e5:1/6']], text: 'Cuan-do sa-lí de la‿Ha-ba-na, ¡vál-ga-me Dios! Na-die me‿ha vis-to sa-lir _ si no fui yo. ' +
    'Y‿u-na lin-da Gua-chi-nan-ga a-llá voy yo, que se vi-no tras de mí, _ que sí, se-ñor. Si‿a tu ven-ta-na lle-ga u-na pa-lo-ma, trá-ta-la con ca-ri-ño, que es mi per-so-na. ' +
    'Cuén-ta-le tus a-mo-res, bien de mi vi-da, co-ró-na-la de flo-res, que‿es co-sa mí- _ a. ¡Ay, chi-ni-ta que sí! ¡Ay, que da-me tu‿a-mor! ¡Ay, _ que ven-te con-mi-go, chi-ni-ta, a-don-de vi-vo yo! ' +
    '¡Ay, chi-ni-ta que sí! ¡Ay, que da-me tu‿a-mor! ¡Ay, _ que ven-te con-mi-go, chi-ni-ta, a-don-de vi-vo yo!' }],      // 1865
  ['folk', 'FUNICULI-FUNICULA', 'Funiculì, Funiculà', 'Luigi Denza', 186, 'march', { text: 'Ais-se-ra, Nan-ni-nè, me ne sa-gliet-te, tu sa-je ad-dó? Ad-dó ’stu co-re ’ngra-to cchiù di-spiet-to far-me nun pò! ' +
    'Ad-dó llo fuo-co co-ce, ma si fu-je, te las-sa stà! E nun te cor-re ap-pries-so, nun te stru-je su-lo a guar-dà! Jam-mo, jam-mo ’ncop-pa, jam-mo jà, jam-mo, jam-mo ’ncop-pa, jam-mo jà, ' +
    'fu-ni-cu-lì, fu-ni-cu-là, fu-ni-cu-lì, fu-ni-cu-là, ’ncop-pa jam-mo jà, fu-ni-cu-lì, fu-ni-cu-là!' }],      // 1922; Peppino Turco 1907
  ['folk', 'COME BACK TO SORRENTO', 'Torna a Surriento', 'Ernesto De Curtis', 92, 'lullaby', { text: 'Vi-de‿’o ma-re quan-t’è bel-lo! Spi-ra tan-tu sen-ti-men-to, com-me tu a chi tie-ne men-te, ca sce-ta-to ’o faje sun-nà. ' +
    'Guar-da, guà, chi-stu ciar-di-no; sien-te, siè, sti sciu-re‿a-ran-ce: nu pru-fu-mo ac-cus-sì fi-no din-t’o co-re se ne va... E tu di-ce: “I’ par-to, ad-di-o!” T’al-lun-ta-ne da stu co-re, da sta ter-ra de l’am-mo-re... ' +
    'Tie-ne ’o co-re ’e nun tur-nà? Ma nun me las-sà, nun dar-me stu tur-mien-to! Tor-na a Sur-ri-en- _ to, fam-me cam-pà!' }],      // 1937; Giambattista De Curtis 1926
  ['folk', 'JEANIE WITH THE LIGHT BROWN HAIR', 'Jeanie with the Light Brown Hair', 'Stephen Foster', 80, 'folk', { words: [["o'er: Oh!", "o'er; oh!"], ['Hap-py', 'hap-py']] }],      // 1864

  ['kids', 'OLD MACDONALD HAD A FARM', 'Old MacDonald Had a Farm', 'Nursery rhyme', 160, 'march', { words: [['Ol Mac', 'Old Mac']] }],
  ['kids', 'LONDON BRIDGE IS FALLING DOWN', 'London Bridge Is Falling Down', 'Nursery rhyme', 92, 'march'],
  ['kids', 'MARY HAD A LITTLE LAMB', 'Mary Had a Little Lamb', 'Nursery rhyme', 126, 'march'],
  ['kids', 'ROW, ROW, ROW YOUR BOAT', 'Row, Row, Row Your Boat', 'Nursery rhyme', 120, 'lullaby'],
  ['kids', 'THIS OLD MAN', 'This Old Man', 'Nursery rhyme', 152, 'march', { words: [['rol-ling', 'roll-ing']] }],
  ['kids', 'ALOUETTE', 'Alouette', 'French-Canadian folk song', 132, 'march'],
  ['kids', 'POP GOES THE WEASEL', 'Pop Goes the Weasel', 'Nursery rhyme', 156, 'lullaby'],
  ['kids', 'WHERE OH WHERE HAS MY LITTLE DOG GONE', 'Where, Oh Where Has My Little Dog Gone?', 'Septimus Winner', 138, 'waltz'],      // 1902
  ['kids', 'HERE WE GO _ROUND THE MULBERRY BUSH', 'Here We Go ’Round the Mulberry Bush', 'Nursery rhyme', 132, 'lullaby'],
  ['kids', 'TISKET, A TASKET, A', 'A-Tisket, A-Tasket', 'Nursery rhyme', 138, 'march', { words: [['A tisk-et, a task-et', 'A-tis-ket, a-tas-ket'], ['bask-et', 'bas-ket'], ['my mom', 'my love'], ['it, And on', 'it, and on'], ['up, And', 'up and'], ['pock-et', 'pock-et']] }],
  ['kids', 'OH, DEAR! WHAT CAN THE MATTER BE', 'Oh, Dear! What Can the Matter Be?', 'Nursery rhyme', 156, 'lullaby', { words: [['He pro-mised', 'He prom-ised'], ['me, And then for a smile, Oh, He', 'me, and then for a smile, oh, he'], ['me, He Pro-mised', 'me, he prom-ised']] }],
  ['kids', 'GO TELL AUNT RHODY', 'Go Tell Aunt Rhody', 'American folk song', 88, 'folk'],
  ['kids', 'ROCK-A-BYE BABY', 'Rock-a-bye Baby', 'Effie Canning', 100, 'lullaby', { words: [['wil fall', 'will fall'], ['fall, And', 'fall, and']] }],      // 1940

  ['oldies', 'LET ME CALL YOU SWEETHEART', 'Let Me Call You Sweetheart', 'Leo Friedman', 104, 'waltz'],      // 1927; Beth Slater Whitson 1930
  ['oldies', 'DAISY BELL', 'Daisy Bell', 'Harry Dacre', 156, 'waltz'],      // 1922
  ['oldies', 'CAROLINA IN THE MORNING', 'Carolina in the Morning', 'Walter Donaldson', 138, 'swing', { words: [['Strol-ling', 'Stroll-ing'], ['Car-o-lin-a', 'Car-o-li-na']] }],      // 1947; Gus Kahn 1941
  ['oldies', 'LOOK FOR THE SILVER LINING', 'Look for the Silver Lining', 'Jerome Kern', 116, 'swing', { words: [['ap-pears _ the _', 'ap-pears in the blue.']], key: { sf: -3 } }],      // 1945; Buddy DeSylva 1950
  ['oldies', 'AIN_T WE GOT FUN', 'Ain’t We Got Fun', 'Richard A. Whiting', 168, 'swing'],      // 1938; Raymond B. Egan 1952, Gus Kahn 1941
  ['oldies', 'GIVE MY REGARDS TO BROADWAY', 'Give My Regards to Broadway', 'George M. Cohan', 160, 'march', { words: [['Whisp-er', 'Whis-per']] }],      // 1942
  ['oldies', 'AVALON', 'Avalon', 'Vincent Rose', 168, 'swing', { words: [['tra-el', 'trav-el']] }],      // 1944; Al Jolson 1950, Buddy DeSylva 1950
  ['oldies', 'CHICAGO', 'Chicago', 'Fred Fisher', 160, 'swing', { words: [["tod-dl-lin'", "tod-dl-in'"]] }],      // 1942
  ['oldies', 'MOONLIGHT BAY', 'Moonlight Bay', 'Percy Wenrich', 108, 'swing'],      // 1952; Edward Madden 1952
  ['oldies', 'IT_S A LONG WAY TO TIPPERARY', 'It’s a Long Way to Tipperary', 'Jack Judge', 108, 'march'],      // 1938; Harry Williams 1924
  ['oldies', 'BY THE LIGHT OF THE SILVERY MOON', 'By the Light of the Silvery Moon', 'Gus Edwards', 104, 'swing'],      // 1945; Edward Madden 1952
  ['oldies', 'IN THE GOOD OLD SUMMERTIME', 'In the Good Old Summertime', 'George Evans', 144, 'waltz', { words: [['sum-mer time.', 'sum-mer-time.']] }],      // 1915; Ren Shields 1913
  ['oldies', 'INDIANA', 'Back Home Again in Indiana', 'James F. Hanley', 160, 'swing'],      // 1942; Ballard MacDonald 1935
  ['oldies', 'APRIL SHOWERS', 'April Showers', 'Louis Silvers', 108, 'swing', { words: [["list-'ning", "lis-t'ning"]] }],      // 1954; Buddy DeSylva 1950
  ['oldies', 'BILL BAILEY', 'Bill Bailey, Won’t You Please Come Home', 'Hughie Cannon', 176, 'swing', { words: [['"Won\'t', '“Won\'t'], ['home?"', 'home?”']] }],      // 1912
  ['oldies', 'SIDEWALKS OF NEW YORK', 'The Sidewalks of New York', 'Charles B. Lawlor', 160, 'waltz', { words: [['town, The tots', 'town, the tots'], ['"Ring', '“Ring'], ['ie,"', 'ie,”'], ['"Lon', '“Lon'], ['down."', 'down.”']] }],      // 1925; James W. Blake 1935
  ['oldies', 'MEET ME IN ST LOUIS, LOUIS', 'Meet Me in St. Louis, Louis', 'Kerry Mills', 168, 'waltz', { words: [['a-ny', 'an-y']] }],      // 1948; Andrew B. Sterling 1955
  ['oldies', 'TOO-RA-LOO-RA-LOO-RAL', 'Too-Ra-Loo-Ra-Loo-Ral', 'James Royce Shannon', 92, 'waltz'],      // 1946
];

/* Piano pieces: file, title, composer, key signature, upbeat in beats, extras. The MIDI files play first and second
   endings one after the other and leave out "D.C. al Fine", so route names the bars in the order in which they are played,
   or spans does, as [first beat, number of bars]. names = keys whose name in the score is not the usual one, ab@23 only in bar 23. */
const OP100 = n => `Friedrich Burgmüller, Op. 100 No. ${n}`, OP28 = n => `Frédéric Chopin, Op. 28 No. ${n}`, PIECES = [
  ['25EF-01', 'Candour', OP100(1), { sf: 0 }, 0, { route: '1-15 17-23', names: ['ab'] }],
  ['25EF-02', 'Arabesque', OP100(2), { sf: 0, minor: true }, 0, { route: '1-9 11-26 28-33' }],
  ['25EF-03', 'Pastorale', OP100(3), { sf: 1 }, 0, { names: ['eb'] }],
  ['25EF-04', 'The Little Party', OP100(4), { sf: 0 }, 0, { names: ['ab'] }],
  ['25EF-05', 'Innocence', OP100(5), { sf: -1 }, 0, { route: '1-7 9-17' }],
  ['25EF-06', 'Progress', OP100(6), { sf: 0 }, 0, { route: '1-16 1-8', names: ['d#'] }],
  ['25EF-07', 'The Clear Stream', OP100(7), { sf: 1 }, 0, { route: '1-16 1-8', names: ['c#'] }],
  ['25EF-08', 'Gracefulness', OP100(8), { sf: -1 }, 0, { route: '1-16 1-8', names: ['d#', 'g#'] }],
  ['25EF-09', 'The Chase', OP100(9), { sf: 0 }, 0.5],
  ['25EF-10', 'Tender Flower', OP100(10), { sf: 2 }, 0],
  ['25EF-11', 'The Wagtail', OP100(11), { sf: 0 }, 0, { route: '1-21 23-30', names: ['ab'] }],
  ['25EF-12', 'The Farewell', OP100(12), { sf: 0, minor: true }, 1.5, { names: ['a#', 'ab@23'] }],
  ['25EF-13', 'Consolation', OP100(13), { sf: 0 }, 0, { route: '1-22 24-27', names: ['a#', 'd#'] }],
  ['25EF-14', 'Styrian Dance', OP100(14), [{ sf: 1 }, { bar: 29, sf: 0 }, { bar: 37, sf: 1 }], 0, { spans: [[0.5, 3], [10, 17], [61.25, 15], [107.75, 1], [0.5, 3], [10, 17], [61.25, 8]], last: 1.5, names: ['c#'] }],
  ['25EF-15', 'Ballade', OP100(15), null, 0, { names: ['ab'] }],
  ['25EF-16', 'Gentle Complaint', OP100(16), { sf: -2, minor: true }, 0, { route: '1-7 9-16 18', names: ['e'] }],
  ['25EF-17', 'The Chatterbox', OP100(17), { sf: -1 }, 0, { route: '1-29 31-35', names: ['d#'] }],
  ['25EF-18', 'Restlessness', OP100(18), { sf: 1, minor: true }, 0, { route: '1-23 25-31' }],
  ['Chop-28-7', 'Prelude in A', OP28(7), { sf: 3 }, 1, { bpm: 104 }],
  ['Chop-28-20', 'Prelude in C minor', OP28(20), { sf: -3, minor: true }, 0],
  ['Chop-28-4', 'Prelude in E minor', OP28(4), { sf: 1, minor: true }, 1, { bpm: 66 }],
  ['SchumannOp15No01', 'Of Foreign Lands and Peoples', 'Robert Schumann', { sf: 1 }, 0],
  ['SchumannOp15No07', 'Träumerei', 'Robert Schumann', { sf: -1 }, 1, { bpm: 69 }],
  ['maple', 'Maple Leaf Rag', 'Scott Joplin', [{ sf: -4 }, { bar: 49, sf: -5 }, { bar: 65, sf: -4 }], 0.5, { route: '17-32 49-80 97-112 129-144', names: ['fb', 'e@78', 'b@9', 'b@13', 'b@22', 'b@41', 'b@45', 'b@66', 'b@74'] }],      // this file plays every repeat
  ['debussy_Ste_Bergamesq_Clair', 'Clair de Lune', 'Claude Debussy', null, 0],
];

/* Guitar pieces: file, title, composer, key signature or null for the one in the file, upbeat in beats, extras as above and
   down = half steps by which the file is too high (guitar music is written an octave higher than it sounds);
   strings = where a string is given: [bar, beat in the bar, note, string from 1 = high E to 6]. */
const HORETZKY = by => `${by}, arr. Felix Horetzky`, BOMMEL = 'Louie van Bommel', RHEN = 'Stephen Rhen', TABS = [
  ['horetzky21', 'Au clair de la lune', HORETZKY('French song'), null, 0, { down: 12, bpm: 80 }],
  ['horetzky31', 'Auld Lang Syne', HORETZKY('Scottish tune'), null, 0.5, { down: 12 }],
  ['horetzky23', 'Adeste Fideles', HORETZKY('John Francis Wade'), null, 1, { down: 12 }],
  ['horetzky30', 'O du fröhliche', HORETZKY('Sicilian tune'), null, 0, { down: 12, lang: 'de' }],
  ['horetzky45', 'Rule, Britannia!', HORETZKY('Thomas Arne'), null, 1, { down: 12, bpm: 92 }],
  ['horetzky56', 'La Marseillaise', HORETZKY('Rouget de Lisle'), null, 1.25, { down: 12, bpm: 92 }],
  ['horetzky4', 'The Last Rose of Summer', HORETZKY('Irish tune'), null, 1, { down: 12, bpm: 72 }],
  ['horetzky44', 'Il pleut, bergère', HORETZKY('Louis Victor Simon'), null, 0.5, { down: 12 }],
  ['horetzky18', 'Kelvin Grove', HORETZKY('Scottish tune'), null, 1, { down: 12 }],
  ['horetzky13', 'John Anderson, My Jo', HORETZKY('Scottish tune'), { sf: 1, minor: true }, 1, { down: 12, bpm: 92 }],
  ['horetzky3', 'Andante', HORETZKY('Ludwig van Beethoven'), null, 0.5, { down: 12 }],
  ['horetzky55', 'Rousseau’s Dream', HORETZKY('Jean-Jacques Rousseau'), null, 1, { down: 12 }],
  ['horetzky12', 'Russian Hymn', HORETZKY('Alexei Lvov'), null, 0, { down: 12, bpm: 92 }],
  ['horetzky37', 'Post Horn Waltz', HORETZKY('Traditional'), null, 1, { down: 12 }],
  ['horetzky59', 'La Biondina', HORETZKY('Venetian song'), null, 1, { down: 12 }],
  ['Greensleaves', 'Greensleeves', 'English tune', { sf: 0, minor: true }, 1, { down: 12, bpm: 120 }],
  ['anna-magdalena-04-guitar-tab', 'Minuet in G', 'Christian Petzold', null, 0, { down: 12, bpm: 116 }],
  ['Bach_Prelude_BWV999', 'Prelude in D minor', 'Johann Sebastian Bach, BWV 999', { sf: -1, minor: true }, 0, { down: 12 }],
  ['guitar-skole-no-01', 'Waltz in C', 'Ferdinando Carulli, Op. 241', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-06', 'Waltz in G', 'Ferdinando Carulli, Op. 241', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-08', 'Andantino in G', 'Ferdinando Carulli, Op. 241', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-11', 'Waltz in D', 'Ferdinando Carulli', null, 0.5, { by: BOMMEL }],
  ['guitar-skole-no-17', 'Waltz in E', 'Ferdinando Carulli', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-20', 'Poco Allegro', 'Ferdinando Carulli', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-02', 'Andante in C', 'Fernando Sor, Op. 35 No. 1', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-03', 'Allegretto in C', 'Fernando Sor, Op. 44 No. 2', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-18', 'Ländler', 'Fernando Sor', null, 0.5, { by: BOMMEL }],
  ['sor-c-major-35-13', 'Study in C', 'Fernando Sor, Op. 35 No. 13', null, 0, { bpm: 72 }],
  ['Sor_Etude_Opus35_14', 'Study in A minor', 'Fernando Sor, Op. 35 No. 14', { sf: 0, minor: true }, 0],
  ['guitar-skole-no-15', 'Allegretto in A', 'Matteo Carcassi', null, 0.5, { by: BOMMEL }],
  ['guitar-skole-no-19', 'Allegretto in E', 'Matteo Carcassi', null, 1, { by: BOMMEL }],
  ['guitar-skole-no-22', 'Allegretto in F', 'Matteo Carcassi', null, 0.5, { by: BOMMEL }],
  ['carcassi-op60-01', 'Étude No. 1', 'Matteo Carcassi, Op. 60', { sf: 0 }, 0, { bpm: 112 }],
  ['carcassi-op60-03', 'Étude No. 3', 'Matteo Carcassi, Op. 60', null, 0],
  ['carcassi-op60-07', 'Étude No. 7', 'Matteo Carcassi, Op. 60', { sf: 3 }, 0],
  ['guitar-skole-no-04', 'Andante in A minor', 'Johann Kaspar Mertz', { sf: 0, minor: true }, 0, { by: BOMMEL, bpm: 120 }],
  ['guitar-skole-no-05', 'Andantino in A minor', 'Johann Kaspar Mertz', { sf: 0, minor: true }, 0, { by: BOMMEL }],
  ['guitar-skole-no-07', 'Andante in G', 'Johann Kaspar Mertz', null, 0, { by: BOMMEL }],
  ['guitar-skole-no-09', 'Adagio', 'Johann Kaspar Mertz', { sf: 1, minor: true }, 0, { by: BOMMEL }],
  ['guitar-skole-no-12', 'Cantabile', 'Johann Kaspar Mertz', null, 0, { by: BOMMEL }],
  ['mertz_etude', 'Étude in A minor', 'Johann Kaspar Mertz', { sf: 0, minor: true }, 0, { down: 12 }],
  ['giuliani-op50n01', 'The Butterfly No. 1', 'Mauro Giuliani, Op. 50', null, 0, { down: 12, by: RHEN }],
  ['giuliani-op50n03', 'The Butterfly No. 3', 'Mauro Giuliani, Op. 50', null, 0, { down: 12, by: RHEN, bpm: 104 }],
  ['milan-pavan2', 'Pavane No. 2', 'Luis de Milán', null, 0, { bpm: 112 }],
  ['sanz-1', 'Preludio', 'Gaspar Sanz', null, 0, { down: 12 }],
  ['brahms-vals3', 'Waltz Op. 39 No. 3', 'Johannes Brahms', { sf: 0, minor: true }, 0],
  ['brahms-vals9', 'Waltz Op. 39 No. 9', 'Johannes Brahms', null, 0],
  ['lagrima', 'Lágrima', 'Francisco Tárrega', [{ sf: 4 }, { bar: 9, sf: 1, minor: true }, { bar: 17, sf: 4 }], 0, { route: '1-16 1-8', bpm: 76, strings: [[5, 1, 'b3', 4], [6, 1, 'c#4', 4], [6, 2, 'f#4', 3], [6, 2.5, 'a4', 2], [7, 0, 'g#4', 3], [11, 1, 'a3', 4], [11, 1.5, 'c5', 1], [11, 2, 'f#3', 5], [11, 2.5, 'a4', 2], [12, 0, 'b2', 6], [12, 0, 'd#4', 3], [12, 0, 'f#4', 2], [12, 0.5, 'b3', 4], [12, 1, 'c4', 4], [12, 1.5, 'b3', 4], [13, 2, 'g3', 4], [14, 1.5, 'a4', 2]] }],
  ['el-vito', 'El Vito', 'Spanish dance', { sf: 0, minor: true }, 1, { bpm: 72 }],
];

/* --- helpers ------------------------------------------------------------------------------------ */

const near = (a, b) => Math.abs(a - b) < 1e-3, list = s => s.split(' ').flatMap(r => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
/** Beats as text: 2, 0.75, 1/3. */
function len(x) {
  for (const d of [1, 2, 4, 8, 3, 6, 12, 5, 16, 24, 10, 7, 9, 20, 32, 48, 96]) { const n = Math.round(x * d); if (Math.abs(x * d - n) < 2e-3) return d <= 8 && d !== 3 && d !== 5 && d !== 6 && d !== 7 ? String(n / d) : `${n}/${d}`; }
  throw new Error('odd length ' + x);
}
/** A list of { sf, minor, bar } as the song files have it: only what is needed, and no list for a single key. */
const keysOf = l => { const k = l.map(({ sf, minor, bar }) => ({ ...(bar ? { bar } : {}), sf, ...(minor ? { minor: true } : {}) })); return k.length > 1 ? k : k[0]; };
const ACC = { 0: '', 1: '#', 2: '##', '-1': 'b', '-2': 'bb' }, nameOf = p => p.letter + ACC[p.alter] + p.oct;
/** Notes and rests of one voice in one bar. A length is written only when it changes, as in js/core/song.js. */
const line = bars => { let was = null; return bars.map(bar => bar.map(([what, d]) => { if (!d) return what + ':0'; const l = len(d), out = l === was ? what : `${what}:${l}`; was = l; return out; }).join(' ')).join(' | '); };

/* --- songs: MusicXML ------------------------------------------------------------------------------ */

function xml(text) {
  const plain = s => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))));
  const root = { tag: '', attr: {}, kids: [], text: '' }, open = [root];
  for (const [, end, tag, attrs, alone, words] of text.matchAll(/<(\/?)([A-Za-z][\w-]*)((?:[^>"]|"[^"]*")*?)(\/?)>|([^<]+)/g)) {
    const top = open[open.length - 1];
    if (words !== undefined) { top.text += plain(words); continue; }
    if (end) { open.pop(); continue; }
    const node = { tag, attr: Object.fromEntries([...attrs.matchAll(/([\w:-]+)="([^"]*)"/g)].map(a => [a[1], plain(a[2])])), kids: [], text: '' };
    top.kids.push(node); if (!alone) open.push(node);
  }
  return root;
}
const all = (node, where) => where.split('/').reduce((l, tag) => l.flatMap(n => n.kids.filter(k => k.tag === tag)), [node]);
const one = (node, where) => all(node, where)[0], val = (node, where) => one(node, where)?.text.trim();

const KIND = {
  major: '', dominant: '7', minor: 'm', 'minor-seventh': 'm7', diminished: 'dim7', 'diminished-seventh': 'dim7', augmented: 'aug', 'augmented-seventh': 'aug', 'dominant-ninth': '7', 'dominant-13th': '7', 'dominant-11th': '7',
  'major-sixth': '6', 'minor-sixth': 'm', 'major-seventh': 'maj7', 'major-minor': 'm', 'half-diminished': 'm7b5', 'minor-ninth': 'm7', 'minor-11th': 'm7', 'major-ninth': 'maj7', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2',
};
/** What is written behind the chord: a flat or sharp fifth, or a fourth in place of the third. A ninth makes no difference here. */
const altered = (kind, extra) => (extra.includes('5b') ? { m7: 'm7b5', m: 'dim' }[kind] ?? kind : extra.includes('5#') && kind === '7' ? 'aug' : extra.includes('4') ? 'sus4' : kind);
const TYPE = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };      // the files round the lengths of triplets
/** The bars as printed: notes, chords, and where repeats and endings are. */
function readSheet(file) {
  const part = all(xml(fs.readFileSync(file, 'utf8')), 'score-partwise/part')[0], bars = [];
  let div = 1, chord = null, ending = null;
  for (const m of all(part, 'measure')) {
    const bar = { notes: [], chords: [], before: chord, ending, again: 0, from: false, key: null, time: null };
    let t = 0;
    for (const e of m.kids) {
      if (e.tag === 'attributes') {
        div = Number(val(e, 'divisions') ?? div);
        if (one(e, 'key')) bar.key = { sf: Number(val(e, 'key/fifths')), minor: val(e, 'key/mode') === 'minor' };
        if (one(e, 'time')) bar.time = [Number(val(e, 'time/beats')), Number(val(e, 'time/beat-type'))];
      } else if (e.tag === 'harmony') {
        const kind = val(e, 'kind'), tone = w => val(e, `${w}/${w}-step`) + ACC[Number(val(e, `${w}/${w}-alter`) ?? 0)];
        if (!kind || kind === 'none' || kind === 'other') continue;
        if (!(kind in KIND)) throw new Error('unknown chord ' + kind);
        const root = tone('root'), bass = one(e, 'bass') ? tone('bass') : root;
        chord = root + altered(KIND[kind], all(e, 'degree').map(d => val(d, 'degree-value') + ({ '-1': 'b', 1: '#' }[val(d, 'degree-alter')] || ''))) + (bass === root ? '' : '/' + bass);
        bar.chords.push({ beat: (t + Number(val(e, 'offset') ?? 0)) / div, name: chord });
      } else if (e.tag === 'note') {
        if (one(e, 'grace') || one(e, 'chord')) continue;
        const p = one(e, 'pitch'), three = one(e, 'time-modification'), d = three ? div * TYPE[val(e, 'type')] * (2 - 0.5 ** all(e, 'dot').length) * val(three, 'normal-notes') / val(three, 'actual-notes') : Number(val(e, 'duration')), ties = all(e, 'tie').map(x => x.attr.type), words = {};
        for (const l of all(e, 'lyric')) words[(l.attr.number || '1').replace(/\D/g, '').slice(-1) || '1'] = [val(l, 'syllabic') || 'single', (val(l, 'text') || '').split(/\s+/).join('‿')];
        if ((val(e, 'voice') || '1') === '1') bar.notes.push({ beat: t / div, dur: d / div, p: p && { letter: val(p, 'step').toLowerCase(), alter: Number(val(p, 'alter') ?? 0), oct: Number(val(p, 'octave')) }, goesOn: ties.includes('start'), held: ties.includes('stop'), words });
        t += d;
      } else if (e.tag === 'backup') t -= Number(val(e, 'duration'));
      else if (e.tag === 'forward') t += Number(val(e, 'duration'));
      else if (e.tag === 'barline') {
        const rep = one(e, 'repeat'), end = one(e, 'ending');
        if (rep?.attr.direction === 'forward') bar.from = true;
        if (rep?.attr.direction === 'backward') bar.again = Number(rep.attr.times || 2);
        if (end?.attr.type === 'start') bar.ending = ending = end.attr.number.match(/\d+/g).map(Number);
        if (end && end.attr.type !== 'start') { bar.last = true; ending = null; }
      }
    }
    bar.len = Math.max(0, ...bar.notes.map(n => n.beat + n.dur));
    bars.push(bar);
  }
  return bars;
}
/** The bars in the order in which they are sung, each with the number of the verse. */
function unfold(bars) {
  const out = [];
  let i = 0, start = 0, go = 1;
  while (i < bars.length) {
    const b = bars[i];
    if (b.from && i !== start) { start = i; go = 1; }
    if (b.ending && !b.ending.includes(go)) { i++; continue; }
    out.push([b, go]);
    if (b.again && go < b.again) { go++; i = start; continue; }
    if (b.again || (b.ending && b.last)) { go = 1; start = i + 1; }
    i++;
  }
  return out;
}
/** A repeat only makes sense if there are new words for it. Otherwise the song goes through once, with the last ending. */
const once = bars => { const last = Math.max(1, ...bars.flatMap(b => b.ending || [])); return bars.filter(b => !b.ending || b.ending.includes(last)).map(b => [b, last]); };

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, STEPS = 'CDEFGAB';
/** Root and fifth, held as long as the chord lasts. Only the root where the melody comes close. */
function leftHand(chord, lowest) {
  const [, letter, acc, kind] = /^([A-G])(#|b)?([^/]*)/.exec(chord), fifth = /dim|b5/.test(kind) ? 6 : kind === 'aug' ? 8 : 7;
  const note = (l, midi) => { for (let o = 0; o < 8; o++) { const a = midi - 12 * (o + 1) - PC[l]; if (Math.abs(a) <= 2) return l.toLowerCase() + ACC[a] + o; } };
  let root = 41 + (PC[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) - 41 + 120) % 12;
  if (root + 3 > lowest) root -= 12;
  return root + fifth + 2 > lowest ? note(letter, root) : `[${note(letter, root)},${note(STEPS[(STEPS.indexOf(letter) + 4) % 7], root + fifth)}]`;
}

/** One bar of chords, [name, beats] each, as text: without lengths if they share the bar evenly. */
const chordBar = (spans, full) => (spans.every(c => near(c[1] * spans.length, full)) ? spans.map(c => c[0] || '-').join(' ') : spans.map(c => `${c[0] || '-'}:${len(c[1])}`).join(' '));
/** The left hand for one bar of chords. `lowest(from, to)`: the lowest key of the melody in that time, counted from the start of the bar. */
const under = (spans, lowest) => { let t = 0; return spans.map(([c, d]) => { const low = lowest(t, t + d); t += d; return [c ? leftHand(c, low) : 'r', d]; }); };

/** A song written down as text, see songs_own.mjs: only the left hand is missing. */
function written(time, rh, chords) {
  const full = time[0] * 4 / time[1], { notes, bars } = parseNotes(rh), upbeat = bars[0] < full - 1e-3, rows = chords.split('|').map(b => b.trim().split(/\s+/)), names = [], lh = upbeat ? [[['r', bars[0]]]] : [];
  if (rows.length !== bars.length - upbeat) throw new Error(`${rows.length} bars of chords for ${bars.length - upbeat} of the tune: ${rh.slice(0, 40)}`);
  let at = upbeat ? bars[0] : 0;
  rows.forEach((row, i) => {
    const size = bars[i + upbeat], spans = row.map(t => { const [name, d] = t.split(':'); return [name, d ? Number(d) : size / row.length]; }), from = at;
    if (!near(spans.reduce((a, c) => a + c[1], 0), size)) throw new Error(`the chords of bar ${i + 1} do not fill it: ${rh.slice(0, 40)}`);
    names.push(chordBar(spans, full)); at += size;
    lh.push(under(spans, (a, b) => Math.min(...notes.filter(n => n.beat < from + b - 1e-3 && n.beat + n.dur > from + a + 1e-3).map(n => n.midi), 99)));
  });
  return { rh, lh: line(lh), chords: names.join(' | ') };
}

function buildSong(file, extras) {
  const sheet = readSheet(file), verses = new Set(sheet.flatMap(b => b.notes.flatMap(n => Object.keys(n.words))));
  const bars = extras.route ? list(extras.route).map(n => [sheet[n - 1], 1]) : (verses.has('2') ? unfold(sheet) : once(sheet)).slice(0, extras.stop);
  const time = sheet[0].time, full = time[0] * 4 / time[1];
  if (bars[0][0].len > full + 1e-3) {                                 // some begin with an upbeat and the first bar in one
    const [b, verse] = bars.shift(), at = b.len - full, rest = b.notes.filter(n => n.beat > at - 1e-3);
    if (b.chords.some(c => c.beat > at + 1e-3)) throw new Error('chords in the long first bar');
    bars.unshift([{ ...b, len: at, notes: b.notes.filter(n => n.beat < at - 1e-3) }, verse], [{ ...b, len: full, notes: rest.map(n => ({ ...n, beat: n.beat - at })), chords: [], before: b.chords.at(-1)?.name ?? null, key: null }, verse]);
  }
  const upbeat = bars[0][0].len < full - 1e-3;
  if (sheet.some(b => b.time && String(b.time) !== String(time))) throw new Error('the time signature changes');
  const rh = [], lh = [], chords = [], keys = [], syllables = [];
  let shift = 0, held = false;
  const top = Math.max(...bars.flatMap(([b]) => b.notes.filter(n => n.p).map(n => 12 * (n.p.oct + 1) + PC[n.p.letter.toUpperCase()] + n.p.alter)));
  while (top + 12 * shift > 81) shift--;                               // some are written an octave above the voice
  bars.forEach(([b, verse], i) => {
    const notes = [], midi = n => 12 * (n.p.oct + shift + 1) + PC[n.p.letter.toUpperCase()] + n.p.alter;
    let at = 0;
    for (const [k, note] of b.notes.entries()) {
      const n = i === bars.length - 1 && k >= extras.last ? { ...note, p: null } : note;
      if (n.beat > at + 1e-3) notes.push(['r', n.beat - at]);
      notes.push([n.p ? nameOf({ ...n.p, oct: n.p.oct + shift }) + (n.goesOn ? '~' : '') : 'r', n.dur]); at = n.beat + n.dur;
      if (n.p) { if (!(n.held && held)) { const w = n.words[verse] || n.words[1]; syllables.push(w?.[1] ? w[1].replaceAll('-', '‑') + (w[0] === 'begin' || w[0] === 'middle' ? '-' : ' ') : null); } held = n.goesOn; } else held = false;
    }
    rh.push(notes);
    if (b.key && String([b.key.sf, b.key.minor]) !== String([keys.at(-1)?.sf, keys.at(-1)?.minor])) keys.push({ ...(i ? { bar: i + (upbeat ? 0 : 1) } : {}), ...b.key });
    const own = b.chords.filter(c => c.beat < b.len - 1e-3);
    if (!own.length || own[0].beat > 1e-3) own.unshift({ beat: 0, name: b.before });
    const spans = own.map((c, k) => [c.name, (own[k + 1]?.beat ?? b.len) - c.beat]).filter(c => c[1] > 1e-3);
    if (upbeat && !i) { lh.push([['r', b.len]]); return; }
    chords.push(chordBar(spans, full));
    lh.push(under(spans, (from, to) => Math.min(...b.notes.filter(n => n.p && n.beat < to - 1e-3 && n.beat + n.dur > from + 1e-3).map(midi), 99)));
  });
  let words = syllables.map(s => s ?? '\u0000').join('').replace(/ *\u0000/g, ' _ ').replace(/\s+/g, ' ').trim();
  for (const [a, b] of extras.words || []) { if (!words.includes(a)) throw new Error(`"${a}" is not in the words`); words = words.replaceAll(a, b); }
  if (extras.text) words = extras.text;
  let tune = line(rh);
  for (const [a, b] of extras.tune || []) { if (!tune.includes(a)) throw new Error(`"${a}" is not in the tune`); tune = tune.replace(a, b); }
  return { time, key: extras.key || keysOf(keys), rh: tune, lh: line(lh), chords: chords.join(' | '), ...(verses.size ? { lyrics: words } : {}) };
}

const PITCH = { 'c#': 1, 'd#': 3, eb: 3, e: 4, fb: 4, 'g#': 8, ab: 8, 'a#': 10, b: 11 };

/* --- piano pieces: MIDI ----------------------------------------------------------------------------- */

/** The place on a sensible grid, or null: notes in between are ornaments, played a moment before the beat. */
function onGrid(x) { for (const d of [8, 12, 16, 24, 32, 48, 20, 28, 36]) if (Math.abs(x * d - Math.round(x * d)) < 0.02 * d / 8 && Math.abs(x - Math.round(x * d) / d) < 0.004) return Math.round(x * d) / d; return null; }

/** Ornaments lie a moment before their beat. A held one belongs to a rolled chord or is the main note itself, and starts on the beat. The others
    become grace notes of length 0. What they cut short gets its full length back. */
function sortOut(notes) {
  const quarter = (x, how) => how(x * 4) / 4;
  for (const n of notes) {
    if (onGrid(n.beat) !== null && n.dur >= 0.09) { if (onGrid(n.dur) === null) n.dur = quarter(n.beat + n.dur - 0.005, Math.ceil) - n.beat; continue; }
    const to = quarter(n.beat, Math.ceil), end = n.beat + n.dur;
    n.late = to - n.beat < 0.1; n.beat = to; n.dur = end - to > 0.9 ? quarter(end, Math.round) - to : 0;
  }
  // Main note, upper neighbour, main note: the files join the first of the three with the last, or even with the note before.
  for (const up of notes.filter(n => !n.dur && n.late)) {
    const main = notes.find(n => n.dur && up.midi > n.midi && up.midi < n.midi + 3 && n.beat < up.beat + 1e-3 && n.beat + n.dur > up.beat + 0.5);
    if (!main) continue;
    if (!near(main.beat, up.beat)) { notes.push({ ...main, beat: up.beat, dur: main.beat + main.dur - up.beat }); main.dur = up.beat - main.beat; }
    notes.splice(notes.indexOf(up), 0, { ...main, beat: up.beat, dur: 0 });
  }
}

function buildPiece(file, key, upbeat, extras) {
  const buf = fs.readFileSync(file), midi = readMidi(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), time = [midi.times[0].num, midi.times[0].den], full = time[0] * 4 / time[1];
  let hands = midi.tracks.filter(t => t.notes.length).map(t => ({ name: t.name, role: 'other', program: 0, notes: t.notes }));
  if (extras.guitar) {
    // One part. A string cannot sound the same note twice, although two voices may be written there.
    const notes = hands.flatMap(h => h.notes).sort((a, b) => a.beat - b.beat || b.dur - a.dur), last = new Map();
    for (const n of notes) { n.midi -= extras.down || 0; const was = last.get(n.midi); if (was && near(was.beat, n.beat)) n.beat = NaN; else { if (was && was.beat + was.dur > n.beat) was.dur = n.beat - was.beat; last.set(n.midi, n); } }
    // LilyPond takes the time of a grace note from the note before it, an 18th of a beat or so. That one gets it back.
    for (const n of notes) { const end = n.beat + n.dur; if (![8, 12, 16].some(d => Math.abs(end * d - Math.round(end * d)) < 0.02)) n.dur = Math.ceil(end * 8 - 0.02) / 8 - n.beat; }
    hands = [{ role: 'rh', notes: notes.filter(n => n.dur > 0 && !Number.isNaN(n.beat)) }];
  } else assignHands({ parts: hands, end: 0 });
  for (const h of hands) sortOut(h.notes);
  // A sixteenth against triplets is played with the last of the three, as was usual then. In between, no value could show it.
  const all = hands.flatMap(h => h.notes), third = 1 / 12;
  for (const n of all) if (near((n.beat - upbeat) % 1, 0.75) && all.some(o => near(o.beat, n.beat - third))) {
    for (const o of all) if (near(o.beat + o.dur, n.beat)) o.dur -= third;
    n.beat -= third; n.dur += third;
  }
  const bars = [], end = Math.max(...hands.flatMap(h => h.notes.map(n => n.beat + n.dur)));
  if (upbeat) bars.push([0, upbeat]);
  const count = Math.ceil((end - upbeat) / full - 0.02);
  if (extras.spans) for (const [from, n] of extras.spans) for (let i = 0; i < n; i++) bars.push([from + i * full, full]);
  else for (const n of list(extras.route || '1-' + count)) bars.push([upbeat + (n - 1) * full, full]);
  if (!key) { key = []; for (const k of midi.keys) if (String([k.sf, k.minor]) !== String([key.at(-1)?.sf, key.at(-1)?.minor]) && !key.some(o => o.beat === k.beat)) key.push(k); key = keysOf(key.map(k => ({ ...k, bar: k.beat && Math.round((k.beat - upbeat) / full) + 1 }))); }
  const keyAt = bar => [].concat(key).filter(k => (k.bar || 0) <= bar).at(-1), fixed = (extras.names || []).map(n => n.split('@')).sort((a, b) => b.length - a.length);
  const texts = (extras.guitar ? ['rh'] : ['rh', 'lh']).map(role => {
    const notes = [], parts = bars.map(([at, size], i) => hands.find(h => h.role === role).notes.map(n => ({ ...n, beat: n.beat - at })).filter(n => n.beat > -0.01 && n.beat < (i < bars.length - 1 ? size : extras.last ?? size) - 0.01));
    let from = 0;
    bars.forEach(([, size], i) => { for (const n of parts[i]) notes.push({ beat: from + (onGrid(n.beat) ?? n.beat), dur: n.dur && (onGrid(n.dur) ?? n.dur), midi: n.midi, bar: i + (upbeat ? 0 : 1) }); from += size; });
    const total = from;
    notes.sort((a, b) => a.beat - b.beat || !!a.dur - !!b.dur || (a.dur ? a.midi - b.midi : 0));
    notes.forEach((n, i) => {
      const step = (notes[i + 1]?.midi ?? n.midi) - n.midi, key = keyAt(n.bar), [name] = fixed.find(([a, bar]) => PITCH[a] === n.midi % 12 && (!bar || Number(bar) === n.bar)) || [];
      n.name = name ? name + (Math.floor(n.midi / 12) - 1) : nameOf(spell(n.midi, key.sf, key.minor, Math.abs(step) === 1 ? step : 0));
    });
    // One voice for every line that sounds at the same time.
    const groups = new Map();
    for (const n of notes) if (n.dur) { n.dur = Math.min(n.dur, total - n.beat); const k = `${n.beat.toFixed(3)} ${n.dur.toFixed(3)}`; if (!groups.has(k)) groups.set(k, { beat: n.beat, end: n.beat + n.dur, notes: [] }); groups.get(k).notes.push(n); }
    const voices = [];
    for (const g of [...groups.values()].sort((a, b) => a.beat - b.beat || b.notes.length - a.notes.length || b.notes[0].midi - a.notes[0].midi)) { const v = voices.find(v => v.at(-1).end < g.beat + 1e-3); if (v) v.push(g); else voices.push([g]); }
    const graces = notes.filter(n => !n.dur);
    return voices.map(v => {
      let from = 0, k = 0;
      return line(bars.map(([, size]) => {
        const out = [], stop = from + size;
        let t = from;
        while (t < stop - 1e-3) {
          const g = v[k];
          if (!g || g.beat > stop - 1e-3) { out.push(['r', stop - t]); break; }
          if (g.beat > t + 1e-3) { out.push(['r', g.beat - t]); t = g.beat; }
          if (g.beat > t - 1e-3) for (const n of graces) if (n.name && near(n.beat, t)) { out.push([n.name, 0]); n.name = null; }
          const to = Math.min(g.end, stop), over = g.end > stop + 1e-3, names = [...new Set(g.notes.sort((a, b) => a.midi - b.midi).map(n => n.name))];
          out.push([(names.length > 1 ? `[${names}]` : names[0]) + (over ? '~' : ''), to - t]); t = to;
          if (!over) k++;
        }
        from = stop;
        return out;
      }));
    });
  });
  const [rh, lh] = texts.map(v => (v.length > 1 ? v : v[0]));
  return { time, key, bpm: extras.bpm || Math.round(midi.tempos[0].bpm), rh, ...(lh ? { lh } : {}) };
}

/* --- everything ---------------------------------------------------------------------------------------- */

const [xmlDir, midiDir] = process.argv.slice(2), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!xmlDir || !midiDir) { console.error('node tools/build_songs.mjs <folder with the MusicXML files> <folder with the MIDI files>'); process.exit(1); }
const idOf = title => title.replaceAll('ß', 'ss').normalize('NFD').replace(/[\u0300-\u036f’ʻ']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const made = [], strummed = {};
/** The chords and the level for the guitar. Piano pieces of the list and songs with several barre chords are left out. */
function guitar(id, song) {
  const { shapes } = part(song, analyse(song).chords, skyline((song.parts.find(p => p.role === 'rh') || song.parts[0]).notes)), all = different(shapes);
  if (all.length <= 10 && all.filter(isHard).length < 2) strummed[id] = [levelOf(shapes, beatToSec(song, song.end)), all.map(c => c.name).join(' ')];
}
for (const { id } of LIBRARY) guitar(id, getPiece(id));
function keep(group, title, composer, data, lang) {
  const id = idOf(title), song = fromLibrary({ ...data, id, title, composer });
  analyse(song); if (group !== 'classical') guitar(id, song);
  const key = [].concat(data.key)[0], raw = difficulty(song), level = group === 'classical' ? raw : Math.max(2, raw - 1);      // the held chords in the left hand are easier than they look on paper
  // How it begins, so that the app can find it by humming. Not needed if js/data/themes.js has the tune, and no use if it
  // hardly moves: the repeated chords of the Ballade are found in every other piece.
  const opening = skyline(song.parts.find(p => p.role === 'rh').notes).slice(0, 18), { iv, dt } = contour(opening), moves = new Set(iv).size + new Set(dt).size > 4;
  const tune = moves && !THEMES.some(t => t[0].includes(title)) && line([opening.map((n, i) => [nameOf(n.p), dt[i] ?? n.dur])]);
  made.push({ entry: { id, title, composer, group, level, sf: key.sf, ...(key.minor ? { minor: true } : {}), ...(data.lyrics ? { sing: true } : {}), ...(lang ? { lang } : {}), ...(tune ? { tune } : {}) }, data });
}
for (const [group, file, title, composer, bpm, style, extras = {}] of SONGS) {
  const name = fs.readdirSync(xmlDir).find(f => f === file + '.xml') || fs.readdirSync(xmlDir).find(f => f.startsWith(file));
  if (!name) throw new Error('no file for ' + title);
  let made; try { made = buildSong(path.join(xmlDir, name), extras); } catch (e) { throw new Error(`${title}: ${e.message}`); }
  const { time, key, ...notes } = made;
  keep(group, title, composer, { time, key, bpm, style, ...(extras.canon ? { canon: extras.canon } : {}), ...notes });
}
for (const [own, lang] of [[ENGLISH], [GERMAN, 'de']]) for (const [group, title, composer, key, time, bpm, style, rh, chords, lyrics] of own) keep(group, title, composer, { time, key, bpm, style, ...written(time, rh, chords), lyrics }, lang);
for (const [file, title, composer, key, upbeat, extras = {}] of PIECES) { const { time, key: k, bpm, ...notes } = buildPiece(path.join(midiDir, file + '.mid'), key, upbeat, extras); keep('classical', title, composer, { time, key: k, bpm, style: 'none', ...notes }); }
// Guitar pieces: which string every note is played on, from 0 = low E to 5, in the order of the notes.
const tabs = [];
for (const [file, title, composer, key, upbeat, { strings = [], by, lang, ...extras } = {}] of TABS) {
  const id = 'tab-' + idOf(title), { time, key: k, bpm, rh } = buildPiece(path.join(midiDir, file + '.mid'), key, upbeat, { ...extras, guitar: true }), data = { time, key: k, bpm, style: 'none', rh }, song = fromLibrary({ ...data, id, title, composer }), { notes } = song.parts[0];
  const route = extras.route && list(extras.route);      // the bars as they are counted in the score
  for (const [bar, beat, name, string] of strings) for (const b of song.bars.filter((b, i) => (route ? route[i] : b.index) === bar)) { const n = notes.find(n => near(n.beat, b.beat + beat) && nameOf(n.p) === name); if (!n) throw new Error(`${title}: no ${name} at ${bar}`); n.string = 6 - string; n.fixed = true; }
  const count = notes.length;
  onStrings(song);
  if (song.parts[0].notes.length !== count) throw new Error(`${title}: ${count - song.parts[0].notes.length} notes cannot be played`);
  data.tab = song.parts[0].notes.map(n => n.string).join('');
  const { sf, minor } = [].concat(k)[0];
  tabs.push({ entry: { id, title, composer, group: 'tabs', level: tabLevel(song), sf, ...(minor ? { minor: true } : {}), ...(lang ? { lang } : {}), ...(by ? { by } : {}) }, data });
}
tabs.sort((a, b) => a.entry.level - b.entry.level);

const out = path.join(root, 'songs');
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (f.endsWith('.json') && ![...made, ...tabs].some(m => m.entry.id + '.json' === f)) fs.unlinkSync(path.join(out, f));
for (const { entry, data } of [...made, ...tabs]) fs.writeFileSync(path.join(out, entry.id + '.json'), '{\n' + Object.entries(data).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
const rows = list => list.map(m => '  { ' + Object.entries(m.entry).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v.replaceAll("'", "\\'")}'` : v}`).join(', ') + ' }').join(',\n');
fs.writeFileSync(path.join(root, 'js/data/songs.js'), `/* Songs that are loaded when they are opened, from songs/<id>.json. Written by tools/build_songs.mjs: change them there. */

export const SONGS = [
${rows(made)},
];
/** Pieces for one guitar, in tabs. by = who typeset them and wants to be named. */
export const TABS = [
${rows(tabs)},
];
/** What is fit for the guitar, also of the built-in pieces: how hard it is, and its chords as js/core/guitar.js finds them. */
export const GUITAR = {
${Object.entries(strummed).map(([id, [level, names]]) => `  '${id}': [${level}, '${names}']`).join(',\n')},
};
`);
console.log(`${made.length} songs and ${tabs.length} tabs, ${Math.round([...made, ...tabs].reduce((a, m) => a + JSON.stringify(m.data).length, 0) / 1000)} kB`);
