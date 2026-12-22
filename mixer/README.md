# Michael's Studio Mixer

An arthritis-friendly, recording-engineer-style multi-track console for shaping original, copyright-safe basketball slideshow soundtracks at 120 BPM (0.50 seconds per photo).

## What it does

- Six built-in Web Audio stems: Drums, Pads & Strings, Horns & Brass, Rhodes & Keys, Bass, and Percussion & Fills
- Blank Mix for a clean slate, plus the five one-tap style presets
- Step sequencer with an 8-row Beat Grid (Kick, Snare, Hi-Hat, Tom/Clap, Conga, Heavy Cymbal, Triangle, Shaker) plus stackable Instrument Tracks (Track 2, Track 3, Track 4, and more) with 16 or 32 steps, scale lock, and Quick Fill
- Each stacked track has its own voice, mute, solo, clear, Hold Connected Notes, Drive %, and a matching mixing-desk channel
- Hold Connected Notes ties neighboring boxes on the same row into one unbroken sustained tone
- Synth wheels for Distortion / Drive, Pitch Bend, and Wobble / Mod, plus per-track Drive
- Speak a Beat: microphone count-in, Beatbox Mode, Dot-Dash Mode, sensitivity, and re-analyze
- Assign a vocal rhythm to Drums, Bass, Rhodes & Keys, Horns, Pads, Percussion, or any stacked instrument track
- Live Drum Pads in a 4×2 grid for all 8 Beat Grid voices, plus an on-screen keyboard with Piano, Organ, Synth, Harpsichord, Rhodes, Bass, Horns, Pads, Marimba, Saxophone, Trumpet, Vibraphone, and Plucked Guitar
- Ambient Wave Pad with four assignable slots (Wave 1–4). Each slot keeps its own voice, root, range, glide, Trance Pulse, and recorded motion curve, and populated slots get their own Mixing desk channel so Ocean Waves, Large Choir, Theremin, Mellotron, Wind in Leaves, House Trance, and Goa Trance can play together. The default root is C4 so the ±1 octave pad stays audible on iPhone speakers, and Theremin plus Glass Armonica sing one octave higher in their natural register
- Ambient Wave voices grouped as Pads, Trance & EDM, Human Choir, Historic, and Nature: Warm Organ, Analog Synth, Lush Pad, Ambient Strings, Space Choir, Goa Trance, House Trance, Progressive EDM, Deep House, Electro EDM, Future Bass, Harmonizing Trio, Small Choir, Large Choir, Theremin, Ondes Martenot, Trautonium, Glass Armonica, Mellotron, Wind in Leaves, and Ocean Waves on a glowing XY square. Drag up/down for seamless pitch waves, choir glides, Historic instrument glides, wind gusts, or ocean swell-and-recede. Drag left/right for analog filter shimmer, club filter sweeps, Future Bass wobble depth, human choir vowels from oo to oh to ah to eh, Theremin volume and hand-vibrato, Ondes Martenot Palme / Metallic shimmer, Trautonium reed-to-noir formants, Glass Armonica crystal overtones, Mellotron flute-to-strings morph, woodland-to-leaf wind, or offshore rumble to shoreline foam. Hold Tone, Smooth vs Scale Glide, optional Trance Pulse locked to Master BPM, and Record Wave loops of 2, 4, or 8 bars that replay with the mix
- Live Mixdown: record a 41s, 70s, or Free Run fader performance, replay it with Play Automated Mix, save it with the custom mix, and export the exact slider ride to WAV
- Import WAV/MP3 files onto any track or as an added custom track
- DJ / Imported Audio track with one-tap import from DJ Studio at `../dj/`, plus Send to DJ Studio from mix export and Live Mixdown
- Large volume faders, per-track BPM, mute/solo, and live VU meters
- Desktop / PC layout fills a widescreen monitor, with every Mixing Desk channel in one horizontal console row and tall vertical faders
- Master BPM Sync Lock at 120 BPM, with per-track unlock
- Named mix save/load in `localStorage`, including all 8 Beat Grid rows, stacked instrument tracks, voices, sustain, drive, all four Ambient Wave slots, and Live Mixdown fader automation. Older single-wave mixes still load cleanly.
- Play / Pause / Stop / Loop, beat counter, and a 0.5s photo-cut flash
- Export the current mix, including stacked instruments, tied notes, drive, recorded Ambient Wave pitch/filter automation, and an optional Live Mixdown fader ride, to a normalized WAV (41s or 70s)

## Run locally

```bash
python3 -m http.server 4173
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and press **Play**.

The mixer itself lives in this `mixer/` folder. From the repository root, open [http://127.0.0.1:4173/mixer/](http://127.0.0.1:4173/mixer/). DJ Studio lives at [http://127.0.0.1:4173/dj/](http://127.0.0.1:4173/dj/). Song Studio lives at [http://127.0.0.1:4173/songs/](http://127.0.0.1:4173/songs/).

## Notes

Synthesized voices stay original. Recorded orchestra instruments come from VSCO 2 Community Edition (CC0) in `../samples/`, and they load only when selected. See `../samples/README.md` for the source, license, and instrument list.

On desktop Chrome or Edge, tap **Use Full Orchestra Library (PC)** and choose the VSCO-2-CE folder on the computer. iPhone keeps the website orchestra samples.
Microphone recording needs HTTPS or localhost, plus permission on iPhone Safari and desktop Chrome.
