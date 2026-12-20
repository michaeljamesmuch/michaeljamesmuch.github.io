# Michael's Studio Mixer

An arthritis-friendly, recording-engineer-style multi-track console for shaping original, copyright-safe basketball slideshow soundtracks at 120 BPM (0.50 seconds per photo).

## What it does

- Six built-in Web Audio stems: Drums, Pads & Strings, Horns & Brass, Rhodes & Keys, Bass, and Percussion & Fills
- Blank Mix for a clean slate, plus the five one-tap style presets
- Step sequencer with Beat and Melody grids, 16 or 32 steps, scale lock, and Quick Fill
- Speak a Beat: microphone count-in, Beatbox Mode, Dot-Dash Mode, sensitivity, and re-analyze
- Assign a vocal rhythm to Drums, Bass, Rhodes & Keys, Horns, Pads, or Percussion, and layer those instruments independently
- Live Drum Pads and an on-screen keyboard with Piano, Organ, Synth, Harpsichord, Rhodes, Bass, Horns, and Pads
- Import WAV/MP3 files onto any track or as an added custom track
- Large volume faders, per-track BPM, mute/solo, and live VU meters
- Master BPM Sync Lock at 120 BPM, with per-track unlock
- Named mix save/load in `localStorage`, including sequencer layers
- Play / Pause / Stop / Loop, beat counter, and a 0.5s photo-cut flash
- Export the current mix, including sequenced instruments, to a normalized WAV (41s or 70s)

## Run locally

```bash
python3 -m http.server 4173
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and press **Play**.

The mixer itself lives in this `mixer/` folder. From the repository root, open [http://127.0.0.1:4173/mixer/](http://127.0.0.1:4173/mixer/).

## Notes

All built-in music is original synthesis. No sample libraries or copyrighted recordings are used.
Microphone recording needs HTTPS or localhost, plus permission on iPhone Safari and desktop Chrome.
