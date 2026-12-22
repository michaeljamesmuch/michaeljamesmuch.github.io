# Michael's DJ Studio

A 100% client-side, zero-dependency DJ app for dual-deck mixing, live pads, and WAV recording. It lives at `/dj/` and shares a same-origin IndexedDB bridge with Studio Mixer at `/mixer/`.

## What it does

- Dual decks (A and B) with Play/Pause, Cue/Restart, Loop, spinning platter, waveform scrubber, Tempo/Rate, Sync to Master BPM, 3-band EQ, filter sweep, and deck volume
- Equal-power center crossfader
- Built-in library of original Web Audio beats, basslines, FX, and hits — no sample files
- Load a local `.wav`, `.mp3`, `.m4a`, or `.ogg` file onto either deck
- Load a Studio Mixer export or a previous DJ recording from the shared IndexedDB bridge
- Color-coded pad banks: looping Beats and Bass & Melodic (synced to Master BPM) plus one-shot FX and Hits
- Record Set captures the live master output to a normalized 16-bit stereo WAV
- Recorded mixes can be previewed, downloaded, sent to Studio Mixer, loaded back onto a deck, or deleted
- iPhone Safari audio unlock: synchronous `AudioContext` resume, `navigator.audioSession.type = "playback"`, silent unlock buffer, and re-arming on `visibilitychange`

## Run locally

```bash
python3 -m http.server 4173
```

Open [http://127.0.0.1:4173/dj/](http://127.0.0.1:4173/dj/) and tap Play on a deck.

Studio Mixer is at [http://127.0.0.1:4173/mixer/](http://127.0.0.1:4173/mixer/). Song Studio is at [http://127.0.0.1:4173/songs/](http://127.0.0.1:4173/songs/).

## Notes

Built-in beats and basslines stay original synthesis. The Recorded Orchestra pad bank uses CC0 VSCO 2 Community Edition samples from `../samples/`. The mixer bridge uses IndexedDB on this origin only.

On desktop Chrome or Edge, tap **Use Full Orchestra Library (PC)** and choose the VSCO-2-CE folder on the computer. iPhone keeps the website orchestra samples.
