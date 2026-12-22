/* Original Web Audio synthesis for Song Studio. Adapted from Studio Mixer and DJ Studio voices. */
(function (global) {
  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function makeNoiseBuffer(ctx, seconds, seed) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * (seconds || 1)));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let a = (seed || 1) >>> 0;
    for (let i = 0; i < len; i++) {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      data[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    }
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
    osc.frequency.setValueAtTime(Math.max(20, freq), time);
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
    playOsc(ctx, dest, time, "square", open ? 5200 : 6200, 0.05 * v, 0.001, 0.004, open ? 0.08 : 0.02);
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

  function playCrash(ctx, dest, noise, time, vel) {
    const v = vel == null ? 0.9 : vel;
    playNoise(ctx, dest, noise, time, 0.38 * v, 0.002, 0.12, 0.7, "highpass", 4500, 0.6);
    playNoise(ctx, dest, noise, time, 0.18 * v, 0.002, 0.08, 0.5, "bandpass", 7800, 0.8);
  }

  function playShaker(ctx, dest, noise, time, vel) {
    playNoise(ctx, dest, noise, time, 0.14 * (vel || 0.6), 0.001, 0.02, 0.05, "highpass", 5500, 0.7);
  }

  function playBassNote(ctx, dest, time, midi, dur, vel, acid, instrument) {
    if (instrument && playRecorded(ctx, dest, time, midi, dur, vel, instrument)) return;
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
    playOsc(ctx, dest, time, "triangle", freq * 2, 0.14 * v, 0.006, dur * 0.4, dur * 0.3);
    playOsc(ctx, dest, time, "sine", freq * 3, 0.06 * v, 0.006, dur * 0.3, dur * 0.25);
  }

  function playPad(ctx, dest, time, midis, dur, vel, bright) {
    const v = vel == null ? 0.7 : vel;
    midis.forEach((midi, idx) => {
      [-8, 0, 7].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 ? "triangle" : "sawtooth";
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = detune;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(bright ? 900 : 520, time);
        filter.frequency.linearRampToValueAtTime(bright ? 2200 : 1500, time + Math.min(1.1, dur * 0.45));
        const peak = (0.09 * v) / Math.max(1, midis.length / 2);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.16);
        g.gain.setValueAtTime(Math.max(0.0002, peak * 0.88), time + Math.max(0.22, dur - 0.28));
        g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
        osc.connect(filter);
        filter.connect(g);
        g.connect(dest);
        osc.start(time);
        osc.stop(time + dur + 0.05);
      });
    });
  }

  function playChoir(ctx, dest, time, midis, dur, vel) {
    const v = vel == null ? 0.7 : vel;
    midis.forEach((midi) => {
      playOsc(ctx, dest, time, "sawtooth", midiToFreq(midi), 0.07 * v, 0.18, dur * 0.55, dur * 0.35);
      playOsc(ctx, dest, time, "triangle", midiToFreq(midi) * 2, 0.03 * v, 0.12, dur * 0.4, dur * 0.3);
    });
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.value = 780;
    formant.Q.value = 2.2;
    playOsc(ctx, formant, time, "sawtooth", midiToFreq((midis[0] || 60) + 12), 0.09 * v, 0.2, dur * 0.5, dur * 0.35);
    formant.connect(dest);
  }

  function playRhodes(ctx, dest, time, midi, dur, vel) {
    const freq = midiToFreq(midi);
    const v = vel == null ? 0.7 : vel;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    car.type = "sine";
    mod.type = "sine";
    car.frequency.value = freq;
    mod.frequency.value = freq * 2;
    modGain.gain.setValueAtTime(freq * 1.1 * v, time);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.12), time + Math.min(dur, 0.8));
    mod.connect(modGain);
    modGain.connect(car.frequency);
    const g = envGain(ctx, dest, time, 0.24 * v, 0.012, Math.max(0.04, dur * 0.25), Math.max(0.08, dur * 0.55));
    car.connect(g);
    car.start(time);
    mod.start(time);
    car.stop(time + dur + 0.08);
    mod.stop(time + dur + 0.08);
    playOsc(ctx, dest, time, "sine", freq * 3, 0.04 * v, 0.01, dur * 0.2, dur * 0.3);
  }

  function playOrgan(ctx, dest, time, midi, dur, vel) {
    const freq = midiToFreq(midi);
    const v = vel == null ? 0.7 : vel;
    [[1, 0.28], [2, 0.16], [3, 0.1], [4, 0.07], [6, 0.04]].forEach(([harm, amp]) => {
      playOsc(ctx, dest, time, "sine", freq * harm, amp * v, 0.03, Math.max(0.05, dur - 0.08), 0.08);
    });
  }

  function playRecorded(ctx, dest, time, midi, dur, vel, kind) {
    const Orchestra = global.StudioOrchestra;
    if (!Orchestra || !Orchestra.isRecordedVoice(kind) || !Orchestra.isReady(kind, ctx)) return false;
    Orchestra.play(ctx, dest, time, midi, dur, vel, kind, { humanize: true });
    return true;
  }

  function playLead(ctx, dest, time, midi, dur, vel, kind) {
    if (playRecorded(ctx, dest, time, midi, dur, vel, kind)) return;
    const freq = midiToFreq(midi);
    const v = vel == null ? 0.8 : vel;
    if (kind === "rhodes") {
      playRhodes(ctx, dest, time, midi, dur, v);
      return;
    }
    if (kind === "choirLead") {
      playChoir(ctx, dest, time, [midi, midi + 7], dur, v);
      return;
    }
    if (kind === "theremin") {
      playOsc(ctx, dest, time, "sine", freq, 0.2 * v, 0.08, dur * 0.6, dur * 0.3);
      playOsc(ctx, dest, time, "triangle", freq * 2, 0.05 * v, 0.08, dur * 0.4, dur * 0.25);
      return;
    }
    if (kind === "sax") {
      playOsc(ctx, dest, time, "sawtooth", freq, 0.12 * v, 0.04, dur * 0.5, dur * 0.3);
      playOsc(ctx, dest, time, "square", freq, 0.05 * v, 0.04, dur * 0.4, dur * 0.25, 8);
      playOsc(ctx, dest, time, "triangle", freq * 2, 0.04 * v, 0.03, dur * 0.3, dur * 0.2);
      return;
    }
    if (kind === "marimba") {
      playOsc(ctx, dest, time, "sine", freq, 0.22 * v, 0.004, 0.04, Math.min(0.35, dur));
      playOsc(ctx, dest, time, "triangle", freq * 4, 0.06 * v, 0.002, 0.02, 0.08);
      return;
    }
    const type = kind === "goaLead" ? "sawtooth" : "square";
    playOsc(ctx, dest, time, type, freq, 0.14 * v, 0.01, dur * 0.45, dur * 0.3);
    playOsc(ctx, dest, time, "triangle", freq * 2, 0.06 * v, 0.01, dur * 0.3, dur * 0.2);
    if (kind === "goaLead") playOsc(ctx, dest, time, "sawtooth", freq, 0.06 * v, 0.01, dur * 0.4, dur * 0.25, 9);
  }

  function playChordVoice(ctx, dest, time, midis, dur, vel, instrument) {
    if (instrument === "recStrings") {
      midis.forEach((m, i) => {
        const voice = i === 0 ? "recCello" : i === 1 ? "recViola" : "recViolin";
        if (!playRecorded(ctx, dest, time, m, dur, vel * 0.72, voice)) playPad(ctx, dest, time, [m], dur, vel, true);
      });
      return;
    }
    if (playRecorded(ctx, dest, time, midis[0], dur, vel, instrument)) {
      midis.slice(1).forEach((m) => playRecorded(ctx, dest, time, m, dur, vel * 0.78, instrument));
      return;
    }
    if (instrument === "choir" || instrument === "spaceChoir") {
      playChoir(ctx, dest, time, midis, dur, vel);
      if (instrument === "spaceChoir") playPad(ctx, dest, time, midis, dur, vel * 0.45, false);
      return;
    }
    if (instrument === "rhodes") {
      midis.forEach((m) => playRhodes(ctx, dest, time, m, dur, vel * 0.7));
      return;
    }
    if (instrument === "organ") {
      midis.forEach((m) => playOrgan(ctx, dest, time, m, dur, vel * 0.55));
      return;
    }
    if (instrument === "stab" || instrument === "future") {
      midis.forEach((m, i) => playOsc(ctx, dest, time, "sawtooth", midiToFreq(m), (0.1 - i * 0.01) * vel, 0.02, Math.min(0.18, dur * 0.3), 0.12));
      return;
    }
    playPad(ctx, dest, time, midis, dur, vel, instrument === "goaPad" || instrument === "strings");
  }

  function playDrumVoice(ctx, dest, noise, time, voice, vel) {
    if (voice === "kick") playKick(ctx, dest, noise, time, vel);
    else if (voice === "snare") playSnare(ctx, dest, noise, time, vel);
    else if (voice === "hat") playHat(ctx, dest, noise, time, vel, false);
    else if (voice === "openHat") playHat(ctx, dest, noise, time, vel, true);
    else if (voice === "clap") playClap(ctx, dest, noise, time, vel);
    else if (voice === "tom") playTom(ctx, dest, time, 140, vel);
    else if (voice === "conga") playConga(ctx, dest, noise, time, vel);
    else if (voice === "rim") playRim(ctx, dest, noise, time, vel);
    else if (voice === "crash") playCrash(ctx, dest, noise, time, vel);
    else if (voice === "shaker") playShaker(ctx, dest, noise, time, vel);
    else if (voice === "timpani") {
      if (!playRecorded(ctx, dest, time, 48, 0.8, vel, "timpani")) playTom(ctx, dest, time, 90, vel);
    } else if (voice === "orchSnare") {
      if (!playRecorded(ctx, dest, time, 50, 0.4, vel, "snare")) playSnare(ctx, dest, noise, time, vel);
    } else if (voice === "orchCrash") {
      if (!playRecorded(ctx, dest, time, 60, 1.4, vel, "crash")) playCrash(ctx, dest, noise, time, vel);
    }
  }

  function playFill(ctx, dest, noise, time, fill, instrument) {
    const v = fill.vel || 0.5;
    if (fill.kind === "crash") playCrash(ctx, dest, noise, time, v);
    else if (fill.kind === "swell") playChoir(ctx, dest, time, [fill.midi || 64, (fill.midi || 64) + 7], 1.2, v);
    else if (fill.kind === "color") playOsc(ctx, dest, time, "triangle", midiToFreq(fill.midi || 72), 0.08 * v, 0.02, 0.08, 0.12);
    else if (instrument === "orchHits" || instrument === "timpani") {
      if (instrument === "timpani" || fill.kind === "crash") {
        if (!playRecorded(ctx, dest, time, fill.midi || 48, 0.9, v, instrument === "timpani" ? "timpani" : "crash")) playCrash(ctx, dest, noise, time, v);
      } else if (!playRecorded(ctx, dest, time, fill.midi || 60, 0.45, v, "recHorn")) {
        playOsc(ctx, dest, time, "sawtooth", midiToFreq(fill.midi || 60), 0.12 * v, 0.03, 0.08, 0.16);
      }
    } else if (instrument === "brass" || instrument === "choirHits") {
      playOsc(ctx, dest, time, "sawtooth", midiToFreq(fill.midi || 60), 0.12 * v, 0.03, 0.08, 0.16);
      playCrash(ctx, dest, noise, time, v * 0.4);
    } else {
      playSnare(ctx, dest, noise, time, v);
      playTom(ctx, dest, time + 0.08, 160, v * 0.8);
      playTom(ctx, dest, time + 0.16, 120, v * 0.9);
    }
  }

  function makeSoftClipCurve() {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 1.25) * 0.92;
    }
    return curve;
  }

  function scheduleSong(ctx, song, opts) {
    const options = opts || {};
    const noise = makeNoiseBuffer(ctx, 1.2, SongHash(song.seed));
    const master = ctx.createGain();
    master.gain.value = 0.9;
    const fade = ctx.createGain();
    const length = song.lengthSec;
    fade.gain.setValueAtTime(0.0001, 0);
    fade.gain.exponentialRampToValueAtTime(1, Math.min(0.12, length * 0.08));
    const fadeOut = Math.min(0.9, Math.max(0.25, length * 0.04));
    fade.gain.setValueAtTime(1, Math.max(0.12, length - fadeOut));
    fade.gain.exponentialRampToValueAtTime(0.0001, length);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 14500;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve();
    shaper.oversample = "2x";
    master.connect(filter);
    filter.connect(comp);
    comp.connect(shaper);
    shaper.connect(fade);
    fade.connect(ctx.destination);
    if (options.hallBuffer && global.StudioOrchestra) {
      const hall = ctx.createConvolver();
      hall.buffer = options.hallBuffer;
      const wet = ctx.createGain();
      wet.gain.value = global.StudioOrchestra.getReverbAmount();
      master.connect(hall);
      hall.connect(wet);
      wet.connect(filter);
    }

    const buses = {};
    SongCompose.LAYER_IDS.forEach((id) => {
      const g = ctx.createGain();
      const layer = song.layers[id] || { on: true, level: 0.8 };
      const solo = options.soloLayer;
      const audible = layer.on && (!solo || solo === id);
      g.gain.value = audible ? layer.level : 0;
      g.connect(master);
      buses[id] = g;
    });

    const events = song.events || { melody: [], chords: [], bass: [], drums: [], fills: [] };
    events.melody.forEach((ev) => {
      if (ev.t >= length) return;
      playLead(ctx, buses.melody, ev.t, ev.midi, Math.min(ev.dur, length - ev.t), ev.vel, song.layers.melody.instrument);
    });
    events.chords.forEach((ev) => {
      if (ev.t >= length) return;
      playChordVoice(ctx, buses.chords, ev.t, ev.midis, Math.min(ev.dur, length - ev.t), ev.vel, song.layers.chords.instrument);
    });
    events.bass.forEach((ev) => {
      if (ev.t >= length) return;
      playBassNote(ctx, buses.bass, ev.t, ev.midi, Math.min(ev.dur, length - ev.t), ev.vel, ev.acid || song.layers.bass.instrument === "acid", song.layers.bass.instrument);
    });
    events.drums.forEach((ev) => {
      if (ev.t >= length) return;
      playDrumVoice(ctx, buses.drums, noise, ev.t, ev.voice, ev.vel);
    });
    events.fills.forEach((ev) => {
      if (ev.t >= length) return;
      playFill(ctx, buses.fills, noise, ev.t, ev, song.layers.fills.instrument);
    });
    return { master, buses };
  }

  function SongHash(seed) {
    return global.SongCompose ? global.SongCompose.hashSeed(seed) : 1;
  }

  async function renderSong(song, opts) {
    const options = opts || {};
    const sampleRate = options.sampleRate || 44100;
    const duration = options.duration || song.lengthSec;
    const frames = Math.max(1, Math.round(duration * sampleRate));
    const ctx = new OfflineAudioContext(2, frames, sampleRate);
    if (global.StudioOrchestra) {
      const ids = global.StudioOrchestra.songInstrumentIds(song);
      if (song.layers && song.layers.chords && song.layers.chords.instrument === "recStrings") {
        ids.push("recViolin", "recViola", "recCello");
      }
      if (song.layers && (song.layers.drums.instrument === "orchPerc" || song.layers.fills.instrument === "orchHits" || song.layers.fills.instrument === "timpani")) {
        ids.push("timpani", "snare", "crash", "recHorn");
      }
      if (ids.length) await global.StudioOrchestra.ensureInstruments(ids, ctx);
      if (ids.length) options.hallBuffer = await global.StudioOrchestra.ensureReverb(ctx);
    }
    scheduleSong(ctx, song, options);
    const buffer = await ctx.startRendering();
    return buffer;
  }

  global.SongSynth = {
    midiToFreq,
    makeNoiseBuffer,
    scheduleSong,
    renderSong,
    playKick,
    playBassNote,
    playChoir,
  };
})(window);
