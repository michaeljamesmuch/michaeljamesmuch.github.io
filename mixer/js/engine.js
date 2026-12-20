/* Web Audio engine: original synthesis, per-track mix, offline WAV render. */
(function (global) {
  const { STEPS, TRACKS, PRESETS, SEQ_TRACKS, SEQ_SCALES, KEYS_VOICES, emptySequencer } = global.StudioPatterns;

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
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
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(152, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.09);
    const g = envGain(ctx, dest, time, 0.95 * vel, 0.004, 0.02, 0.26);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.32);

    const click = ctx.createOscillator();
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
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(196, time);
    osc.frequency.exponentialRampToValueAtTime(138, time + 0.08);
    const g = envGain(ctx, dest, time, 0.32 * vel, 0.003, 0, 0.11);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  function playHat(ctx, dest, noise, time, vel, open) {
    playNoiseHit(ctx, dest, noise, time, vel, {
      type: "highpass",
      freq: open ? 6500 : 7800,
      q: 0.7,
      peak: open ? 0.16 : 0.11,
      decay: open ? 0.18 : 0.042,
    });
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
        const osc = ctx.createOscillator();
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
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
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
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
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
    const hammer = ctx.createOscillator();
    hammer.type = "triangle";
    hammer.frequency.setValueAtTime(freq * 6.2, time);
    hammer.frequency.exponentialRampToValueAtTime(freq * 2.1, time + 0.03);
    const hg = envGain(ctx, dest, time, 0.09 * vel, 0.001, 0, 0.035);
    hammer.connect(hg);
    hammer.start(time);
    hammer.stop(time + 0.05);
    [1, 2, 3, 4.02, 5.04].forEach((harm, i) => {
      const osc = ctx.createOscillator();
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
      const osc = ctx.createOscillator();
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
      const osc = ctx.createOscillator();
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
      const osc = ctx.createOscillator();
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

  function playKeyedVoice(ctx, dest, time, midi, duration, vel, voice) {
    if (voice === "piano") playPiano(ctx, dest, time, midi, duration, vel);
    else if (voice === "organ") playOrgan(ctx, dest, time, midi, duration, vel);
    else if (voice === "synth") playPolySynth(ctx, dest, time, midi, duration, vel);
    else if (voice === "harpsichord") playHarpsichord(ctx, dest, time, midi, duration, vel);
    else if (voice === "bass") playBass(ctx, dest, time, midi - 12, duration, vel);
    else if (voice === "brass") playHorn(ctx, dest, time, midi, duration, vel, true);
    else if (voice === "pads") playPadChord(ctx, dest, time, [midi, midi + 7], duration, vel, false);
    else playRhodes(ctx, dest, time, midi, duration, vel);
  }

  function playBass(ctx, dest, time, midi, duration, vel) {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const sub = ctx.createOscillator();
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
    const osc = ctx.createOscillator();
    osc.type = "sine";
    const startF = high ? 320 : 210;
    osc.frequency.setValueAtTime(startF, time);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.62, time + 0.08);
    const g = envGain(ctx, dest, time, 0.52 * vel, 0.004, 0, 0.16);
    osc.connect(g);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  function playTom(ctx, dest, time, midi, vel) {
    const osc = ctx.createOscillator();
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
    };
  }

  function cloneBuffer(ctx, buffer) {
    const copy = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      copy.copyToChannel(buffer.getChannelData(c), c);
    }
    return copy;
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
      this.sequencer = emptySequencer();
      this.blankActive = false;
      this.heldVoices = {};
      this.graph = null;
      this.timer = null;
      this.raf = null;
      this.startedAt = 0;
      this.pauseOffset = 0;
      this.levels = {};
      this.masterLevel = 0;
      this.onTick = null;
      this.customCount = 0;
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
      return {
        steps: src.steps,
        scale: src.scale,
        voice: src.voice,
        keysVoice: src.keysVoice || "rhodes",
        liveVoice: src.liveVoice || "rhodes",
        beat: {
          kick: src.beat.kick.slice(),
          snare: src.beat.snare.slice(),
          hat: src.beat.hat.slice(),
          tom: src.beat.tom.slice(),
        },
        melody: this.clonePart(src.melody),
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
        return;
      }
      next.steps = saved.steps === 32 ? 32 : 16;
      next.scale = SEQ_SCALES[saved.scale] ? saved.scale : "cMinor";
      const allowed = ["piano", "organ", "synth", "harpsichord", "rhodes", "bass", "brass", "pads"];
      next.voice = allowed.indexOf(saved.voice) >= 0 ? saved.voice : "rhodes";
      next.keysVoice = KEYS_VOICES.indexOf(saved.keysVoice) >= 0 ? saved.keysVoice : "rhodes";
      next.liveVoice = allowed.indexOf(saved.liveVoice) >= 0 ? saved.liveVoice : "rhodes";
      ["kick", "snare", "hat", "tom"].forEach((row) => {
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
      this.sequencer = next;
    }

    clearBeatGrid() {
      ["kick", "snare", "hat", "tom"].forEach((row) => {
        this.sequencer.beat[row] = Array(32).fill(0);
      });
    }

    clearMelodyGrid() {
      this.sequencer.melody = Array(32).fill(null);
    }

    clearInstrument(id) {
      if (id === "drums") this.clearBeatGrid();
      else if (id === "melody") this.clearMelodyGrid();
      else if (this.sequencer.parts[id]) this.sequencer.parts[id] = Array(32).fill(null);
    }

    clearAllSequencer() {
      this.clearBeatGrid();
      this.clearMelodyGrid();
      ["bass", "keys", "horns", "pads", "perc"].forEach((id) => this.clearInstrument(id));
    }

    writeLiveDrum(kind, step) {
      const s = Math.max(0, Math.min(31, step));
      if (this.sequencer.beat[kind] != null) this.sequencer.beat[kind][s] = 0.95;
    }

    writeLiveNote(instrument, midi, step) {
      const s = Math.max(0, Math.min(31, step));
      const cell = { midi, vel: 0.86, dur: 1 };
      if (instrument === "melody") this.sequencer.melody[s] = cell;
      else if (this.sequencer.parts[instrument]) this.sequencer.parts[instrument][s] = cell;
    }

    toggleBeatCell(row, step) {
      if (!this.sequencer.beat[row]) return;
      const on = this.sequencer.beat[row][step] > 0;
      this.sequencer.beat[row][step] = on ? 0 : 0.92;
    }

    setMelodyCell(step, midi) {
      const current = this.sequencer.melody[step];
      if (current && current.midi === midi) this.sequencer.melody[step] = null;
      else this.sequencer.melody[step] = { midi, vel: 0.82, dur: 1 };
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

    async ensureContext() {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx();
        this.noise = makeNoise(this.ctx);
        this.buildLiveGraph();
      }
      if (this.ctx.state === "suspended") await this.ctx.resume();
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

      this.graph = { master, filter, comp, analyser, reverb, reverbGain, tracks };
    }

    sendAmount(id) {
      if (id === "pads" || id === "horns" || id === "seqPads" || id === "seqHorns") return 0.55;
      if (id === "keys" || id === "seqKeys" || id === "seqMelody") return 0.28;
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
      input.connect(gain);
      gain.connect(analyser);
      analyser.connect(master);
      gain.connect(send);
      send.connect(reverb);
      return { input, gain, analyser, send, fileSource: null };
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
      });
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
      if (kind === "kick") playKick(this.ctx, nodes.input, time, v);
      if (kind === "snare") playSnare(this.ctx, nodes.input, this.noise, time, v);
      if (kind === "hat") playHat(this.ctx, nodes.input, this.noise, time, v, false);
      if (kind === "tom") {
        playTom(this.ctx, nodes.input, time, 48, v);
        playClap(this.ctx, nodes.input, this.noise, time, v * 0.7);
      }
    }

    playClick(time, accent) {
      if (!this.ctx || !this.graph) return;
      const osc = this.ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = accent ? 1480 : 980;
      const g = envGain(this.ctx, this.graph.master, time, accent ? 0.22 : 0.14, 0.002, 0, 0.05);
      osc.connect(g);
      osc.start(time);
      osc.stop(time + 0.07);
    }

    playMelodyNote(ctx, dest, time, cell, stepDur, voice) {
      if (!cell) return;
      const dur = Math.max(1, cell.dur || 1) * stepDur * 0.95;
      const vel = cell.vel || 0.8;
      const playOne = (midi, amount) => {
        playKeyedVoice(ctx, dest, time, midi, dur, amount, voice);
      };
      playOne(cell.midi, vel);
      if (cell.fifth) playOne(cell.fifth, vel * 0.72);
      if (cell.third) playOne(cell.third, vel * 0.62);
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
      if (instrument === "bass") return { trackId: "seqBass", part: "bass" };
      if (instrument === "brass" || instrument === "horns") return { trackId: "seqHorns", part: "horns" };
      if (instrument === "pads") return { trackId: "seqPads", part: "pads" };
      if (instrument === "melody") return { trackId: "seqMelody", part: "melody" };
      return { trackId: "seqKeys", part: "keys" };
    }

    async playLiveNote(instrument, midi, vel) {
      await this.startLiveNote(instrument, midi, vel);
      const hold = instrument === "organ" || this.sequencer.liveVoice === "organ" ? 0.9 : 0.28;
      setTimeout(() => this.stopLiveNote(instrument, midi), hold * 1000);
    }

    async startLiveNote(instrument, midi, vel) {
      await this.ensureContext();
      this.stopLiveNote(instrument, midi);
      const route = this.liveTrackFor(instrument);
      const nodes = this.graph && this.graph.tracks[route.trackId];
      if (!nodes) return;
      const time = this.ctx.currentTime + 0.006;
      const amount = vel || 0.86;
      const voice = KEYS_VOICES.indexOf(instrument) >= 0 ? instrument : (instrument === "melody" ? this.sequencer.voice : instrument);
      if (voice === "organ" || instrument === "organ") {
        this.heldVoices[route.trackId + ":" + midi] = this.startHeldOrgan(nodes.input, midi, amount, time);
        return;
      }
      const stepDur = 60 / this.masterBpm / 4;
      if (route.part === "melody") this.playMelodyNote(this.ctx, nodes.input, time, { midi, vel: amount, dur: 2 }, stepDur, this.sequencer.voice);
      else if (route.part === "keys") {
        const keysVoice = KEYS_VOICES.indexOf(instrument) >= 0 ? instrument : this.sequencer.keysVoice;
        playKeyedVoice(this.ctx, nodes.input, time, midi, 0.55, amount, keysVoice);
      } else {
        this.playPartCell(this.ctx, nodes.input, time, { midi, vel: amount, dur: route.part === "pads" ? 4 : 2 }, stepDur, route.part);
      }
    }

    startHeldOrgan(dest, midi, vel, time) {
      const freq = midiToFreq(midi);
      const nodes = [];
      [[0.5, 0.16], [1, 0.32], [2, 0.2], [3, 0.11], [4, 0.08], [8, 0.04]].forEach(([harm, amp]) => {
        const osc = this.ctx.createOscillator();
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
      held.forEach(({ osc, g }) => {
        try {
          g.gain.cancelScheduledValues(now);
          g.gain.setTargetAtTime(0.0001, now, 0.04);
          osc.stop(now + 0.18);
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
    }

    pause() {
      if (!this.playing) return;
      this.pauseOffset = this.elapsed();
      this.playing = false;
      this.paused = true;
      this.stopScheduler();
      this.tracks.forEach((t) => this.stopFileSource(t));
    }

    stop() {
      this.playing = false;
      this.paused = false;
      this.pauseOffset = 0;
      this.stopScheduler();
      this.tracks.forEach((t) => this.stopFileSource(t));
      this.masterLevel = 0;
      this.tracks.forEach((t) => { this.levels[t.id] = 0; });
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
        if (d.kick[s]) playKick(ctx, dest, time, d.kick[s]);
        if (d.snare[s]) playSnare(ctx, dest, this.noise, time, d.snare[s]);
        if (d.hat[s]) playHat(ctx, dest, this.noise, time, d.hat[s], false);
        if (d.tom[s]) {
          playTom(ctx, dest, time, 48, d.tom[s]);
          playClap(ctx, dest, this.noise, time, d.tom[s] * 0.65);
        }
      }

      if (track.id === "seqMelody") {
        const s = step % this.sequencer.steps;
        this.playMelodyNote(ctx, dest, time, this.sequencer.melody[s], stepDur, this.sequencer.voice);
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
          const masterNow = this.playing ? read(this.graph.analyser) : 0;
          this.masterLevel = Math.max(masterNow, (this.masterLevel || 0) * 0.82);
          this.tracks.forEach((track) => {
            const nodes = this.graph.tracks[track.id];
            const now = this.playing && nodes ? read(nodes.analyser) : 0;
            this.levels[track.id] = Math.max(now, (this.levels[track.id] || 0) * 0.82);
          });
        }
        if (this.onTick) this.onTick();
        this.raf = requestAnimationFrame(tick);
      };
      if (!this.raf) tick();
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
      if (Array.isArray(snap.tracks)) {
        snap.tracks.forEach((saved) => {
          let track = this.tracks.find((t) => t.id === saved.id);
          if (!track && saved.custom) {
            track = this.addCustomTrack();
            track.id = saved.id;
            track.name = saved.name;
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
      }
      this.restoreSequencer(snap.sequencer);
      this.applyMix();
    }

    async renderWav(durationSec) {
      const sampleRate = 44100;
      const length = Math.floor(sampleRate * durationSec);
      const offline = new OfflineAudioContext(2, length, sampleRate);
      const noise = makeNoise(offline);
      const master = offline.createGain();
      master.gain.value = this.masterVolume;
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
        input.connect(gain);
        gain.connect(master);
        gain.connect(send);
        send.connect(reverb);

        if (track.source === "file" && track.buffer) {
          const src = offline.createBufferSource();
          src.buffer = cloneBuffer(offline, track.buffer);
          src.loop = true;
          src.playbackRate.value = this.effectiveBpm(track) / 120;
          src.connect(input);
          src.start(0.02);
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

      const rendered = await offline.startRendering();
      return normalizeAndEncode(rendered);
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
  global.StudioAudio = { dbFromGain, midiToFreq };
})(window);
