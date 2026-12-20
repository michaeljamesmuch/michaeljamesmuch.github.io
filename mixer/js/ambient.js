/* Ambient Wave Pad helpers: pitch/filter mapping, curve sampling, mix state. */
(function (global) {
  const AMBIENT_VOICES = [
    { id: "organ", name: "Warm Organ" },
    { id: "analog", name: "Analog Synth" },
    { id: "pad", name: "Lush Pad" },
    { id: "strings", name: "Ambient Strings" },
    { id: "choir", name: "Space Choir" },
    { id: "goa", name: "Goa Trance" },
    { id: "trio", name: "Harmonizing Trio" },
    { id: "smallChoir", name: "Small Choir" },
    { id: "largeChoir", name: "Large Choir" },
    { id: "wind", name: "Wind in Leaves" },
    { id: "ocean", name: "Ocean Waves" },
  ];
  const VOCAL_CHOIR_IDS = ["trio", "smallChoir", "largeChoir"];
  const NATURE_VOICE_IDS = ["wind", "ocean"];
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
  const DEFAULT_ROOT = 48;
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

  function isVocalChoirVoice(voice) {
    return VOCAL_CHOIR_IDS.indexOf(voice) >= 0;
  }

  function isNatureVoice(voice) {
    return NATURE_VOICE_IDS.indexOf(voice) >= 0;
  }

  function natureTone(x, y, voice) {
    const xx = clamp(x, 0, 1);
    const yy = clamp(y, 0, 1);
    if (voice === "ocean") {
      const swell = 0.1 + yy * 0.9;
      const crash = yy * yy;
      const rumble = swell * (0.92 - xx * 0.38);
      const foam = (0.06 + crash * 0.94) * (0.18 + xx * 0.82);
      return {
        kind: "ocean",
        intensity: swell,
        rumble: rumble,
        foam: foam,
        rumbleCut: 140 + (1 - xx) * 260 + yy * 90,
        washCut: 280 + xx * 220 + yy * 160,
        foamCut: 1600 + xx * 4800 + yy * 900,
        shimmer: Math.round(xx * 100),
        label: (yy < 0.28 ? "Receded" : yy > 0.72 ? "Crash" : "Swell") + " " + Math.round(swell * 100) + "% · " + (xx < 0.4 ? "Offshore" : xx > 0.7 ? "Foam" : "Shore") + " " + Math.round(xx * 100) + "%",
      };
    }
    const intensity = 0.16 + yy * 0.84;
    return {
      kind: "wind",
      intensity: intensity,
      gustA: 240 + yy * 420 + xx * 280,
      gustB: 520 + yy * 760 + xx * 980,
      leaf: (0.05 + yy * 0.28) * (0.12 + xx * 0.88),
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

  function vowelFormants(x) {
    const t = clamp(Number(x) || 0, 0, 1);
    const lerp = (a, b) => a + (b - a) * t;
    return {
      f1: lerp(310, 740),
      f2: lerp(860, 1120),
      f3: lerp(2240, 2480),
      q1: lerp(8.4, 5.6),
      q2: lerp(9.2, 6.4),
      q3: lerp(7.1, 5.2),
      morph: Math.round(t * 100),
      vowel: t < 0.34 ? "ooh" : t > 0.66 ? "ahh" : "oh",
    };
  }

  function xToFilter(x, y, voice) {
    const xx = clamp(x, 0, 1);
    const yy = clamp(y, 0, 1);
    const goa = voice === "goa";
    const vocal = isVocalChoirVoice(voice);
    const nature = isNatureVoice(voice);
    const minCut = goa ? 160 : vocal ? 780 : nature ? 420 : 210;
    const maxCut = goa ? 4800 : vocal ? 5600 : nature ? 7800 : 6200;
    const cutoff = minCut * Math.pow(maxCut / minCut, xx) * (1 + yy * 0.18);
    const q = (goa ? 1.4 : vocal || nature ? 0.62 : 0.72) + xx * (goa ? 16 : vocal || nature ? 3.2 : 7.4);
    return {
      cutoff: clamp(cutoff, 80, 9000),
      q: clamp(q, 0.5, 18),
      shimmer: Math.round(xx * 100),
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
    VOCAL_CHOIR_IDS,
    NATURE_VOICE_IDS,
    AMBIENT_RANGES,
    AMBIENT_RANGE_IDS,
    AMBIENT_LOOP_BARS,
    ROOT_MIN,
    ROOT_MAX,
    DEFAULT_ROOT,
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
    xToFilter,
    isVocalChoirVoice,
    isNatureVoice,
    natureTone,
    choirThirdSemitones,
    vowelFormants,
    loopDurationSec,
    sampleCurve,
    closeCurveLoop,
    downsampleCurve,
    cloneCurve,
    scalePitchClasses,
    nearestScaleMidi,
  };
})(window);
