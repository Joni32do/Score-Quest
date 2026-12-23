/* Songs written down for this app: tune, chords and one verse, most of them German. The left hand is added by build_songs.mjs.

   The tunes and the words are free everywhere: every known writer died in 1955 or earlier, the years are in the notes.
   Left out on purpose: "Im Märzen der Bauer" (the words sung today are by Walther Hensel, 1956) and "Hoch auf dem gelben Wagen" (1968).

   Group, title, composer or origin, key, time, beats (quarters) per minute, band, tune, chords, words. Notation: see js/core/song.js;
   the chords start with the first full bar. */

const C = { sf: 0 }, G = { sf: 1 }, D = { sf: 2 }, F = { sf: -1 }, CAROL = 'German carol', FOLK = 'German folk song', RHYME = 'German nursery rhyme';

export const GERMAN = [
  ['christmas', 'O du fröhliche', 'Tune from Sicily', C, [4, 4], 104, 'strings',      // Johannes Daniel Falk 1826, Heinrich Holzschuher 1847
    'g4:2 a4 | g4:1.5 f4:0.5 e4:1 f4 | g4:2 a4 | g4:1.5 f4:0.5 e4:1 f4 | g4:2 g4 | a4 b4:1 c5 | b4:2 a4 | g4:4 | d4:1.5 e4:0.5 d4:1 e4 | f4:1.5 g4:0.5 f4:2 | e4:1.5 f4:0.5 e4:1 f4 | g4:1.5 a4:0.5 g4:2 | ' +
    'c5:1 b4 a4 g4 | c5 a4 g4 f4 | e4:2 d4 | c4:4',
    'C F | C | C F | C | G | D7:2 G:1 C:1 | G D7 | G | G7 | G7 | C | C | C F | F C | C G7 | C',
    'O du fröh-li-che, _ o du se-li-ge, _ gna-den-brin-gen-de Weih-nachts-zeit! Welt _ ging ver-lo- _ ren, Christ _ ist ge-bo- _ ren: Freu- _ e, _ freu-e dich, o Chris-ten-heit!'],
  ['christmas', 'Ihr Kinderlein, kommet', 'Johann Abraham Peter Schulz', C, [2, 4], 84, 'folk',      // 1800; Christoph von Schmid 1854
    'g4:0.5 | g4:1 e4:0.5 g4 | g4:1 e4:0.5 g4 | f4:1 d4:0.5 f4 | e4:1 r:0.5 g4 | g4:1 e4:0.5 g4 | g4:1 e4:0.5 g4 | f4:1 d4:0.5 f4 | e4:1 r:0.5 e4 | ' +
    'd4:1 d4:0.5 d4 | f4:1 f4:0.5 f4 | e4:1 e4:0.5 e4 | a4:1 r:0.5 a4 | g4:1 g4:0.5 g4 | c5:1 g4:0.5 e4 | f4:1 d4:0.5 b3 | c4:1.5',
    'C | C | G7 | C | C | C | G7 | C | G7 | G7 | C | F | C | C | G7 | C',
    'Ihr Kin-der-lein, kom-met, o kom-met doch all! Zur Krip-pe her kom-met in Beth-le-hems Stall, und seht, was in die-ser hoch-hei-li-gen Nacht der Va-ter im Him-mel für Freu-de uns macht!'],
  ['christmas', 'Alle Jahre wieder', 'Friedrich Silcher', C, [4, 4], 92, 'strings',      // 1860; Wilhelm Hey 1854
    'g4:1.5 a4:0.5 g4:1 f4 | e4:2 d4 | c4:1 d4:0.5 e4 f4:1 e4 | d4:3 r:1 | e4 g4 a4 g4 | c5:2 b4:1 a4 | g4 f4:0.5 e4 f4:1 g4 | e4:3 r:1',
    'C:3 G7:1 | C G | C:2 F:1 C:1 | G | C:2 F:1 C:1 | F G | C G7 | C',
    'Al-le Jah-re wie-der kommt das _ Chris-tus-kind auf die Er-de nie-der, _ wo wir _ Men-schen sind.'],
  ['christmas', 'Leise rieselt der Schnee', 'Eduard Ebel', G, [6, 8], 69, 'lullaby',      // 1905
    'b4:1 b4:0.5 a4 b4 a4 | g4:2.5 r:0.5 | g4:1 e4:0.5 g4 f#4 e4 | d4:2.5 r:0.5 | a4 g#4 a4 c5 b4 a4 | g4:2.5 r:0.5 | a4:0.75 e4:0.25 e4:0.5 f#4 e4 f#4 | g4:2.5 r:0.5',
    'G | G | C | G | D7 | G | Am D7 | G',
    'Lei-se rie-selt der Schnee, still und starr liegt der See, weih-nacht-lich glän-zet der Wald: Freu-e dich, Christ-kind kommt bald!'],
  ['christmas', 'Morgen, Kinder, wird’s was geben', 'Carl Gottlieb Hering', F, [2, 4], 84, 'march',      // 1853; Karl Friedrich Splittegarb 1802
    'f4:0.5 f4 f4 c4 | a4 a4 a4 f4 | c5 c5 bb4 bb4 | a4 a4 g4:1 | f4:0.5 f4 f4 c4 | a4 a4 a4 f4 | c5 c5 bb4 bb4 | a4 a4 g4:1 | c5:0.5 c5 a4 f4 | d5 d5 c5:1 | f5:0.75 c5:0.25 a4:0.5 f4 | c5 c5 f4:1',
    'F | F | F C7 | F C | F | F | F C7 | F C | F | Bb F | F | C7 F',
    'Mor-gen, Kin-der, wird’s was ge-ben, mor-gen wer-den wir uns freun! Welch ein Ju-bel, welch ein Le-ben wird in un-serm Hau-se sein! Ein-mal wer-den wir noch wach, hei-ßa, dann ist Weih-nachts-tag!'],
  ['christmas', 'Kling, Glöckchen, klingelingeling', CAROL, F, [2, 4], 84, 'march',      // Karl Enslin 1875
    'c5:1 a4:0.5 bb4 | c5:0.25 d5 c5 d5 c5:1 | bb4 g4:0.5 c5 | a4:2 | g4:0.5 g4 a4 f4 | a4:1 g4 | bb4:0.5 bb4 c5 g4 | bb4:1 a4 | g4:0.5 g4 a4 b4 | c5:1 g4 | a4:0.5 d5 c5 b4 | d5:1 c5 | ' +
    'c5 a4:0.5 bb4 | c5:0.25 d5 c5 d5 c5:1 | bb4 g4:0.5 c5 | a4:2',
    'F | F | C7 | F | C7 F | F C | C7 | C7 F | C G7 | C | Dm G7 | G7 C | F | F | C7 | F',
    'Kling, Glöck-chen, klin-ge-lin-ge-ling, kling, Glöck-chen, kling! Lasst mich ein, ihr Kin-der, ist so kalt der Win-ter, öff-net mir die Tü-ren, lasst mich nicht er-frie-ren! ' +
    'Kling, Glöck-chen, klin-ge-lin-ge-ling, kling, Glöck-chen, kling!'],
  ['christmas', 'Lasst uns froh und munter sein', CAROL, C, [4, 4], 132, 'march',
    'g4:1 g4 g4:0.5 a4 g4 f4 | e4:1 e4 e4 r | f4 f4 f4:0.5 g4 f4 e4 | d4:1 d4 d4 r | c4 d4 e4 f4 | g4:0.5 a4 g4 a4 g4:1 r | c5 g4 g4:0.5 a4 g4 f4 | e4:1 d4 g4 r | c5 g4 g4:0.5 a4 g4 f4 | e4:1 d4 c4 r',
    'C | C | F | G | C | C | C | C:1 G:3 | C | C:1 G7:1 C:2',
    'Lasst uns froh _ und _ mun-ter sein und uns recht _ von _ Her-zen freun! Lus-tig, lus-tig, tra-le-ra-le-ra! Bald ist Ni-ko-laus- _ a-bend da, bald ist Ni-ko-laus- _ a-bend da!'],
  ['christmas', 'Süßer die Glocken nie klingen', 'Tune from Thuringia', C, [6, 8], 78, 'lullaby',      // Friedrich Wilhelm Kritzinger 1890
    'e4:0.75 e4:0.25 e4:0.5 e4 d4 e4 | g4:1 f4:0.5 d4:1.5 | d4:0.75 d4:0.25 d4:0.5 d4 c4 d4 | e4:2.5 r:0.5 | g4:0.75 g4:0.25 g4:0.5 g4 e4 c4 | c5:1 a4:0.5 a4:1.5 | g4:0.75 a4:0.25 g4:0.5 g4 f4 d4 | c4:2.5 r:0.5 | ' +
    'd4:0.75 d4:0.25 d4:0.5 e4 e4 e4 | g4:0.75 f4:0.25 d4:0.5 e4:1.5 | d4:0.75 d4:0.25 d4:0.5 e4 e4 e4 | g4:0.75 f4:0.25 d4:0.5 e4:1.5 | g4:0.75 f4:0.25 e4:0.5 e4 d4 c4 | c5:1.5 a4 | g4:0.75 a4:0.25 g4:0.5 g4 f4 d4 | c4:2.5 r:0.5',
    'C | G7 | G7 | C | C | F | C G7 | C | G7 C | G7 C | G7 C | G7 C | C | F | C G7 | C',
    'Sü-ßer die Glo-cken nie klin- _ gen als zu der Weih- _ nachts-zeit, ’s‿ist, als ob En-ge-lein sin- _ gen wie-der von Frie-den und Freud. ' +
    'Wie sie ge-sun-gen in se-li-ger Nacht, wie sie ge-sun-gen in se-li-ger Nacht, Glo-cken mit hei-li-gem Klang, _ klin-get die Er-de ent-lang!'],
  ['christmas', 'Es ist ein Ros entsprungen', 'Michael Praetorius', F, [4, 4], 100, 'strings',      // 1621
    'c5:2 | c5:1 c5 d5 c5 | c5:2 a4 | bb4 a4:1 g4~ | g4 f4:2 e4:1 | f4:2 c5 | c5:1 c5 d5 c5 | c5:2 a4 | bb4 a4:1 g4~ | g4 f4:2 e4:1 | f4:2 r:1 a4 | g4 e4 f4 d4 | c4:2 r:1 c5 | c5 c5 d5 c5 | c5:2 a4 | bb4 a4:1 g4~ | g4 f4:2 e4:1 | f4:2',
    'F:2 Bb:1 F:1 | C Dm | Bb:2 F:1 C:1 | Gm:1 Dm:1 C:2 | F | F:2 Bb:1 F:1 | C Dm | Bb:2 F:1 C:1 | Gm:1 Dm:1 C:2 | F | Gm:1 Am:1 F:1 G:1 | C | F:2 Bb:1 F:1 | C Dm | Bb:2 F:1 C:1 | Gm:1 Dm:1 C:2 | F',
    'Es ist ein Ros ent-sprun-gen aus ei-ner Wur-zel zart, wie uns die Al-ten sun-gen, von Jes-se kam die Art, und hat ein Blüm-lein bracht mit-ten im kal-ten Win-ter, wohl zu der hal-ben Nacht.'],
  ['christmas', 'Schneeflöckchen, Weißröckchen', FOLK, C, [3, 4], 104, 'waltz',      // Hedwig Haberkern 1901
    'e4:0.5 f4 | g4:1 g4 a4 | d4 d4 d4:0.5 e4 | f4:1 f4 g4 | e4:2 e4:0.5 f4 | g4:1 g4 c5 | b4 a4 g4:0.5 f4 | e4:1 f4 d4 | c4:2',
    'C | G7 | G7 | C | C | G7 | C:1 G7:2 | C',
    'Schnee- _ flöck-chen, Weiß-röck-chen, wann _ kommst du ge-schneit? Du _ wohnst in den Wol-ken, dein _ Weg ist so weit.'],
  ['christmas', 'Kommet, ihr Hirten', 'Bohemian carol', F, [3, 4], 108, 'folk',      // Carl Riedel 1888
    'c5:1 c5:0.5 a4 d5 bb4 | c5:1 c5:0.5 a4 d5 bb4 | c5:1 a4:0.5 c5 g4 a4 | f4:3 | c5:1 c5:0.5 a4 d5 bb4 | c5:1 c5:0.5 a4 d5 bb4 | c5:1 a4:0.5 c5 g4 a4 | f4:3 | ' +
    'f4:1 a4:0.5 f4 a4 c5 | f4:1 a4:0.5 f4 g4 c4 | f4:1 a4:0.5 f4 a4 c5 | f4:1 a4:0.5 f4 g4 c4 | c5:1 a4:0.5 c5 g4 a4 | f4:2 r:1',
    'F:2 Bb:1 | F:2 Bb:1 | F:2 C7:1 | F | F:2 Bb:1 | F:2 Bb:1 | F:2 C7:1 | F | F | F:2 C:1 | F | F:2 C:1 | F:2 C7:1 | F',
    'Kom-met, _ ihr _ Hir-ten, _ ihr _ Män-ner _ und _ Fraun, kom-met, _ das _ lieb-li- _ che _ Kind-lein _ zu _ schaun, Chris-tus, der Herr, ist heu-te ge-bo-ren, den Gott zum Hei-land euch hat er-ko-ren. Fürch-tet _ euch _ nicht!'],
  ['christmas', 'Maria durch ein Dornwald ging', CAROL, { sf: 0, minor: true }, [4, 4], 84, 'strings',
    'e4:1 | a4:1.5 b4:0.5 c5:1 e5 | c5 b4:0.5 a4 b4:2 | c5:1 c5:0.5 c5 d5:2 | e5 r:1 c5:0.5 d5 | e5:1.5 d5:0.5 e5:1 f5:0.5 e5 | d5:1.5 c5:0.5 d5:1 e5:0.5 d5 | c5:1.5 b4:0.5 c5 c5 d5 c5 | b4:1.5 a4:0.5 b4:1 b4 | ' +
    'a4:1.5 b4:0.5 c5:1 e5 | c5:0.5 b4 a4:2',
    'Am | Am E | Am G | C | C | G | Am | E | Am C | Am:0.5 E:0.5 Am:2',
    'Ma-ri-a durch ein Dorn-wald _ ging, Ky-rie e-lei-son. Ma- _ ri-a durch ein _ Dorn-wald ging, der _ hat in sie-ben Jahrn kein Laub ge-tra-gen. Je-sus und Ma-ri- _ a.'],
  ['christmas', 'Still, still, still', 'Carol from Salzburg', C, [2, 4], 84, 'lullaby',      // words as printed in 1865
    'g4:1 c5 | e4 g4 | c4 c4:0.5 e4 | d4:1 d4:0.5 f4 | b3:1 b3:0.5 d4 | c4:2 | r:1 c4 | d4 d4:0.5 e4 | f4:1 d4 | e4 e4:0.5 f4 | g4:1 e4 | d4 d4:0.5 e4 | f4:1 d4 | e4 e4:0.5 f4 | g4:1 e4 | ' +
    'g4 c5 | e4 g4 | c4 c4:0.5 e4 | d4:1 d4:0.5 f4 | b3:1 b3:0.5 d4 | c4:2',
    'C | C | C | G7 | G7 | C | C | G7 | G7 | C | C | G7 | G7 | C | C | C | C | C | G7 | G7 | C',
    'Still, _ still, _ still, weil’s _ Kind-lein _ schla-fen _ will. Ma-ri-a _ tut es nie-der- _ sin-gen, ih-re _ keu-sche Brust dar- _ brin-gen. Still, _ still, _ still, weil’s _ Kind-lein _ schla-fen _ will.'],

  ['folk', 'Die Gedanken sind frei', FOLK, C, [3, 4], 138, 'waltz',
    'g4:0.5 g4 | c5:1 c5 e5:0.5 c5 | g4:2 g4:1 | f4 d4 g4 | e4 c4 g4 | c5 c5 e5:0.5 c5 | g4:2 g4:1 | f4 d4 g4 | e4 c4 c5 | b4 d5 d5 | c5 e5 e5 | b4 d5 d5 | c5 e5 c5 | a4 a4 c5:0.5 a4 | g4:2 g4:0.5 e5 | e5 d5 c5:1 b4 | c5:2',
    'C | C | G7 | C | C | C | G7 | C | G7 | C | G7 | C | F | C | C:1 G7:2 | C',
    'Die Ge-dan-ken sind _ frei, wer kann sie er-ra-ten? Sie flie-hen vor- _ bei wie nächt-li-che Schat-ten. Kein Mensch kann sie wis-sen, kein Jä-ger er-schie-ßen mit Pul-ver und _ Blei: Die Ge-dan- _ ken sind frei!'],
  ['folk', 'Kein schöner Land', 'Anton Wilhelm von Zuccalmaglio', G, [3, 4], 84, 'lullaby',      // 1869
    'd4:0.5 d4 d4 | g4:1 b4 a4:0.5 g4 | a4:1 r:0.5 d4 d4 d4 | g4:1 b4 a4:0.5 g4 | a4:1 r:0.5 b4 g4 a4 | b4 d5 c5 b4 a4 g4 | a4 c5 b4 a4 g4 a4 | b4:1 r:0.5 b4 g4 a4 | b4 d5 c5 b4 a4 g4 | a4 c5 b4 a4 g4 f#4 | g4:1.5',
    'G | D | G | D:1.5 G:1.5 | G | D7 | G | G | D7 | G',
    'Kein schö-ner Land in die-ser Zeit als hier das uns-re weit und breit, wo wir uns fin- _ den wohl un-ter Lin- _ den zur A-bend-zeit, wo wir uns fin- _ den wohl un-ter Lin- _ den zur A-bend-zeit.'],
  ['folk', 'Der Mond ist aufgegangen', 'Johann Abraham Peter Schulz', F, [4, 4], 80, 'strings',      // 1800; Matthias Claudius 1815
    'f4:1 | g4 f4 bb4 a4 | g4:2 f4:1 a4 | a4 a4 d5 c5 | bb4:2 a4:1 a4 | a4 a4 bb4 a4 | g4:3 f4:1 | g4 f4 bb4 a4 | g4:2 f4:1 a4 | a4 a4 d5 c5 | bb4:2 a4:1 a4 | a4 a4 bb4 a4 | g4 g4 f4',
    'C7:1 F:1 Bb:1 F:1 | C7 F | F:2 Bb:1 F:1 | C7 F | F:2 Bb:1 F:1 | C7 | C7:1 F:1 Bb:1 F:1 | C7 F | F:2 Bb:1 F:1 | C7 F | F:2 Bb:1 F:1 | C7:2 F:1',
    'Der Mond ist auf-ge-gan-gen, die gold-nen Stern-lein pran-gen am Him-mel hell und klar. Der Wald steht schwarz und schwei-get, und aus den Wie-sen stei-get der wei-ße Ne-bel wun-der-bar.'],
  ['folk', 'Muss i denn', 'Friedrich Silcher', C, [4, 4], 112, 'folk',      // 1860
    'c4:0.5 d4 | e4:1 e4:0.5 g4 f4:1 f4:0.5 a4 | g4:1 g4:0.5 f4 e4:1 e4 | g4 g4:0.5 f4 e4 e4 e4 g4 | f4:1 f4 d4 g4 | e4:2 r:1 c4:0.5 d4 | e4:1 e4:0.5 g4 f4:1 f4:0.5 a4 | g4:1 g4:0.5 f4 e4:2 | g4:1 g4:0.5 f4 e4:1 e4:0.5 g4 | f4:1 f4 d4 g4 | ' +
    'e4:2 r:1 c4:0.5 e4 | d4:1.5 e4:0.5 f4:1 d4 | e4:1.5 f4:0.5 g4:1 g4:0.5 g4 | a4:1 a4 c5 b4:0.5 a4 | g4:2 r:1 c4:0.5 e4 | g4:1 g4:0.5 a4 g4:1 g4:0.5 c5 | g4:1 g4:0.5 f4 e4:2 | g4:1 g4:0.5 f4 e4:1 e4:0.5 g4 | f4:1 f4 d4 g4 | e4:3',
    'C F | G7 C | G7 C | G7 | C | C F | G7 C | G7 C | G7 | C | G7 | C | F D7 | G | C | G7 C | G7 C | G7 | C',
    'Muss i denn, muss i denn zum _ Städ-te-le hin-aus, Städ-te-le hin-aus, und _ du, mein Schatz, bleibst hier? Wenn i komm, wenn i komm, wenn i wie-der-um komm, wie-der-um komm, kehr i ein, mein Schatz, bei dir. ' +
    'Kann i glei net all-weil bei dir sein, han i doch mei Freud an _ dir. Wenn i komm, wenn i komm, wenn i wie-der-um komm, wie-der-um komm, kehr i ein, mein Schatz, bei dir.'],
  ['folk', 'Wenn ich ein Vöglein wär', FOLK, G, [3, 4], 112, 'waltz',
    'g4:1 g4 g4 | b4:1.5 a4:0.5 g4:1 | b4 b4 b4 | d5:1.5 c5:0.5 b4:1 | d5 c5 b4 | a4:2 r:1 | a4:2 g4:0.5 f#4 | g4:1 a4 b4 | c5:2 b4:0.5 a4 | b4:1 c5 d5 | d5:0.5 c5 b4:1 a4 | g4:2 r:1',
    'G | G | G | G | G | D7 | D7 | G | D7 | G | G:2 D7:1 | G',
    'Wenn ich ein Vög-lein wär und auch zwei Flü-gel hätt, flög ich zu dir. Weil’s a-ber nicht kann sein, weil’s a-ber nicht kann sein, bleib _ ich all-hier.'],
  ['folk', 'Weißt du, wie viel Sternlein stehen', FOLK, F, [3, 4], 88, 'lullaby',      // Wilhelm Hey 1854
    'f4:0.5 g4 | a4:1 a4 bb4:0.5 g4 | d5 c5 c5:1 a4:0.5 c5 | c5 bb4 bb4:1 c5:0.5 bb4 | a4:2 f4:0.5 g4 | a4:1 a4 bb4:0.5 g4 | d5 c5 c5:1 a4:0.5 c5 | c5 bb4 bb4:1 c5:0.5 bb4 | a4:2 c5:0.5 a4 | ' +
    'a4 g4 g4:1 d5:0.5 bb4 | bb4 a4 a4:1 c5:0.5 a4 | a4 g4 g4:1 d5:0.5 bb4 | bb4 a4 a4:1 f4:0.5 g4 | a4:1 a4 bb4:0.5 g4 | d5:1 c5 a4:0.5 c5 | c5 bb4 bb4:1 c5:0.5 bb4 | a4:2',
    'F:2 C7:1 | F | C7 | F | F:2 C7:1 | F | C7 | F | C7 | F | C7 | F | F:2 C7:1 | F | C7 | F',
    'Weißt du, wie viel Stern-lein ste- _ hen an dem blau- _ en Him-mels-zelt? Weißt du, wie viel Wol-ken ge- _ hen weit-hin ü- _ ber al-le Welt? ' +
    'Gott der Herr _ hat sie ge-zäh- _ let, dass ihm auch _ nicht ei-nes feh- _ let an der gan-zen gro-ßen Zahl, _ an der gan- _ zen gro-ßen Zahl.'],
  ['folk', 'Bunt sind schon die Wälder', 'Johann Friedrich Reichardt', G, [6, 8], 88, 'lullaby',      // 1814; Johann Gaudenz von Salis-Seewis 1834
    'g4:1 g4:0.5 g4 f#4 g4 | a4:1.5 g4 | b4:1 b4:0.5 b4 a4 b4 | c5:1.5 b4 | a4:1 a4:0.5 g4 b4 c#4 | d4:1.5 r | b4:1 a4:0.5 g4:1 f#4:0.5 | e4:1.5 e4 | c5:1 b4:0.5 a4 b4 g4 | f#4:1.5 f#4 | g4:0.5 b4 d5 d4 e4 f#4 | g4:1.5 r',
    'G | D7 G | G | D7 G | D A7 | D | G Em | C | Am | D7 | G D7 | G',
    'Bunt sind schon _ die Wäl-der, gelb die Stop- _ pel-fel-der, und der Herbst _ be-ginnt. Ro-te Blät-ter fal-len, grau-e Ne- _ bel wal-len, küh- _ ler weht _ der Wind.'],
  ['folk', 'Der Mai ist gekommen', 'Justus Wilhelm Lyra', C, [3, 4], 126, 'waltz',      // 1882; Emanuel Geibel 1884
    'c4:0.5 d4 | e4:1 e4:1.5 f4:0.5 | a4:1 g4:1.5 e4:0.5 | g4:0.75 f4:0.25 f4:1 g4 | e4:2 c4:0.5 d4 | e4:1 e4:1.5 f4:0.5 | a4:1 g4:1.5 e4:0.5 | g4:0.75 f4:0.25 f4:1 g4 | e4:2 e4:0.75 e4:0.25 | ' +
    'd4:1 g4:1.5 g4:0.5 | f#4:1 a4:1.5 a4:0.5 | d5:0.75 c5:0.25 b4:0.75 a4:0.25 g4:0.75 f#4:0.25 | g4:2 g4:0.5 f4 | e4:0.75 e4:0.25 e4:1.5 f4:0.5 | a4:1 g4:1.5 e4:0.5 | g4:0.75 f4:0.25 f4:1 g4 | e4:2',
    'C | F:1 C:2 | G7 | C | C | F:1 C:2 | G7 | C | G | D7 | G:2 D7:1 | G7 | C | F:1 C:2 | G7 | C',
    'Der _ Mai ist ge-kom-men, die Bäu-me schla-gen aus, da _ blei-be, wer Lust hat, mit Sor- _ gen zu Haus! Wie die Wol-ken dort wan-dern am himm- _ li- _ schen _ Zelt, so _ steht auch mir der Sinn in die wei-te, wei-te Welt!'],
  ['folk', 'Ade zur guten Nacht', FOLK, D, [4, 4], 108, 'folk',
    'a3:1 | d4:2 e4:1 g4 | f#4 f#4:0.5 e4 d4:1 e4 | f#4:2 g4:1 b4 | a4 a4:0.5 g4 f#4:1 a4 | a4 g4:0.5 f#4 g4:1 a4 | f#4:2 r:1 a4 | f#4:2 a4:1 d5 | b4 b4:0.5 a4 g4:1 g4 | e4:2 g4:1 b4 | a4 a4:0.5 g4 f#4:1 a4 | a4 g4:0.5 f#4 g4:1 a4 | f#4:3',
    'D A7 | D | D G | D | A7 | D | D | G | Em | D | A7 | D',
    'A-de zur _ gu-ten _ Nacht! Jetzt wird der _ Schluss ge- _ macht, dass ich muss _ schei- _ den. Im Som-mer, da wächst der _ Klee, im Win-ter, da schneit’s den _ Schnee, da komm ich _ wie- _ der.'],
  ['folk', 'Im schönsten Wiesengrunde', FOLK, C, [4, 4], 92, 'folk',      // Wilhelm Ganzhorn 1880
    'c4:0.5 e4 | g4:1.5 a4:0.5 g4:1 f4 | e4:1.5 d4:0.5 c4:1 g4 | a4 g4 f4 e4 | d4:2 r:1 g4 | g4 g4 g4 c5 | c5:2 a4:1 d5 | c5:2 b4 | c5 r:1 g4:0.5 e4 | e4:0.75 d4:0.25 d4:2 a4:0.5 f4 | f4:0.75 e4:0.25 e4:2 c4:0.5 e4 | ' +
    'g4:1 g4 g4 c5 | c5:2 a4:1 d5 | c5:2 b4 | c5:3',
    'C | C | F C | G | C | F | C G7 | C | G7 | C | C | F | C G7 | C',
    'Im _ schöns-ten Wie-sen-grun- _ de ist mei-ner Hei-mat Haus; da zog ich man-che Stun-de ins Tal hin-aus. Dich, mein stil-les Tal, grüß ich tau-send-mal! Da _ zog ich man-che Stun-de ins Tal hin-aus.'],
  ['folk', 'Heidenröslein', 'Heinrich Werner', C, [6, 8], 90, 'lullaby',      // 1833; Johann Wolfgang von Goethe 1832
    'e4:1 e4:0.5 g4:0.75 f4:0.25 e4:0.5 | d4:1 d4:0.5 d4:1.5 | e4:1 e4:0.5 f4 g4 a4 | a4:1.5 g4:1 r:0.5 | g4:1 f4:0.5 e4:1 e4:0.5 | e4:1 d4:0.5 c4:1.5 | c4:1 c4:0.5 c4 d4 e4 | f4:1 e4:0.5 d4:1 r:0.5 | e4:1 e4:0.5 g4:0.75 f4:0.25 e4:0.5 | ' +
    'e4:1.5 d4:1 r:0.5 | e4:1 g4:0.5 a4:1 a4:0.5 | g4 a4 b4 c5:1.5 | c5:1 a4:0.5 g4:1 e4:0.5 | d4:0.75 e4:0.25 d4:0.5 c4:1.5',
    'C | G | C F | F C | C | G7 C | C | G7 | C | C G | C F | G7 C | F C | G7 C',
    'Sah ein Knab _ ein Rös-lein stehn, Rös-lein auf _ der Hei-den, war so jung und mor-gen-schön, lief er schnell, _ es nah zu sehn, sah’s mit vie- _ len Freu-den. Rös-lein, Rös-lein, Rös- _ lein rot, Rös-lein auf der Hei- _ _ den.'],

  ['kids', 'Alle meine Entchen', RHYME, C, [4, 4], 144, 'march',
    'c4:1 d4 e4 f4 | g4:2 g4 | a4:1 a4 a4 a4 | g4:4 | a4:1 a4 a4 a4 | g4:4 | f4:1 f4 f4 f4 | e4:2 e4 | d4:1 d4 d4 d4 | c4:4',
    'C | C | F | C | F | C | G7 | C | G7 | C',
    'Al-le mei-ne Ent-chen schwim-men auf dem See, schwim-men auf dem See, Köpf-chen in das Was-ser, Schwänz-chen in die Höh.'],
  ['kids', 'Hänschen klein', RHYME, C, [4, 4], 152, 'march',      // Franz Wiedemann 1882
    'g4:1 e4 e4:2 | f4:1 d4 d4:2 | c4:1 d4 e4 f4 | g4 g4 g4:2 | g4:1 e4 e4:2 | f4:1 d4 d4:2 | c4:1 e4 g4 g4 | c4:4 | d4:1 d4 d4 d4 | d4 e4 f4:2 | e4:1 e4 e4 e4 | e4 f4 g4:2 | g4:1 e4 e4:2 | f4:1 d4 d4:2 | c4:1 e4 g4 g4 | c4:4',
    'C | G7 | C | C | C | G7 | C G7 | C | G7 | G7 | C | C | C | G7 | C G7 | C',
    'Häns-chen klein ging al-lein in die wei-te Welt hin-ein. Stock und Hut steht ihm gut, ist gar wohl-ge-mut. A-ber Mut-ter wei-net sehr, hat ja nun kein Häns-chen mehr! Da be-sinnt sich das Kind, läuft nach Haus ge-schwind.'],
  ['kids', 'Alle Vögel sind schon da', FOLK, C, [4, 4], 138, 'march',      // Hoffmann von Fallersleben 1874
    'c4:1.5 e4:0.5 g4:1 c5 | a4 c5:0.5 a4 g4:2 | f4:1.5 g4:0.5 e4:1 c4 | d4:2 c4:1 r | g4 g4 f4 f4 | e4 g4:0.5 e4 d4:2 | g4:1 g4 f4 f4 | e4 g4:0.5 e4 d4:2 | c4:1.5 e4:0.5 g4:1 c5 | a4 c5:0.5 a4 g4:2 | f4:1.5 g4:0.5 e4:1 c4 | d4:2 c4:1 r',
    'C | F C | G7 C | G7 C | C G7 | C G | C G7 | C G | C | F C | G7 C | G7 C',
    'Al-le Vö-gel sind schon _ da, al-le Vö-gel, al-le! Welch ein Sin-gen, Mu-si- _ ziern, Pfei-fen, Zwit-schern, Ti-ri- _ liern! Früh-ling will nun ein-mar- _ schiern, kommt mit Sang und Schal-le.'],
  ['kids', 'Kommt ein Vogel geflogen', FOLK, C, [3, 4], 120, 'waltz',      // Adolf Bäuerle 1859
    'e4:0.5 f4 | g4:1 e4 e4 | e4 d4 d4:0.5 e4 | f4:1 d4 d4:0.5 a4 | g4:1 r e4:0.5 f4 | g4:1 e4 e4 | e4 d4 d4:0.5 e4 | f4:1 b3 b3 | c4:2',
    'C | G7 | G7 | C | C | G7 | G7 | C',
    'Kommt ein Vo-gel ge-flo-gen, setzt sich nie-der auf mein’ Fuß, hat ein’ Zet-tel im Schna-bel, von der Mut-ter ein’ Gruß.'],
  ['kids', 'Summ, summ, summ', 'Tune from Bohemia', C, [4, 4], 152, 'march',      // Hoffmann von Fallersleben 1874
    'g4:2 f4 | e4 r | d4:1 e4 f4 d4 | c4:2 r | e4:1 f4 g4 e4 | d4 e4 f4 d4 | e4 f4 g4 e4 | d4 e4 f4 d4 | g4:2 f4 | e4 r | d4:1 e4 f4 d4 | c4:2 r',
    'C G7 | C | G7 | C | C | G7 | C | G7 | C G7 | C | G7 | C',
    'Summ, summ, summ! Bien-chen, summ he-rum! Ei, wir tun dir nichts zu Lei-de, flieg nur aus in Wald und Hei-de! Summ, summ, summ! Bien-chen, summ he-rum!'],
  ['kids', 'Der Kuckuck und der Esel', 'Carl Friedrich Zelter', C, [4, 4], 156, 'march',      // 1832; Hoffmann von Fallersleben 1874
    'g4:1 | e4 g4 e4 g4 | f4 f4 r f4 | d4 f4 d4 f4 | e4:2 r:1 g4:0.5 f4 | e4:1 e4 e4 e4 | f4 f4 r f4:0.5 e4 | d4:1 d4 d4 d4 | e4 e4 r c4 | c4 d4 e4 f4 | g4:1.5 a4:0.5 g4:1 f4 | e4 e4 d4 d4 | c4:3',
    'C | Dm | G7 | C | C | Dm | G7 | C | C | C | C G7 | C',
    'Der Ku-ckuck und der E-sel, die hat-ten ei-nen Streit, wer _ wohl am bes-ten sän-ge, wer _ wohl am bes-ten sän-ge zur schö-nen Mai-en-zeit, _ _ zur schö-nen Mai-en-zeit.'],
  ['kids', 'Fuchs, du hast die Gans gestohlen', FOLK, C, [4, 4], 152, 'march',      // Ernst Anschütz 1861
    'c4:1 d4 e4 f4 | g4 g4 g4 g4 | a4 f4 c5 a4 | g4:4 | a4:1 f4 c5 a4 | g4:4 | g4:1 f4 f4 f4 | f4 e4 e4 e4 | e4 d4 e4 d4 | c4 e4 g4:2 | g4:1 f4 f4 f4 | f4 e4 e4 e4 | e4 d4 e4 d4 | c4:4',
    'C | C | F | C | F | C | G7 | C | G7 | C | G7 | C | G7 | C',
    'Fuchs, du hast die Gans ge-stoh-len, gib sie wie-der her, gib sie wie-der her, sonst wird dich der Jä-ger ho-len mit dem Schieß-ge-wehr, _ _ sonst wird dich der Jä-ger ho-len mit dem Schieß-ge-wehr.'],
  ['kids', 'Ein Vogel wollte Hochzeit machen', FOLK, G, [2, 4], 88, 'folk',
    'b4:0.5 | d5 b4 d5 b4 | c5 a4 c5 a4 | b4 g4 d5 b4 | a4 d5 d5 d5:0.25 b4 | g4:0.5 g4 g4 d5:0.25 b4 | a4:0.5 a4 a4 d5:0.25 c5 | b4:0.5 g4 a4 f#4 | g4:1.5',
    'G | D7 | G | D7 | G | D7 | G D7 | G',
    'Ein Vo-gel woll-te Hoch-zeit ma-chen in dem grü-nen Wal- _ de. Fi-di-ral-la-la, fi-di-ral-la-la, fi-di-ral-la-la-la-la.'],
  ['kids', 'Auf der Mauer, auf der Lauer', RHYME, C, [2, 4], 96, 'march',
    'c4:0.5 c4 c4 d4 | e4 e4 e4 e4 | d4 c4 d4 e4 | c4:1 c4 | e4:0.5 e4 e4 f4 | g4 g4 g4 g4 | f4 e4 f4 g4 | e4:1 e4 | g4:0.5 g4 g4 g4 | a4 a4 a4:1 | f4:0.5 f4 f4 f4 | g4 g4 g4:1 | c4:0.5 c4 c4 d4 | e4 e4 e4 e4 | d4 c4 d4 e4 | c4:1 c4',
    'C | C | G7 | C | C | C | G7 | C | C | F | G7 | C | C | C | G7 | C',
    'Auf der Mau-er, auf der Lau-er sitzt ’ne klei-ne Wan-ze. Auf der Mau-er, auf der Lau-er sitzt ’ne klei-ne Wan-ze. Seht euch nur die Wan-ze an, wie die Wan-ze tan-zen kann! Auf der Mau-er, auf der Lau-er sitzt ’ne klei-ne Wan-ze.'],
  ['kids', 'Ich geh mit meiner Laterne', RHYME, G, [6, 8], 126, 'lullaby',
    'd4:0.5 | g4:1 g4:0.5 b4 g4 b4 | d5:1.5 b4:1 g4:0.5 | a4 a4 a4 a4 b4 a4 | g4:1.5 r:1 d4:0.5 | g4:1 g4:0.5 b4 g4 b4 | d5:1.5 b4:1 g4:0.5 | a4:1 a4:0.5 a4 b4 a4 | g4:1.5 r:1 b4:0.5 | ' +
    'd5:1 b4:0.5 g4:1 b4:0.5 | d5:1 b4:0.5 g4:1 g4:0.5 | a4 a4 a4 a4 b4 a4 | g4:1.5 r:1 b4:0.5 | d5:1 b4:0.5 g4:1 b4:0.5 | d5:1 b4:0.5 g4:1 g4:0.5 | a4 a4 a4 a4 b4 a4 | g4:2.5',
    'G | G | D7 | G | G | G | D7 | G | G | G | D7 | G | G | G | D7 | G',
    'Ich geh mit mei-ner La-ter-ne und mei-ne La-ter-ne mit mir. Dort o-ben leuch-ten die Ster-ne, hier un-ten, da leuch-ten wir. ' +
    'Mein Licht ist aus, ich geh nach Haus, ra-bim-mel, ra-bam-mel, ra-bum. Mein Licht ist aus, ich geh nach Haus, ra-bim-mel, ra-bam-mel, ra-bum.'],
  ['kids', 'Grün, grün, grün sind alle meine Kleider', FOLK, G, [2, 4], 104, 'march',
    'g4:1 g4 | a4 a4 | f#4:0.5 f#4 e4 f#4 | g4:1 d4 | g4 g4 | a4 a4 | f#4:0.5 f#4 e4 f#4 | g4:1 r | b4 b4:0.5 d5 | c5:1 c5 | a4:0.5 a4 a4 c5 | b4:1 b4 | g4 g4 | a4 a4 | f#4 e4:0.5 f#4 | g4:1 r',
    'G | D7 | D7 | G | G | D7 | D7 | G | G | C | D7 | G | G | D7 | D7 | G',
    'Grün, grün, grün sind al-le mei-ne Klei-der, grün, grün, grün ist al-les, was ich hab. Da-rum _ lieb ich al-les, was so grün ist, weil mein Schatz ein Jä-ger _ ist.'],
];

