# Score Quest

A story game that teaches you to read and write sheet music on your keyboard,
one classical score at a time. Sibling of [Score Explorer](../Score-Explorer).

A grey fog called the Silence is erasing the scores in the Archive of Lost
Scores. You travel from Mozart's Vienna to Grieg's troll hall and bring each
score back. You play the faded notes on the piano and write the erased ones
on the staff. Then you answer the composer's questions about how the music works.

Like Score Explorer, the whole game is one self-contained HTML file
([`index.html`](index.html)). It has no build step, no dependencies and makes no network requests.

## The levels

| # | Score | Task | New skill |
| --- | --- | --- | --- |
| 1 | Mozart, *Ah vous dirai-je, Maman* K. 265 | read | treble clef, C4-A4, key names shown |
| 2 | Beethoven, *Ode to Joy* (sketch in C) | write | placing notes on the staff |
| 3 | Bach, Prelude in C BWV 846 | read | no key names, B3 below the staff |
| 4 | Pachelbel, Canon in D ground bass | read | bass clef, key signature with 2 sharps |
| 5 | Mozart, *Eine kleine Nachtmusik* K. 525 | read | G major, rests, beams |
| 6 | Brahms, *Wiegenlied* Op. 49/4 | write | 3 flats, 3/4 time, upbeat |
| 7 | Beethoven, *F&uuml;r Elise* WoO 59 | read | accidentals and naturals within the bar |
| 8 | Dvo&#345;&aacute;k, Largo from the *New World* | write | 5 flats, name only, no key shown |
| 9 | Beethoven, Symphony No. 5 | read, timed | grand staff, the clock |
| 10 | Grieg, *In the Hall of the Mountain King* | boss | 5 hearts, accelerating timer, E&#9839; and naturals |
| 11 | The Silence | final boss | random notes on both staves, ledger lines, accidentals |

Every level ends with a replay of the restored music and four analysis
questions. Some are multiple choice: cadences, intervals, Roman numerals,
form, scales, orchestration. Others ask you to play the answer on the
piano, such as the chord in bar 2. Each cleared level opens a Codex entry
with dates, facts and the story behind the piece.

Stars come from first-try accuracy: 3 stars for 95% and 2 stars for 80%.
In boss levels your remaining hearts also count. XP raises your rank from
Page Turner to Maestro.

## Practice Hall

Endless drills outside the story. You pick:

- clef: treble, bass or grand staff
- task: read or write
- key signature
- range: staff only, or with ledger lines
- accidentals
- time limit
- length

The hall records every staff position you read. Positions you miss or read
slowly come up more often, and a colour map shows your weak spots.

## Input

| Source | How |
| --- | --- |
| Computer keyboard | Two rows become white keys: `Z X C V B N M , . /` and `Q W E R T Y U I O P [ ]`. Black keys sit on the row above each one (`S D G H J L ;` and `2 3 5 6 7 9 0 =`). Physical key positions are used, so QWERTZ and AZERTY work; Settings changes the printed labels. |
| Mouse / touch | Click the on-screen piano. In write mode, click the staff. |
| MIDI keyboard | Settings, Connect. Needs Web MIDI (Chrome, Edge). |

The piano shows a 32-key window: C3-G5 for treble, C2-G4 for bass. The
blue strip above it marks where the window sits on an 88-key piano.

### Write mode

| Key | Action |
| --- | --- |
| `up` / `down` | move the pen one staff step |
| `left` / `right` | flat / sharp |
| `Enter` | write the note |
| `Space` | hear the target note again |

### Everywhere

| Key | Action |
| --- | --- |
| `Tab` | hint (costs first-try credit) |
| `Space` | in read mode, replay what you restored so far |
| `1`-`4` | answer analysis questions |
| `Esc` | pause menu, skip dialogue |

## Running

Open `index.html` in any modern browser, or run the launcher:

```sh
./bin/score-quest
```

The launcher opens a WebKitGTK window and falls back to `xdg-open`.
WebKitGTK has no Web MIDI, so use Chrome or Edge for a MIDI keyboard.
Progress is stored in the browser's `localStorage`.

Install `fonts-noto-music` for proper clef glyphs. Without a music font the
game draws the clefs as vectors.

## License

MIT - see [LICENSE](LICENSE).
