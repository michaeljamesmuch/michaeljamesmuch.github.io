# Michael's Studio Mixer

An arthritis-friendly, recording-engineer-style multi-track console for shaping original, copyright-safe basketball slideshow soundtracks at 120 BPM (0.50 seconds per photo).

## What it does

- Six built-in Web Audio stems: Drums, Pads & Strings, Horns & Brass, Rhodes & Keys, Bass, and Percussion & Fills
- Import WAV/MP3 files onto any track or as an added custom track
- Large volume faders, per-track BPM, mute/solo, and live VU meters
- Master BPM Sync Lock at 120 BPM, with per-track unlock
- Five one-tap presets plus named mix save/load in `localStorage`
- Play / Pause / Stop / Loop, beat counter, and a 0.5s photo-cut flash
- Export the current mix to a normalized WAV (41s or 70s)

## Run locally

```bash
python3 -m http.server 4173
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and press **Play**.

## Notes

All built-in music is original synthesis. No sample libraries or copyrighted recordings are used.
