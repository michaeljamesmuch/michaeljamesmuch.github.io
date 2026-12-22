/* Original Web Audio synthesis for DJ Studio loops, basslines, FX, and hits. */
(function (global) {
  const NATIVE_BPM = 120;
  const SAMPLE_RATE = 44100;

  const LIBRARY = [
    { id: "houseFour", name: "House 4-on-the-Floor", bank: "beats", loop: true, bars: 2, color: "#e0a23a" },
    { id: "goaRoll", name: "Goa Trance Roll", bank: "beats", loop: true, bars: 2, color: "#d4af37" },
    { id: "boomBap", name: "Boom Bap", bank: "beats", loop: true, bars: 2, color: "#c9844a" },
    { id: "breakbeat", name: "Breakbeat", bank: "beats", loop: true, bars: 2, color: "#e06a5c" },
    { id: "electro", name: "Electro Groove", bank: "beats", loop: true, bars: 2, color: "#6aa7e0" },
    { id: "funkyPerc", name: "Funky Percussion", bank: "beats", loop: true, bars: 2, color: "#3dcc8a" },
    { id: "trap", name: "Trap Groove", bank: "beats", loop: true, bars: 2, color: "#d46a8a" },
    { id: "ambientPulse", name: "Ambient Pulse", bank: "beats", loop: true, bars: 2, color: "#8ab4d4" },
    { id: "goaAcid", name: "Goa Acid Line", bank: "bass", loop: true, bars: 2, color: "#f0c36a" },
    { id: "tangerineArp", name: "Tangerine Dream Arp", bank: "bass", loop: true, bars: 2, color: "#e0c36a" },
    { id: "deepHouseBass", name: "Deep House Bass", bank: "bass", loop: true, bars: 2, color: "#c9844a" },
    { id: "synthChords", name: "Synth Chords", bank: "bass", loop: true, bars: 2, color: "#6aa7e0" },
    { id: "choirSwell", name: "Choir Swell", bank: "bass", loop: true, bars: 2, color: "#b9a0e0" },
    { id: "futureBass", name: "Future Bass Stabs", bank: "bass", loop: true, bars: 2, color: "#3dcc8a" },
    { id: "riser", name: "Riser Sweep", bank: "fx", loop: false, bars: 0, color: "#e0a23a" },
    { id: "subDrop", name: "Sub Drop", bank: "fx", loop: false, bars: 0, color: "#c9844a" },
    { id: "vinylScratch", name: "Vinyl Scratch", bank: "fx", loop: false, bars: 0, color: "#d4af37" },
    { id: "tapeStop", name: "Tape Stop", bank: "fx", loop: false, bars: 0, color: "#e06a5c" },
    { id: "airhorn", name: "Airhorn / Brass Stab", bank: "fx", loop: false, bars: 0, color: "#f0c36a" },
    { id: "laserZap", name: "Laser Zap", bank: "fx", loop: false, bars: 0, color: "#6aa7e0" },
    { id: "reverseCymbal", name: "Reverse Cymbal", bank: "fx", loop: false, bars: 0, color: "#8ab4d4" },
    { id: "sciFiSweep", name: "Sci-Fi Sweep", bank: "fx", loop: false, bars: 0, color: "#3dcc8a" },
    { id: "kickPunch", name: "Kick Punch", bank: "hits", loop: false, bars: 0, color: "#e0a23a" },
    { id: "snareCrack", name: "Snare Crack", bank: "hits", loop: false, bars: 0, color: "#e06a5c" },
    { id: "clapStack", name: "Clap Stack", bank: "hits", loop: false, bars: 0, color: "#d4af37" },
    { id: "cowbell", name: "Cowbell", bank: "hits", loop: false, bars: 0, color: "#f0c36a" },
    { id: "vocalHey", name: "Vocal Hey / Yeah", bank: "hits", loop: false, bars: 0, color: "#3dcc8a" },
    { id: "crash", name: "Crash Cymbal", bank: "hits", loop: false, bars: 0, color: "#8ab4d4" },
    { id: "congaHit", name: "Conga Hit", bank: "hits", loop: false, bars: 0, color: "#c9844a" },
    { id: "rimshot", name: "Rimshot", bank: "hits", loop: false, bars: 0, color: "#d46a8a" },
    { id: "orchStrings", name: "Recorded String Swell", bank: "orchestra", loop: true, bars: 2, color: "#7ad0b0" },
    { id: "orchBrass", name: "Recorded Brass Choir", bank: "orchestra", loop: true, bars: 2, color: "#e0c36a" },
    { id: "orchTimpani", name: "Recorded Timpani Hit", bank: "orchestra", loop: false, bars: 0, color: "#c9844a" },
    { id: "orchCrash", name: "Recorded Crash Cymbal", bank: "orchestra", loop: false, bars: 0, color: "#8ab4d4" },
    { id: "orchHornStab", name: "Recorded Horn Stab", bank: "orchestra", loop: false, bars: 0, color: "#f0c36a" },
    { id: "orchPizz", name: "Recorded Pizzicato Stab", bank: "orchestra", loop: false, bars: 0, color: "#3dcc8a" },
    { id: "orchGong", name: "Recorded Gong", bank: "orchestra", loop: false, bars: 0, color: "#d4af37" },
    { id: "orchSnare", name: "Recorded Concert Snare", bank: "orchestra", loop: false, bars: 0, color: "#e06a5c" },
  ];

  const BANKS = [
    { id: "beats", name: "Beats", loop: true },
    { id: "bass", name: "Bass & Melodic", loop: true },
    { id: "fx", name: "FX & Drops", loop: false },
    { id: "hits", name: "Hits & Chops", loop: false },
    { id: "orchestra", name: "Recorded Orchestra", loop: false },
  ];

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function itemById(id) {
    return LIBRARY.find((item) => item.id === id) || null;
  }

  function bankItems(bank) {
    return LIBRARY.filter((item) => item.bank === bank);
  }

  function makeNoiseBuffer(ctx, seconds) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * (seconds || 1)));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function envGain(ctx, dest, time, peak, attack, hold, release) {
    const g = ctx.createGain();
    const a = Math.max(0.003, attack);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + a);
    const holdEnd = time + a + Math.max(0, hold);
    g.gain.setValueAtTime(Math.max(0.0002, peak), holdEnd);
    g.gain.exponentialRampToValueAtTime(0.0001, holdEnd + Math.max(0.02, release));
    g.connect(dest);
    return g;
  }

  function playOsc(ctx, dest, time, type, freq, peak, attack, hold, release, detune) {
    const osc = ctx.createOscillator();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, time);
    if (detune) osc.detune.setValueAtTime(detune, time);
    const g = envGain(ctx, dest, time, peak, attack, hold, release);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + attack + hold + release + 0.03);
    return osc;
  }

  function playNoise(ctx, dest, noise, time, peak, attack, hold, release, filterType, freq, q) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType || "highpass";
    filter.frequency.value = freq || 4000;
    filter.Q.value = q || 0.7;
    const g = envGain(ctx, dest, time, peak, attack, hold, release);
    src.connect(filter);
    filter.connect(g);
    src.start(time);
    src.stop(time + attack + hold + release + 0.04);
  }

  function playKick(ctx, dest, noise, time, vel) {
    const v = vel == null ? 1 : vel;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(168, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.12);
    const g = envGain(ctx, dest, time, 0.95 * v, 0.004, 0.04, 0.18);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.28);
    playOsc(ctx, dest, time, "triangle", 92, 0.28 * v, 0.003, 0.02, 0.1);
    playNoise(ctx, dest, noise, time, 0.22 * v, 0.001, 0.008, 0.04, "bandpass", 2800, 1.4);
    playOsc(ctx, dest, time, "square", 2100, 0.05 * v, 0.001, 0.004, 0.02);
  }

  function playSnare(ctx, dest, noise, time, vel) {
    const v = vel == null ? 1 : vel;
    playNoise(ctx, dest, noise, time, 0.55 * v, 0.002, 0.03, 0.12, "bandpass", 1800, 0.9);
    playNoise(ctx, dest, noise, time, 0.28 * v, 0.001, 0.02, 0.08, "highpass", 4500, 0.7);
    playOsc(ctx, dest, time, "triangle", 196, 0.32 * v, 0.002, 0.02, 0.08);
    playOsc(ctx, dest, time, "sine", 330, 0.12 * v, 0.002, 0.015, 0.06);
  }

  function playHat(ctx, dest, noise, time, vel, open) {
    const v = vel == null ? 0.6 : vel;
    playNoise(ctx, dest, noise, time, 0.22 * v, 0.001, open ? 0.08 : 0.012, open ? 0.16 : 0.04, "highpass", 7000, 0.8);
    playNoise(ctx, dest, noise, time, 0.1 * v, 0.001, 0.01, 0.03, "bandpass", 9800, 1.2);
  }

  function playClap(ctx, dest, noise, time, vel) {
    const v = vel == null ? 1 : vel;
    [0, 0.012, 0.024].forEach((off, i) => {
      playNoise(ctx, dest, noise, time + off, (0.28 - i * 0.04) * v, 0.001, 0.012, 0.08, "bandpass", 1400 + i * 200, 0.8);
    });
    playNoise(ctx, dest, noise, time, 0.16 * v, 0.001, 0.02, 0.1, "highpass", 3500, 0.7);
  }

  function playTom(ctx, dest, time, freq, vel) {
    const v = vel == null ? 0.8 : vel;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 1.4, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.08);
    const g = envGain(ctx, dest, time, 0.55 * v, 0.004, 0.04, 0.16);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.24);
    playOsc(ctx, dest, time, "triangle", freq * 2.02, 0.12 * v, 0.003, 0.02, 0.08);
  }

  function playConga(ctx, dest, noise, time, vel) {
    const v = vel == null ? 0.85 : vel;
    playOsc(ctx, dest, time, "sine", 220, 0.42 * v, 0.003, 0.03, 0.12);
    playOsc(ctx, dest, time, "triangle", 440, 0.16 * v, 0.002, 0.02, 0.08);
    playNoise(ctx, dest, noise, time, 0.12 * v, 0.001, 0.01, 0.04, "bandpass", 1800, 1.1);
  }

  function playRim(ctx, dest, noise, time, vel) {
    const v = vel == null ? 0.9 : vel;
    playOsc(ctx, dest, time, "square", 820, 0.18 * v, 0.001, 0.008, 0.03);
    playNoise(ctx, dest, noise, time, 0.28 * v, 0.001, 0.01, 0.04, "bandpass", 2400, 1.6);
  }

  function playCowbell(ctx, dest, time, vel) {
    const v = vel == null ? 0.85 : vel;
    playOsc(ctx, dest, time, "square", 540, 0.22 * v, 0.002, 0.04, 0.12);
    playOsc(ctx, dest, time, "square", 845, 0.18 * v, 0.002, 0.04, 0.12);
    playOsc(ctx, dest, time, "triangle", 1690, 0.08 * v, 0.002, 0.02, 0.08);
  }

  function playCrash(ctx, dest, noise, time, vel) {
    const v = vel == null ? 0.9 : vel;
    playNoise(ctx, dest, noise, time, 0.38 * v, 0.002, 0.12, 0.7, "highpass", 4500, 0.6);
    playNoise(ctx, dest, noise, time, 0.18 * v, 0.002, 0.08, 0.5, "bandpass", 7800, 0.8);
    playOsc(ctx, dest, time, "triangle", 6200, 0.05 * v, 0.002, 0.04, 0.3);
  }

  function playShaker(ctx, dest, noise, time, vel) {
    playNoise(ctx, dest, noise, time, 0.14 * (vel || 0.6), 0.001, 0.02, 0.05, "highpass", 5500, 0.7);
  }

  function playBassNote(ctx, dest, time, midi, dur, vel, acid) {
    const freq = midiToFreq(midi);
    const v = vel == null ? 0.8 : vel;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = acid ? 8 : 1.4;
    filter.frequency.setValueAtTime(acid ? 420 : 780, time);
    filter.frequency.exponentialRampToValueAtTime(acid ? 1800 : 1400, time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(acid ? 280 : 520, time + Math.max(0.08, dur * 0.85));
    const g = envGain(ctx, filter, time, 0.42 * v, 0.008, Math.max(0.04, dur * 0.55), Math.max(0.06, dur * 0.35));
    filter.connect(dest);
    ["sawtooth", "square"].forEach((type, i) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      const og = ctx.createGain();
      og.gain.value = i === 0 ? 0.7 : 0.28;
      osc.connect(og);
      og.connect(g);
      osc.start(time);
      osc.stop(time + dur + 0.08);
    });
    playOsc(ctx, dest, time, "triangle", freq * 2, 0.12 * v, 0.006, dur * 0.4, dur * 0.3);
    playOsc(ctx, dest, time, "sine", freq * 3, 0.05 * v, 0.006, dur * 0.3, dur * 0.25);
  }

  function playChord(ctx, dest, time, midis, dur, vel, voice) {
    const v = vel == null ? 0.7 : vel;
    midis.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const type = voice === "choir" ? "sawtooth" : "sawtooth";
      playOsc(ctx, dest, time, type, freq, (0.12 - idx * 0.01) * v, voice === "choir" ? 0.18 : 0.03, dur * 0.55, dur * 0.4);
      playOsc(ctx, dest, time, "triangle", freq * 2, 0.04 * v, 0.04, dur * 0.4, dur * 0.3);
    });
    if (voice === "choir") {
      const formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.value = 780;
      formant.Q.value = 2.2;
      playOsc(ctx, formant, time, "sawtooth", midiToFreq(midis[0] + 12), 0.08 * v, 0.2, dur * 0.5, dur * 0.35);
      formant.connect(dest);
    }
  }

  function playStab(ctx, dest, time, midis, vel) {
    playChord(ctx, dest, time, midis, 0.22, vel || 0.85, "stab");
    playOsc(ctx, dest, time, "square", midiToFreq(midis[0] + 12), 0.08, 0.004, 0.04, 0.1);
  }

  function stepTime(step, bpm) {
    return step * (60 / bpm / 4);
  }

  function renderHouse(ctx, dest, noise, bpm) {
    for (let bar = 0; bar < 2; bar++) {
      for (let b = 0; b < 4; b++) {
        const t = stepTime(bar * 16 + b * 4, bpm);
        playKick(ctx, dest, noise, t, 1);
        playHat(ctx, dest, noise, t + stepTime(2, bpm), 0.55, false);
        playHat(ctx, dest, noise, t + stepTime(3, bpm), 0.28, true);
      }
      playClap(ctx, dest, noise, stepTime(bar * 16 + 4, bpm), 0.9);
      playClap(ctx, dest, noise, stepTime(bar * 16 + 12, bpm), 0.95);
    }
  }

  function renderGoa(ctx, dest, noise, bpm) {
    for (let s = 0; s < 32; s++) {
      const t = stepTime(s, bpm);
      if (s % 4 === 0) playKick(ctx, dest, noise, t, 0.95);
      playHat(ctx, dest, noise, t, s % 2 === 0 ? 0.42 : 0.28, false);
      if (s % 8 === 4) playSnare(ctx, dest, noise, t, 0.7);
      if (s % 4 === 2) playShaker(ctx, dest, noise, t, 0.5);
    }
  }

  function renderBoom(ctx, dest, noise, bpm) {
    const kicks = [0, 6, 10, 16, 22, 26];
    const snares = [4, 12, 20, 28];
    kicks.forEach((s) => playKick(ctx, dest, noise, stepTime(s, bpm), s % 16 === 0 ? 1 : 0.78));
    snares.forEach((s) => playSnare(ctx, dest, noise, stepTime(s, bpm), 1));
    for (let s = 0; s < 32; s += 2) playHat(ctx, dest, noise, stepTime(s, bpm), 0.4, false);
    playHat(ctx, dest, noise, stepTime(14, bpm), 0.45, true);
    playHat(ctx, dest, noise, stepTime(30, bpm), 0.5, true);
    playRim(ctx, dest, noise, stepTime(7, bpm), 0.4);
    playRim(ctx, dest, noise, stepTime(23, bpm), 0.38);
  }

  function renderBreak(ctx, dest, noise, bpm) {
    [0, 3, 8, 10, 16, 19, 24, 26].forEach((s, i) => playKick(ctx, dest, noise, stepTime(s, bpm), i % 2 ? 0.72 : 1));
    [4, 12, 14, 20, 28, 30].forEach((s) => playSnare(ctx, dest, noise, stepTime(s, bpm), s % 8 === 4 ? 1 : 0.55));
    for (let s = 0; s < 32; s++) playHat(ctx, dest, noise, stepTime(s, bpm), s % 2 ? 0.22 : 0.4, s % 8 === 6);
    playCrash(ctx, dest, noise, stepTime(0, bpm), 0.45);
  }

  function renderElectro(ctx, dest, noise, bpm) {
    for (let s = 0; s < 32; s += 4) playKick(ctx, dest, noise, stepTime(s, bpm), 1);
    [4, 12, 20, 28].forEach((s) => playClap(ctx, dest, noise, stepTime(s, bpm), 0.85));
    for (let s = 0; s < 32; s += 2) playHat(ctx, dest, noise, stepTime(s, bpm), 0.38, false);
    playCowbell(ctx, dest, stepTime(2, bpm), 0.55);
    playCowbell(ctx, dest, stepTime(10, bpm), 0.5);
    playCowbell(ctx, dest, stepTime(18, bpm), 0.55);
    playCowbell(ctx, dest, stepTime(26, bpm), 0.5);
    playTom(ctx, dest, stepTime(15, bpm), 140, 0.6);
    playTom(ctx, dest, stepTime(31, bpm), 110, 0.7);
  }

  function renderFunky(ctx, dest, noise, bpm) {
    [0, 7, 10, 16, 23, 26].forEach((s) => playKick(ctx, dest, noise, stepTime(s, bpm), 0.82));
    [4, 12, 20, 28].forEach((s) => playSnare(ctx, dest, noise, stepTime(s, bpm), 0.7));
    for (let s = 0; s < 32; s++) {
      playShaker(ctx, dest, noise, stepTime(s, bpm), s % 2 ? 0.35 : 0.55);
      if (s % 4 === 2) playConga(ctx, dest, noise, stepTime(s, bpm), 0.55);
      if (s % 8 === 6) playRim(ctx, dest, noise, stepTime(s, bpm), 0.45);
    }
    playCowbell(ctx, dest, stepTime(8, bpm), 0.4);
    playCowbell(ctx, dest, stepTime(24, bpm), 0.42);
  }

  function renderTrap(ctx, dest, noise, bpm) {
    [0, 6, 16, 19, 22].forEach((s) => playKick(ctx, dest, noise, stepTime(s, bpm), 1));
    [8, 24].forEach((s) => playSnare(ctx, dest, noise, stepTime(s, bpm), 1));
    [8, 24].forEach((s) => playClap(ctx, dest, noise, stepTime(s, bpm), 0.7));
    for (let s = 0; s < 32; s++) {
      const roll = s >= 28;
      if (s % 2 === 0 || roll) playHat(ctx, dest, noise, stepTime(s, bpm), roll ? 0.5 : 0.32, false);
    }
    playHat(ctx, dest, noise, stepTime(14, bpm), 0.4, true);
    playHat(ctx, dest, noise, stepTime(30, bpm), 0.45, true);
  }

  function renderAmbientPulse(ctx, dest, noise, bpm) {
    for (let s = 0; s < 32; s += 4) {
      playKick(ctx, dest, noise, stepTime(s, bpm), 0.55);
      playOsc(ctx, dest, stepTime(s, bpm), "sine", 110, 0.12, 0.02, 0.2, 0.4);
    }
    for (let s = 2; s < 32; s += 4) playHat(ctx, dest, noise, stepTime(s, bpm), 0.22, true);
    playChord(ctx, dest, 0.02, [57, 60, 64, 67], 3.6, 0.45, "choir");
  }

  function renderGoaAcid(ctx, dest, bpm) {
    const notes = [45, 45, 48, 45, 43, 45, 50, 48, 45, 45, 52, 50, 48, 45, 43, 41];
    notes.forEach((midi, i) => {
      playBassNote(ctx, dest, stepTime(i * 2, bpm), midi, 0.22, 0.9, true);
    });
  }

  function renderTangerine(ctx, dest, bpm) {
    const arp = [69, 72, 76, 79, 76, 72, 69, 67, 64, 67, 71, 74, 71, 67, 64, 62];
    arp.forEach((midi, i) => {
      const t = stepTime(i * 2, bpm);
      playOsc(ctx, dest, t, "sawtooth", midiToFreq(midi), 0.16, 0.01, 0.08, 0.12);
      playOsc(ctx, dest, t, "triangle", midiToFreq(midi + 12), 0.07, 0.01, 0.06, 0.1);
    });
  }

  function renderDeepHouseBass(ctx, dest, bpm) {
    const notes = [
      [0, 41, 3], [6, 41, 2], [10, 44, 2], [16, 36, 3], [22, 36, 2], [26, 39, 2],
    ];
    notes.forEach(([step, midi, dur]) => {
      playBassNote(ctx, dest, stepTime(step, bpm), midi, dur * (60 / bpm / 4), 0.92, false);
    });
  }

  function renderSynthChords(ctx, dest, bpm) {
    const chords = [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [48, 52, 55, 59],
      [55, 59, 62, 65],
    ];
    chords.forEach((chord, i) => {
      playChord(ctx, dest, stepTime(i * 8, bpm), chord, 0.9, 0.8, "stab");
    });
  }

  function renderChoirSwell(ctx, dest, bpm) {
    playChord(ctx, dest, 0.02, [52, 55, 59, 64], 1.8, 0.85, "choir");
    playChord(ctx, dest, stepTime(16, bpm), [53, 57, 60, 65], 1.8, 0.85, "choir");
  }

  function renderFutureBass(ctx, dest, bpm) {
    const stabs = [
      [0, [60, 64, 67, 71]],
      [6, [60, 64, 67]],
      [8, [57, 60, 64, 69]],
      [14, [57, 60, 64]],
      [16, [53, 57, 60, 65]],
      [22, [53, 57, 60]],
      [24, [55, 59, 62, 67]],
      [30, [55, 59, 62]],
    ];
    stabs.forEach(([step, chord]) => playStab(ctx, dest, stepTime(step, bpm), chord, 0.9));
  }

  function renderRiser(ctx, dest, noise) {
    const dur = 2.4;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, 0.02);
    osc.frequency.exponentialRampToValueAtTime(2400, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(400, 0.02);
    filter.frequency.exponentialRampToValueAtTime(4200, dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0.02);
    g.gain.exponentialRampToValueAtTime(0.45, dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, dur + 0.15);
    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(0.02);
    osc.stop(dur + 0.2);
    playNoise(ctx, dest, noise, 0.02, 0.18, 0.4, 1.6, 0.3, "highpass", 2000, 0.7);
  }

  function renderSubDrop(ctx, dest, noise) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, 0.02);
    osc.frequency.exponentialRampToValueAtTime(38, 0.7);
    const g = envGain(ctx, dest, 0.02, 0.85, 0.01, 0.12, 0.7);
    osc.connect(g);
    osc.start(0.02);
    osc.stop(0.9);
    playOsc(ctx, dest, 0.02, "triangle", 220, 0.22, 0.008, 0.08, 0.3);
    playNoise(ctx, dest, noise, 0.02, 0.2, 0.002, 0.04, 0.18, "bandpass", 1800, 1.1);
  }

  function renderScratch(ctx, dest, noise) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(600, 0.02);
    filter.frequency.linearRampToValueAtTime(2800, 0.12);
    filter.frequency.linearRampToValueAtTime(500, 0.28);
    filter.frequency.linearRampToValueAtTime(3200, 0.42);
    const g = envGain(ctx, dest, 0.02, 0.55, 0.01, 0.35, 0.12);
    src.connect(filter);
    filter.connect(g);
    src.start(0.02);
    src.stop(0.55);
    playOsc(ctx, dest, 0.08, "sawtooth", 240, 0.12, 0.01, 0.08, 0.1);
  }

  function renderTapeStop(ctx, dest, noise) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(440, 0.02);
    osc.frequency.exponentialRampToValueAtTime(70, 0.7);
    const g = envGain(ctx, dest, 0.02, 0.4, 0.01, 0.2, 0.5);
    osc.connect(g);
    osc.start(0.02);
    osc.stop(0.8);
    playNoise(ctx, dest, noise, 0.02, 0.16, 0.01, 0.2, 0.4, "bandpass", 1600, 0.9);
  }

  function renderAirhorn(ctx, dest) {
    [233, 311, 349, 466].forEach((freq, i) => {
      playOsc(ctx, dest, 0.02, "sawtooth", freq, 0.22 - i * 0.02, 0.02, 0.45, 0.25);
      playOsc(ctx, dest, 0.02, "square", freq * 2, 0.06, 0.02, 0.3, 0.2);
    });
  }

  function renderLaser(ctx, dest) {
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(1800, 0.02);
    osc.frequency.exponentialRampToValueAtTime(180, 0.28);
    const g = envGain(ctx, dest, 0.02, 0.35, 0.004, 0.08, 0.18);
    osc.connect(g);
    osc.start(0.02);
    osc.stop(0.32);
    playOsc(ctx, dest, 0.02, "sawtooth", 2400, 0.12, 0.003, 0.05, 0.12);
  }

  function renderReverseCymbal(ctx, dest, noise) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 3500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0.02);
    g.gain.exponentialRampToValueAtTime(0.5, 1.15);
    g.gain.exponentialRampToValueAtTime(0.0001, 1.28);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(0.02);
    src.stop(1.32);
  }

  function renderSciFi(ctx, dest) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, 0.02);
    osc.frequency.exponentialRampToValueAtTime(1760, 0.55);
    osc.frequency.exponentialRampToValueAtTime(330, 1.1);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(500, 0.02);
    filter.frequency.exponentialRampToValueAtTime(2800, 0.55);
    filter.frequency.exponentialRampToValueAtTime(700, 1.1);
    const g = envGain(ctx, dest, 0.02, 0.38, 0.02, 0.8, 0.28);
    osc.connect(filter);
    filter.connect(g);
    osc.start(0.02);
    osc.stop(1.2);
  }

  function renderVocalHey(ctx, dest) {
    const formants = [
      { f: 700, q: 4, g: 0.28 },
      { f: 1220, q: 5, g: 0.18 },
      { f: 2600, q: 6, g: 0.1 },
    ];
    formants.forEach((fmt) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(196, 0.02);
      osc.frequency.linearRampToValueAtTime(220, 0.18);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = fmt.f;
      bp.Q.value = fmt.q;
      const g = envGain(ctx, dest, 0.02, fmt.g, 0.02, 0.12, 0.18);
      osc.connect(bp);
      bp.connect(g);
      osc.start(0.02);
      osc.stop(0.38);
    });
    playOsc(ctx, dest, 0.02, "triangle", 392, 0.08, 0.02, 0.1, 0.14);
  }

  function durationFor(item) {
    if (item.loop) return item.bars * 4 * (60 / NATIVE_BPM);
    if (item.bank === "orchestra") return item.id === "orchGong" || item.id === "orchCrash" ? 2.2 : 1.2;
    if (item.id === "riser") return 2.6;
    if (item.id === "reverseCymbal") return 1.4;
    if (item.id === "sciFiSweep") return 1.3;
    if (item.id === "crash") return 1.2;
    if (item.id === "airhorn") return 0.9;
    if (item.id === "subDrop" || item.id === "tapeStop") return 1.0;
    if (item.id === "vinylScratch") return 0.6;
    return 0.55;
  }

  function playOrchestraHit(ctx, dest, voice, midi, dur, articulation) {
    const Orchestra = global.StudioOrchestra;
    if (Orchestra && Orchestra.isReady(voice, ctx)) {
      Orchestra.play(ctx, dest, 0.02, midi, dur, 0.92, voice, { articulation: articulation || "auto", humanize: false, gain: 1 });
      return;
    }
    playOsc(ctx, dest, 0.02, "sawtooth", midiToFreq(midi), 0.16, 0.02, dur * 0.4, 0.2);
  }

  function renderOrchestraLoop(ctx, dest, kind) {
    const notes = kind === "brass" ? [53, 57, 60, 65] : [48, 55, 60, 64];
    const voice = kind === "brass" ? "recHorn" : "recCello";
    const step = 60 / NATIVE_BPM;
    for (let i = 0; i < 8; i++) {
      playOrchestraHit(ctx, dest, voice, notes[i % notes.length], step * 1.6, "sustain");
    }
  }

  function scheduleItem(ctx, dest, noise, item) {
    const bpm = NATIVE_BPM;
    switch (item.id) {
      case "houseFour": return renderHouse(ctx, dest, noise, bpm);
      case "goaRoll": return renderGoa(ctx, dest, noise, bpm);
      case "boomBap": return renderBoom(ctx, dest, noise, bpm);
      case "breakbeat": return renderBreak(ctx, dest, noise, bpm);
      case "electro": return renderElectro(ctx, dest, noise, bpm);
      case "funkyPerc": return renderFunky(ctx, dest, noise, bpm);
      case "trap": return renderTrap(ctx, dest, noise, bpm);
      case "ambientPulse": return renderAmbientPulse(ctx, dest, noise, bpm);
      case "goaAcid": return renderGoaAcid(ctx, dest, bpm);
      case "tangerineArp": return renderTangerine(ctx, dest, bpm);
      case "deepHouseBass": return renderDeepHouseBass(ctx, dest, bpm);
      case "synthChords": return renderSynthChords(ctx, dest, bpm);
      case "choirSwell": return renderChoirSwell(ctx, dest, bpm);
      case "futureBass": return renderFutureBass(ctx, dest, bpm);
      case "riser": return renderRiser(ctx, dest, noise);
      case "subDrop": return renderSubDrop(ctx, dest, noise);
      case "vinylScratch": return renderScratch(ctx, dest, noise);
      case "tapeStop": return renderTapeStop(ctx, dest, noise);
      case "airhorn": return renderAirhorn(ctx, dest);
      case "laserZap": return renderLaser(ctx, dest);
      case "reverseCymbal": return renderReverseCymbal(ctx, dest, noise);
      case "sciFiSweep": return renderSciFi(ctx, dest);
      case "kickPunch": return playKick(ctx, dest, noise, 0.02, 1);
      case "snareCrack": return playSnare(ctx, dest, noise, 0.02, 1);
      case "clapStack": return playClap(ctx, dest, noise, 0.02, 1);
      case "cowbell": return playCowbell(ctx, dest, 0.02, 1);
      case "vocalHey": return renderVocalHey(ctx, dest);
      case "crash": return playCrash(ctx, dest, noise, 0.02, 1);
      case "congaHit": return playConga(ctx, dest, noise, 0.02, 1);
      case "rimshot": return playRim(ctx, dest, noise, 0.02, 1);
      case "orchStrings": return renderOrchestraLoop(ctx, dest, "strings");
      case "orchBrass": return renderOrchestraLoop(ctx, dest, "brass");
      case "orchTimpani": return playOrchestraHit(ctx, dest, "timpani", 48, 0.9);
      case "orchCrash": return playOrchestraHit(ctx, dest, "crash", 60, 1.6);
      case "orchHornStab": return playOrchestraHit(ctx, dest, "recHorn", 60, 0.4);
      case "orchPizz": return playOrchestraHit(ctx, dest, "recViolin", 67, 0.35, "pizzicato");
      case "orchGong": return playOrchestraHit(ctx, dest, "gong", 40, 2.0);
      case "orchSnare": return playOrchestraHit(ctx, dest, "snare", 50, 0.4);
      default: return playKick(ctx, dest, noise, 0.02, 1);
    }
  }

  function makeSoftClipCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 1.12) * 0.93;
    }
    return curve;
  }

  async function renderItem(id, sampleRate) {
    const item = itemById(id);
    if (!item) throw new Error("Unknown library item " + id);
    const rate = sampleRate || SAMPLE_RATE;
    const duration = durationFor(item);
    const length = Math.max(1, Math.floor(rate * duration));
    const offline = new OfflineAudioContext(2, length, rate);
    if (item.bank === "orchestra" && global.StudioOrchestra) {
      const ids = item.id === "orchStrings" ? ["recCello"]
        : item.id === "orchBrass" || item.id === "orchHornStab" ? ["recHorn"]
        : item.id === "orchPizz" ? ["recViolin"]
        : item.id === "orchTimpani" ? ["timpani"]
        : item.id === "orchCrash" ? ["crash"]
        : item.id === "orchGong" ? ["gong"]
        : item.id === "orchSnare" ? ["snare"]
        : [];
      if (ids.length) await global.StudioOrchestra.ensureInstruments(ids, offline);
    }
    const noise = makeNoiseBuffer(offline, 2);
    const dest = offline.createGain();
    dest.gain.value = 0.9;
    const hp = offline.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 35;
    const presence = offline.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2400;
    presence.Q.value = 0.8;
    presence.gain.value = 2.4;
    const shaper = offline.createWaveShaper();
    shaper.curve = makeSoftClipCurve();
    shaper.oversample = "2x";
    dest.connect(hp);
    hp.connect(presence);
    presence.connect(shaper);
    shaper.connect(offline.destination);
    scheduleItem(offline, dest, noise, item);
    const buffer = await offline.startRendering();
    return { item, buffer, nativeBpm: item.loop ? NATIVE_BPM : 0, duration: buffer.duration };
  }

  function bufferStats(buffer) {
    let peak = 0;
    let sumSq = 0;
    let count = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) {
        peak = Math.max(peak, Math.abs(data[i]));
        sumSq += data[i] * data[i];
        count += 1;
      }
    }
    return { peak, rms: Math.sqrt(sumSq / Math.max(1, count)) };
  }

  async function highpassRms(buffer, cutoffHz) {
    const offline = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    const src = offline.createBufferSource();
    src.buffer = buffer;
    const hp = offline.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = cutoffHz || 300;
    src.connect(hp);
    hp.connect(offline.destination);
    src.start(0);
    const filtered = await offline.startRendering();
    return bufferStats(filtered);
  }

  global.DjSynth = {
    NATIVE_BPM,
    SAMPLE_RATE,
    LIBRARY,
    BANKS,
    itemById,
    bankItems,
    midiToFreq,
    makeSoftClipCurve,
    renderItem,
    bufferStats,
    highpassRms,
    durationFor,
  };
})(window);
