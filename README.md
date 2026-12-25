# Score Quest

A music tutor that runs in the browser and installs on an iPhone. Plain HTML, CSS and JavaScript: no build step, no server, no account.

It starts with one question, "What would you like to learn?", and the first lesson. After that it shows one thing at a time and explains itself on the way: each hint comes once, at the spot it is about, and a new part of the app is offered once a day at most. Nothing is locked. What has not come up yet is under "More".

- **Today**: the next step of a plan of about ten minutes. A tap on the flame shows streak, rank and badges.
- **Play**: sheet music that waits for you, then plays along with a band. Six steps per piece. Input: screen keys, a real piano through the microphone, or a MIDI keyboard (not on iPhone).
- **Guitar**: the other half of Play. Every chord with its fingers, songs that wait until they hear the right one, a tuner, and a minute of changing between two chords.
- **Tabs**: 49 pieces for the guitar, from Greensleeves to Lágrima, and the tune of 140 songs, note by note with the fingers on the neck. Paste a tab from anywhere and it can be played the same way. Your own tabs stay on the device.
- **Songs**: 168 free ones, from first steps to Clair de Lune: classical, folk, oldies, for kids, for Christmas, and 39 of them German. The search finds a title or a composer.
- **Listen**: open a MIDI file and see its key, chords, form and, for about 200 known tunes, its name. Hum to find a tune, name chords live, train your ear.
- **Sing**: find your range, then sing with live pitch feedback and a score. Also along with a YouTube video, or with your own guitar: the chords come by above the notes, with a capo where it makes them easy.
- **Quest**: the original note-reading game, in `quest/`.

Light and dark: the sun or moon at the top right. Until it is tapped, the app follows the device.

## Install on an iPhone

1. Push to GitHub. In the repository: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
2. Open `https://<user>.github.io/Score-Quest/` in Safari.
3. Share, Add to Home Screen, keep "Open as Web App" on.

After the first start it also works offline. 24 songs are built in; the other 144 and the guitar pieces are loaded when you open them and then stay on the device. New versions load in the background and appear the next time the app is opened.

## Develop

    npm start    # http://localhost:8000
    npm test

Opened as a file, `index.html` leads to the reading game, because browsers load modules only from a server.
What a new player sees at first and what comes later is decided in `js/core/guide.js`. New files belong in the list in `sw.js`; a test checks that. `sw.js` keeps whole copies of the app, so old and new files never mix.

`songs/` and `js/data/songs.js` are written by `tools/build_songs.mjs`. It holds the list of songs, the corrections and the address of the sources; the notation is explained in `js/core/song.js`. A new song must be free in Europe and in the USA: all its writers have been dead for 70 years, and it came out before 1931.

## Limits

- Safari has no Web MIDI, so on an iPhone a piano is heard through the microphone.
- YouTube Music has no public interface for apps. Songs play in the official YouTube player, the app cannot read their audio, and it rates only your voice.
- The guitar was tried with six computed guitar sounds, not yet with real ones. Of 960 changes between common chords 955 were heard from a single strum. In the tabs 97 of 100 notes were heard at the first try, on a clean electric guitar 94. A guitar more than about 20 cents out of tune is heard less well. C and C7 are hard to tell apart.
- If you sing and play, strings that sound the wanted note count for your voice as well. A phone close to the mouth helps.
- Tab sites such as Ultimate Guitar and Songsterr do not allow apps to load their tabs. Only what you paste or open yourself gets in. A tab as text says little about the rhythm; where the app has to guess it, it only waits for you and does not judge the time.
- Progress stays on the device. Settings can save a backup.

## Credits

Code: MIT, see `LICENSE`. Sounds: FluidR3_GM by Frank Wen, MIT. Music symbols: Noto Music, SIL Open Font License.

Songs with words: [The Public Domain Song Anthology](https://doi.org/10.18130/V3/C4RD06) by David Berger and Chuck Israels, CC0; the left hand is ours. The German songs, Shenandoah and Drunken Sailor are old tunes, written down for this app in `tools/songs_own.mjs`. Piano pieces: [Mutopia Project](https://www.mutopiaproject.org), only those marked Public Domain, typeset by Bas Wassink, Ying-Chun Liu, Chris Sawer, Keith OHara and others.

Guitar pieces: also from Mutopia, public domain, except 17 by Louie van Bommel and two by Stephen Rhen, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). These name their typesetter in the app; the fingers and some strings and tempos are ours. Lágrima, El Vito and the Study in C: [scores by Conway](https://github.com/yawnoc/guitar), CC0.