export const ENGLISH = [
  ['folk', 'Shenandoah', 'American folk song', F, [4, 4], 80, 'strings',
    'c4:1 | f4:0.5 f4 f4:1.5 g4:0.5 a4 bb4 | d5 c5:2.5 f5:0.5 e5 | d5:2.5 c5:0.5 d5 c5 | a4 c5:2.5 c5:1 | d5:0.5 d5 d5:1.5 a4:0.5 c5 a4 | g4 f4:2.5 g4:1 | a4:2.5 f4:0.5 a4:0.75 d5:0.25 | c5:2.5 f4:0.5 f4:0.75 g4:0.25 | a4:3 g4:1 | g4:0.5 f4:2.5',
    'F | F | Bb | F | Dm | Bb | F | C:3 F:1 | Dm:3 C:1 | F',
    'Oh, Shen-an-doah, I long to hear you, far a-way, you roll-ing riv-er! Oh, Shen-an-doah, I long to see you, a-way, I’m bound a-way, a-cross the wide Mis-sou-ri.'],
  ['folk', 'Drunken Sailor', 'Sea shanty', { sf: 0, minor: true }, [2, 4], 96, 'march',
    'e5:0.5 e5:0.25 e5 e5:0.5 e5:0.25 e5 | e5:0.5 a4 c5 e5 | d5 d5:0.25 d5 d5:0.5 d5:0.25 d5 | d5:0.5 g4 b4 d5 | e5 e5:0.25 e5 e5:0.5 e5:0.25 e5 | e5:0.5 f#5 g5 a5 | g5 e5 d5 b4 | a4:1 a4',
    'Am | Am | G | G | Am | Am | G | Am',
    'What shall we do with the drunk-en sail-or, what shall we do with the drunk-en sail-or, what shall we do with the drunk-en sail-or, ear-ly in the morn-ing?'],
];
