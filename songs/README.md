# Michael's Song Studio

A 100% client-side, zero-dependency song generator at `/songs/`. It follows a Soundraw-style flow: pick genre, mood, tempo, and length, preview several original songs, then edit blocks and layers.

## What it does

- Create panel with genre blending, mood, BPM, and length from 10 seconds to 5 minutes, including 15s / 30s / 60s / 2 min / 3 min slideshow presets
- Rule-based composition: chord progressions, intro / build / main / breakdown / outro, fills, and a clean ending at the requested length
- Block editor for energy (Low / Medium / High), add, delete, duplicate, and reorder
- Layer mixer for Melody, Chords / Harmony, Bass, Drums, and Fills. Level, On/Off, and instrument are global for the whole song; block energy still changes how busy each section is
- Key lower / higher and tempo rebuilds
- Play, normalized WAV download, optional stem WAVs, and one-tap Send to Studio Mixer or DJ Studio through the shared IndexedDB bridge
- Save and load songs in `localStorage`

## Run locally

```bash
python3 -m http.server 4173
```

Open [http://127.0.0.1:4173/songs/](http://127.0.0.1:4173/songs/). Studio Mixer is at `/mixer/`. DJ Studio is at `/dj/`.

## Notes

Synthesized instruments stay original Web Audio. Cinematic, ambient, and choral songs can use recorded VSCO 2 Community Edition orchestra sounds from `../samples/` (CC0). See `../samples/README.md`.

On desktop Chrome or Edge, tap **Use Full Orchestra Library (PC)** and choose the VSCO-2-CE folder on the computer. iPhone keeps the website orchestra samples.
