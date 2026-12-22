/* Rule-based procedural composition for Michael's Song Studio. No samples. */
(function (global) {
  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const LAYER_IDS = ["melody", "chords", "bass", "drums", "fills"];
  const ENERGY_IDS = ["low", "medium", "high"];
  const MIN_LENGTH = 10;
  const MAX_LENGTH = 300;
  const TARGET_BLOCK = 8;

  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
  };

  const GENRES = [
    { id: "goa", name: "Goa Trance", bpm: 140, scale: "phrygian", drums: "goa", bass: "acid", chords: "goaPad", melody: "goaLead", fills: "goaFills" },
    { id: "house", name: "House", bpm: 124, scale: "mixolydian", drums: "house", bass: "houseBass", chords: "stab", melody: "rhodes", fills: "houseFills" },
    { id: "edm", name: "EDM", bpm: 128, scale: "minor", drums: "edm", bass: "edmBass", chords: "future", melody: "edmLead", fills: "edmFills" },
    { id: "ambient", name: "Ambient", bpm: 78, scale: "lydian", drums: "ambient", bass: "recBass", chords: "recStrings", melody: "recFlute", fills: "air" },
    { id: "cinematic", name: "Cinematic / Orchestral", bpm: 88, scale: "minor", drums: "orchPerc", bass: "recBass", chords: "recStrings", melody: "recViolin", fills: "orchHits" },
    { id: "lofi", name: "Lo-Fi", bpm: 84, scale: "dorian", drums: "lofi", bass: "softBass", chords: "rhodes", melody: "rhodes", fills: "lofiFills" },
    { id: "hiphop", name: "Hip-Hop", bpm: 92, scale: "minor", drums: "boom", bass: "softBass", chords: "rhodes", melody: "sax", fills: "boomFills" },
    { id: "progressive", name: "Progressive", bpm: 126, scale: "minor", drums: "house", bass: "houseBass", chords: "pad", melody: "goaLead", fills: "edmFills" },
    { id: "deephouse", name: "Deep House", bpm: 120, scale: "dorian", drums: "house", bass: "houseBass", chords: "rhodes", melody: "rhodes", fills: "houseFills" },
    { id: "breakbeat", name: "Breakbeat", bpm: 132, scale: "minor", drums: "break", bass: "edmBass", chords: "stab", melody: "edmLead", fills: "breakFills" },
    { id: "funk", name: "Funk", bpm: 110, scale: "mixolydian", drums: "funk", bass: "houseBass", chords: "stab", melody: "sax", fills: "funkFills" },
    { id: "choral", name: "Choral Ambient", bpm: 72, scale: "major", drums: "ambient", bass: "recBass", chords: "recOrgan", melody: "choirLead", fills: "orchHits" },
  ];

  const MOODS = [
    { id: "happy", name: "Happy", mark: "☀", scale: "major", energyBias: 1, progressions: [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4]] },
    { id: "calm", name: "Calm", mark: "☾", scale: "major", energyBias: -1, progressions: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 4, 5, 3]] },
    { id: "sad", name: "Sad", mark: "☂", scale: "minor", energyBias: -1, progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6]] },
    { id: "energetic", name: "Energetic", mark: "⚡", scale: "minor", energyBias: 1, progressions: [[0, 6, 5, 6], [0, 3, 4, 0], [0, 5, 6, 4]] },
    { id: "epic", name: "Epic", mark: "▲", scale: "minor", energyBias: 1, progressions: [[0, 5, 2, 6], [0, 3, 0, 4], [0, 6, 3, 4]] },
    { id: "dreamy", name: "Dreamy", mark: "✧", scale: "lydian", energyBias: 0, progressions: [[0, 2, 5, 3], [0, 4, 5, 2], [0, 3, 5, 1]] },
  ];

  const INSTRUMENTS = {
    melody: [
      { id: "goaLead", name: "Goa Lead" },
      { id: "edmLead", name: "EDM Lead" },
      { id: "choirLead", name: "Choir Lead" },
      { id: "theremin", name: "Theremin" },
      { id: "rhodes", name: "Rhodes" },
      { id: "sax", name: "Saxophone" },
      { id: "marimba", name: "Marimba" },
      { id: "recViolin", name: "Recorded Violin Section" },
      { id: "recSoloViolin", name: "Recorded Solo Violin" },
      { id: "recFlute", name: "Recorded Flute" },
      { id: "recOboe", name: "Recorded Oboe" },
      { id: "recClarinet", name: "Recorded Clarinet" },
      { id: "recTrumpet", name: "Recorded Trumpet" },
      { id: "recHorn", name: "Recorded French Horn" },
      { id: "recPiano", name: "Recorded Upright Piano" },
      { id: "recHarp", name: "Recorded Harp" },
    ],
    chords: [
      { id: "strings", name: "Ambient Strings" },
      { id: "choir", name: "Large Choir" },
      { id: "pad", name: "Lush Pad" },
      { id: "goaPad", name: "Goa Pad" },
      { id: "rhodes", name: "Rhodes" },
      { id: "organ", name: "Warm Organ" },
      { id: "spaceChoir", name: "Space Choir" },
      { id: "stab", name: "House Stabs" },
      { id: "future", name: "Future Bass" },
      { id: "recStrings", name: "Recorded String Section" },
      { id: "recViolin", name: "Recorded Violin Section" },
      { id: "recViola", name: "Recorded Viola Section" },
      { id: "recCello", name: "Recorded Cello Section" },
      { id: "recOrgan", name: "Recorded Pipe Organ" },
      { id: "recPiano", name: "Recorded Upright Piano" },
      { id: "recHarp", name: "Recorded Harp" },
      { id: "recHorn", name: "Recorded French Horn" },
    ],
    bass: [
      { id: "acid", name: "Goa Acid Bass" },
      { id: "houseBass", name: "Deep House Bass" },
      { id: "edmBass", name: "EDM Bass" },
      { id: "softBass", name: "Warm Bass" },
      { id: "recBass", name: "Recorded Double Bass" },
      { id: "recCello", name: "Recorded Cello Section" },
      { id: "recBassoon", name: "Recorded Bassoon" },
      { id: "recTuba", name: "Recorded Tuba" },
    ],
    drums: [
      { id: "goa", name: "Goa Roll" },
      { id: "house", name: "House Kit" },
      { id: "edm", name: "EDM Kit" },
      { id: "ambient", name: "Ambient Pulse" },
      { id: "cinematic", name: "Cinematic Toms" },
      { id: "lofi", name: "Lo-Fi Kit" },
      { id: "boom", name: "Boom-Bap" },
      { id: "break", name: "Breakbeat" },
      { id: "funk", name: "Funk Kit" },
      { id: "orchPerc", name: "Recorded Orchestral Percussion" },
    ],
    fills: [
      { id: "goaFills", name: "Trance Fills" },
      { id: "houseFills", name: "House Percussion" },
      { id: "edmFills", name: "EDM Risers" },
      { id: "air", name: "Air & Shimmer" },
      { id: "brass", name: "Brass Stabs" },
      { id: "lofiFills", name: "Lo-Fi Percussion" },
      { id: "boomFills", name: "Hip-Hop Fills" },
      { id: "breakFills", name: "Break Fills" },
      { id: "funkFills", name: "Funk Percussion" },
      { id: "choirHits", name: "Choir Hits" },
      { id: "orchHits", name: "Recorded Orchestra Hits" },
      { id: "timpani", name: "Recorded Timpani" },
    ],
  };

  const LAYER_META = [
    { id: "melody", name: "Melody", mark: "♪" },
    { id: "chords", name: "Chords / Harmony", mark: "▣" },
    { id: "bass", name: "Bass", mark: "▼" },
    { id: "drums", name: "Drums", mark: "●" },
    { id: "fills", name: "Fills", mark: "✦" },
  ];

  const TITLE_A = ["Golden", "Midnight", "Amber", "Coastal", "Velvet", "Solar", "Quiet", "Bright", "Cedar", "Harbor"];
  const TITLE_B = ["Horizon", "Pulse", "Chapel", "Slideshow", "Current", "Lantern", "Parade", "Garden", "Signal", "Voyage"];

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rng() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(value) {
    const str = String(value == null ? "1" : value);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  function genreById(id) {
    return GENRES.find((g) => g.id === id) || GENRES[0];
  }

  function moodById(id) {
    return MOODS.find((m) => m.id === id) || MOODS[0];
  }

  function noteName(pc) {
    return NOTE_NAMES[((pc % 12) + 12) % 12];
  }

  function scaleFor(genre, blend, mood) {
    if (genre.id === "goa" || (blend && blend.id === "goa" && mood.id !== "happy")) return "phrygian";
    if (genre.id === "choral" || genre.id === "ambient") return mood.scale === "minor" ? "dorian" : mood.scale;
    if (mood.id === "happy" || mood.id === "calm") return genre.scale === "phrygian" ? "phrygian" : "major";
    if (mood.id === "sad" || mood.id === "epic") return "minor";
    if (mood.id === "dreamy") return "lydian";
    return genre.scale;
  }

  function defaultLayers(genre, blend) {
    const second = blend || genre;
    return {
      melody: { on: true, level: 0.82, instrument: genre.melody },
      chords: { on: true, level: 0.78, instrument: second.chords },
      bass: { on: true, level: 0.8, instrument: genre.bass },
      drums: { on: genre.id !== "ambient" && genre.id !== "choral", level: 0.86, instrument: genre.drums },
      fills: { on: true, level: 0.62, instrument: second.fills },
    };
  }

  function cloneLayers(layers) {
    const out = {};
    LAYER_IDS.forEach((id) => {
      const src = (layers && layers[id]) || {};
      out[id] = {
        on: src.on !== false,
        level: clamp(Number(src.level == null ? 0.8 : src.level), 0, 1),
        instrument: src.instrument,
      };
    });
    return out;
  }

  function planBlocks(lengthSec) {
    const length = clamp(Number(lengthSec) || 30, MIN_LENGTH, MAX_LENGTH);
    let n = Math.max(1, Math.round(length / TARGET_BLOCK));
    while (n > 1 && length / n < 6) n -= 1;
    while (length / n > 12) n += 1;
    const blocks = [];
    let start = 0;
    for (let i = 0; i < n; i++) {
      const end = i === n - 1 ? length : Math.round(((i + 1) * length) / n * 1000) / 1000;
      const duration = Math.round((end - start) * 1000) / 1000;
      blocks.push({ duration });
      start = end;
    }
    const drift = Math.round((length - blocks.reduce((s, b) => s + b.duration, 0)) * 1000) / 1000;
    if (blocks.length) blocks[blocks.length - 1].duration = Math.round((blocks[blocks.length - 1].duration + drift) * 1000) / 1000;
    return { length, blocks };
  }

  function sectionFor(index, total, lengthSec) {
    if (total === 1) return "main";
    const t = total <= 1 ? 0 : index / (total - 1);
    if (index === 0) return "intro";
    if (index === total - 1) return "outro";
    if (lengthSec >= 40 && t > 0.52 && t < 0.68) return "breakdown";
    if (t < 0.28) return "build";
    if (t > 0.78) return "build";
    return "main";
  }

  function defaultEnergy(section, mood, rng) {
    if (section === "intro" || section === "outro" || section === "breakdown") return mood.energyBias > 0 && rng() > 0.55 ? "medium" : "low";
    if (section === "build") return mood.energyBias < 0 ? "medium" : "medium";
    if (section === "main") return mood.energyBias < 0 ? "medium" : "high";
    return "medium";
  }

  function chordMidis(rootPc, scaleName, degree, octave) {
    const scale = SCALES[scaleName] || SCALES.minor;
    const notes = [];
    for (let i = 0; i < 4; i++) {
      const idx = degree + i * 2;
      const oct = Math.floor(idx / 7);
      const pc = scale[((idx % 7) + 7) % 7];
      notes.push(12 * (octave + oct) + ((rootPc + pc) % 12) + (rootPc + pc >= 12 ? 12 : 0));
    }
    return notes.map((m, i) => {
      let n = m;
      while (n < 48) n += 12;
      while (n > 76) n -= 12;
      if (i === 0 && n > 64) n -= 12;
      return n;
    });
  }

  function bassRoot(rootPc, scaleName, degree) {
    const scale = SCALES[scaleName] || SCALES.minor;
    const pc = (rootPc + scale[degree % 7]) % 12;
    let midi = 36 + pc;
    if (midi < 33) midi += 12;
    if (midi > 45) midi -= 12;
    return midi;
  }

  function scaleMidi(rootPc, scaleName, step, base) {
    const scale = SCALES[scaleName] || SCALES.minor;
    const oct = Math.floor(step / 7);
    const pc = scale[((step % 7) + 7) % 7];
    return (base || 60) + oct * 12 + ((rootPc + pc) % 12) - (rootPc % 12) + (rootPc > 6 && pc + rootPc >= 12 ? 0 : 0);
  }

  function melodyNote(rootPc, scaleName, degree, chordTone) {
    const scale = SCALES[scaleName] || SCALES.minor;
    const idx = chordTone ? degree + (chordTone % 3) * 2 : degree;
    const oct = Math.floor(idx / 7);
    const pc = (rootPc + scale[((idx % 7) + 7) % 7]) % 12;
    let midi = 67 + pc;
    if (midi > 81) midi -= 12;
    if (midi < 64) midi += 12;
    return midi + (oct > 1 ? 0 : 0);
  }

  function sixteenth(bpm) {
    return 60 / bpm / 4;
  }

  function energyGain(energy) {
    if (energy === "low") return 0.55;
    if (energy === "high") return 1;
    return 0.78;
  }

  function drumHits(kit, energy, section, step, steps, rng) {
    const hits = [];
    const lastBar = step >= steps - 16;
    const fill = lastBar && section !== "intro" && energy !== "low";
    const e = energy;
    const on = (voice, vel) => hits.push({ voice, vel });

    if (kit === "goa") {
      if (e !== "low" && step % 4 === 0) on("kick", 0.95);
      if (e === "low" && step % 8 === 0) on("kick", 0.6);
      if (e !== "low") on("hat", step % 2 === 0 ? 0.42 : 0.28);
      if (e === "high" && step % 8 === 4) on("snare", 0.7);
      if (e !== "low" && step % 4 === 2) on("shaker", 0.45);
      if (fill && step % 2 === 1) on("snare", 0.4 + (step % 16) * 0.03);
    } else if (kit === "house" || kit === "edm") {
      if (e !== "low" && step % 4 === 0) on("kick", 1);
      if (e === "low" && step % 8 === 0) on("kick", 0.55);
      if (e !== "low" && (step % 16 === 4 || step % 16 === 12)) on("clap", 0.9);
      if (e !== "low" && step % 2 === 0) on("hat", 0.38);
      if (e === "high" && step % 4 === 2) on("hat", 0.28, true);
      if (kit === "edm" && e === "high" && step % 16 === 14) on("openHat", 0.45);
      if (fill && step >= steps - 4) on("tom", 0.55 + (step % 4) * 0.1);
    } else if (kit === "ambient") {
      if (step % 16 === 0) on("kick", e === "high" ? 0.5 : 0.32);
      if (e !== "low" && step % 8 === 4) on("hat", 0.2);
    } else if (kit === "cinematic") {
      if (step % 16 === 0) on("kick", 0.7);
      if (e !== "low" && step % 16 === 8) on("tom", 0.55);
      if (e === "high" && (step % 16 === 4 || step % 16 === 12)) on("snare", 0.45);
      if (section === "main" && step % 32 === 0) on("crash", 0.4);
    } else if (kit === "orchPerc") {
      if (step % 16 === 0) on("timpani", e === "low" ? 0.45 : 0.8);
      if (e !== "low" && step % 16 === 8) on("timpani", 0.62);
      if (e === "high" && (step % 16 === 4 || step % 16 === 12)) on("orchSnare", 0.5);
      if (section === "main" && step % 32 === 0) on("orchCrash", 0.42);
    } else if (kit === "lofi" || kit === "boom") {
      const k = kit === "boom" ? [0, 6, 10] : [0, 7, 10];
      if (e !== "low" && k.indexOf(step % 16) >= 0) on("kick", step % 16 === 0 ? 1 : 0.75);
      if (e === "low" && step % 16 === 0) on("kick", 0.6);
      if (e !== "low" && (step % 16 === 4 || step % 16 === 12)) on("snare", 0.95);
      if (step % 2 === 0) on("hat", kit === "lofi" ? 0.28 : 0.38);
      if (kit === "lofi" && step % 16 === 14) on("openHat", 0.32);
      if (fill && step % 16 >= 13) on("snare", 0.4);
    } else if (kit === "break") {
      const kicks = [0, 3, 8, 10];
      const snares = [4, 12, 14];
      if (e !== "low" && kicks.indexOf(step % 16) >= 0) on("kick", 0.9);
      if (e !== "low" && snares.indexOf(step % 16) >= 0) on("snare", step % 16 === 4 ? 1 : 0.55);
      if (step % 2 === 0 || e === "high") on("hat", step % 2 ? 0.22 : 0.4);
      if (fill && step >= steps - 8) on("snare", 0.5);
    } else if (kit === "funk") {
      const kicks = [0, 7, 10];
      if (e !== "low" && kicks.indexOf(step % 16) >= 0) on("kick", 0.82);
      if (e !== "low" && (step % 16 === 4 || step % 16 === 12)) on("snare", 0.7);
      on("shaker", step % 2 ? 0.32 : 0.5);
      if (e !== "low" && step % 4 === 2) on("conga", 0.5);
      if (e === "high" && step % 8 === 6) on("rim", 0.42);
    }
    if (section === "intro" && e === "low") {
      return hits.filter((h) => h.voice === "hat" || h.voice === "shaker" || h.voice === "kick").slice(0, 2);
    }
    if (rng && fill && step === steps - 1) hits.push({ voice: "crash", vel: 0.5 });
    return hits;
  }

  function bassPattern(style, energy, step) {
    if (energy === "low") return step % 16 === 0;
    if (style === "acid") return energy === "high" ? step % 2 === 0 : step % 4 === 0;
    if (style === "houseBass") return [0, 6, 10].indexOf(step % 16) >= 0;
    if (style === "edmBass") return energy === "high" ? step % 2 === 0 : step % 4 === 0;
    return step % 8 === 0 || (energy === "high" && step % 16 === 10);
  }

  function melodyRhythm(energy, genreId, step) {
    if (energy === "low") return step % 16 === 0 || step % 16 === 8;
    if (genreId === "goa" || genreId === "edm") return energy === "high" ? step % 2 === 0 : step % 4 === 0;
    if (genreId === "ambient" || genreId === "choral" || genreId === "cinematic") return step % 8 === 0;
    return step % 4 === 0 || (energy === "high" && step % 8 === 6);
  }

  function makeTitle(rng, genre, mood) {
    return pick(rng, TITLE_A) + " " + pick(rng, TITLE_B) + " · " + genre.name.split(" ")[0] + " " + mood.name;
  }

  function layoutBlocks(rawBlocks, mood, rng, lengthSec) {
    let start = 0;
    return rawBlocks.map((raw, index) => {
      const duration = raw.duration;
      const section = raw.section || sectionFor(index, rawBlocks.length, lengthSec);
      const energy = ENERGY_IDS.indexOf(raw.energy) >= 0 ? raw.energy : defaultEnergy(section, mood, rng);
      const block = {
        id: raw.id || ("blk-" + index + "-" + Math.floor(rng() * 1e6).toString(36)),
        index,
        start: Math.round(start * 1000) / 1000,
        duration,
        energy,
        section,
        label: section.charAt(0).toUpperCase() + section.slice(1),
      };
      start += duration;
      return block;
    });
  }

  function rebuildEvents(song) {
    const rng = mulberry32(hashSeed(song.seed + ":" + song.bpm + ":" + song.keyRoot + ":" + song.blocks.map((b) => b.energy + b.duration).join(",")));
    const genre = genreById(song.genre);
    const blend = song.blendGenre ? genreById(song.blendGenre) : null;
    const mood = moodById(song.mood);
    const bpm = song.bpm;
    const stepDur = sixteenth(bpm);
    const progression = song.progression;
    const events = { melody: [], chords: [], bass: [], drums: [], fills: [] };
    const motif = song.motif;

    song.blocks.forEach((block, blockIndex) => {
      const steps = Math.max(1, Math.round(block.duration / stepDur));
      const vel = energyGain(block.energy);
      const chordEvery = Math.max(8, Math.round((block.duration / Math.max(1, Math.round(block.duration / (60 / bpm * 4)))) * 0 + 16));
      for (let step = 0; step < steps; step++) {
        const t = block.start + step * stepDur;
        if (t >= song.lengthSec - 0.001) break;
        const bar = Math.floor((block.start / (60 / bpm * 4)) + step / 16);
        const degree = progression[bar % progression.length];
        const chord = chordMidis(song.keyRoot, song.scale, degree, 4);
        const root = bassRoot(song.keyRoot, song.scale, degree);

        if (step % 16 === 0) {
          const hold = Math.min(block.start + block.duration, t + 60 / bpm * 4) - t;
          events.chords.push({
            t,
            dur: Math.max(0.2, hold * 0.96),
            midis: chord,
            vel: vel * (block.section === "intro" ? 0.7 : 0.9),
          });
        }

        if (bassPattern(song.layers.bass.instrument, block.energy, step) && block.section !== "intro") {
          const midi = song.layers.bass.instrument === "acid" && step % 8 === 6 ? root + 3 : root;
          events.bass.push({
            t,
            dur: Math.max(0.08, stepDur * (song.layers.bass.instrument === "acid" ? 0.9 : 1.6)),
            midi,
            vel: vel,
            acid: song.layers.bass.instrument === "acid",
          });
        } else if (block.section === "intro" && step % 16 === 0) {
          events.bass.push({ t, dur: 60 / bpm * 2, midi: root, vel: vel * 0.6, acid: false });
        }

        const kit = song.layers.drums.instrument;
        drumHits(kit, block.energy, block.section, step, steps, rng).forEach((hit) => {
          events.drums.push({ t, voice: hit.voice, vel: hit.vel * vel });
        });

        if (melodyRhythm(block.energy, genre.id, step) && block.section !== "outro") {
          const motifStep = motif[step % motif.length];
          const midi = melodyNote(song.keyRoot, song.scale, degree, motifStep);
          events.melody.push({
            t,
            dur: Math.max(0.1, stepDur * (block.energy === "low" ? 3.2 : 1.6)),
            midi,
            vel: vel * 0.9,
          });
        }

        const fillAtEnd = step >= steps - 4;
        if (block.energy !== "low" && fillAtEnd && blockIndex < song.blocks.length - 1) {
          events.fills.push({ t, kind: "fill", vel: 0.55 * vel, midi: chord[0] + 12 });
        }
        if (step === 0 && (block.section === "main" || block.section === "build") && block.energy === "high") {
          events.fills.push({ t, kind: "crash", vel: 0.45, midi: 0 });
        }
        if (block.section === "breakdown" && step % 16 === 0) {
          events.fills.push({ t, kind: "swell", vel: 0.4, midi: chord[2] });
        }
        if (blend && step % 16 === 8 && block.energy === "high") {
          events.fills.push({ t, kind: "color", vel: 0.35, midi: chord[1] });
        }
      }
    });

    if (song.blocks.length) {
      const last = song.blocks[song.blocks.length - 1];
      const t = Math.max(0, song.lengthSec - Math.min(1.6, last.duration * 0.35));
      const degree = progression[0];
      events.chords.push({
        t,
        dur: Math.max(0.4, song.lengthSec - t),
        midis: chordMidis(song.keyRoot, song.scale, degree, 4),
        vel: 0.7,
      });
      events.melody.push({
        t,
        dur: Math.max(0.4, song.lengthSec - t),
        midi: melodyNote(song.keyRoot, song.scale, degree, 0),
        vel: 0.65,
      });
    }

    song.events = events;
    song.duration = song.lengthSec;
    return song;
  }

  function normalizeRequest(opts) {
    const genre = genreById(opts && opts.genre);
    const blendGenre = opts && opts.blendGenre && opts.blendGenre !== genre.id ? genreById(opts.blendGenre).id : "";
    const mood = moodById(opts && opts.mood);
    const bpm = clamp(Math.round(Number(opts && opts.bpm) || genre.bpm), 60, 180);
    const lengthSec = clamp(Number(opts && opts.lengthSec) || 30, MIN_LENGTH, MAX_LENGTH);
    const seed = opts && opts.seed != null ? opts.seed : Date.now();
    const keyRoot = ((Math.round(Number(opts && opts.keyRoot) || 0) % 12) + 12) % 12;
    return { genre, blendGenre, mood, bpm, lengthSec, seed, keyRoot };
  }

  function compose(opts) {
    const req = normalizeRequest(opts || {});
    const rng = mulberry32(hashSeed(req.seed));
    const blend = req.blendGenre ? genreById(req.blendGenre) : null;
    const scale = scaleFor(req.genre, blend, req.mood);
    const planned = planBlocks(req.lengthSec);
    const layers = cloneLayers((opts && opts.layers) || defaultLayers(req.genre, blend));
    LAYER_IDS.forEach((id) => {
      if (!layers[id].instrument) layers[id].instrument = defaultLayers(req.genre, blend)[id].instrument;
    });
    const progression = pick(rng, req.mood.progressions).slice();
    const motif = [];
    for (let i = 0; i < 8; i++) motif.push(Math.floor(rng() * 5));
    const rawBlocks = (opts && opts.blocks && opts.blocks.length)
      ? opts.blocks.map((b) => ({ id: b.id, duration: b.duration, energy: b.energy, section: b.section }))
      : planned.blocks;
    const lengthSec = (opts && opts.blocks && opts.blocks.length)
      ? rawBlocks.reduce((s, b) => s + Number(b.duration || 0), 0)
      : planned.length;
    const song = {
      version: 1,
      seed: req.seed,
      title: (opts && opts.title) || makeTitle(rng, req.genre, req.mood),
      genre: req.genre.id,
      blendGenre: req.blendGenre,
      mood: req.mood.id,
      bpm: req.bpm,
      keyRoot: req.keyRoot,
      keyName: noteName(req.keyRoot) + (scale === "major" || scale === "lydian" || scale === "mixolydian" ? " major" : " minor"),
      scale,
      lengthSec: Math.round(lengthSec * 1000) / 1000,
      duration: Math.round(lengthSec * 1000) / 1000,
      progression,
      motif,
      layers,
      blocks: layoutBlocks(rawBlocks, req.mood, rng, lengthSec),
      events: null,
    };
    return rebuildEvents(song);
  }

  function generateCandidates(opts) {
    const req = normalizeRequest(opts || {});
    const count = clamp(Math.round(Number(opts && opts.count) || 5), 4, 6);
    const base = hashSeed(req.seed);
    const list = [];
    for (let i = 0; i < count; i++) {
      const song = compose({
        genre: req.genre.id,
        blendGenre: req.blendGenre,
        mood: req.mood.id,
        bpm: req.bpm,
        lengthSec: req.lengthSec,
        keyRoot: (req.keyRoot + (i % 3 === 2 ? 5 : i % 3 === 1 ? 7 : 0)) % 12,
        seed: (base + i * 9973) >>> 0,
      });
      song.candidateIndex = i;
      list.push(song);
    }
    return list;
  }

  function cloneSong(song) {
    return JSON.parse(JSON.stringify(song));
  }

  function relayout(song) {
    let start = 0;
    song.blocks.forEach((block, index) => {
      block.index = index;
      block.start = Math.round(start * 1000) / 1000;
      start += block.duration;
      if (!block.label) block.label = (block.section || "main").replace(/^\w/, (c) => c.toUpperCase());
    });
    song.lengthSec = Math.round(start * 1000) / 1000;
    song.duration = song.lengthSec;
    return song;
  }

  function setBlockEnergy(song, blockId, energy) {
    const next = cloneSong(song);
    const block = next.blocks.find((b) => b.id === blockId);
    if (block && ENERGY_IDS.indexOf(energy) >= 0) block.energy = energy;
    return rebuildEvents(next);
  }

  function addBlock(song, afterId) {
    const next = cloneSong(song);
    const idx = afterId ? next.blocks.findIndex((b) => b.id === afterId) : next.blocks.length - 1;
    const at = idx < 0 ? next.blocks.length - 1 : idx;
    const neighbor = next.blocks[at] || { duration: 8, energy: "medium", section: "main" };
    const duration = clamp(neighbor.duration, 6, 12);
    const block = {
      id: "blk-add-" + next.blocks.length + "-" + String(next.seed),
      duration,
      energy: neighbor.energy || "medium",
      section: "main",
      label: "Main",
    };
    next.blocks.splice(at + 1, 0, block);
    relayout(next);
    return rebuildEvents(next);
  }

  function deleteBlock(song, blockId) {
    const next = cloneSong(song);
    if (next.blocks.length <= 1) return rebuildEvents(next);
    next.blocks = next.blocks.filter((b) => b.id !== blockId);
    relayout(next);
    return rebuildEvents(next);
  }

  function duplicateBlock(song, blockId) {
    const next = cloneSong(song);
    const idx = next.blocks.findIndex((b) => b.id === blockId);
    if (idx < 0) return rebuildEvents(next);
    const copy = cloneSong(next.blocks[idx]);
    copy.id = next.blocks[idx].id + "-copy-" + next.blocks.length;
    next.blocks.splice(idx + 1, 0, copy);
    relayout(next);
    return rebuildEvents(next);
  }

  function moveBlock(song, blockId, dir) {
    const next = cloneSong(song);
    const idx = next.blocks.findIndex((b) => b.id === blockId);
    const dest = idx + (dir < 0 ? -1 : 1);
    if (idx < 0 || dest < 0 || dest >= next.blocks.length) return rebuildEvents(next);
    const tmp = next.blocks[idx];
    next.blocks[idx] = next.blocks[dest];
    next.blocks[dest] = tmp;
    relayout(next);
    return rebuildEvents(next);
  }

  function setKey(song, keyRoot) {
    const next = cloneSong(song);
    next.keyRoot = ((Math.round(Number(keyRoot) || 0) % 12) + 12) % 12;
    const majorish = next.scale === "major" || next.scale === "lydian" || next.scale === "mixolydian";
    next.keyName = noteName(next.keyRoot) + (majorish ? " major" : " minor");
    return rebuildEvents(next);
  }

  function nudgeKey(song, delta) {
    return setKey(song, song.keyRoot + (delta || 0));
  }

  function setTempo(song, bpm) {
    const next = cloneSong(song);
    next.bpm = clamp(Math.round(Number(bpm) || next.bpm), 60, 180);
    return rebuildEvents(next);
  }

  function setLayer(song, layerId, patch) {
    const next = cloneSong(song);
    if (!next.layers[layerId]) return rebuildEvents(next);
    if (patch.on != null) next.layers[layerId].on = !!patch.on;
    if (patch.level != null) next.layers[layerId].level = clamp(Number(patch.level), 0, 1);
    if (patch.instrument) next.layers[layerId].instrument = patch.instrument;
    return rebuildEvents(next);
  }

  function fingerprint(song) {
    return JSON.stringify({
      seed: song.seed,
      bpm: song.bpm,
      keyRoot: song.keyRoot,
      lengthSec: song.lengthSec,
      blocks: song.blocks.map((b) => [b.duration, b.energy, b.section]),
      layers: song.layers,
      events: song.events,
    });
  }

  global.SongCompose = {
    NOTE_NAMES,
    LAYER_IDS,
    ENERGY_IDS,
    MIN_LENGTH,
    MAX_LENGTH,
    GENRES,
    MOODS,
    INSTRUMENTS,
    LAYER_META,
    SCALES,
    genreById,
    moodById,
    planBlocks,
    compose,
    generateCandidates,
    rebuildEvents,
    setBlockEnergy,
    addBlock,
    deleteBlock,
    duplicateBlock,
    moveBlock,
    setKey,
    nudgeKey,
    setTempo,
    setLayer,
    fingerprint,
    cloneSong,
    hashSeed,
    mulberry32,
  };
})(window);
