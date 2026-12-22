/* Web Audio engine: original synthesis, per-track mix, offline WAV render. */
(function (global) {
  const {
    STEPS,
    TRACKS,
    PRESETS,
    SEQ_TRACKS,
    SEQ_DRUM_IDS,
    SEQ_SCALES,
    SEQ_VOICE_IDS,
    SUSTAIN_VOICES,
    MAX_INSTRUMENT_TRACKS,
    INSTRUMENT_TRACK_COLORS,
    emptySequencer,
    emptyPart,
    defaultSustainForVoice,
    mixerIdForInstrument,
    instrumentTrackTitle,
    makeInstrumentTrack,
    cloneInstrumentTrack,
    clonePartCells,
    defaultInstrumentTracks,
    tiedNoteRuns,
    voiceName,
  } = global.StudioPatterns;
  const Ambient = global.StudioAmbient;
  const Mixdown = global.StudioMixdown;

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function cloneBeatRows(beat) {
    const next = {};
    SEQ_DRUM_IDS.forEach((id) => {
      next[id] = beat && beat[id] ? beat[id].slice() : Array(32).fill(0);
    });
    return next;
  }

  let captureTrackId = null;
  const capturedOscs = [];

  function makeOsc(ctx) {
    const osc = ctx.createOscillator();
    if (captureTrackId) {
      capturedOscs.push({ osc, trackId: captureTrackId, born: ctx.currentTime, baseDetune: 0 });
      osc.addEventListener("ended", () => {
        const idx = capturedOscs.findIndex((item) => item.osc === osc);
        if (idx >= 0) capturedOscs.splice(idx, 1);
      });
    }
    return osc;
  }

  function makeDistortionCurve(amount) {
    const n = 2048;
    const curve = new Float32Array(n);
    const drive = Math.max(0, Math.min(1, amount));
    if (drive < 0.001) {
      for (let i = 0; i < n; i++) curve[i] = (i * 2) / (n - 1) - 1;
      return curve;
    }
    const soft = 1.2 + drive * 3.4;
    const hard = drive * drive * 18;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const tube = Math.tanh(x * soft);
      const fuzz = Math.sign(x) * (1 - Math.exp(-Math.abs(x) * (4 + hard)));
      const mix = drive < 0.55 ? tube : tube * (1 - (drive - 0.55) / 0.45) + fuzz * ((drive - 0.55) / 0.45);
      curve[i] = Math.max(-1, Math.min(1, mix));
    }
    return curve;
  }

  function distortionMakeup(amount) {
    const drive = Math.max(0, Math.min(1, amount));
    return 1 / (1 + drive * 1.35 + drive * drive * 0.85);
  }

  function dbFromGain(g) {
    if (g <= 0.0001) return "-∞ dB";
    return (20 * Math.log10(g)).toFixed(1) + " dB";
  }

  function makeNoise(ctx) {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function makePinkNoise(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * (seconds || 2));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  function makeBrownNoise(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * (seconds || 2));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.5));
    }
    return buf;
  }

  function makeImpulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  const glottalWaveCache = typeof WeakMap === "function" ? new WeakMap() : null;

  function getGlottalWave(ctx) {
    if (glottalWaveCache && glottalWaveCache.has(ctx)) return glottalWaveCache.get(ctx);
    const harmonics = Ambient.glottalPulseHarmonics(48);
    const wave = ctx.createPeriodicWave(harmonics.real, harmonics.imag);
    if (glottalWaveCache) glottalWaveCache.set(ctx, wave);
    return wave;
  }

  function makeVoiceSoftClipCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 1.08) * 0.94;
    }
    return curve;
  }

  function makeElectroDriveCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 1.9);
    }
    return curve;
  }

  function makeTubeHaloCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 1.28) * 0.96;
    }
    return curve;
  }

  function makeTapeSatCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const driven = x * 1.42;
      curve[i] = Math.tanh(driven) * 0.9 + driven * 0.04;
    }
    return curve;
  }

  function envGain(ctx, dest, time, peak, attack, hold, release) {
    const g = ctx.createGain();
    const a = Math.max(0.004, attack);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + a);
    const holdEnd = time + a + Math.max(0, hold);
    if (hold > 0) g.gain.setValueAtTime(Math.max(0.0002, peak), holdEnd);
    g.gain.exponentialRampToValueAtTime(0.0001, holdEnd + Math.max(0.02, release));
    g.connect(dest);
    return g;
  }

  function playKick(ctx, dest, time, vel) {
    const osc = makeOsc(ctx);
    osc.type = "sine";
    osc.frequency.setValueAtTime(152, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.09);
    const g = envGain(ctx, dest, time, 0.95 * vel, 0.004, 0.02, 0.26);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.32);

    const click = makeOsc(ctx);
    click.type = "triangle";
    click.frequency.setValueAtTime(1700, time);
    click.frequency.exponentialRampToValueAtTime(180, time + 0.025);
    const cg = envGain(ctx, dest, time, 0.16 * vel, 0.002, 0, 0.028);
    click.connect(cg);
    click.start(time);
    click.stop(time + 0.04);
  }

  function playNoiseHit(ctx, dest, noise, time, vel, opts) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type || "bandpass";
    filter.frequency.value = opts.freq;
    filter.Q.value = opts.q || 0.8;
    const g = envGain(ctx, dest, time, opts.peak * vel, 0.002, 0, opts.decay);
    src.connect(filter);
    filter.connect(g);
    src.start(time);
    src.stop(time + opts.decay + 0.04);
  }

  function playSnare(ctx, dest, noise, time, vel) {
    playNoiseHit(ctx, dest, noise, time, vel, { type: "bandpass", freq: 1850, q: 0.7, peak: 0.5, decay: 0.15 });
    const osc = makeOsc(ctx);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(196, time);
    osc.frequency.exponentialRampToValueAtTime(138, time + 0.08);
    const g = envGain(ctx, dest, time, 0.32 * vel, 0.003, 0, 0.11);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  function playHat(ctx, dest, noise, time, vel, open) {
    const decay = open ? 0.2 : 0.068;
    const noisePeak = (open ? 0.46 : 0.42) * vel;

    const src = ctx.createBufferSource();
    src.buffer = noise;
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 3400;
    high.Q.value = 0.7;
    const presence = ctx.createBiquadFilter();
    presence.type = "bandpass";
    presence.frequency.value = open ? 5200 : 5800;
    presence.Q.value = 0.72;
    const air = ctx.createBiquadFilter();
    air.type = "peaking";
    air.frequency.value = 6800;
    air.Q.value = 0.9;
    air.gain.value = 4.5;
    const g = envGain(ctx, dest, time, noisePeak, 0.0014, 0, decay);
    src.connect(high);
    high.connect(presence);
    presence.connect(air);
    air.connect(g);
    src.start(time);
    src.stop(time + decay + 0.05);

    const partials = open
      ? [[3680, "square", 0.07], [4920, "triangle", 0.055], [6410, "square", 0.04], [7860, "triangle", 0.028]]
      : [[3820, "square", 0.078], [5180, "triangle", 0.058], [6620, "square", 0.042], [8040, "triangle", 0.03]];
    partials.forEach(([freq, type, amp]) => {
      const osc = makeOsc(ctx);
      osc.type = type;
      osc.frequency.value = freq;
      const og = envGain(ctx, dest, time, amp * vel, 0.001, 0, decay * 0.82);
      osc.connect(og);
      osc.start(time);
      osc.stop(time + decay + 0.04);
    });

    const click = makeOsc(ctx);
    click.type = "square";
    click.frequency.setValueAtTime(6200, time);
    click.frequency.exponentialRampToValueAtTime(3100, time + 0.016);
    const cg = envGain(ctx, dest, time, 0.14 * vel, 0.001, 0, 0.018);
    click.connect(cg);
    click.start(time);
    click.stop(time + 0.03);
  }

  function playClap(ctx, dest, noise, time, vel) {
    [0, 0.012, 0.024].forEach((off, i) => {
      playNoiseHit(ctx, dest, noise, time + off, vel * (i === 2 ? 1 : 0.7), {
        type: "bandpass",
        freq: 1400,
        q: 0.6,
        peak: 0.28,
        decay: i === 2 ? 0.14 : 0.04,
      });
    });
  }

  function playPadChord(ctx, dest, time, notes, duration, vel, bright) {
    const attack = bright ? 0.14 : 0.2;
    notes.forEach((midi, idx) => {
      [-9, 0, 8].forEach((detune) => {
        const osc = makeOsc(ctx);
        osc.type = idx % 2 ? "triangle" : "sawtooth";
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = detune;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(bright ? 700 : 420, time);
        filter.frequency.linearRampToValueAtTime(bright ? 1800 : 1300, time + Math.min(1.1, duration * 0.45));
        filter.Q.value = 0.55;
        const peak = (vel / notes.length / 3.1) * (osc.type === "sawtooth" ? 0.7 : 1);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
        g.gain.setValueAtTime(Math.max(0.0002, peak * 0.9), time + Math.max(attack + 0.05, duration - 0.35));
        g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
        osc.connect(filter);
        filter.connect(g);
        g.connect(dest);
        osc.start(time);
        osc.stop(time + duration + 0.05);
      });
    });
  }

  function playHorn(ctx, dest, time, midi, duration, vel, stab) {
    const freq = midiToFreq(midi);
    const osc = makeOsc(ctx);
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    const osc2 = makeOsc(ctx);
    osc2.type = "square";
    osc2.frequency.value = freq;
    osc2.detune.value = 7;
    const sq = ctx.createGain();
    sq.gain.value = 0.16;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const attack = stab ? 0.028 : 0.11;
    filter.frequency.setValueAtTime(280, time);
    filter.frequency.linearRampToValueAtTime(stab ? 1750 : 1150, time + attack);
    filter.frequency.linearRampToValueAtTime(680, time + duration);
    filter.Q.value = 0.9;
    const peak = (stab ? 0.28 : 0.22) * vel;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    if (!stab) g.gain.setValueAtTime(Math.max(0.0002, peak * 0.82), time + Math.max(attack + 0.04, duration - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(filter);
    osc2.connect(sq);
    sq.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + duration + 0.04);
    osc2.stop(time + duration + 0.04);
  }

  function playRhodes(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const car = makeOsc(ctx);
    const mod = makeOsc(ctx);
    const modGain = ctx.createGain();
    car.type = "sine";
    mod.type = "sine";
    car.frequency.value = freq;
    mod.frequency.value = freq * 2;
    modGain.gain.setValueAtTime(freq * 1.15 * vel, time);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.12), time + Math.min(duration, 0.8));
    mod.connect(modGain);
    modGain.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.26 * vel, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.07 * vel, time + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    car.connect(g);
    g.connect(dest);
    car.start(time);
    mod.start(time);
    car.stop(time + duration + 0.04);
    mod.stop(time + duration + 0.04);
  }

  function playPiano(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const hammer = makeOsc(ctx);
    hammer.type = "triangle";
    hammer.frequency.setValueAtTime(freq * 6.2, time);
    hammer.frequency.exponentialRampToValueAtTime(freq * 2.1, time + 0.03);
    const hg = envGain(ctx, dest, time, 0.09 * vel, 0.001, 0, 0.035);
    hammer.connect(hg);
    hammer.start(time);
    hammer.stop(time + 0.05);
    [1, 2, 3, 4.02, 5.04].forEach((harm, i) => {
      const osc = makeOsc(ctx);
      osc.type = i === 0 ? "triangle" : "sine";
      osc.frequency.value = freq * harm;
      const peak = (0.28 * vel) / (i + 1.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.006);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.28), time + Math.min(0.22, duration * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.18, duration));
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    });
  }

  function playOrgan(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const drawbars = [
      [0.5, 0.18],
      [1, 0.34],
      [2, 0.22],
      [3, 0.12],
      [4, 0.1],
      [6, 0.06],
      [8, 0.05],
    ];
    drawbars.forEach(([harm, amp]) => {
      const osc = makeOsc(ctx);
      osc.type = "sine";
      osc.frequency.value = freq * harm;
      const g = ctx.createGain();
      const peak = amp * vel;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.03);
      g.gain.setValueAtTime(Math.max(0.0002, peak), time + Math.max(0.05, duration - 0.06));
      g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + duration + 0.04);
    });
  }

  function playPolySynth(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(2400, time + 0.08);
    filter.frequency.exponentialRampToValueAtTime(780, time + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.16 * vel, time + 0.04);
    g.gain.setValueAtTime(0.12 * vel, time + Math.max(0.08, duration - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    filter.connect(g);
    g.connect(dest);
    [-11, 0, 9].forEach((detune) => {
      const osc = makeOsc(ctx);
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.04);
    });
  }

  function playHarpsichord(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 280;
    const bright = ctx.createBiquadFilter();
    bright.type = "lowpass";
    bright.frequency.setValueAtTime(6200, time);
    bright.frequency.exponentialRampToValueAtTime(900, time + Math.min(0.28, duration));
    bright.Q.value = 0.8;
    filter.connect(bright);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.2 * vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.04 * vel, time + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.16, duration * 0.7));
    bright.connect(g);
    g.connect(dest);
    [["square", 1, 0.55], ["sawtooth", 2, 0.28], ["square", 3, 0.12]].forEach(([type, harm, amp]) => {
      const osc = makeOsc(ctx);
      osc.type = type;
      osc.frequency.value = freq * harm;
      const og = ctx.createGain();
      og.gain.value = amp;
      osc.connect(og);
      og.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    });
  }

  function playMarimba(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const knock = makeOsc(ctx);
    knock.type = "triangle";
    knock.frequency.setValueAtTime(freq * 8.4, time);
    knock.frequency.exponentialRampToValueAtTime(freq * 3.1, time + 0.028);
    const kg = envGain(ctx, dest, time, 0.11 * vel, 0.001, 0, 0.03);
    knock.connect(kg);
    knock.start(time);
    knock.stop(time + 0.04);
    [[1, 0.34, 1], [3.98, 0.12, 0.55], [9.05, 0.045, 0.28]].forEach(([harm, amp, decayScale]) => {
      const osc = makeOsc(ctx);
      osc.type = "sine";
      osc.frequency.value = freq * harm;
      const peak = amp * vel;
      const g = ctx.createGain();
      const hold = Math.max(0.12, Math.min(duration, 0.22 + decayScale * 0.35));
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + hold);
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + hold + 0.03);
    });
  }

  function playVibraphone(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const trem = makeOsc(ctx);
    trem.type = "sine";
    trem.frequency.value = 5.4;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 0.22;
    const master = ctx.createGain();
    master.gain.value = 1;
    trem.connect(tremGain);
    tremGain.connect(master.gain);
    master.connect(dest);
    [[1, 0.3], [4.02, 0.11], [10.1, 0.035]].forEach(([harm, amp]) => {
      const osc = makeOsc(ctx);
      osc.type = "sine";
      osc.frequency.value = freq * harm;
      const peak = amp * vel;
      const g = ctx.createGain();
      const hold = Math.max(0.35, duration);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.006);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.35), time + Math.min(0.45, hold * 0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, time + hold);
      osc.connect(g);
      g.connect(master);
      osc.start(time);
      osc.stop(time + hold + 0.04);
    });
    trem.start(time);
    trem.stop(time + Math.max(0.35, duration) + 0.05);
  }

  function playSax(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const osc = makeOsc(ctx);
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    const osc2 = makeOsc(ctx);
    osc2.type = "square";
    osc2.frequency.value = freq;
    osc2.detune.value = -6;
    const sq = ctx.createGain();
    sq.gain.value = 0.12;
    const vibrato = makeOsc(ctx);
    vibrato.type = "sine";
    vibrato.frequency.value = 5.1;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0.0001, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.012, time + Math.min(0.28, duration * 0.4));
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);
    vibGain.connect(osc2.frequency);
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.value = midi < 60 ? 720 : 980;
    formant.Q.value = 1.35;
    const body = ctx.createBiquadFilter();
    body.type = "lowpass";
    body.frequency.setValueAtTime(900, time);
    body.frequency.linearRampToValueAtTime(2100, time + 0.08);
    body.frequency.linearRampToValueAtTime(1400, time + duration);
    body.Q.value = 0.7;
    const breath = makeOsc(ctx);
    breath.type = "triangle";
    breath.frequency.value = freq * 2.02;
    const bg = envGain(ctx, dest, time, 0.035 * vel, 0.02, 0.02, Math.min(0.12, duration * 0.3));
    breath.connect(bg);
    breath.start(time);
    breath.stop(time + 0.16);
    const peak = 0.22 * vel;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.055);
    g.gain.setValueAtTime(Math.max(0.0002, peak * 0.86), time + Math.max(0.1, duration - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(formant);
    osc2.connect(sq);
    sq.connect(formant);
    formant.connect(body);
    body.connect(g);
    g.connect(dest);
    osc.start(time);
    osc2.start(time);
    vibrato.start(time);
    osc.stop(time + duration + 0.04);
    osc2.stop(time + duration + 0.04);
    vibrato.stop(time + duration + 0.04);
  }

  function playTrumpet(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const osc = makeOsc(ctx);
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    const osc2 = makeOsc(ctx);
    osc2.type = "square";
    osc2.frequency.value = freq;
    osc2.detune.value = 4;
    const sq = ctx.createGain();
    sq.gain.value = 0.18;
    const vibrato = makeOsc(ctx);
    vibrato.frequency.value = 5.6;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0.0001, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.008, time + Math.min(0.18, duration * 0.35));
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.linearRampToValueAtTime(3200, time + 0.035);
    filter.frequency.linearRampToValueAtTime(1800, time + duration);
    const peak = 0.24 * vel;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.022);
    g.gain.setValueAtTime(Math.max(0.0002, peak * 0.8), time + Math.max(0.06, duration - 0.07));
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(filter);
    osc2.connect(sq);
    sq.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(time);
    osc2.start(time);
    vibrato.start(time);
    osc.stop(time + duration + 0.04);
    osc2.stop(time + duration + 0.04);
    vibrato.stop(time + duration + 0.04);
  }

  function playGuitar(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const pluck = makeOsc(ctx);
    pluck.type = "sawtooth";
    pluck.frequency.setValueAtTime(freq * 2.4, time);
    pluck.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
    const pg = envGain(ctx, dest, time, 0.08 * vel, 0.001, 0, 0.04);
    pluck.connect(pg);
    pluck.start(time);
    pluck.stop(time + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(780, time + Math.min(0.35, duration));
    const g = ctx.createGain();
    const hold = Math.max(0.16, duration);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.22 * vel, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.05 * vel, time + Math.min(0.18, hold * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, time + hold);
    filter.connect(g);
    g.connect(dest);
    [["triangle", 1, 0.7], ["sawtooth", 2, 0.22], ["sine", 3, 0.08]].forEach(([type, harm, amp]) => {
      const osc = makeOsc(ctx);
      osc.type = type;
      osc.frequency.value = freq * harm;
      const og = ctx.createGain();
      og.gain.value = amp;
      osc.connect(og);
      og.connect(filter);
      osc.start(time);
      osc.stop(time + hold + 0.03);
    });
  }

  function playKeyedVoice(ctx, dest, time, midi, duration, vel, voice) {
    const Orchestra = global.StudioOrchestra;
    if (Orchestra && Orchestra.isRecordedVoice(voice) && Orchestra.isReady(voice, ctx)) {
      Orchestra.play(ctx, dest, time, midi, duration, vel, voice);
      return;
    }
    if (voice === "piano") playPiano(ctx, dest, time, midi, duration, vel);
    else if (voice === "organ") playOrgan(ctx, dest, time, midi, duration, vel);
    else if (voice === "synth") playPolySynth(ctx, dest, time, midi, duration, vel);
    else if (voice === "harpsichord") playHarpsichord(ctx, dest, time, midi, duration, vel);
    else if (voice === "bass") playBass(ctx, dest, time, midi - 12, duration, vel);
    else if (voice === "brass") playHorn(ctx, dest, time, midi, duration, vel, true);
    else if (voice === "pads") playPadChord(ctx, dest, time, [midi, midi + 7], duration, vel, false);
    else if (voice === "marimba") playMarimba(ctx, dest, time, midi, duration, vel);
    else if (voice === "sax") playSax(ctx, dest, time, midi, duration, vel);
    else if (voice === "trumpet") playTrumpet(ctx, dest, time, midi, duration, vel);
    else if (voice === "vibraphone") playVibraphone(ctx, dest, time, midi, duration, vel);
    else if (voice === "guitar") playGuitar(ctx, dest, time, midi, duration, vel);
    else playRhodes(ctx, dest, time, midi, duration, vel);
  }

  function playBass(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const osc = makeOsc(ctx);
    osc.type = "triangle";
    osc.frequency.value = freq;
    const sub = makeOsc(ctx);
    sub.type = "sine";
    sub.frequency.value = freq * 0.5;
    const subG = ctx.createGain();
    subG.gain.value = 0.48;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(170, time);
    filter.frequency.exponentialRampToValueAtTime(430, time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(150, time + duration);
    const g = envGain(ctx, dest, time, 0.72 * vel, 0.012, Math.max(0.02, duration * 0.35), duration * 0.55);
    osc.connect(filter);
    sub.connect(subG);
    subG.connect(filter);
    filter.connect(g);
    osc.start(time);
    sub.start(time);
    osc.stop(time + duration + 0.03);
    sub.stop(time + duration + 0.03);
  }

  function playConga(ctx, dest, time, vel, high) {
    const osc = makeOsc(ctx);
    osc.type = "sine";
    const startF = high ? 320 : 210;
    osc.frequency.setValueAtTime(startF, time);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.62, time + 0.08);
    const g = envGain(ctx, dest, time, 0.52 * vel, 0.004, 0, 0.16);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  function playSeqConga(ctx, dest, noise, time, vel) {
    const body = makeOsc(ctx);
    body.type = "sine";
    body.frequency.setValueAtTime(268, time);
    body.frequency.exponentialRampToValueAtTime(142, time + 0.048);
    const bg = envGain(ctx, dest, time, 0.78 * vel, 0.003, 0.012, 0.2);
    body.connect(bg);
    body.start(time);
    body.stop(time + 0.24);

    const wood = makeOsc(ctx);
    wood.type = "triangle";
    wood.frequency.setValueAtTime(412, time);
    wood.frequency.exponentialRampToValueAtTime(228, time + 0.04);
    const wg = envGain(ctx, dest, time, 0.22 * vel, 0.002, 0, 0.09);
    wood.connect(wg);
    wood.start(time);
    wood.stop(time + 0.12);

    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 1950,
      q: 1.15,
      peak: 0.34,
      decay: 0.045,
    });
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 860,
      q: 0.9,
      peak: 0.16,
      decay: 0.07,
    });
  }

  function playHeavyCymbal(ctx, dest, noise, time, vel) {
    const decay = 0.78;
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "highpass",
      freq: 3800,
      q: 0.65,
      peak: 0.38,
      decay,
    });
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 6200,
      q: 0.7,
      peak: 0.32,
      decay: 0.62,
    });
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 4550,
      q: 0.85,
      peak: 0.22,
      decay: 0.7,
    });
    [[3120, 0.09], [4280, 0.075], [5470, 0.06], [6890, 0.048], [8120, 0.034], [2360, 0.05]].forEach(([freq, amp], i) => {
      const osc = makeOsc(ctx);
      osc.type = i % 2 ? "square" : "triangle";
      osc.frequency.value = freq;
      const g = envGain(ctx, dest, time, amp * vel, 0.002, 0.02, decay * (0.78 + (i % 3) * 0.06));
      osc.connect(g);
      osc.start(time);
      osc.stop(time + decay + 0.05);
    });
  }

  function playTriangle(ctx, dest, time, vel) {
    [[2860, 0.28, 0.72], [3410, 0.21, 0.64], [4180, 0.16, 0.58], [4970, 0.12, 0.5], [5620, 0.09, 0.44], [6080, 0.065, 0.38]].forEach(([freq, amp, decay]) => {
      const osc = makeOsc(ctx);
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = envGain(ctx, dest, time, amp * vel, 0.0015, 0.008, decay);
      osc.connect(g);
      osc.start(time);
      osc.stop(time + decay + 0.05);
    });
    const ping = makeOsc(ctx);
    ping.type = "triangle";
    ping.frequency.setValueAtTime(5340, time);
    ping.frequency.exponentialRampToValueAtTime(3920, time + 0.03);
    const pg = envGain(ctx, dest, time, 0.1 * vel, 0.001, 0, 0.04);
    ping.connect(pg);
    ping.start(time);
    ping.stop(time + 0.06);
  }

  function playShaker(ctx, dest, noise, time, vel) {
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 5200,
      q: 1.05,
      peak: 0.92,
      decay: 0.042,
    });
    playNoiseHit(ctx, dest, noise, time + 0.028, vel * 0.92, {
      type: "bandpass",
      freq: 6100,
      q: 1.2,
      peak: 0.78,
      decay: 0.05,
    });
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "bandpass",
      freq: 3900,
      q: 0.8,
      peak: 0.34,
      decay: 0.06,
    });
  }

  function playSeqDrum(ctx, dest, noise, kind, time, vel, clapScale) {
    if (kind === "kick") playKick(ctx, dest, time, vel);
    else if (kind === "snare") playSnare(ctx, dest, noise, time, vel);
    else if (kind === "hat") playHat(ctx, dest, noise, time, vel, false);
    else if (kind === "tom") {
      playTom(ctx, dest, time, 48, vel);
      playClap(ctx, dest, noise, time, vel * (clapScale == null ? 0.7 : clapScale));
    } else if (kind === "conga") playSeqConga(ctx, dest, noise, time, vel);
    else if (kind === "cymbal") playHeavyCymbal(ctx, dest, noise, time, vel);
    else if (kind === "triangle") playTriangle(ctx, dest, time, vel);
    else if (kind === "shaker") playShaker(ctx, dest, noise, time, vel);
  }

  function playTom(ctx, dest, time, midi, vel) {
    const osc = makeOsc(ctx);
    osc.type = "sine";
    const f = midiToFreq(midi);
    osc.frequency.setValueAtTime(f * 1.4, time);
    osc.frequency.exponentialRampToValueAtTime(f, time + 0.08);
    const g = envGain(ctx, dest, time, 0.5 * vel, 0.004, 0, 0.22);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  function playRiser(ctx, dest, noise, time, duration, vel) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(400, time);
    filter.frequency.exponentialRampToValueAtTime(2800, time + duration);
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.12 * vel, time + duration * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(time);
    src.stop(time + duration + 0.02);
  }

  function defaultTrackState(meta) {
    return {
      id: meta.id,
      name: meta.name,
      role: meta.role,
      color: meta.color,
      custom: !!meta.custom,
      volume: 0.8,
      bpm: 120,
      locked: true,
      mute: false,
      solo: false,
      source: meta.custom ? "file" : "synth",
      fileName: "",
      buffer: null,
      sequencer: !!meta.sequencer,
      instrumentTrack: !!meta.instrumentTrack,
    };
  }

  function ambientVoiceSpec(voice) {
    if (voice === "analog") {
      return { waves: [["sawtooth", 0, 0.28], ["sawtooth", 9, 0.24], ["square", -7, 0.08]], sub: 0.12, attack: 0.05, formant: false, acid: false };
    }
    if (voice === "pad") {
      return { waves: [["sawtooth", -11, 0.2], ["sawtooth", 12, 0.2], ["triangle", 0, 0.16]], sub: 0.1, attack: 0.18, formant: false, acid: false };
    }
    if (voice === "strings") {
      return { waves: [["sawtooth", -8, 0.18], ["sawtooth", 7, 0.18], ["sawtooth", 0, 0.12]], sub: 0.08, attack: 0.28, formant: false, acid: false };
    }
    if (voice === "choir") {
      return { waves: [["sawtooth", -6, 0.22], ["sawtooth", 8, 0.22], ["triangle", 0, 0.18], ["sine", 12, 0.08]], sub: 0.04, attack: 0.22, formant: true, acid: false };
    }
    if (voice === "goa") {
      return { waves: [["sawtooth", -5, 0.3], ["sawtooth", 6, 0.28], ["square", 0, 0.07]], sub: 0.16, attack: 0.03, formant: false, acid: true };
    }
    if (voice === "house-trance") {
      return { edm: true, kind: "house-trance", attack: 0.04, sidechain: true, stadium: false, drive: 0, wobble: false, filterType: "lowpass" };
    }
    if (voice === "progressive-edm") {
      return { edm: true, kind: "progressive-edm", attack: 0.12, sidechain: false, stadium: true, drive: 0, wobble: false, filterType: "lowpass" };
    }
    if (voice === "deep-house") {
      return { edm: true, kind: "deep-house", attack: 0.1, sidechain: false, stadium: false, drive: 0, wobble: false, filterType: "lowpass" };
    }
    if (voice === "electro-edm") {
      return { edm: true, kind: "electro-edm", attack: 0.03, sidechain: false, stadium: false, drive: 0.42, wobble: false, filterType: "bandpass" };
    }
    if (voice === "future-bass") {
      return { edm: true, kind: "future-bass", attack: 0.16, sidechain: false, stadium: true, drive: 0, wobble: true, filterType: "lowpass" };
    }
    if (voice === "trio") {
      return {
        vocal: true,
        kind: "trio",
        attack: 0.22,
        formantMakeup: 2.05,
        outGain: 1.12,
        body: 0.2,
        breath: 0.034,
        cathedral: false,
        delayTime: 0.29,
        delayFb: 0.2,
        delayWet: 0.16,
        singers: [
          { harm: 1, detune: -5, amp: 0.118, vibratoHz: 5.04, vibratoCents: 14, driftHz: 0.21, driftCents: 8 },
          { harm: "third", detune: 4, amp: 0.112, vibratoHz: 5.31, vibratoCents: 13, driftHz: 0.29, driftCents: 9 },
          { harm: 1.5, detune: -2, amp: 0.108, vibratoHz: 5.58, vibratoCents: 12, driftHz: 0.38, driftCents: 7 },
        ],
      };
    }
    if (voice === "smallChoir") {
      return {
        vocal: true,
        kind: "smallChoir",
        attack: 0.26,
        formantMakeup: 2.12,
        outGain: 1.16,
        body: 0.22,
        breath: 0.03,
        cathedral: false,
        delayTime: 0.34,
        delayFb: 0.22,
        delayWet: 0.18,
        singers: [
          { harm: 1, detune: -9, amp: 0.078, vibratoHz: 4.96, vibratoCents: 11, driftHz: 0.19, driftCents: 8 },
          { harm: 1, detune: 7, amp: 0.074, vibratoHz: 5.18, vibratoCents: 10, driftHz: 0.27, driftCents: 7 },
          { harm: 1, detune: 14, amp: 0.066, vibratoHz: 5.41, vibratoCents: 11, driftHz: 0.34, driftCents: 9 },
          { harm: 1.5, detune: -6, amp: 0.062, vibratoHz: 5.12, vibratoCents: 10, driftHz: 0.23, driftCents: 8 },
          { harm: 1.5, detune: 8, amp: 0.058, vibratoHz: 5.36, vibratoCents: 11, driftHz: 0.41, driftCents: 7 },
          { harm: 2, detune: -4, amp: 0.048, vibratoHz: 5.49, vibratoCents: 12, driftHz: 0.31, driftCents: 10 },
          { harm: 2, detune: 10, amp: 0.044, vibratoHz: 5.63, vibratoCents: 12, driftHz: 0.44, driftCents: 9 },
        ],
      };
    }
    if (voice === "largeChoir") {
      return {
        vocal: true,
        kind: "largeChoir",
        attack: 0.34,
        formantMakeup: 2.18,
        outGain: 1.2,
        body: 0.26,
        breath: 0.026,
        cathedral: true,
        delayTime: 0.46,
        delayFb: 0.28,
        delayWet: 0.22,
        singers: [
          { harm: 0.5, detune: -7, amp: 0.086, vibratoHz: 4.92, vibratoCents: 10, driftHz: 0.18, driftCents: 7 },
          { harm: 0.5, detune: 6, amp: 0.078, vibratoHz: 5.01, vibratoCents: 9, driftHz: 0.24, driftCents: 8 },
          { harm: 1, detune: -8, amp: 0.072, vibratoHz: 5.14, vibratoCents: 11, driftHz: 0.28, driftCents: 8 },
          { harm: 1, detune: 5, amp: 0.068, vibratoHz: 5.27, vibratoCents: 11, driftHz: 0.33, driftCents: 9 },
          { harm: "third", detune: 3, amp: 0.064, vibratoHz: 5.39, vibratoCents: 12, driftHz: 0.36, driftCents: 9 },
          { harm: 1.5, detune: -4, amp: 0.06, vibratoHz: 5.22, vibratoCents: 11, driftHz: 0.26, driftCents: 8 },
          { harm: 2, detune: -6, amp: 0.05, vibratoHz: 5.48, vibratoCents: 13, driftHz: 0.39, driftCents: 11 },
          { harm: 2, detune: 9, amp: 0.046, vibratoHz: 5.61, vibratoCents: 13, driftHz: 0.43, driftCents: 10 },
          { harm: 3, detune: 4, amp: 0.028, vibratoHz: 5.68, vibratoCents: 12, driftHz: 0.45, driftCents: 12 },
        ],
      };
    }
    if (voice === "theremin") {
      return { historic: true, kind: voice, attack: 0.09 };
    }
    if (voice === "ondes-martenot") {
      return { historic: true, kind: voice, attack: 0.14 };
    }
    if (voice === "trautonium") {
      return { historic: true, kind: voice, attack: 0.07 };
    }
    if (voice === "glass-armonica") {
      return { historic: true, kind: voice, attack: 0.32 };
    }
    if (voice === "mellotron") {
      return { historic: true, kind: voice, attack: 0.11 };
    }
    if (voice === "wind" || voice === "ocean") {
      return { nature: true, kind: voice, attack: voice === "ocean" ? 0.22 : 0.18 };
    }
    return { waves: [["sine", 0, 0.26], ["sine", 6, 0.12], ["sine", -5, 0.1]], harmonics: [[1, 0.28], [2, 0.16], [3, 0.09], [4, 0.06], [8, 0.03]], sub: 0.1, attack: 0.08, formant: false, acid: false };
  }

  function startLoopingNoise(ctx, buffer, startAt) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(startAt);
    return src;
  }

  function createVocalAmbientVoice(ctx, dest, voiceId, spec, scale) {
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const left = ctx.createGain();
    const right = ctx.createGain();
    left.gain.value = 1;
    right.gain.value = 1;
    const merger = ctx.createChannelMerger(2);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(mix);
    const oscs = [];
    const extras = [];
    const vocalSingers = [];
    const startAt = ctx.currentTime || 0;
    const thirdRatio = Math.pow(2, Ambient.choirThirdSemitones(scale) / 12);
    const rootFreq = 130.8128;
    const glottal = getGlottalWave(ctx);
    const vowel = Ambient.vowelFormants(0.5);
    const pink = makePinkNoise(ctx, 2.2);
    const formantGains = [1.0, 0.72, 0.46, 0.28, 0.18];
    let oscIndex = 0;

    function addDriftAndVibrato(osc, singer) {
      const vibrato = ctx.createOscillator();
      vibrato.type = "sine";
      vibrato.frequency.value = singer.vibratoHz;
      const vibratoDepth = ctx.createGain();
      vibratoDepth.gain.setValueAtTime(0.0001, startAt);
      vibratoDepth.gain.linearRampToValueAtTime(singer.vibratoCents, startAt + Math.max(0.35, spec.attack * 1.6));
      vibrato.connect(vibratoDepth);
      vibratoDepth.connect(osc.detune);
      vibrato.start(startAt);
      extras.push(vibrato);

      const drift = ctx.createOscillator();
      drift.type = "sine";
      drift.frequency.value = singer.driftHz;
      const driftDepth = ctx.createGain();
      driftDepth.gain.value = singer.driftCents;
      drift.connect(driftDepth);
      driftDepth.connect(osc.detune);
      drift.start(startAt);
      extras.push(drift);
    }

    spec.singers.forEach((singer) => {
      const harm = singer.harm === "third" ? thirdRatio : singer.harm;
      const role = singer.harm === "third" ? "third" : "tone";
      const formantScale = Ambient.formantScaleForHarm(harm);
      const source = ctx.createGain();
      source.gain.value = 1;
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(glottal);
      osc.frequency.value = rootFreq * harm;
      osc.detune.value = singer.detune || 0;
      const g = ctx.createGain();
      g.gain.value = singer.amp;
      osc.connect(g);
      g.connect(source);
      osc.start(startAt);
      oscs.push({ osc, g, harm, baseDetune: singer.detune || 0, role });
      addDriftAndVibrato(osc, singer);

      const breath = startLoopingNoise(ctx, pink, startAt);
      const breathGain = ctx.createGain();
      const breathTarget = spec.breath * (0.72 + (oscIndex % 3) * 0.12);
      breathGain.gain.setValueAtTime(breathTarget * 1.55, startAt);
      breathGain.gain.linearRampToValueAtTime(breathTarget, startAt + Math.max(0.18, spec.attack));
      breath.connect(breathGain);
      breathGain.connect(source);
      extras.push(breath);

      const formants = [];
      const singerMix = ctx.createGain();
      singerMix.gain.value = spec.formantMakeup;
      for (let n = 0; n < 5; n++) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = vowel["f" + (n + 1)] * formantScale;
        bp.Q.value = vowel["q" + (n + 1)];
        const fg = ctx.createGain();
        fg.gain.value = formantGains[n];
        source.connect(bp);
        bp.connect(fg);
        fg.connect(singerMix);
        formants.push(bp);
      }
      const singerPeak = ctx.createBiquadFilter();
      singerPeak.type = "peaking";
      singerPeak.frequency.value = vowel.singerHz * formantScale;
      singerPeak.Q.value = 1.7;
      singerPeak.gain.value = 4.2 + (formantScale > 1.05 ? 1.1 : 0);
      singerMix.connect(singerPeak);
      singerPeak.connect(oscIndex % 2 === 0 ? left : right);
      vocalSingers.push({
        formants: formants,
        singerPeak: singerPeak,
        formantScale: formantScale,
        breathGain: breathGain,
        harm: harm,
      });
      oscIndex += 1;
    });

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = "lowpass";
    bodyFilter.frequency.value = 920;
    bodyFilter.Q.value = 0.68;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = spec.body;
    mix.connect(bodyFilter);
    bodyFilter.connect(bodyGain);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;
    filter.Q.value = 0.9;
    mix.connect(filter);
    bodyGain.connect(filter);

    const chorus = ctx.createDelay(0.05);
    chorus.delayTime.value = 0.02;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = "sine";
    chorusLfo.frequency.value = 0.23;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.0052;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorus.delayTime);
    chorusLfo.start(startAt);
    const dry = ctx.createGain();
    dry.gain.value = 0.8;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    const chorusOut = ctx.createGain();
    filter.connect(dry);
    filter.connect(chorus);
    chorus.connect(wet);
    dry.connect(chorusOut);
    wet.connect(chorusOut);

    const delay = ctx.createDelay(1.4);
    delay.delayTime.value = spec.delayTime;
    const delayFb = ctx.createGain();
    delayFb.gain.value = spec.delayFb;
    const delayWet = ctx.createGain();
    delayWet.gain.value = spec.delayWet;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 3200;
    chorusOut.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);

    let tail = chorusOut;
    if (spec.cathedral) {
      const cathedral = ctx.createConvolver();
      cathedral.buffer = makeImpulse(ctx, 4.4, 1.55);
      const cathDry = ctx.createGain();
      cathDry.gain.value = 0.58;
      const cathWet = ctx.createGain();
      cathWet.gain.value = 0.62;
      const cathOut = ctx.createGain();
      chorusOut.connect(cathDry);
      chorusOut.connect(cathedral);
      cathedral.connect(cathWet);
      cathDry.connect(cathOut);
      cathWet.connect(cathOut);
      tail = cathOut;
    }

    const pulse = ctx.createGain();
    pulse.gain.value = 1;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    tail.connect(pulse);
    delayWet.connect(pulse);
    pulse.connect(env);
    const clip = ctx.createWaveShaper();
    clip.curve = makeVoiceSoftClipCurve();
    clip.oversample = "2x";
    const outGain = ctx.createGain();
    outGain.gain.value = spec.outGain || 1;
    const padGain = ctx.createGain();
    padGain.gain.value = Ambient.padOutputGain(0.5, voiceId);
    env.connect(padGain);
    padGain.connect(outGain);
    outGain.connect(clip);
    clip.connect(dest);

    return {
      voiceId,
      oscs,
      extras,
      mix,
      filter,
      vocalSingers,
      chorus,
      chorusLfo,
      delay,
      delayFb,
      pulse,
      env,
      padGain,
      spec,
      vocal: true,
      started: true,
    };
  }

  function createNatureAmbientVoice(ctx, dest, voiceId, spec) {
    const startAt = ctx.currentTime || 0;
    const extras = [];
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const pink = makePinkNoise(ctx, 2.4);
    const brown = makeBrownNoise(ctx, 2.4);
    const white = makeNoise(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2400;
    filter.Q.value = 0.7;

    let windA = null;
    let windB = null;
    let leafGain = null;
    let leafFilter = null;
    let woodlandGain = null;
    let oceanRumble = null;
    let oceanWash = null;
    let oceanFoam = null;
    let rumbleGain = null;
    let washGain = null;
    let foamGain = null;

    if (voiceId === "wind") {
      const brownSrc = startLoopingNoise(ctx, brown, startAt);
      const pinkSrc = startLoopingNoise(ctx, pink, startAt);
      const whiteSrc = startLoopingNoise(ctx, white, startAt);
      extras.push(brownSrc, pinkSrc, whiteSrc);

      windA = ctx.createBiquadFilter();
      windA.type = "bandpass";
      windA.frequency.value = 620;
      windA.Q.value = 2.2;
      windB = ctx.createBiquadFilter();
      windB.type = "bandpass";
      windB.frequency.value = 1280;
      windB.Q.value = 3.1;
      woodlandGain = ctx.createGain();
      woodlandGain.gain.value = 0.55;
      const windMix = ctx.createGain();
      brownSrc.connect(windA);
      pinkSrc.connect(windB);
      windA.connect(woodlandGain);
      windB.connect(woodlandGain);
      woodlandGain.connect(windMix);

      leafFilter = ctx.createBiquadFilter();
      leafFilter.type = "highpass";
      leafFilter.frequency.value = 3200;
      leafFilter.Q.value = 0.7;
      const leafBand = ctx.createBiquadFilter();
      leafBand.type = "bandpass";
      leafBand.frequency.value = 5400;
      leafBand.Q.value = 0.85;
      leafGain = ctx.createGain();
      leafGain.gain.value = 0.12;
      whiteSrc.connect(leafFilter);
      leafFilter.connect(leafBand);
      leafBand.connect(leafGain);
      leafGain.connect(windMix);
      windMix.connect(mix);

      const sweepA = ctx.createOscillator();
      sweepA.type = "sine";
      sweepA.frequency.value = 0.07;
      const sweepADepth = ctx.createGain();
      sweepADepth.gain.value = 70;
      sweepA.connect(sweepADepth);
      sweepADepth.connect(windA.frequency);
      sweepA.start(startAt);
      const sweepB = ctx.createOscillator();
      sweepB.type = "sine";
      sweepB.frequency.value = 0.11;
      const sweepBDepth = ctx.createGain();
      sweepBDepth.gain.value = 110;
      sweepB.connect(sweepBDepth);
      sweepBDepth.connect(windB.frequency);
      sweepB.start(startAt);
      extras.push(sweepA, sweepB);
    } else {
      const brownSrc = startLoopingNoise(ctx, brown, startAt);
      const pinkSrc = startLoopingNoise(ctx, pink, startAt);
      const whiteSrc = startLoopingNoise(ctx, white, startAt);
      extras.push(brownSrc, pinkSrc, whiteSrc);

      oceanRumble = ctx.createBiquadFilter();
      oceanRumble.type = "lowpass";
      oceanRumble.frequency.value = 420;
      oceanRumble.Q.value = 0.8;
      rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.55;
      brownSrc.connect(oceanRumble);
      oceanRumble.connect(rumbleGain);
      rumbleGain.connect(mix);

      oceanWash = ctx.createBiquadFilter();
      oceanWash.type = "bandpass";
      oceanWash.frequency.value = 680;
      oceanWash.Q.value = 0.7;
      washGain = ctx.createGain();
      washGain.gain.value = 0.52;
      pinkSrc.connect(oceanWash);
      oceanWash.connect(washGain);
      washGain.connect(mix);

      oceanFoam = ctx.createBiquadFilter();
      oceanFoam.type = "highpass";
      oceanFoam.frequency.value = 2400;
      oceanFoam.Q.value = 0.65;
      const foamBand = ctx.createBiquadFilter();
      foamBand.type = "bandpass";
      foamBand.frequency.value = 4200;
      foamBand.Q.value = 0.7;
      foamGain = ctx.createGain();
      foamGain.gain.value = 0.22;
      whiteSrc.connect(oceanFoam);
      oceanFoam.connect(foamBand);
      foamBand.connect(foamGain);
      foamGain.connect(mix);

      const roll = ctx.createOscillator();
      roll.type = "sine";
      roll.frequency.value = 0.08;
      const rollDepth = ctx.createGain();
      rollDepth.gain.value = 0.03;
      roll.connect(rollDepth);
      rollDepth.connect(rumbleGain.gain);
      roll.start(startAt);
      extras.push(roll);
    }

    mix.connect(filter);
    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = voiceId === "ocean" ? 0.28 : 0.19;
    const delayFb = ctx.createGain();
    delayFb.gain.value = voiceId === "ocean" ? 0.22 : 0.16;
    const delayWet = ctx.createGain();
    delayWet.gain.value = voiceId === "ocean" ? 0.2 : 0.14;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = voiceId === "ocean" ? 1800 : 3600;
    filter.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);

    const pulse = ctx.createGain();
    pulse.gain.value = 1;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    filter.connect(pulse);
    delayWet.connect(pulse);
    pulse.connect(env);
    const padGain = ctx.createGain();
    padGain.gain.value = Ambient.padOutputGain(0.5, voiceId);
    const clip = ctx.createWaveShaper();
    clip.curve = makeVoiceSoftClipCurve();
    clip.oversample = "2x";
    env.connect(padGain);
    padGain.connect(clip);
    clip.connect(dest);

    return {
      voiceId,
      oscs: [],
      extras,
      mix,
      filter,
      delay,
      delayFb,
      pulse,
      env,
      padGain,
      spec,
      nature: true,
      windA,
      windB,
      leafGain,
      leafFilter,
      woodlandGain,
      oceanRumble,
      oceanWash,
      oceanFoam,
      rumbleGain,
      washGain,
      foamGain,
      started: true,
    };
  }

  function createEdmAmbientVoice(ctx, dest, voiceId, spec, scale, bpm) {
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const left = ctx.createGain();
    const right = ctx.createGain();
    left.gain.value = 1;
    right.gain.value = 1;
    const merger = ctx.createChannelMerger(2);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(mix);
    const oscs = [];
    const extras = [];
    const startAt = ctx.currentTime || 0;
    const tempo = Math.max(40, Number(bpm) || 120);
    const chord = Ambient.scaleChordRatios(scale);
    const rootFreq = 130.8128;
    let oscIndex = 0;

    function addOsc(type, freq, detune, amp, harm, role, partial) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(oscIndex % 2 === 0 ? left : right);
      osc.start(startAt);
      oscs.push({
        osc,
        g,
        harm: harm == null ? 1 : harm,
        baseDetune: detune,
        role: role || "tone",
        partial: partial == null ? 1 : partial,
      });
      oscIndex += 1;
      return osc;
    }

    if (voiceId === "house-trance") {
      [-16, -9, -3, 4, 11].forEach((detune, idx) => addOsc("sawtooth", rootFreq, detune, 0.092, 1));
      addOsc("sawtooth", rootFreq * 2, -8, 0.07, 2);
      addOsc("sawtooth", rootFreq * 2, 10, 0.064, 2);
      addOsc("sine", rootFreq * 0.5, 0, 0.16, 0.5);
    } else if (voiceId === "progressive-edm") {
      [-14, -6, 5, 13].forEach((detune) => addOsc("sawtooth", rootFreq, detune, 0.078, 1));
      [-9, 8].forEach((detune) => addOsc("sawtooth", rootFreq * chord.fifth, detune, 0.062, chord.fifth, "fifth"));
      [-7, 9].forEach((detune) => addOsc("sawtooth", rootFreq * 2, detune, 0.058, 2));
      addOsc("sawtooth", rootFreq * 4, 6, 0.028, 4);
      addOsc("triangle", rootFreq * 3, -4, 0.022, 3);
      addOsc("sine", rootFreq * 0.5, 0, 0.12, 0.5);
    } else if (voiceId === "deep-house") {
      const tones = [
        { harm: 1, role: "tone", amp: 0.11 },
        { harm: chord.third, role: "third", amp: 0.09 },
        { harm: chord.fifth, role: "fifth", amp: 0.084 },
        { harm: chord.seventh, role: "seventh", amp: 0.07 },
      ];
      tones.forEach((tone, idx) => {
        addOsc("sine", rootFreq * tone.harm, idx % 2 ? 4 : -3, tone.amp, tone.harm, tone.role, 1);
        addOsc("triangle", rootFreq * tone.harm, idx % 2 ? -5 : 6, tone.amp * 0.42, tone.harm, tone.role, 1);
        addOsc("sine", rootFreq * tone.harm * 2, idx % 2 ? 7 : -6, tone.amp * 0.18, tone.harm * 2, tone.role, 2);
        addOsc("sine", rootFreq * tone.harm * 4, 0, tone.amp * 0.045, tone.harm * 4, tone.role, 4);
      });
      addOsc("sine", rootFreq * 0.5, 0, 0.18, 0.5);
    } else if (voiceId === "electro-edm") {
      addOsc("square", rootFreq, -11, 0.12, 1);
      addOsc("square", rootFreq, 12, 0.114, 1);
      addOsc("sawtooth", rootFreq, -5, 0.13, 1);
      addOsc("sawtooth", rootFreq, 7, 0.124, 1);
      addOsc("square", rootFreq * 2, 4, 0.055, 2);
      addOsc("sine", rootFreq * 0.5, 0, 0.15, 0.5);
    } else {
      const tones = [
        { harm: 1, role: "tone" },
        { harm: chord.third, role: "third" },
        { harm: chord.fifth, role: "fifth" },
        { harm: chord.seventh, role: "seventh" },
        { harm: 2, role: "tone" },
      ];
      tones.forEach((tone, tIdx) => {
        [-13, -4, 6, 14].forEach((detune, dIdx) => {
          addOsc("sawtooth", rootFreq * tone.harm, detune + tIdx, 0.042, tone.harm, tone.role);
        });
      });
      addOsc("sine", rootFreq * 0.5, 0, 0.11, 0.5);
    }

    let head = mix;
    if (spec.drive) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeElectroDriveCurve();
      shaper.oversample = "2x";
      const makeup = ctx.createGain();
      makeup.gain.value = 1.05;
      mix.connect(shaper);
      shaper.connect(makeup);
      head = makeup;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType || "lowpass";
    filter.frequency.value = voiceId === "deep-house" ? 620 : voiceId === "electro-edm" ? 780 : 540;
    filter.Q.value = voiceId === "electro-edm" ? 3.4 : voiceId === "deep-house" ? 0.7 : 1.5;
    head.connect(filter);
    let filterOut = filter;
    if (voiceId === "electro-edm") {
      const electroBody = ctx.createBiquadFilter();
      electroBody.type = "lowpass";
      electroBody.frequency.value = 2400;
      electroBody.Q.value = 0.7;
      const bodyGain = ctx.createGain();
      bodyGain.gain.value = 0.48;
      const biteGain = ctx.createGain();
      biteGain.gain.value = 0.9;
      const electroMix = ctx.createGain();
      electroMix.gain.value = 1;
      head.connect(electroBody);
      electroBody.connect(bodyGain);
      filter.connect(biteGain);
      bodyGain.connect(electroMix);
      biteGain.connect(electroMix);
      filterOut = electroMix;
    }

    let wobbleLfo = null;
    let wobbleDepth = null;
    if (spec.wobble) {
      wobbleLfo = ctx.createOscillator();
      wobbleLfo.type = "sine";
      wobbleLfo.frequency.value = (tempo / 60) * 2;
      wobbleDepth = ctx.createGain();
      wobbleDepth.gain.value = 180;
      wobbleLfo.connect(wobbleDepth);
      wobbleDepth.connect(filter.frequency);
      wobbleLfo.start(startAt);
      extras.push(wobbleLfo);
    }

    const chorus = ctx.createDelay(0.05);
    chorus.delayTime.value = 0.016;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = "sine";
    chorusLfo.frequency.value = voiceId === "deep-house" ? 0.19 : 0.28;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = voiceId === "progressive-edm" || voiceId === "future-bass" ? 0.0064 : 0.0042;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorus.delayTime);
    chorusLfo.start(startAt);
    const dry = ctx.createGain();
    dry.gain.value = 0.76;
    const wet = ctx.createGain();
    wet.gain.value = voiceId === "deep-house" ? 0.28 : 0.36;
    const chorusOut = ctx.createGain();
    filterOut.connect(dry);
    filterOut.connect(chorus);
    chorus.connect(wet);
    dry.connect(chorusOut);
    wet.connect(chorusOut);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = voiceId === "house-trance" ? 0.375 : voiceId === "electro-edm" ? 0.1875 : 0.333;
    const delayFb = ctx.createGain();
    delayFb.gain.value = voiceId === "progressive-edm" ? 0.3 : 0.24;
    const delayWet = ctx.createGain();
    delayWet.gain.value = voiceId === "deep-house" ? 0.16 : 0.22;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = voiceId === "deep-house" ? 1800 : 3200;
    chorusOut.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);

    let tail = chorusOut;
    if (spec.stadium) {
      const stadium = ctx.createConvolver();
      stadium.buffer = makeImpulse(ctx, voiceId === "future-bass" ? 3.2 : 3.8, 1.35);
      const stDry = ctx.createGain();
      stDry.gain.value = 0.62;
      const stWet = ctx.createGain();
      stWet.gain.value = voiceId === "future-bass" ? 0.4 : 0.56;
      const stOut = ctx.createGain();
      chorusOut.connect(stDry);
      chorusOut.connect(stadium);
      stadium.connect(stWet);
      stDry.connect(stOut);
      stWet.connect(stOut);
      tail = stOut;
    }

    const sidechain = ctx.createGain();
    sidechain.gain.value = 1;
    const pulse = ctx.createGain();
    pulse.gain.value = 1;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    tail.connect(sidechain);
    delayWet.connect(sidechain);
    sidechain.connect(pulse);
    pulse.connect(env);
    const clip = ctx.createWaveShaper();
    clip.curve = makeVoiceSoftClipCurve();
    clip.oversample = "2x";
    const padGain = ctx.createGain();
    padGain.gain.value = Ambient.padOutputGain(0.5, voiceId);
    env.connect(padGain);
    padGain.connect(clip);
    clip.connect(dest);

    return {
      voiceId,
      oscs,
      extras,
      mix,
      filter,
      chorus,
      chorusLfo,
      delay,
      delayFb,
      sidechain,
      pulse,
      env,
      padGain,
      spec,
      edm: true,
      wobbleLfo,
      wobbleDepth,
      tempo,
      started: true,
    };
  }

  function createHistoricAmbientVoice(ctx, dest, voiceId, spec) {
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const left = ctx.createGain();
    const right = ctx.createGain();
    left.gain.value = 1;
    right.gain.value = 1;
    const merger = ctx.createChannelMerger(2);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(mix);
    const oscs = [];
    const extras = [];
    const startAt = ctx.currentTime || 0;
    const rootFreq = 130.8128;
    let oscIndex = 0;

    function addOsc(type, freq, detune, amp, harm, role) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(oscIndex % 2 === 0 ? left : right);
      osc.start(startAt);
      oscs.push({
        osc,
        g,
        harm: harm == null ? 1 : harm,
        baseDetune: detune,
        role: role || "tone",
      });
      oscIndex += 1;
      return osc;
    }

    function addVibrato(osc, rate, depthCents) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = rate;
      const depth = ctx.createGain();
      depth.gain.value = depthCents;
      lfo.connect(depth);
      depth.connect(osc.detune);
      lfo.start(startAt);
      extras.push(lfo);
      return { lfo, depth };
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;

    let exprGain = null;
    let vibratoLfo = null;
    let vibratoDepth = null;
    let palmeGain = null;
    let palmeFilter = null;
    let metallicGain = null;
    let metallicFilter = null;
    let hallWet = null;
    let formant = null;
    let reedGain = null;
    let biteGain = null;
    let subGain = null;
    let crystalGain = null;
    let overtoneGain = null;
    let humGain = null;
    let fluteGain = null;
    let stringsGain = null;
    let hissGain = null;
    let wowDepth = null;
    let flutterDepth = null;
    let tapeFilter = null;
    let delayWet = null;
    let delay = null;
    let delayFb = null;

    const vibratoDepths = [];
    if (voiceId === "theremin") {
      const fund = addOsc("sine", rootFreq, 0, 0.3, 1, "tone");
      addOsc("sine", rootFreq * 2, 3, 0.16, 2, "harm2");
      addOsc("sine", rootFreq * 3, -4, 0.09, 3, "harm3");
      addOsc("triangle", rootFreq * 2, 6, 0.045, 2, "harm2");
      const vib = addVibrato(fund, 5.85, 0);
      vibratoLfo = vib.lfo;
      vibratoDepth = vib.depth;
      vibratoDepths.push(vib.depth);
      vibratoDepths.push(addVibrato(oscs[1].osc, 5.78, 0).depth);
      vibratoDepths.push(addVibrato(oscs[2].osc, 5.92, 0).depth);
      vibratoDepths.push(addVibrato(oscs[3].osc, 5.86, 0).depth);
      exprGain = ctx.createGain();
      exprGain.gain.value = 0.72;
      mix.connect(exprGain);
      const tube = ctx.createWaveShaper();
      tube.curve = makeTubeHaloCurve();
      tube.oversample = "2x";
      exprGain.connect(tube);
      filter.frequency.value = 2400;
      filter.Q.value = 0.62;
      tube.connect(filter);
    } else if (voiceId === "ondes-martenot") {
      addOsc("triangle", rootFreq, -4, 0.28, 1, "tone");
      addOsc("triangle", rootFreq, 6, 0.16, 1, "tone");
      addOsc("sawtooth", rootFreq, 2, 0.07, 1, "saw");
      addOsc("sine", rootFreq * 2, -3, 0.12, 2, "harm2");
      addOsc("sine", rootFreq * 3, 5, 0.06, 3, "harm3");
      const body = ctx.createBiquadFilter();
      body.type = "lowpass";
      body.frequency.value = 1680;
      body.Q.value = 0.95;
      mix.connect(body);
      palmeFilter = ctx.createBiquadFilter();
      palmeFilter.type = "bandpass";
      palmeFilter.frequency.value = 1860;
      palmeFilter.Q.value = 7.4;
      palmeGain = ctx.createGain();
      palmeGain.gain.value = 0.08;
      metallicFilter = ctx.createBiquadFilter();
      metallicFilter.type = "bandpass";
      metallicFilter.frequency.value = 3120;
      metallicFilter.Q.value = 9.2;
      metallicGain = ctx.createGain();
      metallicGain.gain.value = 0.04;
      const ondesMix = ctx.createGain();
      body.connect(ondesMix);
      mix.connect(palmeFilter);
      palmeFilter.connect(palmeGain);
      palmeGain.connect(ondesMix);
      mix.connect(metallicFilter);
      metallicFilter.connect(metallicGain);
      metallicGain.connect(ondesMix);
      filter.frequency.value = 1600;
      filter.Q.value = 0.9;
      ondesMix.connect(filter);
    } else if (voiceId === "trautonium") {
      addOsc("sawtooth", rootFreq, -7, 0.22, 1, "tone");
      addOsc("sawtooth", rootFreq, 8, 0.18, 1, "tone");
      addOsc("square", rootFreq, 0, 0.055, 1, "reed");
      addOsc("sawtooth", rootFreq * 2, 4, 0.07, 2, "harm2");
      addOsc("sine", rootFreq * 3, -3, 0.045, 3, "harm3");
      const sub = addOsc("sine", rootFreq * 0.5, 0, 0.12, 0.5, "sub");
      subGain = oscs[oscs.length - 1].g;
      addOsc("sine", rootFreq * (2 / 3), -2, 0.05, 2 / 3, "subfifth");
      formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.value = 620;
      formant.Q.value = 3.4;
      reedGain = ctx.createGain();
      reedGain.gain.value = 0.72;
      biteGain = ctx.createGain();
      biteGain.gain.value = 0.28;
      const woody = ctx.createBiquadFilter();
      woody.type = "lowpass";
      woody.frequency.value = 1280;
      woody.Q.value = 0.85;
      const trautMix = ctx.createGain();
      mix.connect(woody);
      woody.connect(reedGain);
      reedGain.connect(trautMix);
      mix.connect(formant);
      formant.connect(biteGain);
      biteGain.connect(trautMix);
      filter.frequency.value = 1400;
      filter.Q.value = 1.4;
      trautMix.connect(filter);
    } else if (voiceId === "glass-armonica") {
      const hum = addOsc("sine", rootFreq, 0, 0.28, 1, "hum");
      humGain = oscs[oscs.length - 1].g;
      addOsc("sine", rootFreq, 6, 0.08, 1, "beat");
      const crystal = addOsc("sine", rootFreq * 2.756, -3, 0.09, 2.756, "crystal");
      crystalGain = oscs[oscs.length - 1].g;
      const overtone = addOsc("sine", rootFreq * 5.4, 4, 0.04, 5.4, "overtone");
      overtoneGain = oscs[oscs.length - 1].g;
      addOsc("sine", rootFreq * 2, 2, 0.14, 2, "harm2");
      addOsc("sine", rootFreq * 3, -5, 0.08, 3, "harm3");
      const spin = ctx.createOscillator();
      spin.type = "sine";
      spin.frequency.value = 0.37;
      const spinDepth = ctx.createGain();
      spinDepth.gain.value = 0.035;
      spin.connect(spinDepth);
      spinDepth.connect(humGain.gain);
      spin.start(startAt);
      extras.push(spin);
      filter.frequency.value = 4200;
      filter.Q.value = 0.7;
      mix.connect(filter);
    } else {
      const flute = addOsc("sine", rootFreq, -3, 0.24, 1, "flute");
      fluteGain = ctx.createGain();
      fluteGain.gain.value = 0.92;
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].osc.connect(oscs[oscs.length - 1].g);
      oscs[oscs.length - 1].g.connect(fluteGain);
      fluteGain.connect(oscIndex % 2 === 0 ? left : right);
      addOsc("sine", rootFreq * 2, 4, 0.11, 2, "flute");
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].g.connect(fluteGain);
      addOsc("sine", rootFreq * 3, -2, 0.055, 3, "flute");
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].g.connect(fluteGain);
      addOsc("triangle", rootFreq, 2, 0.06, 1, "flute");
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].g.connect(fluteGain);
      stringsGain = ctx.createGain();
      stringsGain.gain.value = 0.18;
      [-12, -5, 6, 13].forEach((detune) => {
        addOsc("sawtooth", rootFreq, detune, 0.055, 1, "strings");
        oscs[oscs.length - 1].g.disconnect();
        oscs[oscs.length - 1].g.connect(stringsGain);
      });
      addOsc("sawtooth", rootFreq * 2, 7, 0.055, 2, "strings");
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].g.connect(stringsGain);
      addOsc("sawtooth", rootFreq * 3, -4, 0.028, 3, "strings");
      oscs[oscs.length - 1].g.disconnect();
      oscs[oscs.length - 1].g.connect(stringsGain);
      stringsGain.connect(left);
      stringsGain.connect(right);
      const wow = ctx.createOscillator();
      wow.type = "sine";
      wow.frequency.value = 0.41;
      wowDepth = ctx.createGain();
      wowDepth.gain.value = 8;
      wow.connect(wowDepth);
      const flutter = ctx.createOscillator();
      flutter.type = "sine";
      flutter.frequency.value = 6.3;
      flutterDepth = ctx.createGain();
      flutterDepth.gain.value = 2.8;
      flutter.connect(flutterDepth);
      const drift = ctx.createOscillator();
      drift.type = "triangle";
      drift.frequency.value = 0.17;
      const driftDepth = ctx.createGain();
      driftDepth.gain.value = 4.2;
      drift.connect(driftDepth);
      oscs.forEach((item) => {
        wowDepth.connect(item.osc.detune);
        flutterDepth.connect(item.osc.detune);
        driftDepth.connect(item.osc.detune);
      });
      wow.start(startAt);
      flutter.start(startAt);
      drift.start(startAt);
      extras.push(wow, flutter, drift);
      const hiss = startLoopingNoise(ctx, makePinkNoise(ctx, 2.1), startAt);
      extras.push(hiss);
      const hissHp = ctx.createBiquadFilter();
      hissHp.type = "highpass";
      hissHp.frequency.value = 1800;
      hissHp.Q.value = 0.7;
      const hissLp = ctx.createBiquadFilter();
      hissLp.type = "lowpass";
      hissLp.frequency.value = 6200;
      hissLp.Q.value = 0.6;
      hissGain = ctx.createGain();
      hissGain.gain.value = 0.02;
      hiss.connect(hissHp);
      hissHp.connect(hissLp);
      hissLp.connect(hissGain);
      hissGain.connect(mix);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 86;
      hp.Q.value = 0.7;
      tapeFilter = ctx.createBiquadFilter();
      tapeFilter.type = "lowpass";
      tapeFilter.frequency.value = 3400;
      tapeFilter.Q.value = 0.75;
      const tapeSat = ctx.createWaveShaper();
      tapeSat.curve = makeTapeSatCurve();
      tapeSat.oversample = "2x";
      mix.connect(hp);
      hp.connect(tapeFilter);
      tapeFilter.connect(tapeSat);
      filter.frequency.value = 2800;
      filter.Q.value = 0.7;
      tapeSat.connect(filter);
    }

    delay = ctx.createDelay(1.4);
    delay.delayTime.value = voiceId === "glass-armonica" ? 0.31 : voiceId === "ondes-martenot" ? 0.27 : voiceId === "theremin" ? 0.22 : 0.19;
    delayFb = ctx.createGain();
    delayFb.gain.value = voiceId === "glass-armonica" || voiceId === "ondes-martenot" ? 0.28 : 0.18;
    delayWet = ctx.createGain();
    delayWet.gain.value = voiceId === "theremin" ? 0.2 : 0.16;
    hallWet = delayWet;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = voiceId === "mellotron" ? 2400 : 3600;
    filter.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);

    let tail = filter;
    if (voiceId === "glass-armonica" || voiceId === "ondes-martenot" || voiceId === "theremin") {
      const hall = ctx.createConvolver();
      hall.buffer = makeImpulse(ctx, voiceId === "glass-armonica" ? 3.4 : 2.6, voiceId === "theremin" ? 1.55 : 1.28);
      const hallDry = ctx.createGain();
      hallDry.gain.value = voiceId === "glass-armonica" ? 0.62 : 0.74;
      const hallSend = ctx.createGain();
      hallSend.gain.value = voiceId === "glass-armonica" ? 0.42 : 0.28;
      const hallOut = ctx.createGain();
      filter.connect(hallDry);
      filter.connect(hall);
      hall.connect(hallSend);
      hallDry.connect(hallOut);
      hallSend.connect(hallOut);
      tail = hallOut;
      hallWet = hallSend;
    }

    const pulse = ctx.createGain();
    pulse.gain.value = 1;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    tail.connect(pulse);
    delayWet.connect(pulse);
    pulse.connect(env);
    const clip = ctx.createWaveShaper();
    clip.curve = makeVoiceSoftClipCurve();
    clip.oversample = "2x";
    const padGain = ctx.createGain();
    padGain.gain.value = Ambient.padOutputGain(0.5, voiceId);
    env.connect(padGain);
    padGain.connect(clip);
    clip.connect(dest);

    return {
      voiceId,
      oscs,
      extras,
      mix,
      filter,
      delay,
      delayFb,
      delayWet,
      pulse,
      env,
      padGain,
      spec,
      historic: true,
      exprGain,
      vibratoLfo,
      vibratoDepth,
      vibratoDepths,
      palmeGain,
      palmeFilter,
      metallicGain,
      metallicFilter,
      hallWet,
      formant,
      reedGain,
      biteGain,
      subGain,
      crystalGain,
      overtoneGain,
      humGain,
      fluteGain,
      stringsGain,
      hissGain,
      wowDepth,
      flutterDepth,
      tapeFilter,
      started: true,
    };
  }

  function createAmbientVoice(ctx, dest, voiceId, scale, bpm) {
    const Orchestra = global.StudioOrchestra;
    if (Orchestra && Orchestra.isRecordedVoice(voiceId)) {
      const recorded = Orchestra.createAmbientVoice(ctx, dest, voiceId);
      if (recorded) return recorded;
    }
    const spec = ambientVoiceSpec(voiceId);
    if (spec.vocal) return createVocalAmbientVoice(ctx, dest, voiceId, spec, scale);
    if (spec.nature) return createNatureAmbientVoice(ctx, dest, voiceId, spec);
    if (spec.edm) return createEdmAmbientVoice(ctx, dest, voiceId, spec, scale, bpm);
    if (spec.historic) return createHistoricAmbientVoice(ctx, dest, voiceId, spec);
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const left = ctx.createGain();
    const right = ctx.createGain();
    left.gain.value = 1;
    right.gain.value = 1;
    const merger = ctx.createChannelMerger(2);
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    merger.connect(mix);
    const oscs = [];
    const startAt = ctx.currentTime || 0;
    let oscIndex = 0;

    function addOsc(type, freq, detune, amp) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(oscIndex % 2 === 0 ? left : right);
      osc.start(startAt);
      oscs.push({ osc, g, harm: 1, baseDetune: detune });
      oscIndex += 1;
      return osc;
    }

    const rootFreq = 130.8128;
    if (spec.harmonics) {
      spec.harmonics.forEach(([harm, amp], idx) => {
        const osc = addOsc("sine", rootFreq * harm, idx % 2 ? 5 : -4, amp);
        oscs[oscs.length - 1].harm = harm;
      });
    } else {
      spec.waves.forEach(([type, detune, amp]) => addOsc(type, rootFreq, detune, amp));
    }
    if (spec.sub) {
      const sub = addOsc("sine", rootFreq * 0.5, 0, spec.sub);
      oscs[oscs.length - 1].harm = 0.5;
    }

    let head = mix;
    let formantA = null;
    let formantB = null;
    let formantMix = null;
    if (spec.formant) {
      formantA = ctx.createBiquadFilter();
      formantA.type = "bandpass";
      formantA.frequency.value = 720;
      formantA.Q.value = 3.4;
      formantB = ctx.createBiquadFilter();
      formantB.type = "bandpass";
      formantB.frequency.value = 1180;
      formantB.Q.value = 4.1;
      const air = ctx.createBiquadFilter();
      air.type = "bandpass";
      air.frequency.value = 2600;
      air.Q.value = 2.2;
      formantMix = ctx.createGain();
      formantMix.gain.value = 1;
      const gA = ctx.createGain();
      gA.gain.value = 0.86;
      const gB = ctx.createGain();
      gB.gain.value = 0.62;
      const gAir = ctx.createGain();
      gAir.gain.value = 0.28;
      const dryBody = ctx.createGain();
      dryBody.gain.value = 0.42;
      mix.connect(formantA);
      mix.connect(formantB);
      mix.connect(air);
      mix.connect(dryBody);
      formantA.connect(gA);
      formantB.connect(gB);
      air.connect(gAir);
      gA.connect(formantMix);
      gB.connect(formantMix);
      gAir.connect(formantMix);
      dryBody.connect(formantMix);
      head = formantMix;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = spec.acid ? 420 : 780;
    filter.Q.value = spec.acid ? 8 : 1.4;
    head.connect(filter);

    const chorus = ctx.createDelay(0.05);
    chorus.delayTime.value = 0.018;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = "sine";
    chorusLfo.frequency.value = spec.acid ? 0.18 : 0.27;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.0045;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorus.delayTime);
    chorusLfo.start(startAt);
    const dry = ctx.createGain();
    dry.gain.value = 0.78;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    const chorusOut = ctx.createGain();
    filter.connect(dry);
    filter.connect(chorus);
    chorus.connect(wet);
    dry.connect(chorusOut);
    wet.connect(chorusOut);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = spec.acid ? 0.1875 : 0.375;
    const delayFb = ctx.createGain();
    delayFb.gain.value = spec.acid ? 0.34 : 0.27;
    const delayWet = ctx.createGain();
    delayWet.gain.value = spec.acid ? 0.2 : 0.24;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 2800;
    chorusOut.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayWet);

    const pulse = ctx.createGain();
    pulse.gain.value = 1;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    chorusOut.connect(pulse);
    delayWet.connect(pulse);
    pulse.connect(env);
    const padGain = ctx.createGain();
    padGain.gain.value = Ambient.padOutputGain(0.5, voiceId);
    const clip = ctx.createWaveShaper();
    clip.curve = makeVoiceSoftClipCurve();
    clip.oversample = "2x";
    env.connect(padGain);
    padGain.connect(clip);
    clip.connect(dest);

    return {
      voiceId,
      oscs,
      mix,
      filter,
      formantA,
      formantB,
      chorus,
      chorusLfo,
      delay,
      delayFb,
      pulse,
      env,
      padGain,
      spec,
      started: true,
    };
  }

  function stopAmbientVoiceNodes(nodes, when) {
    if (!nodes) return;
    const t = when || 0;
    (nodes.oscs || []).forEach((item) => {
      try { item.osc.stop(t + 0.05); } catch (e) {}
    });
    (nodes.extras || []).forEach((node) => {
      try { node.stop(t + 0.05); } catch (e) {}
    });
    if (nodes.src) {
      try { nodes.src.stop(t + 0.05); } catch (e) {}
    }
    try { if (nodes.chorusLfo) nodes.chorusLfo.stop(t + 0.05); } catch (e) {}
  }

  function applyChoirHarmonics(nodes, scale) {
    if (!nodes) return;
    const ratios = Ambient.scaleChordRatios(scale);
    (nodes.oscs || []).forEach((item) => {
      const partial = item.partial || 1;
      if (item.role === "third") item.harm = ratios.third * partial;
      else if (item.role === "fifth") item.harm = ratios.fifth * partial;
      else if (item.role === "seventh") item.harm = ratios.seventh * partial;
    });
  }

  function setAudioParam(param, value, time, ramp, tau) {
    if (!param) return;
    if (ramp) param.linearRampToValueAtTime(value, time);
    else param.setTargetAtTime(value, time, tau || 0.06);
  }

  function applyVocalFormants(nodes, x, time, ramp) {
    if (!nodes) return;
    if (nodes.vocal && nodes.vocalSingers) {
      const vowel = Ambient.vowelFormants(x);
      nodes.vocalSingers.forEach((singer) => {
        const scale = singer.formantScale || 1;
        (singer.formants || []).forEach((bp, idx) => {
          setAudioParam(bp.frequency, vowel["f" + (idx + 1)] * scale, time, ramp, 0.06);
          setAudioParam(bp.Q, vowel["q" + (idx + 1)], time, ramp, 0.07);
        });
        if (singer.singerPeak) {
          setAudioParam(singer.singerPeak.frequency, vowel.singerHz * scale, time, ramp, 0.06);
          setAudioParam(singer.singerPeak.gain, 3.6 + vowel.singerGain, time, ramp, 0.08);
        }
      });
      return;
    }
    if (!nodes.formantA) return;
    const vowel = 0.35 + x * 0.65;
    if (ramp) {
      nodes.formantA.frequency.linearRampToValueAtTime(520 + vowel * 280, time);
      nodes.formantB.frequency.linearRampToValueAtTime(980 + vowel * 420, time);
    } else {
      nodes.formantA.frequency.setTargetAtTime(520 + vowel * 280, time, 0.06);
      nodes.formantB.frequency.setTargetAtTime(980 + vowel * 420, time, 0.06);
    }
  }

  function applyNatureTone(nodes, x, y, time, ramp) {
    if (!nodes || !nodes.nature) return;
    const tone = Ambient.natureTone(x, y, nodes.voiceId);
    const set = (param, value) => {
      if (!param) return;
      if (ramp) param.linearRampToValueAtTime(value, time);
      else param.setTargetAtTime(value, time, 0.05);
    };
    if (nodes.voiceId === "wind") {
      set(nodes.windA && nodes.windA.frequency, tone.gustA);
      set(nodes.windB && nodes.windB.frequency, tone.gustB);
      set(nodes.woodlandGain && nodes.woodlandGain.gain, tone.woodland * 1.7);
      set(nodes.leafGain && nodes.leafGain.gain, tone.leaf * 1.45);
      set(nodes.leafFilter && nodes.leafFilter.frequency, tone.leafCut);
      set(nodes.filter.frequency, 1200 + tone.shimmer * 42 + tone.intensity * 800);
    } else {
      set(nodes.rumbleGain && nodes.rumbleGain.gain, tone.rumble * 0.7);
      set(nodes.washGain && nodes.washGain.gain, tone.intensity * 0.72);
      set(nodes.foamGain && nodes.foamGain.gain, tone.foam * 0.7);
      set(nodes.oceanRumble && nodes.oceanRumble.frequency, tone.rumbleCut);
      set(nodes.oceanWash && nodes.oceanWash.frequency, tone.washCut);
      set(nodes.oceanFoam && nodes.oceanFoam.frequency, tone.foamCut);
      set(nodes.filter.frequency, 980 + tone.shimmer * 48 + tone.intensity * 700);
    }
    applyPadLoudness(nodes, y, false, time);
  }

  function applyPadLoudness(nodes, y, ramp, time) {
    if (!nodes || !nodes.padGain) return;
    const gain = Ambient.padOutputGain(y, nodes.voiceId);
    if (ramp) nodes.padGain.gain.linearRampToValueAtTime(gain, time);
    else nodes.padGain.gain.setTargetAtTime(gain, time, 0.05);
  }

  function applyHistoricTone(nodes, x, y, time, ramp) {
    if (!nodes || !nodes.historic) return;
    const tone = Ambient.historicTone(x, y, nodes.voiceId);
    const set = (param, value) => {
      if (!param) return;
      if (ramp) param.linearRampToValueAtTime(value, time);
      else param.setTargetAtTime(value, time, 0.055);
    };
    if (nodes.voiceId === "theremin") {
      set(nodes.exprGain && nodes.exprGain.gain, tone.expression);
      if (nodes.vibratoLfo) set(nodes.vibratoLfo.frequency, tone.vibratoHz);
      (nodes.vibratoDepths || []).forEach((depth, idx) => {
        set(depth.gain, tone.vibratoCents * (idx === 0 ? 1 : 0.72));
      });
      set(nodes.delayWet && nodes.delayWet.gain, tone.halo);
      set(nodes.filter.frequency, 1600 + tone.presence * 1800);
    } else if (nodes.voiceId === "ondes-martenot") {
      set(nodes.palmeGain && nodes.palmeGain.gain, 0.05 + tone.palme * 0.42);
      set(nodes.metallicGain && nodes.metallicGain.gain, 0.02 + tone.metallic * 0.28);
      set(nodes.palmeFilter && nodes.palmeFilter.frequency, 1480 + tone.palme * 920);
      set(nodes.metallicFilter && nodes.metallicFilter.frequency, 2680 + tone.metallic * 1100);
      set(nodes.hallWet && nodes.hallWet.gain, tone.hall);
      set(nodes.filter.frequency, tone.bodyCut);
    } else if (nodes.voiceId === "trautonium") {
      set(nodes.formant && nodes.formant.frequency, tone.formant);
      set(nodes.formant && nodes.formant.Q, tone.formantQ);
      set(nodes.reedGain && nodes.reedGain.gain, tone.reed);
      set(nodes.biteGain && nodes.biteGain.gain, tone.bite);
      set(nodes.subGain && nodes.subGain.gain, tone.sub);
      set(nodes.filter.frequency, 980 + tone.bite * 1680);
      set(nodes.filter.Q, 1.1 + tone.bite * 2.4);
    } else if (nodes.voiceId === "glass-armonica") {
      set(nodes.humGain && nodes.humGain.gain, 0.22 + tone.hum * 0.16);
      set(nodes.crystalGain && nodes.crystalGain.gain, 0.03 + tone.crystal * 0.16);
      set(nodes.overtoneGain && nodes.overtoneGain.gain, 0.012 + tone.overtone * 0.09);
      set(nodes.hallWet && nodes.hallWet.gain, tone.hall);
      set(nodes.filter.frequency, 2800 + tone.crystal * 3600);
    } else if (nodes.voiceId === "mellotron") {
      set(nodes.fluteGain && nodes.fluteGain.gain, 0.18 + tone.flute * 0.82);
      set(nodes.stringsGain && nodes.stringsGain.gain, 0.12 + tone.strings * 0.78);
      set(nodes.hissGain && nodes.hissGain.gain, tone.hiss);
      set(nodes.wowDepth && nodes.wowDepth.gain, tone.wowCents);
      set(nodes.flutterDepth && nodes.flutterDepth.gain, tone.flutterCents);
      set(nodes.tapeFilter && nodes.tapeFilter.frequency, tone.tapeCut);
      set(nodes.filter.frequency, 1800 + tone.strings * 1400);
    }
  }

  function applyAmbientTone(nodes, freq, filter, time, glide, extras) {
    if (!nodes) return;
    const t = time;
    const tau = nodes.voiceId === "theremin" ? (glide ? 0.16 : 0.12) : glide ? 0.045 : 0.03;
    const scale = extras && extras.scale;
    const x = extras && extras.x != null ? extras.x : (filter && filter.shimmer != null ? filter.shimmer / 100 : 0.5);
    const y = extras && extras.y != null ? extras.y : 0.5;
    if (nodes.nature) {
      applyNatureTone(nodes, x, y, t, false);
      return;
    }
    if (nodes.recorded && global.StudioOrchestra) {
      global.StudioOrchestra.applyAmbientTone(nodes, freq);
      if (nodes.filter) nodes.filter.frequency.setTargetAtTime(filter.cutoff, t, 0.04);
      return;
    }
    applyChoirHarmonics(nodes, scale);
    nodes.oscs.forEach((item) => {
      const harm = item.harm || 1;
      item.osc.frequency.setTargetAtTime(Math.max(20, freq * harm), t, tau);
    });
    nodes.filter.frequency.setTargetAtTime(filter.cutoff, t, 0.04);
    nodes.filter.Q.setTargetAtTime(filter.q, t, 0.05);
    if (nodes.wobbleDepth) {
      const depth = Math.max(40, filter.cutoff * (filter.wobble || 0.28));
      nodes.wobbleDepth.gain.setTargetAtTime(depth, t, 0.05);
    }
    applyVocalFormants(nodes, x, t, false);
    applyHistoricTone(nodes, x, y, t, false);
    applyPadLoudness(nodes, y, false, t);
  }

  function scheduleAmbientCurve(nodes, curve, loopDur, durationSec, state, scale, startTime) {
    if (!nodes || !curve || !curve.length) return;
    const step = 0.02;
    const t0 = startTime || 0;
    const first = Ambient.sampleCurve(curve, 0, loopDur);
    if (nodes.nature) {
      applyNatureTone(nodes, first.x, first.y, t0, false);
      for (let t = step; t <= durationSec + 0.0001; t += step) {
        const pt = Ambient.sampleCurve(curve, t % loopDur, loopDur);
        applyNatureTone(nodes, pt.x, pt.y, t0 + t, true);
      }
      return;
    }
    if (nodes.recorded && nodes.src && global.StudioOrchestra) {
      const firstMidi = Ambient.soundingMidi(first.y, state, scale);
      global.StudioOrchestra.applyAmbientTone(nodes, Ambient.midiToFreq(firstMidi));
      for (let t = step; t <= durationSec + 0.0001; t += step) {
        const pt = Ambient.sampleCurve(curve, t % loopDur, loopDur);
        const midi = Ambient.soundingMidi(pt.y, state, scale);
        const rate = Math.pow(2, (midi - nodes.zoneMidi) / 12);
        nodes.src.playbackRate.setValueAtTime(Math.max(0.25, rate), t0 + t);
      }
      return;
    }
    applyChoirHarmonics(nodes, scale);
    const firstMidi = Ambient.soundingMidi(first.y, state, scale);
    const firstFreq = Ambient.midiToFreq(firstMidi);
    const firstFilt = Ambient.xToFilter(first.x, first.y, state.voice);
    nodes.oscs.forEach((item) => {
      item.osc.frequency.setValueAtTime(Math.max(20, firstFreq * (item.harm || 1)), t0);
    });
    nodes.filter.frequency.setValueAtTime(firstFilt.cutoff, t0);
    nodes.filter.Q.setValueAtTime(firstFilt.q, t0);
    if (nodes.wobbleDepth) {
      nodes.wobbleDepth.gain.setValueAtTime(Math.max(40, firstFilt.cutoff * (firstFilt.wobble || 0.28)), t0);
    }
    applyVocalFormants(nodes, first.x, t0, false);
    applyHistoricTone(nodes, first.x, first.y, t0, false);
    if (nodes.padGain) nodes.padGain.gain.setValueAtTime(Ambient.padOutputGain(first.y, state.voice), t0);
    for (let t = step; t <= durationSec + 0.0001; t += step) {
      const pt = Ambient.sampleCurve(curve, t % loopDur, loopDur);
      const midi = Ambient.soundingMidi(pt.y, state, scale);
      const freq = Ambient.midiToFreq(midi);
      const filt = Ambient.xToFilter(pt.x, pt.y, state.voice);
      const when = t0 + t;
      nodes.oscs.forEach((item) => {
        item.osc.frequency.linearRampToValueAtTime(Math.max(20, freq * (item.harm || 1)), when);
      });
      nodes.filter.frequency.linearRampToValueAtTime(filt.cutoff, when);
      nodes.filter.Q.linearRampToValueAtTime(filt.q, when);
      if (nodes.wobbleDepth) {
        nodes.wobbleDepth.gain.linearRampToValueAtTime(Math.max(40, filt.cutoff * (filt.wobble || 0.28)), when);
      }
      applyVocalFormants(nodes, pt.x, when, true);
      applyHistoricTone(nodes, pt.x, pt.y, when, true);
      applyPadLoudness(nodes, pt.y, true, when);
    }
  }

  function scheduleTrancePulse(pulseGain, filter, bpm, durationSec, startTime, acid) {
    const step = 60 / Math.max(40, bpm) / 4;
    const t0 = startTime || 0;
    pulseGain.gain.cancelScheduledValues(t0);
    pulseGain.gain.setValueAtTime(0.2, t0);
    for (let t = 0; t < durationSec; t += step) {
      const when = t0 + t;
      pulseGain.gain.setTargetAtTime(1, when, 0.008);
      pulseGain.gain.setTargetAtTime(0.18, when + step * 0.42, 0.035);
    }
  }

  function scheduleHouseSidechain(gainParam, bpm, durationSec, startTime) {
    if (!gainParam) return;
    const beat = 60 / Math.max(40, Number(bpm) || 120);
    const t0 = startTime || 0;
    gainParam.cancelScheduledValues(t0);
    gainParam.setValueAtTime(0.6, t0);
    for (let t = 0; t < durationSec; t += beat) {
      const when = t0 + t;
      gainParam.setTargetAtTime(0.56, when, 0.012);
      gainParam.setTargetAtTime(1, when + beat * 0.16, 0.085);
    }
  }

  function refreshAmbientTempoNodes(nodes, bpm) {
    if (!nodes) return;
    const tempo = Math.max(40, Number(bpm) || 120);
    nodes.tempo = tempo;
    if (nodes.wobbleLfo) nodes.wobbleLfo.frequency.value = (tempo / 60) * 2;
  }

  function cloneBuffer(ctx, buffer) {
    const copy = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      copy.copyToChannel(buffer.getChannelData(c), c);
    }
    return copy;
  }

  function setPlaybackAudioSession() {
    try {
      if (typeof navigator !== "undefined" && navigator.audioSession) {
        navigator.audioSession.type = "playback";
      }
    } catch (e) {}
  }

  let audioUnlockEngine = null;
  let audioUnlockBound = false;

  function kickAudioUnlock() {
    if (!audioUnlockEngine) return;
    try {
      audioUnlockEngine.unlockAudioSync();
    } catch (e) {}
  }

  function bindGlobalAudioUnlock(engine) {
    audioUnlockEngine = engine;
    if (audioUnlockBound || typeof window === "undefined") return;
    audioUnlockBound = true;
    window.addEventListener("touchstart", kickAudioUnlock, { passive: true });
    window.addEventListener("pointerdown", kickAudioUnlock, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") kickAudioUnlock();
    });
  }

  class MixerEngine {
    constructor() {
      this.ctx = null;
      this.noise = null;
      this.presetId = "boomBap";
      this.masterBpm = 120;
      this.masterSync = true;
      this.masterVolume = 0.85;
      this.loop = true;
      this.playing = false;
      this.paused = false;
      this.exportDuration = 41;
      this.tracks = TRACKS.map((meta) => {
        const t = defaultTrackState(meta);
        t.volume = PRESETS.boomBap.volumes[meta.id];
        return t;
      });
      SEQ_TRACKS.forEach((meta) => {
        const t = defaultTrackState(meta);
        t.volume = 0.86;
        t.locked = true;
        this.tracks.push(t);
      });
      this.ambientSlots = Ambient.defaultAmbientSlots();
      this.activeAmbientSlot = 0;
      this.ambientRuntime = Ambient.emptyAmbientRuntime();
      for (let slot = 0; slot < Ambient.WAVE_SLOT_COUNT; slot++) {
        const ambientTrack = defaultTrackState({
          id: Ambient.waveTrackId(slot),
          name: Ambient.waveSlotLabel(slot, this.ambientSlots[slot]),
          role: "Ambient Wave slot " + (slot + 1) + " · XY pad, recorded loop, and trance pulse",
          color: Ambient.WAVE_SLOT_COLORS[slot],
          sequencer: true,
        });
        ambientTrack.volume = 0.78;
        ambientTrack.locked = true;
        this.tracks.push(ambientTrack);
      }
      const djTrack = defaultTrackState({
        id: "djImport",
        name: "DJ / Imported Audio",
        role: "DJ Studio recording or imported WAV / MP3",
        color: "#e0a23a",
        custom: true,
      });
      djTrack.volume = 0.84;
      djTrack.locked = true;
      this.tracks.push(djTrack);
      this.sequencer = emptySequencer();
      this.mixdown = Mixdown.defaultMixdownState();
      this.mixdownRecording = false;
      this.mixdownRecordStart = 0;
      this.mixdownDurationMode = 41;
      this.syncAmbientTrackLabels();
      this.syncInstrumentMixerTracks();
      this.blankActive = false;
      this.heldVoices = {};
      this.pitchBend = 0;
      this.modAmount = 0;
      this.graph = null;
      this.timer = null;
      this.raf = null;
      this.startedAt = 0;
      this.pauseOffset = 0;
      this.levels = {};
      this.masterLevel = 0;
      this.onTick = null;
      this.customCount = 0;
      this.ambientDragTokens = [0, 0, 0, 0];
      this.bindAudioUnlockListeners();
    }

    slotRuntime(index) {
      const i = index == null ? this.activeAmbientSlot : index;
      return this.ambientRuntime[i] || this.ambientRuntime[0];
    }

    get ambient() {
      return this.ambientSlots[this.activeAmbientSlot] || this.ambientSlots[0];
    }

    set ambient(value) {
      this.ambientSlots[this.activeAmbientSlot] = Ambient.restoreAmbientState(value);
    }

    get ambientNodes() {
      return this.slotRuntime().nodes;
    }

    set ambientNodes(value) {
      this.slotRuntime().nodes = value;
    }

    get ambientDragging() {
      return !!this.slotRuntime().dragging;
    }

    set ambientDragging(value) {
      this.slotRuntime().dragging = !!value;
    }

    get ambientRecording() {
      return !!this.slotRuntime().recording;
    }

    set ambientRecording(value) {
      this.slotRuntime().recording = !!value;
    }

    get ambientRecordStart() {
      return this.slotRuntime().recordStart;
    }

    set ambientRecordStart(value) {
      this.slotRuntime().recordStart = value;
    }

    get ambientRecordBuf() {
      return this.slotRuntime().recordBuf;
    }

    set ambientRecordBuf(value) {
      this.slotRuntime().recordBuf = Array.isArray(value) ? value : [];
    }

    get ambientPulseNext() {
      return this.slotRuntime().pulseNext;
    }

    set ambientPulseNext(value) {
      this.slotRuntime().pulseNext = value;
    }

    get ambientLooping() {
      return !!this.slotRuntime().looping;
    }

    set ambientLooping(value) {
      this.slotRuntime().looping = !!value;
    }

    isAmbientWaveTrack(id) {
      return Ambient.isAmbientWaveTrackId(id);
    }

    preset() {
      return PRESETS[this.presetId];
    }

    effectiveBpm(track) {
      if (track.sequencer) return this.masterBpm;
      if (this.masterSync && track.locked) return this.masterBpm;
      return track.bpm;
    }

    currentSeqStep() {
      if (!this.ctx || (!this.playing && !this.paused)) return -1;
      const stepDur = 60 / this.masterBpm / 4;
      return Math.floor(this.elapsed() / stepDur) % this.sequencer.steps;
    }

    clonePart(part) {
      return (part || []).map((cell) => (cell ? Object.assign({}, cell) : null));
    }

    cloneSequencer() {
      const src = this.sequencer;
      this.syncMelodyFromTrack2();
      return {
        steps: src.steps,
        scale: src.scale,
        voice: src.voice,
        keysVoice: src.keysVoice || "rhodes",
        liveVoice: src.liveVoice || "rhodes",
        activeTrackId: src.activeTrackId || "melody",
        beat: cloneBeatRows(src.beat),
        melody: this.clonePart(src.melody),
        melodyTracks: (src.melodyTracks || []).map((track) => cloneInstrumentTrack(track)),
        parts: {
          bass: this.clonePart(src.parts && src.parts.bass),
          keys: this.clonePart(src.parts && src.parts.keys),
          horns: this.clonePart(src.parts && src.parts.horns),
          pads: this.clonePart(src.parts && src.parts.pads),
          perc: this.clonePart(src.parts && src.parts.perc),
        },
      };
    }

    restoreSequencer(saved) {
      const next = emptySequencer();
      if (!saved) {
        this.sequencer = next;
        this.syncInstrumentMixerTracks();
        return;
      }
      next.steps = saved.steps === 32 ? 32 : 16;
      next.scale = SEQ_SCALES[saved.scale] ? saved.scale : "cMinor";
      const allowed = SEQ_VOICE_IDS;
      next.voice = allowed.indexOf(saved.voice) >= 0 ? saved.voice : "rhodes";
      next.keysVoice = allowed.indexOf(saved.keysVoice) >= 0 ? saved.keysVoice : "rhodes";
      next.liveVoice = allowed.indexOf(saved.liveVoice) >= 0 ? saved.liveVoice : "rhodes";
      SEQ_DRUM_IDS.forEach((row) => {
        const src = saved.beat && saved.beat[row] ? saved.beat[row] : [];
        for (let i = 0; i < 32; i++) next.beat[row][i] = src[i] ? Number(src[i]) : 0;
      });
      const mel = Array.isArray(saved.melody) ? saved.melody : [];
      for (let i = 0; i < 32; i++) {
        const cell = mel[i];
        next.melody[i] = cell && cell.midi ? Object.assign({ vel: 0.8, dur: 1 }, cell) : null;
      }
      ["bass", "keys", "horns", "pads", "perc"].forEach((name) => {
        const src = saved.parts && Array.isArray(saved.parts[name]) ? saved.parts[name] : [];
        for (let i = 0; i < 32; i++) next.parts[name][i] = src[i] ? Object.assign({}, src[i]) : null;
      });
      if (Array.isArray(saved.melodyTracks) && saved.melodyTracks.length) {
        next.melodyTracks = saved.melodyTracks.slice(0, MAX_INSTRUMENT_TRACKS).map((track, idx) => {
          const number = idx === 0 ? 2 : (track.number || idx + 2);
          const voice = allowed.indexOf(track.voice) >= 0 ? track.voice : (number === 2 ? next.voice : "marimba");
          const notes = clonePartCells(track.notes);
          for (let i = 0; i < 32; i++) {
            const cell = notes[i];
            notes[i] = cell && cell.midi ? Object.assign({ vel: 0.8, dur: 1 }, cell) : null;
          }
          const sustain = track.sustain == null ? defaultSustainForVoice(voice) : !!track.sustain;
          return makeInstrumentTrack(number, voice, notes, sustain, track.drive);
        });
        if (!next.melodyTracks.length) next.melodyTracks = defaultInstrumentTracks(next.voice, next.melody);
        next.melodyTracks[0].id = "melody";
        next.melodyTracks[0].number = 2;
        next.melody = clonePartCells(next.melodyTracks[0].notes);
        next.voice = next.melodyTracks[0].voice;
      } else {
        next.melodyTracks = defaultInstrumentTracks(next.voice, next.melody);
        if (saved.sustain != null) next.melodyTracks[0].sustain = !!saved.sustain;
      }
      const active = saved.activeTrackId;
      next.activeTrackId = next.melodyTracks.some((t) => t.id === active) ? active : "melody";
      this.sequencer = next;
      this.syncInstrumentMixerTracks();
      this.instrumentTracks().forEach((track) => this.refreshInstrumentTrackMeta(track));
    }

    instrumentTracks() {
      if (!this.sequencer.melodyTracks || !this.sequencer.melodyTracks.length) {
        this.sequencer.melodyTracks = defaultInstrumentTracks(this.sequencer.voice, this.sequencer.melody);
      }
      return this.sequencer.melodyTracks;
    }

    findInstrumentTrack(id) {
      return this.instrumentTracks().find((t) => t.id === id) || this.instrumentTracks()[0];
    }

    activeInstrumentTrack() {
      return this.findInstrumentTrack(this.sequencer.activeTrackId || "melody");
    }

    syncMelodyFromTrack2() {
      const track = this.instrumentTracks()[0];
      if (!track) return;
      this.sequencer.melody = track.notes;
      this.sequencer.voice = track.voice;
    }

    syncTrack2FromMelody() {
      const tracks = this.instrumentTracks();
      if (!tracks[0]) return;
      tracks[0].notes = this.sequencer.melody;
      tracks[0].voice = this.sequencer.voice || tracks[0].voice;
    }

    refreshInstrumentTrackMeta(track) {
      const mixer = this.tracks.find((t) => t.id === mixerIdForInstrument(track));
      if (!mixer) return;
      mixer.name = instrumentTrackTitle(track);
      mixer.role = "Scale-locked " + voiceName(track.voice) + " grid";
      mixer.color = INSTRUMENT_TRACK_COLORS[(track.number - 2) % INSTRUMENT_TRACK_COLORS.length];
    }

    syncInstrumentMixerTracks() {
      const tracks = this.instrumentTracks();
      tracks.forEach((inst) => {
        const id = mixerIdForInstrument(inst);
        let mixer = this.tracks.find((t) => t.id === id);
        if (!mixer) {
          mixer = defaultTrackState({
            id,
            name: instrumentTrackTitle(inst),
            role: "Scale-locked " + voiceName(inst.voice) + " grid",
            color: INSTRUMENT_TRACK_COLORS[(inst.number - 2) % INSTRUMENT_TRACK_COLORS.length],
            sequencer: true,
            instrumentTrack: true,
          });
          mixer.volume = 0.86;
          mixer.locked = true;
          this.tracks.push(mixer);
        } else {
          this.refreshInstrumentTrackMeta(inst);
        }
      });
      const keep = {};
      tracks.forEach((inst) => {
        keep[mixerIdForInstrument(inst)] = true;
      });
      this.tracks = this.tracks.filter((track) => {
        if (!track.instrumentTrack && String(track.id).indexOf("seqInst") !== 0) return true;
        if (track.id === "seqMelody") return true;
        if (keep[track.id]) return true;
        if (this.graph && this.graph.tracks[track.id]) {
          try { this.graph.tracks[track.id].gain.disconnect(); } catch (e) {}
          delete this.graph.tracks[track.id];
        }
        return false;
      });
      this.syncMelodyFromTrack2();
      if (this.graph) this.rebuildTrackNodes();
      this.applyMix();
    }

    addInstrumentTrack() {
      const tracks = this.instrumentTracks();
      if (tracks.length >= MAX_INSTRUMENT_TRACKS) return null;
      const used = {};
      tracks.forEach((t) => { used[t.number] = true; });
      let number = 3;
      while (used[number]) number += 1;
      const inst = makeInstrumentTrack(number);
      tracks.push(inst);
      this.sequencer.activeTrackId = inst.id;
      this.syncInstrumentMixerTracks();
      return inst;
    }

    removeInstrumentTrack(id) {
      if (!id || id === "melody") return false;
      const tracks = this.instrumentTracks();
      const idx = tracks.findIndex((t) => t.id === id);
      if (idx < 1) return false;
      tracks.splice(idx, 1);
      if (this.sequencer.activeTrackId === id) this.sequencer.activeTrackId = "melody";
      this.syncInstrumentMixerTracks();
      return true;
    }

    setInstrumentVoice(id, voice) {
      const track = this.findInstrumentTrack(id);
      if (!track || SEQ_VOICE_IDS.indexOf(voice) < 0) return;
      track.voice = voice;
      track.sustain = defaultSustainForVoice(voice);
      if (track.id === "melody") this.sequencer.voice = voice;
      this.refreshInstrumentTrackMeta(track);
    }

    setInstrumentSustain(id, on) {
      const track = this.findInstrumentTrack(id);
      if (!track) return;
      track.sustain = !!on;
    }

    setInstrumentDrive(id, pct) {
      const track = this.findInstrumentTrack(id);
      if (!track) return;
      track.drive = Math.max(0, Math.min(100, Number(pct) || 0));
      this.applyDrive(mixerIdForInstrument(track));
    }

    applyDrive(trackId) {
      if (!this.graph || !this.graph.tracks[trackId]) return;
      const nodes = this.graph.tracks[trackId];
      if (!nodes.shaper) return;
      const inst = this.instrumentTracks().find((t) => mixerIdForInstrument(t) === trackId);
      const amount = inst ? inst.drive / 100 : 0;
      nodes.shaper.curve = makeDistortionCurve(amount);
      nodes.makeup.gain.setTargetAtTime(distortionMakeup(amount), this.ctx.currentTime, 0.02);
    }

    setPitchBend(amount) {
      this.pitchBend = Math.max(-1, Math.min(1, Number(amount) || 0));
      this.applyWheelFx();
    }

    setModAmount(amount) {
      this.modAmount = Math.max(0, Math.min(1, Number(amount) || 0));
      this.applyWheelFx();
    }

    applyWheelFx() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const activeId = mixerIdForInstrument(this.activeInstrumentTrack());
      const bend = this.pitchBend * 200;
      const vib = this.modAmount * 38 * Math.sin(now * Math.PI * 2 * 5.4);
      for (let i = capturedOscs.length - 1; i >= 0; i--) {
        const item = capturedOscs[i];
        try {
          if (item.osc.frequency.value < 20) continue;
          if (item.trackId !== activeId) continue;
          const base = item.baseDetune || 0;
          item.osc.detune.setTargetAtTime(base + bend + vib, now, 0.025);
        } catch (e) {
          capturedOscs.splice(i, 1);
        }
      }
      const nodes = this.graph && this.graph.tracks[activeId];
      if (nodes && nodes.wobble) {
        const freq = 14000 - this.modAmount * 9800 + Math.sin(now * Math.PI * 2 * 4.2) * this.modAmount * 1800;
        nodes.wobble.frequency.setTargetAtTime(Math.max(420, freq), now, 0.04);
        nodes.wobble.Q.setTargetAtTime(0.7 + this.modAmount * 4.5, now, 0.04);
      }
    }

    setActiveInstrumentTrack(id) {
      const track = this.findInstrumentTrack(id);
      this.sequencer.activeTrackId = track.id;
      return track;
    }

    clearInstrumentTrack(id) {
      const track = this.findInstrumentTrack(id);
      if (!track) return;
      track.notes = emptyPart();
      if (track.id === "melody") this.sequencer.melody = track.notes;
    }

    instrumentTrackRuns(id) {
      const track = this.findInstrumentTrack(id);
      return tiedNoteRuns(track.notes, this.sequencer.steps, track.sustain);
    }

    clearBeatGrid() {
      SEQ_DRUM_IDS.forEach((row) => {
        this.sequencer.beat[row] = Array(32).fill(0);
      });
    }

    clearMelodyGrid() {
      this.instrumentTracks().forEach((track) => {
        track.notes = emptyPart();
      });
      this.sequencer.melody = this.instrumentTracks()[0].notes;
    }

    clearInstrument(id) {
      if (id === "drums") this.clearBeatGrid();
      else if (id === "melody") this.clearMelodyGrid();
      else if (this.findInstrumentTrack(id) && (id === "melody" || String(id).indexOf("inst") === 0)) this.clearInstrumentTrack(id);
      else if (this.sequencer.parts[id]) this.sequencer.parts[id] = Array(32).fill(null);
    }

    clearAllSequencer() {
      this.clearBeatGrid();
      this.sequencer.melodyTracks = defaultInstrumentTracks("rhodes", emptyPart());
      this.sequencer.melody = this.sequencer.melodyTracks[0].notes;
      this.sequencer.voice = "rhodes";
      this.sequencer.activeTrackId = "melody";
      this.syncInstrumentMixerTracks();
      ["bass", "keys", "horns", "pads", "perc"].forEach((id) => this.clearInstrument(id));
    }

    writeLiveDrum(kind, step) {
      const s = Math.max(0, Math.min(31, step));
      if (this.sequencer.beat[kind] != null) this.sequencer.beat[kind][s] = 0.95;
    }

    writeLiveNote(instrument, midi, step) {
      const s = Math.max(0, Math.min(31, step));
      const cell = { midi, vel: 0.86, dur: 1 };
      if (instrument === "melody" || instrument === "active") {
        const track = instrument === "active" ? this.activeInstrumentTrack() : this.findInstrumentTrack("melody");
        track.notes[s] = cell;
        if (track.id === "melody") this.sequencer.melody = track.notes;
        return;
      }
      const stacked = this.instrumentTracks().find((t) => t.id === instrument);
      if (stacked) {
        stacked.notes[s] = cell;
        if (stacked.id === "melody") this.sequencer.melody = stacked.notes;
        return;
      }
      if (this.sequencer.parts[instrument]) this.sequencer.parts[instrument][s] = cell;
    }

    toggleBeatCell(row, step) {
      if (!this.sequencer.beat[row]) return;
      const on = this.sequencer.beat[row][step] > 0;
      this.sequencer.beat[row][step] = on ? 0 : 0.92;
    }

    setMelodyCell(step, midi, trackId) {
      const track = this.findInstrumentTrack(trackId || "melody");
      const current = track.notes[step];
      if (current && current.midi === midi) track.notes[step] = null;
      else track.notes[step] = { midi, vel: 0.82, dur: 1 };
      if (track.id === "melody") this.sequencer.melody = track.notes;
    }

    applyQuickFill(kind) {
      const steps = this.sequencer.steps;
      this.clearBeatGrid();
      const groove = kind || "boom";
      for (let i = 0; i < steps; i++) {
        if (groove === "four") {
          if (i % 4 === 0) this.sequencer.beat.kick[i] = 1;
          if (i % 8 === 4) this.sequencer.beat.snare[i] = 0.95;
          if (i % 2 === 0) this.sequencer.beat.hat[i] = 0.45;
        } else if (groove === "funk") {
          if (i % 16 === 0 || i % 16 === 6 || i % 16 === 10) this.sequencer.beat.kick[i] = i % 16 === 0 ? 1 : 0.78;
          if (i % 8 === 4) this.sequencer.beat.snare[i] = 1;
          this.sequencer.beat.hat[i] = i % 2 === 0 ? 0.4 : 0.22;
          if (i % 16 === 14) this.sequencer.beat.tom[i] = 0.7;
        } else {
          if (i % 16 === 0 || i % 16 === 10) this.sequencer.beat.kick[i] = i % 16 === 0 ? 1 : 0.82;
          if (i % 8 === 4) this.sequencer.beat.snare[i] = 1;
          if (i % 2 === 0) this.sequencer.beat.hat[i] = 0.42;
          if (i % 16 === 12) this.sequencer.beat.tom[i] = 0.55;
        }
      }
      if (steps === 32) {
        this.sequencer.beat.tom[30] = 0.7;
        this.sequencer.beat.tom[31] = 0.85;
        this.sequencer.beat.snare[28] = 0.8;
      }
    }

    blankMix() {
      this.blankActive = true;
      this.tracks.forEach((track) => {
        if (TRACKS.some((meta) => meta.id === track.id)) {
          track.mute = true;
          track.solo = false;
        }
        if (track.sequencer) {
          track.mute = false;
          track.solo = false;
          track.volume = Math.max(track.volume, 0.82);
        }
      });
      this.clearAllSequencer();
      this.resetAmbientWave(true);
      this.clearMixdown();
      this.applyMix();
    }

    anySolo() {
      return this.tracks.some((t) => t.solo);
    }

    trackAudible(track) {
      if (track.mute) return false;
      if (this.anySolo() && !track.solo) return false;
      return true;
    }

    bindAudioUnlockListeners() {
      bindGlobalAudioUnlock(this);
    }

    playSilentUnlockPulse() {
      if (!this.ctx) return;
      try {
        const buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch (e) {}
    }

    unlockAudioSync() {
      setPlaybackAudioSession();
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx();
        this.noise = makeNoise(this.ctx);
        this.buildLiveGraph();
      }
      if (this.ctx.state !== "running") {
        try {
          this.ctx.resume();
        } catch (e) {}
      }
      this.playSilentUnlockPulse();
      this.meterLoop();
      return this.ctx;
    }

    async ensureContext() {
      this.unlockAudioSync();
      if (this.ctx && this.ctx.state !== "running") {
        try {
          await this.ctx.resume();
        } catch (e) {}
      }
      this.meterLoop();
    }

    buildLiveGraph() {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = this.masterVolume;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 14500;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 12;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const reverb = ctx.createConvolver();
      reverb.buffer = makeImpulse(ctx, 1.8, 2.4);
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.18;
      master.connect(filter);
      filter.connect(comp);
      reverb.connect(reverbGain);
      reverbGain.connect(comp);
      comp.connect(analyser);
      analyser.connect(ctx.destination);

      const tracks = {};
      this.tracks.forEach((track) => {
        tracks[track.id] = this.makeTrackNodes(ctx, track, master, reverb);
      });

      this.graph = { master, filter, comp, analyser, reverb, reverbGain, tracks, hall: null };
    }

    async ensureHallReverb() {
      if (!this.ctx || !this.graph || !global.StudioOrchestra) return;
      if (this.graph.hall) {
        this.graph.hall.wet.gain.value = global.StudioOrchestra.getReverbAmount();
        return;
      }
      try {
        const hall = await global.StudioOrchestra.attachHall(this.ctx, this.graph.master, this.graph.comp);
        this.graph.hall = hall;
      } catch (e) {}
    }

    setHallReverb(amount) {
      if (!global.StudioOrchestra) return 0;
      const value = global.StudioOrchestra.setReverbAmount(amount);
      if (this.graph && this.graph.hall) this.graph.hall.wet.gain.value = value;
      return value;
    }

    sendAmount(id) {
      if (id === "pads" || id === "horns" || id === "seqPads" || id === "seqHorns") return 0.55;
      if (Ambient.isAmbientWaveTrackId(id)) return 0.42;
      if (id === "keys" || id === "seqKeys" || id === "seqMelody" || String(id).indexOf("seqInst") === 0) return 0.28;
      return 0.12;
    }

    makeTrackNodes(ctx, track, master, reverb) {
      const input = ctx.createGain();
      input.gain.value = 1;
      const gain = ctx.createGain();
      gain.gain.value = this.trackAudible(track) ? track.volume : 0;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const send = ctx.createGain();
      send.gain.value = this.sendAmount(track.id);
      let shaper = null;
      let makeup = null;
      let wobble = null;
      if (track.instrumentTrack || track.id === "seqMelody" || String(track.id).indexOf("seqInst") === 0) {
        const inst = this.instrumentTracks().find((t) => mixerIdForInstrument(t) === track.id);
        const amount = inst ? inst.drive / 100 : 0;
        shaper = ctx.createWaveShaper();
        shaper.curve = makeDistortionCurve(amount);
        shaper.oversample = "2x";
        makeup = ctx.createGain();
        makeup.gain.value = distortionMakeup(amount);
        wobble = ctx.createBiquadFilter();
        wobble.type = "lowpass";
        wobble.frequency.value = 14000;
        wobble.Q.value = 0.7;
        input.connect(shaper);
        shaper.connect(makeup);
        makeup.connect(wobble);
        wobble.connect(gain);
      } else {
        input.connect(gain);
      }
      gain.connect(analyser);
      analyser.connect(master);
      gain.connect(send);
      send.connect(reverb);
      return { input, gain, analyser, send, fileSource: null, shaper, makeup, wobble };
    }

    rebuildTrackNodes() {
      if (!this.graph) return;
      this.tracks.forEach((track) => {
        if (!this.graph.tracks[track.id]) {
          this.graph.tracks[track.id] = this.makeTrackNodes(this.ctx, track, this.graph.master, this.graph.reverb);
        }
      });
    }

    applyMix() {
      if (!this.graph) return;
      this.graph.master.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
      this.tracks.forEach((track) => {
        const nodes = this.graph.tracks[track.id];
        if (!nodes) return;
        const g = this.trackAudible(track) ? track.volume : 0;
        nodes.gain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
        if (nodes.fileSource) {
          nodes.fileSource.playbackRate.setTargetAtTime(this.effectiveBpm(track) / 120, this.ctx.currentTime, 0.03);
        }
        if (nodes.shaper) this.applyDrive(track.id);
      });
      this.applyWheelFx();
      if (this.mixdownRecording) this.captureMixdownSample(false);
    }

    setPreset(id) {
      if (!PRESETS[id]) return;
      this.presetId = id;
      this.blankActive = false;
      const preset = PRESETS[id];
      this.masterBpm = preset.bpm;
      this.tracks.forEach((track) => {
        if (preset.volumes[track.id] != null) track.volume = preset.volumes[track.id];
        track.bpm = preset.bpm;
        track.locked = true;
        if (!track.sequencer) {
          track.mute = false;
          track.solo = false;
        }
      });
      this.masterSync = true;
      this.applyMix();
    }

    addCustomTrack() {
      this.customCount += 1;
      const meta = {
        id: "custom" + this.customCount,
        name: "Custom " + this.customCount,
        role: "Imported stem",
        color: "#6aa7e0",
        custom: true,
      };
      const track = defaultTrackState(meta);
      this.tracks.push(track);
      if (this.graph) this.rebuildTrackNodes();
      return track;
    }

    async loadFileOnTrack(trackId, file) {
      await this.ensureContext();
      const track = this.tracks.find((t) => t.id === trackId);
      if (!track) throw new Error("Unknown track");
      const data = await file.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(data.slice(0));
      track.buffer = buffer;
      track.fileName = file.name;
      track.source = "file";
      if (this.playing) this.restartFileSource(track);
      return track;
    }

    async loadBlobOnTrack(trackId, blob, fileName) {
      const name = fileName || "imported-audio.wav";
      let file = blob;
      try {
        file = new File([blob], name, { type: blob.type || "audio/wav" });
      } catch (e) {
        blob.name = name;
        file = blob;
      }
      return this.loadFileOnTrack(trackId, file);
    }

    clearImportedTrack(trackId) {
      const track = this.tracks.find((t) => t.id === trackId);
      if (!track) return;
      this.stopFileSource(track);
      track.buffer = null;
      track.fileName = "";
      track.source = "file";
    }

    useSynth(trackId) {
      const track = this.tracks.find((t) => t.id === trackId);
      if (!track || track.custom || track.sequencer) return;
      track.source = "synth";
      this.stopFileSource(track);
    }

    async playDrumNow(kind, vel) {
      await this.ensureContext();
      const nodes = this.graph && this.graph.tracks.seqBeat;
      if (!nodes) return;
      const time = this.ctx.currentTime + 0.01;
      const v = vel || 0.95;
      playSeqDrum(this.ctx, nodes.input, this.noise, kind, time, v);
    }

    playClick(time, accent) {
      if (!this.ctx || !this.graph) return;
      const osc = makeOsc(this.ctx);
      osc.type = "square";
      osc.frequency.value = accent ? 1480 : 980;
      const g = envGain(this.ctx, this.graph.master, time, accent ? 0.22 : 0.14, 0.002, 0, 0.05);
      osc.connect(g);
      osc.start(time);
      osc.stop(time + 0.07);
    }

    playMelodyNote(ctx, dest, time, cell, stepDur, voice, spanSteps) {
      if (!cell) return;
      const steps = Math.max(1, spanSteps || cell.dur || 1);
      const tied = steps > 1;
      const dur = steps * stepDur * (tied ? 1.02 : 0.95);
      const vel = cell.vel || 0.8;
      const playOne = (midi, amount) => {
        playKeyedVoice(ctx, dest, time, midi, dur, amount, voice);
      };
      playOne(cell.midi, vel);
      if (cell.fifth) playOne(cell.fifth, vel * 0.72);
      if (cell.third) playOne(cell.third, vel * 0.62);
    }

    playInstrumentTrackStep(ctx, dest, track, step, time, stepDur) {
      const inst = this.instrumentTracks().find((t) => mixerIdForInstrument(t) === track.id);
      if (!inst) return;
      const s = step % this.sequencer.steps;
      const cell = inst.notes[s];
      if (!cell) return;
      const prevCapture = captureTrackId;
      captureTrackId = ctx === this.ctx ? track.id : null;
      if (inst.sustain) {
        const runs = tiedNoteRuns(inst.notes, this.sequencer.steps, true);
        const run = runs.find((r) => r.start === s);
        if (!run) {
          captureTrackId = prevCapture;
          return;
        }
        this.playMelodyNote(ctx, dest, time, run.cell, stepDur, inst.voice, run.length);
        capturedOscs.forEach((item) => {
          if (item.trackId === track.id) item.baseDetune = item.osc.detune.value;
        });
        captureTrackId = prevCapture;
        return;
      }
      this.playMelodyNote(ctx, dest, time, cell, stepDur, inst.voice, cell.dur || 1);
      capturedOscs.forEach((item) => {
        if (item.trackId === track.id) item.baseDetune = item.osc.detune.value;
      });
      captureTrackId = prevCapture;
    }

    playPartCell(ctx, dest, time, cell, stepDur, instrument) {
      if (!cell) return;
      const dur = Math.max(1, cell.dur || 1) * stepDur * 0.95;
      const vel = cell.vel || 0.8;
      if (instrument === "bass") {
        playBass(ctx, dest, time, cell.midi, dur, vel);
        if (cell.fifth) playBass(ctx, dest, time, cell.fifth, dur, vel * 0.7);
        return;
      }
      if (instrument === "keys") {
        const voice = this.sequencer.keysVoice || "rhodes";
        playKeyedVoice(ctx, dest, time, cell.midi, dur, vel, voice);
        if (cell.fifth) playKeyedVoice(ctx, dest, time, cell.fifth, dur, vel * 0.7, voice);
        if (cell.third) playKeyedVoice(ctx, dest, time, cell.third, dur, vel * 0.62, voice);
        return;
      }
      if (instrument === "horns") {
        playHorn(ctx, dest, time, cell.midi, dur, vel, true);
        if (cell.fifth) playHorn(ctx, dest, time, cell.fifth, dur, vel * 0.75, true);
        return;
      }
      if (instrument === "pads") {
        const notes = [cell.midi];
        if (cell.third) notes.push(cell.third);
        if (cell.fifth) notes.push(cell.fifth);
        playPadChord(ctx, dest, time, notes, cell.swell ? Math.max(dur, stepDur * 5.5) : dur, vel, !cell.swell);
        return;
      }
      if (instrument === "perc") {
        if (cell.kind === "conga") playConga(ctx, dest, time, vel, false);
        else if (cell.kind === "rim") playNoiseHit(ctx, dest, this.noise, time, vel, { type: "bandpass", freq: 1800, q: 1.1, peak: 0.28, decay: 0.06 });
        else if (cell.kind === "clave") playNoiseHit(ctx, dest, this.noise, time, vel, { type: "bandpass", freq: 2400, q: 1.4, peak: 0.24, decay: 0.05 });
        else playNoiseHit(ctx, dest, this.noise, time, vel, { type: "highpass", freq: 5600, q: 0.6, peak: 0.16, decay: 0.055 });
      }
    }

    liveTrackFor(instrument) {
      if (instrument === "melody" || instrument === "active" || SEQ_VOICE_IDS.indexOf(instrument) >= 0) {
        const active = this.activeInstrumentTrack();
        const voice = SEQ_VOICE_IDS.indexOf(instrument) >= 0 ? instrument : (this.sequencer.liveVoice || active.voice);
        return { trackId: mixerIdForInstrument(active), part: "melody", voice };
      }
      const stacked = this.instrumentTracks().find((t) => t.id === instrument);
      if (stacked) return { trackId: mixerIdForInstrument(stacked), part: "melody", voice: stacked.voice };
      if (instrument === "bass") return { trackId: "seqBass", part: "bass" };
      if (instrument === "brass" || instrument === "horns") return { trackId: "seqHorns", part: "horns" };
      if (instrument === "pads") return { trackId: "seqPads", part: "pads" };
      return { trackId: "seqKeys", part: "keys" };
    }

    async playLiveNote(instrument, midi, vel) {
      await this.startLiveNote(instrument, midi, vel);
      const hold = instrument === "organ" || this.sequencer.liveVoice === "organ" ? 0.9 : 0.28;
      setTimeout(() => this.stopLiveNote(instrument, midi), hold * 1000);
    }

    async startLiveNote(instrument, midi, vel) {
      await this.ensureContext();
      const routePreview = this.liveTrackFor(instrument);
      const voicePreview = routePreview.voice || this.sequencer.liveVoice;
      if (global.StudioOrchestra && global.StudioOrchestra.isRecordedVoice(voicePreview)) {
        await global.StudioOrchestra.ensureInstrument(voicePreview, this.ctx);
      }
      this.stopLiveNote(instrument, midi);
      const route = this.liveTrackFor(instrument);
      const nodes = this.graph && this.graph.tracks[route.trackId];
      if (!nodes) return;
      const time = this.ctx.currentTime + 0.006;
      const amount = vel || 0.86;
      const voice = route.voice || (SEQ_VOICE_IDS.indexOf(instrument) >= 0 ? instrument : this.sequencer.liveVoice);
      const prevCapture = captureTrackId;
      captureTrackId = route.trackId;
      if (global.StudioOrchestra && global.StudioOrchestra.isRecordedVoice(voice)) {
        const held = global.StudioOrchestra.startHeld(this.ctx, nodes.input, time, midi, amount, voice);
        if (held) {
          this.heldVoices[route.trackId + ":" + midi] = [held];
          captureTrackId = prevCapture;
          return;
        }
      }
      if (voice === "organ" || instrument === "organ" || SUSTAIN_VOICES.indexOf(voice) >= 0) {
        this.heldVoices[route.trackId + ":" + midi] = voice === "organ"
          ? this.startHeldOrgan(nodes.input, midi, amount, time)
          : this.startHeldVoice(nodes.input, midi, amount, time, voice);
        capturedOscs.forEach((item) => {
          if (item.trackId === route.trackId) item.baseDetune = item.osc.detune.value;
        });
        captureTrackId = prevCapture;
        return;
      }
      const stepDur = 60 / this.masterBpm / 4;
      if (route.part === "melody") this.playMelodyNote(this.ctx, nodes.input, time, { midi, vel: amount, dur: 2 }, stepDur, voice);
      else if (route.part === "keys") {
        const keysVoice = SEQ_VOICE_IDS.indexOf(instrument) >= 0 ? instrument : this.sequencer.keysVoice;
        playKeyedVoice(this.ctx, nodes.input, time, midi, 0.55, amount, keysVoice);
      } else {
        this.playPartCell(this.ctx, nodes.input, time, { midi, vel: amount, dur: route.part === "pads" ? 4 : 2 }, stepDur, route.part);
      }
      capturedOscs.forEach((item) => {
        if (item.trackId === route.trackId) item.baseDetune = item.osc.detune.value;
      });
      captureTrackId = prevCapture;
    }

    startHeldVoice(dest, midi, vel, time, voice) {
      const gate = this.ctx.createGain();
      gate.gain.setValueAtTime(0.0001, time);
      gate.gain.exponentialRampToValueAtTime(1, time + 0.03);
      gate.connect(dest);
      playKeyedVoice(this.ctx, gate, time, midi, 12, vel, voice);
      return [{ gate, held: true }];
    }

    startHeldOrgan(dest, midi, vel, time) {
      const freq = midiToFreq(midi);
      const nodes = [];
      [[0.5, 0.16], [1, 0.32], [2, 0.2], [3, 0.11], [4, 0.08], [8, 0.04]].forEach(([harm, amp]) => {
        const osc = makeOsc(this.ctx);
        osc.type = "sine";
        osc.frequency.value = freq * harm;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * vel), time + 0.025);
        osc.connect(g);
        g.connect(dest);
        osc.start(time);
        nodes.push({ osc, g });
      });
      return nodes;
    }

    stopLiveNote(instrument, midi) {
      const route = this.liveTrackFor(instrument);
      const key = route.trackId + ":" + midi;
      const held = this.heldVoices[key];
      if (!held || !this.ctx) return;
      const now = this.ctx.currentTime;
      held.forEach((node) => {
        try {
          if (node.held && node.release) {
            node.release(now);
            return;
          }
          if (node.held && node.gate) {
            node.gate.gain.cancelScheduledValues(now);
            node.gate.gain.setTargetAtTime(0.0001, now, 0.05);
            return;
          }
          node.g.gain.cancelScheduledValues(now);
          node.g.gain.setTargetAtTime(0.0001, now, 0.04);
          node.osc.stop(now + 0.18);
        } catch (e) {}
      });
      delete this.heldVoices[key];
    }

    stopFileSource(track) {
      const nodes = this.graph && this.graph.tracks[track.id];
      if (nodes && nodes.fileSource) {
        try { nodes.fileSource.stop(); } catch (e) {}
        nodes.fileSource.disconnect();
        nodes.fileSource = null;
      }
    }

    restartFileSource(track) {
      this.stopFileSource(track);
      if (!this.playing || track.source !== "file" || !track.buffer) return;
      const nodes = this.graph.tracks[track.id];
      const src = this.ctx.createBufferSource();
      src.buffer = track.buffer;
      src.loop = true;
      src.playbackRate.value = this.effectiveBpm(track) / 120;
      src.connect(nodes.input);
      const offset = this.loop ? (this.elapsed() * (this.effectiveBpm(track) / 120)) % track.buffer.duration : 0;
      src.start(0, Math.max(0, offset % track.buffer.duration));
      nodes.fileSource = src;
    }

    elapsed() {
      if (!this.playing) return this.pauseOffset;
      return this.pauseOffset + (this.ctx.currentTime - this.startedAt);
    }

    async play() {
      await this.ensureContext();
      await this.prepareRecordedVoices(this.ctx);
      await this.ensureHallReverb();
      if (this.playing) return;
      this.playing = true;
      this.paused = false;
      this.startedAt = this.ctx.currentTime;
      this.rebuildTrackNodes();
      this.applyMix();
      this.tracks.forEach((track) => {
        track._step = 0;
        track._next = this.ctx.currentTime + 0.04;
        if (this.pauseOffset > 0) {
          const stepDur = 60 / this.effectiveBpm(track) / 4;
          const steps = Math.floor(this.pauseOffset / stepDur);
          track._step = steps % STEPS;
          track._next = this.ctx.currentTime + 0.04;
        }
        if (track.source === "file") this.restartFileSource(track);
      });
      this.scheduler();
      this.meterLoop();
      this.syncAmbientTransport(true);
      if (this.mixdown.playAutomated && this.mixdown.recorded && !this.mixdownRecording) {
        this.applyMixdownAt(this.elapsed());
      }
    }

    pause() {
      if (!this.playing) return;
      this.pauseOffset = this.elapsed();
      this.playing = false;
      this.paused = true;
      this.stopScheduler();
      this.tracks.forEach((t) => this.stopFileSource(t));
      this.syncAmbientTransport(false);
    }

    stop() {
      this.playing = false;
      this.paused = false;
      this.pauseOffset = 0;
      this.stopScheduler();
      this.tracks.forEach((t) => this.stopFileSource(t));
      this.masterLevel = 0;
      this.tracks.forEach((t) => { this.levels[t.id] = 0; });
      if (this.ambientRecording) this.finishAmbientRecord(true);
      if (this.mixdownRecording) this.stopMixdownRecord(true);
      this.syncAmbientTransport(false);
    }

    stopScheduler() {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    }

    scheduler() {
      if (!this.playing) return;
      const ctx = this.ctx;
      const horizon = ctx.currentTime + 0.12;
      const preset = this.preset();
      this.tracks.forEach((track) => {
        if (track.source === "file") return;
        const bpm = this.effectiveBpm(track);
        const stepDur = 60 / bpm / 4;
        while (track._next < horizon) {
          this.scheduleTrackStep(ctx, this.graph.tracks[track.id].input, track, preset, track._step, track._next, stepDur);
          track._next += stepDur;
          track._step = (track._step + 1) % STEPS;
          if (!this.loop && track._step === 0 && this.elapsed() > 0.2) {
            // keep going until stop; loop flag only affects file wrap and visual restart
          }
        }
      });
      if (!this.loop && this.elapsed() >= 32 * (60 / this.masterBpm) * 4) {
        this.stop();
        if (this.onTick) this.onTick();
        return;
      }
      this.timer = setTimeout(() => this.scheduler(), 25);
    }

    scheduleTrackStep(ctx, dest, track, preset, step, time, stepDur) {
      const barStep = step % 16;
      const chordIndex = preset ? Math.floor(step / 16) % preset.chords.length : 0;
      const chord = preset ? preset.chords[chordIndex] : [60, 64, 67];

      if (track.id === "drums") {
        const d = preset.drums;
        if (d.kick[step]) playKick(ctx, dest, time, d.kick[step]);
        if (d.snare[step]) playSnare(ctx, dest, this.noise, time, d.snare[step]);
        if (d.hat[step]) playHat(ctx, dest, this.noise, time, d.hat[step], false);
        if (d.openHat[step]) playHat(ctx, dest, this.noise, time, d.openHat[step], true);
        if (d.clap[step]) playClap(ctx, dest, this.noise, time, d.clap[step]);
        if (d.ghost[step]) playSnare(ctx, dest, this.noise, time, d.ghost[step] * 0.55);
      }

      if (track.id === "pads" && barStep === 0) {
        playPadChord(ctx, dest, time, chord, stepDur * preset.padHold * 0.98, 0.55, false);
        playPadChord(ctx, dest, time, chord.map((n) => n + 12), stepDur * preset.padHold * 0.98, 0.22, true);
      }

      if (track.id === "horns") {
        preset.horns.low.forEach((n) => {
          if (n.step === step) playHorn(ctx, dest, time, n.midi, n.dur * stepDur, n.vel, false);
        });
        preset.horns.stabs.forEach((n) => {
          if (n.step === step) n.notes.forEach((midi) => playHorn(ctx, dest, time, midi, n.dur * stepDur, 0.85, true));
        });
        preset.horns.swells.forEach((n) => {
          if (n.step === step) n.notes.forEach((midi) => playHorn(ctx, dest, time, midi, n.dur * stepDur, 0.55, false));
        });
      }

      if (track.id === "keys") {
        if (preset.keys.chords && barStep === 0) {
          chord.forEach((midi) => playRhodes(ctx, dest, time, midi + 12, stepDur * 14, 0.55));
        }
        if (step % preset.keys.arpEvery === 0) {
          const note = preset.keys.arp[Math.floor(step / preset.keys.arpEvery) % preset.keys.arp.length];
          playRhodes(ctx, dest, time, note, stepDur * 3.2, 0.7);
        }
      }

      if (track.id === "bass") {
        preset.bass.forEach((n) => {
          if (n.step === step) playBass(ctx, dest, time, n.midi, n.dur * stepDur, 0.9);
        });
      }

      if (track.id === "perc") {
        const p = preset.perc;
        if (p.shaker[step]) playNoiseHit(ctx, dest, this.noise, time, p.shaker[step], { type: "highpass", freq: 5600, q: 0.6, peak: 0.16, decay: 0.055 });
        if (p.conga[step]) playConga(ctx, dest, time, p.conga[step], step % 2 === 0);
        if (p.tamb[step]) playNoiseHit(ctx, dest, this.noise, time, p.tamb[step], { type: "bandpass", freq: 4800, q: 1.0, peak: 0.18, decay: 0.09 });
        p.toms.forEach((n) => {
          if (n.step === step) playTom(ctx, dest, time, n.midi, n.vel);
        });
        p.riser.forEach((n) => {
          if (n.step === step) playRiser(ctx, dest, this.noise, time, n.dur * stepDur, 0.8);
        });
      }

      if (track.id === "seqBeat") {
        const s = step % this.sequencer.steps;
        const d = this.sequencer.beat;
        SEQ_DRUM_IDS.forEach((kind) => {
          if (d[kind] && d[kind][s]) playSeqDrum(ctx, dest, this.noise, kind, time, d[kind][s], 0.65);
        });
      }

      if (track.id === "seqMelody" || String(track.id).indexOf("seqInst") === 0) {
        this.playInstrumentTrackStep(ctx, dest, track, step, time, stepDur);
      }

      const partMap = { seqBass: "bass", seqKeys: "keys", seqHorns: "horns", seqPads: "pads", seqPerc: "perc" };
      if (partMap[track.id]) {
        const s = step % this.sequencer.steps;
        const part = this.sequencer.parts[partMap[track.id]];
        this.playPartCell(ctx, dest, time, part[s], stepDur, partMap[track.id]);
      }
    }

    meterLoop() {
      const read = (analyser) => {
        const data = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        return Math.min(1, Math.sqrt(sum / data.length) * 2.2);
      };
      const tick = () => {
        if (this.graph) {
          const ambientLive = this.ambientSounding();
          const masterNow = this.playing || ambientLive ? read(this.graph.analyser) : 0;
          this.masterLevel = Math.max(masterNow, (this.masterLevel || 0) * 0.82);
          this.tracks.forEach((track) => {
            const nodes = this.graph.tracks[track.id];
            const slot = Ambient.waveSlotIndexFromTrackId(track.id);
            const live = this.playing || (slot >= 0 && this.slotSounding(slot));
            const now = live && nodes ? read(nodes.analyser) : 0;
            this.levels[track.id] = Math.max(now, (this.levels[track.id] || 0) * 0.82);
          });
        }
        this.tickAmbientWave();
        this.tickMixdown();
        this.applyWheelFx();
        if (this.onTick) this.onTick();
        this.raf = requestAnimationFrame(tick);
      };
      if (!this.raf) tick();
    }

    ambientTrack() {
      return this.tracks.find((t) => t.id === "ambientWave");
    }

    ambientSlotTrack(slotIndex) {
      return this.tracks.find((t) => t.id === Ambient.waveTrackId(slotIndex));
    }

    syncAmbientTrackLabels() {
      for (let i = 0; i < Ambient.WAVE_SLOT_COUNT; i++) {
        const track = this.ambientSlotTrack(i);
        if (!track) continue;
        const state = this.ambientSlots[i];
        track.name = Ambient.waveSlotLabel(i, state);
        track.role = Ambient.slotHasRecording(state)
          ? "Recorded " + Ambient.voiceDisplayName(state.voice) + " loop on Wave " + (i + 1)
          : "Ambient Wave slot " + (i + 1) + " · XY pad, recorded loop, and trance pulse";
        track.color = Ambient.WAVE_SLOT_COLORS[i];
      }
    }

    ambientLoopDuration(slotIndex) {
      const state = this.ambientSlots[slotIndex == null ? this.activeAmbientSlot : slotIndex] || this.ambient;
      return Ambient.loopDurationSec(state.loopBars, this.masterBpm);
    }

    slotSounding(slotIndex) {
      const nodes = this.slotRuntime(slotIndex).nodes;
      return !!(nodes && nodes.env && nodes.env.gain.value > 0.001);
    }

    ambientSounding() {
      for (let i = 0; i < Ambient.WAVE_SLOT_COUNT; i++) {
        if (this.slotSounding(i)) return true;
      }
      return false;
    }

    currentAmbientScale() {
      return SEQ_SCALES[this.sequencer.scale] || SEQ_SCALES.cMinor;
    }

    ambientToneFromState(state, x, y) {
      const midi = Ambient.soundingMidi(y, state, this.currentAmbientScale());
      const freq = Ambient.midiToFreq(midi);
      const filter = Ambient.xToFilter(x, y, state.voice);
      const nature = Ambient.isNatureVoice(state.voice) ? Ambient.natureTone(x, y, state.voice) : null;
      const vowel = Ambient.isVocalChoirVoice(state.voice) ? Ambient.vowelFormants(x) : null;
      const historic = Ambient.isHistoricVoice(state.voice) ? Ambient.historicTone(x, y, state.voice) : null;
      return {
        midi,
        freq,
        filter,
        note: Ambient.noteName(midi),
        nature,
        vowel,
        historic,
        readout: nature
          ? nature.label
          : vowel
            ? Ambient.noteName(midi) + " · " + vowel.vowel + " · Morph " + vowel.morph + "%"
            : historic
              ? Ambient.noteName(midi) + " · " + freq.toFixed(1) + " Hz · " + historic.label
              : Ambient.noteName(midi) + " · " + freq.toFixed(1) + " Hz · Shimmer " + filter.shimmer + "%",
      };
    }

    ambientToneFromXY(x, y) {
      return this.ambientToneFromState(this.ambient, x, y);
    }

    stopAllAmbientVoices(immediate) {
      for (let i = 0; i < Ambient.WAVE_SLOT_COUNT; i++) {
        this.stopAmbientVoice(immediate, i);
      }
    }

    resetAmbientWave(clearCurve) {
      this.stopAllAmbientVoices(true);
      const keep = this.ambientSlots.map((slot) => ({ voice: slot.voice, rootMidi: slot.rootMidi }));
      this.ambientSlots = Ambient.defaultAmbientSlots();
      this.ambientRuntime = Ambient.emptyAmbientRuntime();
      this.activeAmbientSlot = 0;
      if (!clearCurve) {
        this.ambientSlots.forEach((slot, i) => {
          slot.voice = keep[i].voice;
          slot.rootMidi = keep[i].rootMidi;
        });
      }
      this.syncAmbientTrackLabels();
    }

    restoreAmbientWave(saved) {
      this.restoreAmbientSlots(null, saved, 0);
    }

    restoreAmbientSlots(savedSlots, legacyAmbientWave, activeSlot) {
      this.stopAllAmbientVoices(true);
      this.ambientRuntime = Ambient.emptyAmbientRuntime();
      this.ambientSlots = Ambient.restoreAmbientSlots(savedSlots, legacyAmbientWave);
      const slot = Number(activeSlot);
      this.activeAmbientSlot = slot >= 0 && slot < Ambient.WAVE_SLOT_COUNT ? slot : 0;
      this.ambientSlots.forEach((state, i) => {
        this.ambientRuntime[i].looping = !!(state.curve && state.curve.length);
      });
      this.syncAmbientTrackLabels();
    }

    selectAmbientSlot(slotIndex) {
      const next = Math.max(0, Math.min(Ambient.WAVE_SLOT_COUNT - 1, Number(slotIndex) || 0));
      if (next === this.activeAmbientSlot) return this.activeAmbientSlot;
      if (this.ambientRecording) this.finishAmbientRecord(true);
      if (this.ambientDragging) this.endAmbientDrag();
      const prev = this.activeAmbientSlot;
      const prevRuntime = this.slotRuntime(prev);
      const prevState = this.ambientSlots[prev];
      if (!prevRuntime.recording && !prevState.holdTone && !(this.playing && prevState.curve && prevState.curve.length)) {
        this.stopAmbientVoice(false, prev);
      }
      this.activeAmbientSlot = next;
      const state = this.ambient;
      const runtime = this.slotRuntime(next);
      runtime.looping = !!(state.curve && state.curve.length);
      if (state.holdTone || (this.playing && runtime.looping)) this.startAmbientVoice(next);
      this.syncAmbientTrackLabels();
      return this.activeAmbientSlot;
    }

    setAmbientVoice(voice) {
      if (Ambient.AMBIENT_VOICE_IDS.indexOf(voice) < 0) return;
      const wasSounding = this.slotSounding(this.activeAmbientSlot) || this.ambient.holdTone || this.ambientLooping;
      this.ambient.voice = voice;
      if (this.ambientNodes) {
        this.stopAmbientVoice(true);
        if (wasSounding) this.startAmbientVoice();
      }
      this.syncAmbientTrackLabels();
    }

    setAmbientRoot(midi) {
      this.ambient.rootMidi = Math.max(Ambient.ROOT_MIN, Math.min(Ambient.ROOT_MAX, Math.round(Number(midi) || Ambient.DEFAULT_ROOT)));
      this.applyAmbientXY(this.ambient.x, this.ambient.y, false);
    }

    setAmbientRange(range) {
      if (Ambient.AMBIENT_RANGE_IDS.indexOf(range) < 0) return;
      this.ambient.range = range;
      this.applyAmbientXY(this.ambient.x, this.ambient.y, false);
    }

    setAmbientGlide(mode) {
      this.ambient.glide = mode === "scale" ? "scale" : "smooth";
      this.applyAmbientXY(this.ambient.x, this.ambient.y, false);
    }

    setAmbientHold(on) {
      this.ambient.holdTone = !!on;
      if (this.ambient.holdTone) this.startAmbientVoice();
      else if (!this.ambientDragging && !this.ambientRecording && !(this.playing && this.ambientLooping)) {
        this.stopAmbientVoice(false);
      }
    }

    setAmbientPulse(on) {
      this.ambient.trancePulse = !!on;
      if (this.ambientNodes && this.ctx) {
        const now = this.ctx.currentTime;
        this.ambientNodes.pulse.gain.cancelScheduledValues(now);
        if (!this.ambient.trancePulse) this.ambientNodes.pulse.gain.setTargetAtTime(1, now, 0.03);
        this.ambientPulseNext = now;
      }
    }

    setAmbientLoopBars(bars) {
      const n = Number(bars);
      this.ambient.loopBars = Ambient.AMBIENT_LOOP_BARS.indexOf(n) >= 0 ? n : 4;
    }

    applySlotTone(slotIndex, x, y) {
      const state = this.ambientSlots[slotIndex];
      const runtime = this.slotRuntime(slotIndex);
      if (!state) return;
      state.x = Math.max(0, Math.min(1, x));
      state.y = Math.max(0, Math.min(1, y));
      if (runtime.nodes && this.ctx) {
        const tone = this.ambientToneFromState(state, state.x, state.y);
        applyAmbientTone(runtime.nodes, tone.freq, tone.filter, this.ctx.currentTime, true, {
          scale: this.currentAmbientScale(),
          x: state.x,
          y: state.y,
        });
      }
    }

    slotWantsVoice(slotIndex) {
      const i = slotIndex == null ? this.activeAmbientSlot : slotIndex;
      const state = this.ambientSlots[i];
      const runtime = this.slotRuntime(i);
      if (!state || !runtime) return false;
      return !!(runtime.dragging || runtime.recording || state.holdTone || runtime.looping || (this.playing && state.curve && state.curve.length));
    }

    async startAmbientVoice(slotIndex) {
      const i = slotIndex == null ? this.activeAmbientSlot : slotIndex;
      const runtime = this.slotRuntime(i);
      const token = this.ambientDragTokens[i] || 0;
      this.unlockAudioSync();
      if (!this.ctx) await this.ensureContext();
      else if (this.ctx.state !== "running") {
        try {
          this.ctx.resume();
        } catch (e) {}
      }
      const pendingVoice = this.ambientSlots[i] && this.ambientSlots[i].voice;
      if (global.StudioOrchestra && global.StudioOrchestra.isRecordedVoice(pendingVoice)) {
        await global.StudioOrchestra.ensureInstrument(pendingVoice, this.ctx);
      }
      if ((this.ambientDragTokens[i] || 0) !== token) return;
      const trackId = Ambient.waveTrackId(i);
      const nodes = this.graph && this.graph.tracks[trackId];
      if (!nodes) return;
      const state = this.ambientSlots[i];
      if (runtime.nodes && runtime.nodes.voiceId !== state.voice) {
        this.stopAmbientVoice(true, i);
      }
      if (!runtime.nodes) {
        runtime.nodes = createAmbientVoice(this.ctx, nodes.input, state.voice, this.currentAmbientScale(), this.masterBpm);
        const now = this.ctx.currentTime;
        runtime.nodes.env.gain.cancelScheduledValues(now);
        runtime.nodes.env.gain.setValueAtTime(0.0001, now);
        runtime.nodes.env.gain.setTargetAtTime(0.9, now, Math.max(0.03, runtime.nodes.spec.attack * 0.45));
        runtime.pulseNext = now;
        runtime.sidechainNext = now;
        if (runtime.nodes.sidechain && runtime.nodes.spec && runtime.nodes.spec.sidechain) {
          scheduleHouseSidechain(runtime.nodes.sidechain.gain, this.masterBpm, 0.6, now);
        }
      } else {
        const now = this.ctx.currentTime;
        runtime.nodes.env.gain.cancelScheduledValues(now);
        runtime.nodes.env.gain.setTargetAtTime(0.9, now, 0.04);
      }
      this.applySlotTone(i, state.x, state.y);
    }

    stopAmbientVoice(immediate, slotIndex) {
      const i = slotIndex == null ? this.activeAmbientSlot : slotIndex;
      const runtime = this.slotRuntime(i);
      if (!runtime.nodes || !this.ctx) {
        runtime.nodes = null;
        return;
      }
      const now = this.ctx.currentTime;
      const nodes = runtime.nodes;
      try {
        nodes.env.gain.cancelScheduledValues(now);
        if (immediate) {
          nodes.env.gain.setValueAtTime(0.0001, now);
          stopAmbientVoiceNodes(nodes, now);
          runtime.nodes = null;
        } else {
          nodes.env.gain.setTargetAtTime(0.0001, now, 0.08);
          stopAmbientVoiceNodes(nodes, now + 0.45);
          runtime.nodes = null;
        }
      } catch (e) {
        runtime.nodes = null;
      }
    }

    applyAmbientXY(x, y, record) {
      this.applySlotTone(this.activeAmbientSlot, x, y);
      if (record && this.ambientRecording) {
        const t = Math.max(0, this.elapsed() - this.ambientRecordStart);
        const buf = this.ambientRecordBuf;
        if (!buf.length || t - buf[buf.length - 1].t >= 0.012) {
          buf.push({ t, x: this.ambient.x, y: this.ambient.y });
        } else {
          buf[buf.length - 1] = { t, x: this.ambient.x, y: this.ambient.y };
        }
      }
    }

    async beginAmbientDrag(x, y) {
      const i = this.activeAmbientSlot;
      this.ambientDragging = true;
      const token = this.ambientDragTokens[i] || 0;
      this.unlockAudioSync();
      await this.startAmbientVoice();
      if ((this.ambientDragTokens[i] || 0) !== token || (!this.ambientDragging && !this.ambient.holdTone)) {
        if (!this.slotWantsVoice(i)) this.stopAmbientVoice(false, i);
        return;
      }
      this.applyAmbientXY(x, y, true);
    }

    moveAmbientDrag(x, y) {
      if (!this.ambientDragging && !this.ambient.holdTone) return;
      if (!this.ambientDragging && this.ambient.holdTone) this.ambientDragging = true;
      this.applyAmbientXY(x, y, true);
    }

    endAmbientDrag() {
      const i = this.activeAmbientSlot;
      this.ambientDragging = false;
      if (this.ambientRecording) return;
      if (this.ambient.holdTone) return;
      if (this.playing && this.ambientLooping && this.ambient.curve.length) return;
      this.ambientDragTokens[i] = (this.ambientDragTokens[i] || 0) + 1;
      this.stopAmbientVoice(false);
    }

    activeWavePadSilence() {
      const slot = this.activeAmbientSlot;
      const track = this.ambientSlotTrack(slot);
      const label = "Wave " + (slot + 1);
      if (!track) return null;
      const reasons = [];
      if (track.mute) {
        reasons.push({ kind: "mute", message: label + " is muted on the Mixing desk" });
      }
      if (this.anySolo() && !track.solo) {
        reasons.push({ kind: "solo", message: "Another track is Soloed — " + label + " can't be heard" });
      }
      if (track.volume <= 0.001) {
        reasons.push({ kind: "volume", message: label + " fader is at 0% on the Mixing desk" });
      }
      if (this.masterVolume <= 0.001) {
        reasons.push({ kind: "master", message: "Master Volume is at 0%" });
      }
      if (!reasons.length) return null;
      return {
        slot,
        trackId: track.id,
        reasons,
        message: reasons.map((reason) => reason.message).join(". "),
      };
    }

    fixActiveWavePadSound() {
      const info = this.activeWavePadSilence();
      if (!info) return false;
      const track = this.ambientSlotTrack(this.activeAmbientSlot);
      if (!track) return false;
      if (track.mute) track.mute = false;
      if (this.anySolo() && !track.solo) {
        this.tracks.forEach((item) => {
          item.solo = false;
        });
      }
      if (track.volume <= 0.001) track.volume = 0.78;
      if (this.masterVolume <= 0.001) this.masterVolume = 0.85;
      this.applyMix();
      if (this.slotWantsVoice(this.activeAmbientSlot) || this.ambientDragging || this.ambient.holdTone) {
        this.startAmbientVoice();
      }
      return true;
    }

    async startAmbientRecord() {
      await this.ensureContext();
      this.ambientRecording = true;
      this.ambientLooping = false;
      if (!this.playing) await this.play();
      this.ambientRecordStart = this.elapsed();
      this.ambientRecordBuf = [{ t: 0, x: this.ambient.x, y: this.ambient.y }];
      await this.startAmbientVoice();
    }

    finishAmbientRecord(fromStop) {
      if (!this.ambientRecording) return this.ambient.curve;
      const loopDur = this.ambientLoopDuration();
      this.ambient.curve = Ambient.closeCurveLoop(this.ambientRecordBuf, loopDur, this.ambient.x, this.ambient.y);
      this.ambientRecording = false;
      this.ambientRecordBuf = [];
      this.ambientLooping = this.ambient.curve.length > 0;
      this.syncAmbientTrackLabels();
      if (!fromStop && !this.playing) this.play();
      if (this.ambientLooping) this.startAmbientVoice();
      return this.ambient.curve;
    }

    clearAmbientWave() {
      this.ambient.curve = [];
      this.ambientLooping = false;
      this.ambientRecording = false;
      this.ambientRecordBuf = [];
      this.syncAmbientTrackLabels();
      if (!this.ambientDragging && !this.ambient.holdTone) this.stopAmbientVoice(false);
    }

    ambientRecordProgress() {
      if (!this.ambientRecording) return 0;
      return Math.max(0, Math.min(1, (this.elapsed() - this.ambientRecordStart) / this.ambientLoopDuration()));
    }

    syncAmbientTransport(playing) {
      for (let i = 0; i < Ambient.WAVE_SLOT_COUNT; i++) {
        const state = this.ambientSlots[i];
        const runtime = this.slotRuntime(i);
        if (playing && state.curve.length && !runtime.recording) {
          runtime.looping = true;
          this.startAmbientVoice(i);
        } else if (!playing && !runtime.dragging && !state.holdTone && !runtime.recording) {
          runtime.looping = !!(state.curve && state.curve.length);
          this.stopAmbientVoice(false, i);
        }
      }
    }

    tickAmbientWave() {
      if (this.ambientRecording && this.ambientRecordProgress() >= 1) {
        this.finishAmbientRecord(false);
      }
      for (let i = 0; i < Ambient.WAVE_SLOT_COUNT; i++) {
        const state = this.ambientSlots[i];
        const runtime = this.slotRuntime(i);
        if (this.playing && runtime.looping && state.curve.length && !runtime.dragging && !runtime.recording) {
          const loopDur = this.ambientLoopDuration(i);
          const pt = Ambient.sampleCurve(state.curve, this.elapsed() % loopDur, loopDur);
          this.applySlotTone(i, pt.x, pt.y);
          if (!runtime.nodes) this.startAmbientVoice(i);
        }
        if (runtime.nodes && state.trancePulse && this.ctx) {
          this.scheduleLiveTrancePulse(i);
        }
        if (runtime.nodes && runtime.nodes.spec && runtime.nodes.spec.sidechain && this.ctx) {
          this.scheduleLiveHouseSidechain(i);
        }
        if (runtime.nodes) refreshAmbientTempoNodes(runtime.nodes, this.masterBpm);
      }
    }

    scheduleLiveTrancePulse(slotIndex) {
      const i = slotIndex == null ? this.activeAmbientSlot : slotIndex;
      const runtime = this.slotRuntime(i);
      const nodes = runtime.nodes;
      if (!nodes || !this.ctx) return;
      const step = 60 / this.masterBpm / 4;
      const now = this.ctx.currentTime;
      if (!runtime.pulseNext || runtime.pulseNext < now - step) {
        const origin = this.playing ? this.startedAt - this.pauseOffset : now;
        const elapsed = Math.max(0, now - origin);
        runtime.pulseNext = origin + Math.ceil(elapsed / step) * step;
        if (runtime.pulseNext < now) runtime.pulseNext += step;
      }
      const horizon = now + 0.14;
      while (runtime.pulseNext < horizon) {
        const when = runtime.pulseNext;
        nodes.pulse.gain.setTargetAtTime(1, when, 0.008);
        nodes.pulse.gain.setTargetAtTime(0.18, when + step * 0.42, 0.035);
        runtime.pulseNext += step;
      }
    }

    scheduleLiveHouseSidechain(slotIndex) {
      const i = slotIndex == null ? this.activeAmbientSlot : slotIndex;
      const runtime = this.slotRuntime(i);
      const nodes = runtime.nodes;
      if (!nodes || !nodes.sidechain || !this.ctx) return;
      const beat = 60 / this.masterBpm;
      const now = this.ctx.currentTime;
      if (!runtime.sidechainNext || runtime.sidechainNext < now - beat) {
        const origin = this.playing ? this.startedAt - this.pauseOffset : now;
        const elapsed = Math.max(0, now - origin);
        runtime.sidechainNext = origin + Math.ceil(elapsed / beat) * beat;
        if (runtime.sidechainNext < now) runtime.sidechainNext += beat;
      }
      const horizon = now + 0.18;
      while (runtime.sidechainNext < horizon) {
        const when = runtime.sidechainNext;
        nodes.sidechain.gain.setTargetAtTime(0.56, when, 0.012);
        nodes.sidechain.gain.setTargetAtTime(1, when + beat * 0.16, 0.085);
        runtime.sidechainNext += beat;
      }
    }

    renderAmbientWaveOffline(ctx, dest, durationSec, slotIndex) {
      const state = this.ambientSlots[slotIndex == null ? 0 : slotIndex];
      if (!state || !state.curve || !state.curve.length) return;
      const scale = this.currentAmbientScale();
      const voice = createAmbientVoice(ctx, dest, state.voice, scale, this.masterBpm);
      const loopDur = Ambient.loopDurationSec(state.loopBars, this.masterBpm);
      voice.env.gain.setValueAtTime(0.0001, 0);
      voice.env.gain.linearRampToValueAtTime(0.9, 0.08);
      scheduleAmbientCurve(voice, state.curve, loopDur, durationSec, state, scale, 0.02);
      if (voice.sidechain && voice.spec && voice.spec.sidechain) {
        scheduleHouseSidechain(voice.sidechain.gain, this.masterBpm, durationSec, 0.02);
      }
      if (state.trancePulse) {
        scheduleTrancePulse(voice.pulse, voice.filter, this.masterBpm, durationSec, 0.02, state.voice === "goa");
      }
      const end = Math.max(0.1, durationSec - 0.04);
      voice.env.gain.setTargetAtTime(0.0001, end, 0.03);
      stopAmbientVoiceNodes(voice, durationSec);
    }

    setMixdownDurationMode(mode) {
      const n = Number(mode);
      this.mixdownDurationMode = Mixdown.MIXDOWN_DURATION_MODES.indexOf(n) >= 0 ? n : 41;
      this.mixdown.durationMode = this.mixdownDurationMode;
    }

    mixdownRecordElapsed() {
      if (!this.mixdownRecording) return this.mixdown.durationSec || 0;
      return Math.max(0, this.elapsed() - this.mixdownRecordStart);
    }

    mixdownRecordProgress() {
      if (!this.mixdownRecording) return this.mixdown.recorded ? 1 : 0;
      const mode = this.mixdownDurationMode;
      if (!mode) return 0;
      return Math.max(0, Math.min(1, this.mixdownRecordElapsed() / mode));
    }

    captureMixdownSample(force) {
      if (!this.mixdownRecording || !Mixdown) return;
      const t = this.mixdownRecordElapsed();
      const frame = Mixdown.captureSnapshotFrame(this, t);
      this.mixdown.master = Mixdown.pushMixPoint(this.mixdown.master, frame.master, force);
      Object.keys(frame.tracks).forEach((id) => {
        if (!this.mixdown.tracks[id]) this.mixdown.tracks[id] = [];
        this.mixdown.tracks[id] = Mixdown.pushMixPoint(this.mixdown.tracks[id], frame.tracks[id], force);
      });
    }

    async startMixdownRecord() {
      await this.ensureContext();
      if (this.mixdownRecording) return;
      if (this.playing || this.paused) this.stop();
      this.mixdown = Mixdown.defaultMixdownState();
      this.mixdown.durationMode = this.mixdownDurationMode;
      this.mixdown.playAutomated = false;
      this.mixdownRecording = true;
      await this.play();
      this.mixdownRecordStart = this.elapsed();
      this.captureMixdownSample(true);
    }

    stopMixdownRecord(fromTransportStop) {
      if (!this.mixdownRecording) return this.mixdown;
      this.captureMixdownSample(true);
      const elapsed = this.mixdownRecordElapsed();
      this.mixdownRecording = false;
      this.mixdown.recorded = Mixdown.mixdownHasAutomation({
        recorded: true,
        master: this.mixdown.master,
        tracks: this.mixdown.tracks,
      });
      this.mixdown.durationSec = Math.max(0.05, elapsed);
      this.mixdown.durationMode = this.mixdownDurationMode;
      this.mixdown.playAutomated = !!this.mixdown.recorded;
      return this.mixdown;
    }

    clearMixdown() {
      this.mixdownRecording = false;
      this.mixdownRecordStart = 0;
      const mode = this.mixdownDurationMode;
      this.mixdown = Mixdown.defaultMixdownState();
      this.mixdown.durationMode = mode;
    }

    setPlayAutomatedMix(on) {
      this.mixdown.playAutomated = !!on && !!this.mixdown.recorded;
      if (this.mixdown.playAutomated && this.playing) this.applyMixdownAt(this.elapsed());
    }

    applyMixdownAt(t) {
      if (!this.mixdown || !this.mixdown.recorded || !Mixdown) return null;
      const ids = this.tracks.map((track) => track.id);
      const sampled = Mixdown.sampleMixdownAt(this.mixdown, t, ids);
      this.masterVolume = sampled.master;
      this.tracks.forEach((track) => {
        const pt = sampled.tracks[track.id];
        if (!pt) return;
        track.volume = pt.v;
        track.mute = !!pt.mute;
        track.solo = !!pt.solo;
      });
      this.applyMix();
      return sampled;
    }

    tickMixdown() {
      if (this.mixdownRecording) {
        this.captureMixdownSample(false);
        const mode = this.mixdownDurationMode;
        if (mode && this.mixdownRecordElapsed() >= mode) {
          this.stopMixdownRecord(false);
        }
        return;
      }
      if (this.playing && this.mixdown.playAutomated && this.mixdown.recorded) {
        this.applyMixdownAt(this.elapsed());
      }
    }

    shouldHonorMixdownExport(force) {
      return !!(force || (this.mixdown && this.mixdown.recorded && this.mixdown.playAutomated));
    }

    scheduleMixdownOffline(master, gainNodes, durationSec) {
      if (!this.shouldHonorMixdownExport(this._exportMixdown) || !Mixdown) return;
      const ids = this.tracks.map((track) => track.id);
      const step = 0.02;
      const first = Mixdown.sampleMixdownAt(this.mixdown, 0, ids);
      master.gain.cancelScheduledValues(0);
      master.gain.setValueAtTime(first.master, 0);
      ids.forEach((id) => {
        const node = gainNodes[id];
        if (!node) return;
        node.gain.cancelScheduledValues(0);
        node.gain.setValueAtTime(first.gains[id] || 0, 0);
      });
      for (let t = step; t <= durationSec + 0.0001; t += step) {
        const sample = Mixdown.sampleMixdownAt(this.mixdown, t, ids);
        master.gain.linearRampToValueAtTime(sample.master, t);
        ids.forEach((id) => {
          const node = gainNodes[id];
          if (!node) return;
          node.gain.linearRampToValueAtTime(sample.gains[id] || 0, t);
        });
      }
    }

    snapshot() {
      return {
        presetId: this.presetId,
        masterBpm: this.masterBpm,
        masterSync: this.masterSync,
        masterVolume: this.masterVolume,
        loop: this.loop,
        blankActive: this.blankActive,
        sequencer: this.cloneSequencer(),
        ambientWave: Ambient.cloneAmbientState(this.ambientSlots[0]),
        ambientWaves: Ambient.cloneAmbientSlots(this.ambientSlots),
        activeAmbientSlot: this.activeAmbientSlot,
        mixdown: Mixdown.cloneMixdownState(this.mixdown),
        mixdownDurationMode: this.mixdownDurationMode,
        modAmount: this.modAmount,
        tracks: this.tracks.map((t) => ({
          id: t.id,
          name: t.name,
          role: t.role,
          color: t.color,
          custom: t.custom,
          volume: t.volume,
          bpm: t.bpm,
          locked: t.locked,
          mute: t.mute,
          solo: t.solo,
          source: t.source,
          fileName: t.fileName,
          sequencer: !!t.sequencer,
          instrumentTrack: !!t.instrumentTrack || t.id === "seqMelody" || String(t.id).indexOf("seqInst") === 0,
        })),
      };
    }

    restoreSnapshot(snap) {
      if (!snap) return;
      this.presetId = snap.presetId || this.presetId;
      this.masterBpm = snap.masterBpm || 120;
      this.masterSync = snap.masterSync !== false;
      this.masterVolume = snap.masterVolume != null ? snap.masterVolume : 0.85;
      this.loop = snap.loop !== false;
      this.blankActive = !!snap.blankActive;
      this.modAmount = snap.modAmount != null ? Math.max(0, Math.min(1, snap.modAmount)) : 0;
      this.pitchBend = 0;
      if (Array.isArray(snap.tracks)) {
        snap.tracks.forEach((saved) => {
          let track = this.tracks.find((t) => t.id === saved.id);
          if (!track && saved.custom) {
            track = this.addCustomTrack();
            track.id = saved.id;
            track.name = saved.name;
          }
          if (!track && (saved.instrumentTrack || String(saved.id).indexOf("seqInst") === 0)) {
            track = defaultTrackState({
              id: saved.id,
              name: saved.name || saved.id,
              role: saved.role || "Scale-locked instrument grid",
              color: saved.color || "#7ad0b0",
              sequencer: true,
              instrumentTrack: true,
            });
            this.tracks.push(track);
          }
          if (!track) return;
          track.volume = saved.volume;
          track.bpm = saved.bpm;
          track.locked = saved.locked;
          track.mute = saved.mute;
          track.solo = saved.solo;
        });
        SEQ_TRACKS.forEach((meta) => {
          if (!snap.tracks.some((saved) => saved.id === meta.id)) {
            const track = this.tracks.find((t) => t.id === meta.id);
            if (!track) return;
            track.volume = 0.86;
            track.mute = false;
            track.solo = false;
            track.locked = true;
          }
        });
        Ambient.WAVE_TRACK_IDS.forEach((id) => {
          if (!snap.tracks.some((saved) => saved.id === id)) {
            const track = this.tracks.find((t) => t.id === id);
            if (!track) return;
            track.volume = 0.78;
            track.mute = false;
            track.solo = false;
            track.locked = true;
          }
        });
      }
      this.restoreSequencer(snap.sequencer);
      this.restoreAmbientSlots(snap.ambientWaves, snap.ambientWave, snap.activeAmbientSlot);
      this.mixdownDurationMode = Mixdown.MIXDOWN_DURATION_MODES.indexOf(Number(snap.mixdownDurationMode)) >= 0
        ? Number(snap.mixdownDurationMode)
        : (snap.mixdown && Mixdown.MIXDOWN_DURATION_MODES.indexOf(Number(snap.mixdown.durationMode)) >= 0 ? Number(snap.mixdown.durationMode) : 41);
      this.mixdown = Mixdown.restoreMixdownState(snap.mixdown);
      this.mixdownRecording = false;
      if (Array.isArray(snap.tracks)) {
        snap.tracks.forEach((saved) => {
          const track = this.tracks.find((t) => t.id === saved.id);
          if (!track) return;
          if (saved.volume != null) track.volume = saved.volume;
          track.mute = !!saved.mute;
          track.solo = !!saved.solo;
        });
      }
      this.applyMix();
    }

    bufferStats(buffer) {
      let peak = 0;
      let sumSq = 0;
      let count = 0;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < data.length; i++) {
          const v = data[i];
          peak = Math.max(peak, Math.abs(v));
          sumSq += v * v;
          count += 1;
        }
      }
      return {
        peak,
        rms: Math.sqrt(sumSq / Math.max(1, count)),
      };
    }

    async measureAmbientVoice(voiceId, x, y) {
      const sampleRate = 44100;
      const duration = 1.35;
      const offline = new OfflineAudioContext(2, Math.floor(sampleRate * duration), sampleRate);
      const dest = offline.createGain();
      dest.gain.value = 1;
      dest.connect(offline.destination);
      const voice = voiceId || this.ambient.voice;
      const xx = x == null ? 0.5 : x;
      const yy = y == null ? 0.5 : y;
      const scale = this.currentAmbientScale();
      const nodes = createAmbientVoice(offline, dest, voice, scale, this.masterBpm);
      nodes.env.gain.setValueAtTime(0.0001, 0);
      nodes.env.gain.linearRampToValueAtTime(0.9, 0.08);
      const midi = Ambient.soundingMidi(yy, { voice, rootMidi: this.ambient.rootMidi, range: this.ambient.range, glide: this.ambient.glide }, scale);
      const freq = Ambient.midiToFreq(midi);
      const filter = Ambient.xToFilter(xx, yy, voice);
      applyAmbientTone(nodes, freq, filter, 0.02, false, { scale, x: xx, y: yy });
      if (nodes.sidechain && nodes.spec && nodes.spec.sidechain) {
        scheduleHouseSidechain(nodes.sidechain.gain, this.masterBpm, duration, 0.02);
      }
      stopAmbientVoiceNodes(nodes, duration);
      const rendered = await offline.startRendering();
      const stats = this.bufferStats(rendered);
      const hp = await this.highpassAmbientBuffer(rendered, 300);
      const windows = [];
      const data = rendered.getChannelData(0);
      const win = Math.max(1, Math.floor(data.length / 8));
      for (let w = 0; w < 8; w++) {
        let sumSq = 0;
        const start = w * win;
        const end = Math.min(data.length, start + win);
        for (let i = start; i < end; i++) sumSq += data[i] * data[i];
        windows.push(Math.sqrt(sumSq / Math.max(1, end - start)));
      }
      return {
        voice,
        peak: stats.peak,
        rms: stats.rms,
        hpRms: hp.rms,
        hpPeak: hp.peak,
        windows,
        duration,
        sampleRate,
        midi,
        freq,
      };
    }

    async highpassAmbientBuffer(buffer, cutoffHz) {
      const sampleRate = buffer.sampleRate;
      const offline = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, sampleRate);
      const src = offline.createBufferSource();
      src.buffer = buffer;
      const hp = offline.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = cutoffHz || 300;
      hp.Q.value = 0.707;
      src.connect(hp);
      hp.connect(offline.destination);
      src.start(0);
      const filtered = await offline.startRendering();
      return this.bufferStats(filtered);
    }

    async measureDrumVoice(kind, vel) {
      const sampleRate = 44100;
      const duration = kind === "cymbal" || kind === "triangle" ? 1.15 : 0.55;
      const offline = new OfflineAudioContext(2, Math.floor(sampleRate * duration), sampleRate);
      const noise = makeNoise(offline);
      const dest = offline.createGain();
      dest.gain.value = 1;
      dest.connect(offline.destination);
      playSeqDrum(offline, dest, noise, kind, 0.02, vel == null ? 0.95 : vel, 0.65);
      const rendered = await offline.startRendering();
      const stats = this.bufferStats(rendered);
      return {
        kind,
        peak: stats.peak,
        rms: stats.rms,
        duration,
        sampleRate,
      };
    }

    recordedVoicesInUse() {
      const ids = [];
      const add = (voice) => {
        if (global.StudioOrchestra && global.StudioOrchestra.isRecordedVoice(voice) && ids.indexOf(voice) < 0) ids.push(voice);
      };
      add(this.sequencer.voice);
      add(this.sequencer.keysVoice);
      add(this.sequencer.liveVoice);
      (this.sequencer.melodyTracks || []).forEach((track) => add(track.voice));
      (this.ambientSlots || []).forEach((slot) => add(slot.voice));
      return ids;
    }

    async prepareRecordedVoices(ctx) {
      if (!global.StudioOrchestra) return;
      const ids = this.recordedVoicesInUse();
      if (!ids.length) return;
      await global.StudioOrchestra.ensureInstruments(ids, ctx || this.ctx);
    }

    async renderWav(durationSec, opts) {
      const sampleRate = 44100;
      const length = Math.floor(sampleRate * durationSec);
      const offline = new OfflineAudioContext(2, length, sampleRate);
      await this.prepareRecordedVoices(offline);
      const noise = makeNoise(offline);
      const master = offline.createGain();
      master.gain.value = this.masterVolume;
      this._exportMixdown = !!(opts && opts.mixdown);
      const honorMixdown = this.shouldHonorMixdownExport(this._exportMixdown);
      const gainNodes = {};
      const filter = offline.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 14500;
      const comp = offline.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 12;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;
      const reverb = offline.createConvolver();
      reverb.buffer = makeImpulse(offline, 1.8, 2.4);
      const reverbGain = offline.createGain();
      reverbGain.gain.value = 0.18;
      master.connect(filter);
      filter.connect(comp);
      reverb.connect(reverbGain);
      reverbGain.connect(comp);
      comp.connect(offline.destination);

      const preset = this.preset();
      this.tracks.forEach((track) => {
        const input = offline.createGain();
        const gain = offline.createGain();
        gain.gain.value = this.trackAudible(track) ? track.volume : 0;
        const send = offline.createGain();
        send.gain.value = this.sendAmount(track.id);
        if (track.instrumentTrack || track.id === "seqMelody" || String(track.id).indexOf("seqInst") === 0) {
          const inst = this.instrumentTracks().find((t) => mixerIdForInstrument(t) === track.id);
          const amount = inst ? inst.drive / 100 : 0;
          const shaper = offline.createWaveShaper();
          shaper.curve = makeDistortionCurve(amount);
          shaper.oversample = "2x";
          const makeup = offline.createGain();
          makeup.gain.value = distortionMakeup(amount);
          const wobble = offline.createBiquadFilter();
          wobble.type = "lowpass";
          wobble.frequency.value = 14000 - this.modAmount * 9800;
          wobble.Q.value = 0.7 + this.modAmount * 4.5;
          input.connect(shaper);
          shaper.connect(makeup);
          makeup.connect(wobble);
          wobble.connect(gain);
        } else {
          input.connect(gain);
        }
        gain.connect(master);
        gain.connect(send);
        send.connect(reverb);
        gainNodes[track.id] = gain;
        if (honorMixdown) {
          const first = Mixdown.sampleMixdownAt(this.mixdown, 0, this.tracks.map((t) => t.id));
          gain.gain.value = first.gains[track.id] || 0;
        }

        if (track.source === "file" && track.buffer) {
          const src = offline.createBufferSource();
          src.buffer = cloneBuffer(offline, track.buffer);
          src.loop = true;
          src.playbackRate.value = this.effectiveBpm(track) / 120;
          src.connect(input);
          src.start(0.02);
          return;
        }

        if (Ambient.isAmbientWaveTrackId(track.id)) {
          this.renderAmbientWaveOffline(offline, input, durationSec, Ambient.waveSlotIndexFromTrackId(track.id));
          return;
        }
        if (track.custom) return;
        if (track.source === "file") return;
        const bpm = this.effectiveBpm(track);
        const stepDur = 60 / bpm / 4;
        let t = 0.02;
        let step = 0;
        while (t < durationSec) {
          this.scheduleTrackStepOffline(offline, input, track, preset, step, t, stepDur, noise);
          t += stepDur;
          step = (step + 1) % STEPS;
        }
      });

      if (honorMixdown) {
        master.gain.value = Mixdown.sampleMixdownAt(this.mixdown, 0, this.tracks.map((t) => t.id)).master;
        this.scheduleMixdownOffline(master, gainNodes, durationSec);
      }

      const rendered = await offline.startRendering();
      this._exportMixdown = false;
      const encoded = normalizeAndEncode(rendered);
      encoded.windowRms = this.bufferWindowRms(rendered, 0.45);
      return encoded;
    }

    bufferWindowRms(buffer, windowSec) {
      const win = Math.max(1, Math.floor(buffer.sampleRate * (windowSec || 0.45)));
      const windows = [];
      for (let start = 0; start < buffer.length; start += win) {
        let sumSq = 0;
        let count = 0;
        const end = Math.min(buffer.length, start + win);
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          const data = buffer.getChannelData(c);
          for (let i = start; i < end; i++) {
            sumSq += data[i] * data[i];
            count += 1;
          }
        }
        windows.push(Math.sqrt(sumSq / Math.max(1, count)));
      }
      return windows;
    }

    scheduleTrackStepOffline(ctx, dest, track, preset, step, time, stepDur, noise) {
      const saved = this.noise;
      this.noise = noise;
      this.scheduleTrackStep(ctx, dest, track, preset, step, time, stepDur);
      this.noise = saved;
    }
  }

  function normalizeAndEncode(buffer) {
    let peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
    }
    const target = 0.89;
    const scale = peak > 0.0001 ? target / peak : 1;
    const channels = buffer.numberOfChannels;
    const length = buffer.length;
    const bytesPerSample = 2;
    const blockAlign = channels * bytesPerSample;
    const dataSize = length * blockAlign;
    const wav = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wav);
    writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, "WAVE");
    writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, buffer.sampleRate, true);
    view.setUint32(28, buffer.sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, "data");
    view.setUint32(40, dataSize, true);
    let offset = 44;
    const chans = [];
    for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
    let sumSq = 0;
    let count = 0;
    for (let i = 0; i < length; i++) {
      for (let c = 0; c < channels; c++) {
        let s = chans[c][i] * scale;
        s = Math.max(-1, Math.min(1, s));
        sumSq += s * s;
        count++;
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    return {
      blob: new Blob([wav], { type: "audio/wav" }),
      peak,
      rms: Math.sqrt(sumSq / Math.max(1, count)),
      duration: length / buffer.sampleRate,
      sampleRate: buffer.sampleRate,
      channels,
    };
  }

  function writeString(view, offset, str) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  global.MixerEngine = MixerEngine;
  global.StudioAudio = { dbFromGain, midiToFreq, makeDistortionCurve, distortionMakeup, createAmbientVoice, applyAmbientTone, stopAmbientVoiceNodes };
})(window);
