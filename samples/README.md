# Recorded orchestra samples

This folder holds a curated, phone-sized subset of **VSCO 2 Community Edition** for Michael's Studio Mixer, DJ Studio, and Song Studio.

## Source and license

- Library: VSCO 2 Community Edition (VS Chamber Orchestra), Versilian Studios LLC
- Recorded by Sam Gossner and Simon Dalzell
- Official page: https://versilian-studios.com/vsco-community/
- Download used: https://github.com/sgossner/VSCO-2-CE (master branch WAV files)
- License verified from the downloaded `LICENSE` file and the Versilian Studios page: **CC0 1.0 Universal** (public domain). Redistribution on a public website is allowed.
- Full license text: `LICENSE-VSCO-2-CE.txt`

Hall reverb impulse:

- File: `ir/konsa-hall.mp3`, from `KONSA_HALL_1.wav`
- Collection: Kajahdus, Helsinki Conservatory of Music concert hall
- Source: https://github.com/lehtoroni/kajahdus
- License verified from the repository `LICENSE`: **CC0 1.0 Universal**
- Full license text: `LICENSE-KAJAHDUS.txt`

No samples with a license that forbids public redistribution are included.

## What was kept

The full VSCO library is about 3 GB. This subset keeps a spread of notes, two velocity layers when the library provides them, and round-robin takes when they exist. Files are MP3 so Safari on iPhone can decode them. Apps lazy-load only the instruments a person actually selects.

Instruments:

- Strings: violin section, viola section, cello section, solo violin, solo contrabass (double bass), harp
- Woodwinds: flute, oboe, clarinet, bassoon
- Brass: French horn, trumpet, tenor trombone, tuba
- Percussion: timpani, crash cymbal, suspended cymbal, bass drum, concert snare, triangle, gong
- Keys: upright piano, pipe organ

Articulations, where the library provides them:

- Sustain
- Pizzicato on the string instruments
- Spiccato on the violin section
- Staccato on woodwinds and brass
- Single hits on percussion

## Playback

`orchestra.js` chooses the nearest recorded note, the closest velocity layer, and the next round-robin take. It pans sections across a stage, adds subtle timing and level variation, and can send the sound through the concert-hall impulse. Existing synthesized voices in the three apps are unchanged.

## Limitations

- Notes between recorded pitches are shifted from the nearest sample, so extreme stretches can sound less natural.
- VSCO 2 CE has a solo contrabass, not a full double-bass section.
- Some sustain samples have only one round-robin take.
- Pipe-organ mapping was checked against the recorded pitch because the raw filenames are numbered rather than named.
- The hall impulse is a short concert-hall capture, not a full scoring-stage library.
