/* Ambient Wave Pad helpers: pitch/filter mapping, curve sampling, mix state. */
(function (global) {
  const AMBIENT_VOICES = [
    { id: "organ", name: "Warm Organ", group: "pads" },
    { id: "analog", name: "Analog Synth", group: "pads" },
    { id: "pad", name: "Lush Pad", group: "pads" },
    { id: "strings", name: "Ambient Strings", group: "pads" },
    { id: "choir", name: "Space Choir", group: "pads" },
    { id: "goa", name: "Goa Trance", group: "edm" },
    { id: "house-trance", name: "House Trance", group: "edm" },
    { id: "progressive-edm", name: "Progressive EDM", group: "edm" },
    { id: "deep-house", name: "Deep House", group: "edm" },
    { id: "electro-edm", name: "Electro EDM", group: "edm" },
    { id: "future-bass", name: "Future Bass", group: "edm" },
    { id: "trio", name: "Harmonizing Trio", group: "choir" },
    { id: "smallChoir", name: "Small Choir", group: "choir" },
    { id: "largeChoir", name: "Large Choir", group: "choir" },
    { id: "theremin", name: "Theremin", group: "historic" },
    { id: "ondes-martenot", name: "Ondes Martenot", group: "historic" },
    { id: "trautonium", name: "Trautonium", group: "historic" },
    { id: "glass-armonica", name: "Glass Armonica", group: "historic" },
    { id: "mellotron", name: "Mellotron", group: "historic" },
    { id: "wind", name: "Wind in Leaves", group: "nature" },
    { id: "ocean", name: "Ocean Waves", group: "nature" },
    { id: "recAmbViolin", name: "Recorded Violin Section", group: "orchestra" },
    { id: "recAmbCello", name: "Recorded Cello Section", group: "orchestra" },
    { id: "recAmbFlute", name: "Recorded Flute", group: "orchestra" },
    { id: "recAmbHorn", name: "Recorded French Horn", group: "orchestra" },
    { id: "recAmbOrgan", name: "Recorded Pipe Organ", group: "orchestra" },
  ];
  const AMBIENT_VOICE_GROUPS = [
    { id: "pads", name: "Pads" },
    { id: "edm", name: "Trance & EDM" },
    { id: "choir", name: "Human Choir" },
    { id: "historic", name: "Historic" },
    { id: "nature", name: "Nature" },
    { id: "orchestra", name: "Recorded Orchestra" },
  ];
  const VOCAL_CHOIR_IDS = ["trio", "smallChoir", "largeChoir"];
  const EDM_VOICE_IDS = ["house-trance", "progressive-edm", "deep-house", "electro-edm", "future-bass"];
  const HISTORIC_VOICE_IDS = ["theremin", "ondes-martenot", "trautonium", "glass-armonica", "mellotron"];
  const NATURE_VOICE_IDS = ["wind", "ocean"];
  const VOWEL_WAYPOINTS = [
    { id: "oo", ipa: "u", f: [300, 870, 2240, 3250, 3700], bw: [68, 88, 138, 178, 220] },
    { id: "oh", ipa: "o", f: [450, 800, 2830, 3500, 3950], bw: [74, 94, 148, 188, 228] },
    { id: "ah", ipa: "ɑ", f: [730, 1090, 2440, 3400, 4100], bw: [88, 108, 158, 198, 238] },
    { id: "eh", ipa: "ɛ", f: [530, 1840, 2480, 3500, 4200], bw: [80, 118, 154, 194, 234] },
  ];
  const AMBIENT_VOICE_IDS = AMBIENT_VOICES.map((v) => v.id);
  const AMBIENT_RANGES = [
    { id: "fifth", name: "±5 semitones" },
    { id: "octave", name: "±1 Octave" },
    { id: "up", name: "1 Octave Up" },
  ];
  const AMBIENT_RANGE_IDS = AMBIENT_RANGES.map((r) => r.id);
  const AMBIENT_LOOP_BARS = [2, 4, 8];
  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const ROOT_MIN = 36;
  const ROOT_MAX = 72;
  const DEFAULT_ROOT = 60;
  const PAD_OUTPUT_GAIN = 1.34;
  const LOW_Y_BOOST_DB = 4.5;
  const MAX_CURVE_POINTS = 720;
  const WAVE_SLOT_COUNT = 4;
  const WAVE_TRACK_IDS = ["ambientWave", "ambientWave2", "ambientWave3", "ambientWave4"];
  const WAVE_SLOT_COLORS = ["#d4af37", "#6aa7e0", "#3dcc8a", "#e06a5c"];

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function noteName(midi) {
    const m = Math.round(midi);
    const pc = ((m % 12) + 12) % 12;
    const oct = Math.floor(m / 12) - 1;
    return NOTE_NAMES[pc] + oct;
  }

  function rootChoices() {
    const notes = [];
    for (let m = ROOT_MIN; m <= ROOT_MAX; m++) notes.push({ midi: m, name: noteName(m) });
    return notes;
  }

  function defaultAmbientState() {
    return {
      voice: "organ",
      rootMidi: DEFAULT_ROOT,
      range: "octave",
      glide: "smooth",
      holdTone: false,
      trancePulse: false,
      loopBars: 4,
      x: 0.5,
      y: 0.5,
      curve: [],
    };
  }

  function waveTrackId(slotIndex) {
    const i = Math.max(0, Math.min(WAVE_SLOT_COUNT - 1, Number(slotIndex) || 0));
    return WAVE_TRACK_IDS[i];
  }

  function waveSlotIndexFromTrackId(id) {
    return WAVE_TRACK_IDS.indexOf(id);
  }

  function isAmbientWaveTrackId(id) {
    return waveSlotIndexFromTrackId(id) >= 0;
  }

  function voiceDisplayName(voiceId) {
    const found = AMBIENT_VOICES.find((v) => v.id === voiceId);
    return found ? found.name : "Warm Organ";
  }

  function slotHasRecording(state) {
    return !!(state && Array.isArray(state.curve) && state.curve.length);
  }

  function waveSlotLabel(slotIndex, state, opts) {
    const n = (Number(slotIndex) || 0) + 1;
    const recorded = slotHasRecording(state);
    const showVoice = recorded || (opts && opts.alwaysVoice);
    if (!showVoice) return "Wave " + n;
    return "Wave " + n + " · " + voiceDisplayName(state && state.voice);
  }

  function defaultAmbientSlots() {
    const slots = [];
    for (let i = 0; i < WAVE_SLOT_COUNT; i++) slots.push(defaultAmbientState());
    return slots;
  }

  function emptyAmbientRuntime() {
    const runtime = [];
    for (let i = 0; i < WAVE_SLOT_COUNT; i++) {
      runtime.push({
        dragging: false,
        recording: false,
        recordStart: 0,
        recordBuf: [],
        looping: false,
        pulseNext: 0,
        nodes: null,
      });
    }
    return runtime;
  }

  function cloneAmbientSlots(slots) {
    const next = defaultAmbientSlots();
    if (!Array.isArray(slots)) return next;
    for (let i = 0; i < WAVE_SLOT_COUNT; i++) {
      next[i] = restoreAmbientState(slots[i]);
    }
    return next;
  }

  function restoreAmbientSlots(savedSlots, legacyAmbientWave) {
    if (Array.isArray(savedSlots) && savedSlots.length) {
      return cloneAmbientSlots(savedSlots);
    }
    const next = defaultAmbientSlots();
    if (legacyAmbientWave) next[0] = restoreAmbientState(legacyAmbientWave);
    return next;
  }

  function cloneCurve(curve) {
    if (!Array.isArray(curve)) return [];
    return curve.map((pt) => ({
      t: Number(pt.t) || 0,
      x: clamp(Number(pt.x) || 0, 0, 1),
      y: clamp(Number(pt.y) || 0, 0, 1),
    }));
  }

  function cloneAmbientState(src) {
    const base = defaultAmbientState();
    if (!src || typeof src !== "object") return base;
    return restoreAmbientState(src);
  }

  function restoreAmbientState(saved) {
    const next = defaultAmbientState();
    if (!saved || typeof saved !== "object") return next;
    next.voice = AMBIENT_VOICE_IDS.indexOf(saved.voice) >= 0 ? saved.voice : next.voice;
    const root = Number(saved.rootMidi);
    next.rootMidi = Number.isFinite(root) ? clamp(Math.round(root), ROOT_MIN, ROOT_MAX) : DEFAULT_ROOT;
    next.range = AMBIENT_RANGE_IDS.indexOf(saved.range) >= 0 ? saved.range : next.range;
    next.glide = saved.glide === "scale" ? "scale" : "smooth";
    next.holdTone = !!saved.holdTone;
    next.trancePulse = !!saved.trancePulse;
    next.loopBars = AMBIENT_LOOP_BARS.indexOf(Number(saved.loopBars)) >= 0 ? Number(saved.loopBars) : 4;
    next.x = clamp(saved.x == null ? 0.5 : Number(saved.x), 0, 1);
    next.y = clamp(saved.y == null ? 0.5 : Number(saved.y), 0, 1);
    next.curve = downsampleCurve(cloneCurve(saved.curve), MAX_CURVE_POINTS);
    return next;
  }

  function rangeSpan(range) {
    if (range === "fifth") return { min: -5, max: 5 };
    if (range === "up") return { min: 0, max: 12 };
    return { min: -12, max: 12 };
  }

  function yToMidi(y, rootMidi, range) {
    const span = rangeSpan(range);
    const yy = clamp(y, 0, 1);
    return rootMidi + span.min + yy * (span.max - span.min);
  }

  function scalePitchClasses(scale) {
    if (!scale || !Array.isArray(scale.notes) || !scale.notes.length) {
      return [0, 2, 3, 5, 7, 8, 10];
    }
    const set = {};
    scale.notes.forEach((n) => {
      set[((n % 12) + 12) % 12] = true;
    });
    return Object.keys(set).map(Number).sort((a, b) => a - b);
  }

  function nearestScaleMidi(midi, pitchClasses) {
    const classes = pitchClasses && pitchClasses.length ? pitchClasses : [0, 2, 3, 5, 7, 8, 10];
    let best = Math.round(midi);
    let bestDist = 99;
    const center = Math.round(midi);
    for (let m = center - 8; m <= center + 8; m++) {
      const pc = ((m % 12) + 12) % 12;
      if (classes.indexOf(pc) < 0) continue;
      const dist = Math.abs(m - midi);
      if (dist < bestDist) {
        bestDist = dist;
        best = m;
      }
    }
    return best;
  }

  function mappedMidi(y, state, scale) {
    const raw = yToMidi(y, state.rootMidi, state.range);
    if (state.glide !== "scale") return raw;
    return nearestScaleMidi(raw, scalePitchClasses(scale));
  }

  function voiceRegisterOffset(voice) {
    return voice === "theremin" || voice === "glass-armonica" ? 12 : 0;
  }

  function soundingMidi(y, state, scale) {
    const voice = state && state.voice;
    return mappedMidi(y, state, scale) + voiceRegisterOffset(voice);
  }

  function lowPitchLoudnessGain(y) {
    const yy = clamp(y, 0, 1);
    if (yy >= 0.5) return 1;
    const t = (0.5 - yy) / 0.5;
    return Math.pow(10, (LOW_Y_BOOST_DB * t) / 20);
  }

  function voicePadMakeup(voice) {
    if (voice === "choir") return 2.35;
    if (voice === "future-bass" || voice === "progressive-edm") return 1.48;
    if (voice === "largeChoir") return 1.32;
    if (voice === "smallChoir" || voice === "trio") return 1.18;
    if (voice === "wind" || voice === "ocean") return 1.42;
    if (voice === "theremin" || voice === "glass-armonica") return 1.28;
    if (isHistoricVoice(voice)) return 1.22;
    if (voice === "house-trance" || voice === "deep-house") return 1.16;
    return 1.08;
  }

  function padOutputGain(y, voice) {
    return PAD_OUTPUT_GAIN * voicePadMakeup(voice) * lowPitchLoudnessGain(y);
  }

  function isVocalChoirVoice(voice) {
    return VOCAL_CHOIR_IDS.indexOf(voice) >= 0;
  }

  function isNatureVoice(voice) {
    return NATURE_VOICE_IDS.indexOf(voice) >= 0;
  }

  function isEdmVoice(voice) {
    return EDM_VOICE_IDS.indexOf(voice) >= 0;
  }

  function isHistoricVoice(voice) {
    return HISTORIC_VOICE_IDS.indexOf(voice) >= 0;
  }

  function historicTone(x, y, voice) {
    const xx = clamp(x, 0, 1);
    const yy = clamp(y, 0, 1);
    if (voice === "theremin") {
      const expression = 0.68 + xx * 0.32;
      const vibratoHz = 5.5 + xx * 0.7;
      const vibratoCents = xx * xx * 32;
      return {
        kind: "theremin",
        expression: expression,
        vibratoHz: vibratoHz,
        vibratoCents: vibratoCents,
        presence: 0.58 + xx * 0.42,
        halo: 0.16 + xx * 0.22,
        shimmer: Math.round(xx * 100),
        label: (xx < 0.34 ? "Soft" : xx > 0.7 ? "Sung" : "Swell") + " " + Math.round(expression * 100) + "% · Vib " + vibratoHz.toFixed(1) + " Hz",
      };
    }
    if (voice === "ondes-martenot") {
      const palme = xx * xx;
      return {
        kind: "ondes-martenot",
        mute: 1 - xx * 0.72,
        palme: palme,
        metallic: 0.04 + palme * 0.92,
        hall: 0.14 + xx * 0.42,
        bodyCut: 780 + xx * 1680 + yy * 220,
        shimmer: Math.round(xx * 100),
        label: (xx < 0.34 ? "Muted" : xx > 0.7 ? "Palme" : "Singing") + " " + Math.round(xx * 100) + "%",
      };
    }
    if (voice === "trautonium") {
      const formant = 380 + xx * 2140 + yy * 180;
      return {
        kind: "trautonium",
        formant: formant,
        formantQ: 2.4 + xx * 5.8,
        reed: 0.78 - xx * 0.22,
        bite: 0.18 + xx * 0.82,
        sub: 0.22 + (1 - xx) * 0.16,
        shimmer: Math.round(xx * 100),
        label: (xx < 0.34 ? "Reed" : xx > 0.7 ? "Noir" : "Formant") + " " + Math.round(xx * 100) + "%",
      };
    }
    if (voice === "glass-armonica") {
      const crystal = xx * xx;
      return {
        kind: "glass-armonica",
        hum: 0.86 - xx * 0.28,
        crystal: 0.06 + crystal * 0.94,
        overtone: 0.04 + crystal * 0.88,
        beat: 0.08 + xx * 0.18,
        hall: 0.28 + xx * 0.22,
        shimmer: Math.round(xx * 100),
        label: (xx < 0.34 ? "Hum" : xx > 0.7 ? "Crystal" : "Glass") + " " + Math.round(xx * 100) + "%",
      };
    }
    const strings = xx;
    const flute = 1 - xx;
    return {
      kind: "mellotron",
      flute: flute,
      strings: strings,
      hiss: 0.018 + xx * 0.012,
      wowCents: 7.5 + xx * 3.5,
      flutterCents: 2.4 + xx * 1.6,
      tapeCut: 2800 + xx * 1600,
      shimmer: Math.round(xx * 100),
      label: (xx < 0.34 ? "Flute" : xx > 0.7 ? "Strings" : "Flute/Strings") + " " + Math.round(xx * 100) + "%",
    };
  }

  function natureTone(x, y, voice) {
    const xx = clamp(x, 0, 1);
    const yy = clamp(y, 0, 1);
    if (voice === "ocean") {
      const swell = 0.38 + yy * 0.62;
      const crash = yy * yy;
      const rumble = swell * (0.92 - xx * 0.38);
      const foam = (0.16 + crash * 0.84) * (0.28 + xx * 0.72);
      return {
        kind: "ocean",
        intensity: swell,
        rumble: rumble,
        foam: foam,
        rumbleCut: 320 + (1 - xx) * 180 + yy * 90,
        washCut: 520 + xx * 260 + yy * 180,
        foamCut: 1600 + xx * 4800 + yy * 900,
        shimmer: Math.round(xx * 100),
        label: (yy < 0.28 ? "Receded" : yy > 0.72 ? "Crash" : "Swell") + " " + Math.round(swell * 100) + "% · " + (xx < 0.4 ? "Offshore" : xx > 0.7 ? "Foam" : "Shore") + " " + Math.round(xx * 100) + "%",
      };
    }
    const intensity = 0.4 + yy * 0.6;
    return {
      kind: "wind",
      intensity: intensity,
      gustA: 480 + yy * 360 + xx * 260,
      gustB: 820 + yy * 680 + xx * 900,
      leaf: (0.12 + yy * 0.28) * (0.22 + xx * 0.78),
      woodland: intensity * (0.92 - xx * 0.42),
      leafCut: 2800 + xx * 4200 + yy * 800,
      shimmer: Math.round(xx * 100),
      label: (yy < 0.28 ? "Breeze" : yy > 0.72 ? "Canopy gust" : "Wind") + " " + Math.round(intensity * 100) + "% · " + (xx < 0.4 ? "Woodland" : xx > 0.7 ? "Leaves" : "Trees") + " " + Math.round(xx * 100) + "%",
    };
  }

  function choirThirdSemitones(scale) {
    const classes = scalePitchClasses(scale);
    const rootMidi = scale && Number.isFinite(Number(scale.root)) ? Number(scale.root) : 60;
    const rootPc = ((Math.round(rootMidi) % 12) + 12) % 12;
    const majorPc = (rootPc + 4) % 12;
    const minorPc = (rootPc + 3) % 12;
    if (classes.indexOf(majorPc) >= 0 && classes.indexOf(minorPc) < 0) return 4;
    return 3;
  }

  function nearestScaleInterval(scale, target, fallback) {
    const classes = scalePitchClasses(scale);
    const rootMidi = scale && Number.isFinite(Number(scale.root)) ? Number(scale.root) : 60;
    const rootPc = ((Math.round(rootMidi) % 12) + 12) % 12;
    const want = ((Math.round(target) % 12) + 12) % 12;
    if (classes.indexOf((rootPc + want) % 12) >= 0) return want;
    let best = fallback;
    let bestDist = 99;
    classes.forEach((pc) => {
      const interval = (pc - rootPc + 12) % 12;
      const dist = Math.min(Math.abs(interval - want), 12 - Math.abs(interval - want));
      if (dist < bestDist) {
        bestDist = dist;
        best = interval;
      }
    });
    return bestDist <= 1 && best !== 0 ? best : fallback;
  }

  function scaleChordSemitones(scale) {
    const third = choirThirdSemitones(scale);
    const fifth = nearestScaleInterval(scale, 7, 7);
    const seventhTarget = third === 4 ? 11 : 10;
    const seventh = nearestScaleInterval(scale, seventhTarget, seventhTarget);
    return { third: third, fifth: fifth, seventh: seventh };
  }

  function scaleChordRatios(scale) {
    const chord = scaleChordSemitones(scale);
    return {
      third: Math.pow(2, chord.third / 12),
      fifth: Math.pow(2, chord.fifth / 12),
      seventh: Math.pow(2, chord.seventh / 12),
    };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function vowelFormants(x) {
    const t = clamp(Number(x) || 0, 0, 1);
    const last = VOWEL_WAYPOINTS.length - 1;
    const scaled = t * last;
    const i = Math.min(last - 1, Math.floor(scaled));
    const u = scaled - i;
    const a = VOWEL_WAYPOINTS[i];
    const b = VOWEL_WAYPOINTS[i + 1];
    const freqs = [];
    const qs = [];
    for (let n = 0; n < 5; n++) {
      const f = lerp(a.f[n], b.f[n], u);
      const bw = lerp(a.bw[n], b.bw[n], u);
      freqs.push(f);
      qs.push(clamp(f / Math.max(40, bw), 3.2, 9.4));
    }
    const nearest = VOWEL_WAYPOINTS[Math.round(scaled)];
    return {
      f1: freqs[0],
      f2: freqs[1],
      f3: freqs[2],
      f4: freqs[3],
      f5: freqs[4],
      q1: qs[0],
      q2: qs[1],
      q3: qs[2],
      q4: qs[3],
      q5: qs[4],
      singerHz: 2900,
      singerGain: 1.18 + t * 0.22,
      morph: Math.round(t * 100),
      vowel: nearest.id,
      ipa: nearest.ipa,
    };
  }

  function formantScaleForHarm(harm) {
    const h = Number(harm) || 1;
    if (h <= 0.55) return 0.9;
    if (h <= 1.05) return 0.97;
    if (h <= 1.6) return 1.07;
    return 1.15;
  }

  function glottalPulseHarmonics(count) {
    const nHarm = Math.max(8, Math.min(64, Number(count) || 48));
    const N = 2048;
    const flow = new Float64Array(N);
    const tp = 0.4;
    const tn = 0.16;
    for (let i = 0; i < N; i++) {
      const t = i / N;
      if (t < tp) flow[i] = 0.5 * (1 - Math.cos(Math.PI * t / tp));
      else if (t < tp + tn) flow[i] = Math.cos((Math.PI * (t - tp)) / (2 * tn));
      else flow[i] = 0;
    }
    const deriv = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      deriv[i] = flow[i] - flow[(i - 1 + N) % N];
    }
    const real = new Float32Array(nHarm + 1);
    const imag = new Float32Array(nHarm + 1);
    for (let k = 1; k <= nHarm; k++) {
      let re = 0;
      let im = 0;
      for (let n = 0; n < N; n++) {
        const ang = (2 * Math.PI * k * n) / N;
        re += deriv[n] * Math.cos(ang);
        im -= deriv[n] * Math.sin(ang);
      }
      const taper = k <= 18 ? 1 : Math.pow(18 / k, 1.15);
      real[k] = (re / N) * taper;
      imag[k] = (im / N) * taper;
    }
    let peak = 0;
    for (let k = 1; k <= nHarm; k++) {
      peak = Math.max(peak, Math.hypot(real[k], imag[k]));
    }
    const norm = peak > 0 ? 1 / peak : 1;
    for (let k = 1; k <= nHarm; k++) {
      real[k] *= norm;
      imag[k] *= norm;
    }
    return { real: real, imag: imag };
  }

  function harmonicMagnitude(harmonics, n) {
    if (!harmonics || !harmonics.real || n < 1 || n >= harmonics.real.length) return 0;
    return Math.hypot(harmonics.real[n], harmonics.imag[n]);
  }

  function xToFilter(x, y, voice) {
    const xx = clamp(x, 0, 1);
    const yy = clamp(y, 0, 1);
    const goa = voice === "goa";
    const vocal = isVocalChoirVoice(voice);
    const nature = isNatureVoice(voice);
    const historic = isHistoricVoice(voice);
    let minCut = goa ? 640 : vocal ? 780 : nature ? 620 : historic ? 700 : 620;
    let maxCut = goa ? 4800 : vocal ? 5600 : nature ? 7800 : historic ? 5400 : 6200;
    let qBase = goa ? 1.4 : vocal || nature ? 0.62 : historic ? 0.78 : 0.72;
    let qSpan = goa ? 16 : vocal || nature ? 3.2 : historic ? 4.6 : 7.4;
    if (voice === "house-trance") {
      minCut = 620;
      maxCut = 5400;
      qBase = 1.15;
      qSpan = 9.5;
    } else if (voice === "progressive-edm") {
      minCut = 640;
      maxCut = 7200;
      qBase = 0.85;
      qSpan = 6.4;
    } else if (voice === "deep-house") {
      minCut = 560;
      maxCut = 2800;
      qBase = 0.55;
      qSpan = 2.4;
    } else if (voice === "electro-edm") {
      minCut = 700;
      maxCut = 2200;
      qBase = 2.1;
      qSpan = 6.2;
    } else if (voice === "future-bass") {
      minCut = 600;
      maxCut = 8200;
      qBase = 0.85;
      qSpan = 6.6;
    } else if (voice === "theremin") {
      minCut = 900;
      maxCut = 4200;
      qBase = 0.55;
      qSpan = 1.4;
    } else if (voice === "ondes-martenot") {
      minCut = 720;
      maxCut = 2800;
      qBase = 0.85;
      qSpan = 2.8;
    } else if (voice === "trautonium") {
      minCut = 640;
      maxCut = 2800;
      qBase = 1.6;
      qSpan = 6.4;
    } else if (voice === "glass-armonica") {
      minCut = 1400;
      maxCut = 7200;
      qBase = 0.62;
      qSpan = 2.2;
    } else if (voice === "mellotron") {
      minCut = 980;
      maxCut = 3600;
      qBase = 0.7;
      qSpan = 1.8;
    }
    const cutoff = minCut * Math.pow(maxCut / minCut, xx) * (1 + yy * 0.18);
    const q = qBase + xx * qSpan;
    return {
      cutoff: clamp(cutoff, 80, 9000),
      q: clamp(q, 0.5, 18),
      shimmer: Math.round(xx * 100),
      wobble: voice === "future-bass" ? 0.08 + xx * 0.86 : 0,
    };
  }

  function loopDurationSec(bars, bpm) {
    const b = AMBIENT_LOOP_BARS.indexOf(Number(bars)) >= 0 ? Number(bars) : 4;
    const tempo = Math.max(40, Number(bpm) || 120);
    return b * 4 * (60 / tempo);
  }

  function downsampleCurve(curve, maxPoints) {
    const src = cloneCurve(curve);
    if (src.length <= maxPoints) return src;
    const out = [];
    const last = src.length - 1;
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.round((i / (maxPoints - 1)) * last);
      out.push(src[idx]);
    }
    return out;
  }

  function sampleCurve(curve, t, loopDur) {
    const pts = Array.isArray(curve) ? curve : [];
    if (!pts.length) return { x: 0.5, y: 0.5 };
    const dur = Math.max(0.001, loopDur || 1);
    if (pts.length === 1) return { x: pts[0].x, y: pts[0].y };
    let tt = t % dur;
    if (tt < 0) tt += dur;
    if (tt <= pts[0].t) return { x: pts[0].x, y: pts[0].y };
    for (let i = 1; i < pts.length; i++) {
      if (tt <= pts[i].t) {
        const a = pts[i - 1];
        const b = pts[i];
        const span = Math.max(0.0001, b.t - a.t);
        const u = (tt - a.t) / span;
        return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
      }
    }
    const last = pts[pts.length - 1];
    const first = pts[0];
    const wrapStart = last.t;
    const wrapEnd = dur + first.t;
    if (wrapEnd <= wrapStart) return { x: last.x, y: last.y };
    const u = (tt - wrapStart) / (wrapEnd - wrapStart);
    return { x: last.x + (first.x - last.x) * u, y: last.y + (first.y - last.y) * u };
  }

  function closeCurveLoop(curve, loopDur, lastX, lastY) {
    const pts = cloneCurve(curve);
    const dur = Math.max(0.05, loopDur || 1);
    if (!pts.length) {
      pts.push({ t: 0, x: lastX, y: lastY });
    }
    const last = pts[pts.length - 1];
    if (last.t < dur - 0.01) pts.push({ t: dur, x: last.x, y: last.y });
    else last.t = dur;
    return downsampleCurve(pts, MAX_CURVE_POINTS);
  }

  global.StudioAmbient = {
    AMBIENT_VOICES,
    AMBIENT_VOICE_IDS,
    AMBIENT_VOICE_GROUPS,
    VOCAL_CHOIR_IDS,
    EDM_VOICE_IDS,
    HISTORIC_VOICE_IDS,
    NATURE_VOICE_IDS,
    VOWEL_WAYPOINTS,
    AMBIENT_RANGES,
    AMBIENT_RANGE_IDS,
    AMBIENT_LOOP_BARS,
    ROOT_MIN,
    ROOT_MAX,
    DEFAULT_ROOT,
    PAD_OUTPUT_GAIN,
    LOW_Y_BOOST_DB,
    MAX_CURVE_POINTS,
    WAVE_SLOT_COUNT,
    WAVE_TRACK_IDS,
    WAVE_SLOT_COLORS,
    waveTrackId,
    waveSlotIndexFromTrackId,
    isAmbientWaveTrackId,
    voiceDisplayName,
    slotHasRecording,
    waveSlotLabel,
    defaultAmbientSlots,
    emptyAmbientRuntime,
    cloneAmbientSlots,
    restoreAmbientSlots,
    midiToFreq,
    noteName,
    rootChoices,
    defaultAmbientState,
    cloneAmbientState,
    restoreAmbientState,
    yToMidi,
    mappedMidi,
    soundingMidi,
    voiceRegisterOffset,
    lowPitchLoudnessGain,
    voicePadMakeup,
    padOutputGain,
    xToFilter,
    isVocalChoirVoice,
    isNatureVoice,
    isEdmVoice,
    isHistoricVoice,
    natureTone,
    historicTone,
    choirThirdSemitones,
    scaleChordSemitones,
    scaleChordRatios,
    vowelFormants,
    formantScaleForHarm,
    glottalPulseHarmonics,
    harmonicMagnitude,
    loopDurationSec,
    sampleCurve,
    closeCurveLoop,
    downsampleCurve,
    cloneCurve,
    scalePitchClasses,
    nearestScaleMidi,
  };
})(window);
