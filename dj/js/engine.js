/* Dual-deck DJ engine: iOS unlock, decks, crossfader, pads, master record. */
(function (global) {
  const Synth = global.DjSynth;
  const Wav = global.DjWav;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function dbFromGain(g) {
    if (g <= 0.0001) return "-∞ dB";
    return (20 * Math.log10(g)).toFixed(1) + " dB";
  }

  function equalPower(x) {
    const t = clamp(x, 0, 1);
    return {
      a: Math.cos(t * Math.PI * 0.5),
      b: Math.sin(t * Math.PI * 0.5),
    };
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

  function defaultDeck(id) {
    return {
      id,
      name: "Empty deck",
      libraryId: "",
      source: "empty",
      buffer: null,
      nativeBpm: 120,
      playing: false,
      loop: true,
      cue: 0,
      offset: 0,
      startedAt: 0,
      rate: 1,
      sync: true,
      volume: 0.86,
      eqLow: 0,
      eqMid: 0,
      eqHigh: 0,
      filter: 0.5,
      peaks: [],
    };
  }

  class DjEngine {
    constructor() {
      this.ctx = null;
      this.graph = null;
      this.masterBpm = 120;
      this.masterVolume = 0.85;
      this.crossfader = 0.5;
      this.decks = { A: defaultDeck("A"), B: defaultDeck("B") };
      this.library = {};
      this.padLoops = {};
      this.oneShots = [];
      this.masterLevel = 0;
      this.deckLevels = { A: 0, B: 0 };
      this.recording = false;
      this.recordStartedAt = 0;
      this.recordLeft = [];
      this.recordRight = [];
      this.previewSource = null;
      this.onTick = null;
      this.raf = null;
      this.tapTimes = [];
      this.bindAudioUnlockListeners();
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

    makeDeckNodes(ctx, master) {
      const input = ctx.createGain();
      input.gain.value = 1;
      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 180;
      low.gain.value = 0;
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1000;
      mid.Q.value = 0.9;
      mid.gain.value = 0;
      const high = ctx.createBiquadFilter();
      high.type = "highshelf";
      high.frequency.value = 3200;
      high.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 18000;
      filter.Q.value = 0.7;
      const volume = ctx.createGain();
      volume.gain.value = 0.86;
      const xf = ctx.createGain();
      xf.gain.value = 0.707;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      input.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(filter);
      filter.connect(volume);
      volume.connect(xf);
      xf.connect(analyser);
      analyser.connect(master);
      return { input, low, mid, high, filter, volume, xf, analyser, source: null };
    }

    buildLiveGraph() {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = this.masterVolume;
      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 2200;
      presence.Q.value = 0.7;
      presence.gain.value = 1.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 3.4;
      comp.attack.value = 0.006;
      comp.release.value = 0.16;
      const shaper = ctx.createWaveShaper();
      shaper.curve = Synth.makeSoftClipCurve();
      shaper.oversample = "2x";
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.5;
      limiter.knee.value = 0.4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const pads = ctx.createGain();
      pads.gain.value = 0.92;
      master.connect(presence);
      presence.connect(comp);
      comp.connect(shaper);
      shaper.connect(limiter);
      limiter.connect(analyser);
      analyser.connect(ctx.destination);
      pads.connect(master);
      const decks = {
        A: this.makeDeckNodes(ctx, master),
        B: this.makeDeckNodes(ctx, master),
      };
      this.graph = { master, presence, comp, shaper, limiter, analyser, pads, decks, recorder: null, recorderMute: null };
      this.applyMix();
    }

    applyFilter(nodes, amount) {
      const t = clamp(amount, 0, 1);
      if (t < 0.48) {
        const u = t / 0.48;
        nodes.filter.type = "lowpass";
        nodes.filter.frequency.setTargetAtTime(180 + u * 17820, this.ctx.currentTime, 0.03);
        nodes.filter.Q.setTargetAtTime(0.7 + (1 - u) * 2.4, this.ctx.currentTime, 0.03);
      } else if (t > 0.52) {
        const u = (t - 0.52) / 0.48;
        nodes.filter.type = "highpass";
        nodes.filter.frequency.setTargetAtTime(40 + u * 4200, this.ctx.currentTime, 0.03);
        nodes.filter.Q.setTargetAtTime(0.7 + u * 1.8, this.ctx.currentTime, 0.03);
      } else {
        nodes.filter.type = "lowpass";
        nodes.filter.frequency.setTargetAtTime(18000, this.ctx.currentTime, 0.03);
        nodes.filter.Q.setTargetAtTime(0.7, this.ctx.currentTime, 0.03);
      }
    }

    applyMix() {
      if (!this.graph || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.graph.master.gain.setTargetAtTime(this.masterVolume, now, 0.02);
      const xf = equalPower(this.crossfader);
      ["A", "B"].forEach((id) => {
        const deck = this.decks[id];
        const nodes = this.graph.decks[id];
        nodes.low.gain.setTargetAtTime(deck.eqLow, now, 0.03);
        nodes.mid.gain.setTargetAtTime(deck.eqMid, now, 0.03);
        nodes.high.gain.setTargetAtTime(deck.eqHigh, now, 0.03);
        nodes.volume.gain.setTargetAtTime(deck.volume, now, 0.02);
        nodes.xf.gain.setTargetAtTime(id === "A" ? xf.a : xf.b, now, 0.02);
        this.applyFilter(nodes, deck.filter);
        if (nodes.source) {
          nodes.source.playbackRate.setTargetAtTime(this.deckPlaybackRate(deck), now, 0.03);
        }
      });
    }

    deckPlaybackRate(deck) {
      const native = deck.nativeBpm || 120;
      const sync = deck.sync ? this.masterBpm / native : 1;
      return clamp(deck.rate * sync, 0.25, 3);
    }

    deckElapsed(deck) {
      if (!deck.buffer) return 0;
      if (!deck.playing || !this.ctx) return deck.offset;
      const rate = this.deckPlaybackRate(deck);
      let pos = deck.offset + (this.ctx.currentTime - deck.startedAt) * rate;
      if (deck.loop) pos = ((pos % deck.buffer.duration) + deck.buffer.duration) % deck.buffer.duration;
      else pos = Math.min(deck.buffer.duration, Math.max(0, pos));
      return pos;
    }

    makePeaks(buffer, buckets) {
      const n = buckets || 180;
      const data = buffer.getChannelData(0);
      const peaks = [];
      const size = Math.max(1, Math.floor(data.length / n));
      for (let i = 0; i < n; i++) {
        let peak = 0;
        const start = i * size;
        const end = Math.min(data.length, start + size);
        for (let s = start; s < end; s++) peak = Math.max(peak, Math.abs(data[s]));
        peaks.push(peak);
      }
      return peaks;
    }

    async ensureLibraryItem(id) {
      if (this.library[id]) return this.library[id];
      const rendered = await Synth.renderItem(id, this.ctx ? this.ctx.sampleRate : Synth.SAMPLE_RATE);
      this.library[id] = rendered;
      return rendered;
    }

    async loadLibraryOnDeck(deckId, libraryId) {
      const rendered = await this.ensureLibraryItem(libraryId);
      const deck = this.decks[deckId];
      this.stopDeck(deckId, true);
      deck.buffer = rendered.buffer;
      deck.name = rendered.item.name;
      deck.libraryId = libraryId;
      deck.source = "library";
      deck.nativeBpm = rendered.nativeBpm || 120;
      deck.loop = !!rendered.item.loop;
      deck.offset = 0;
      deck.cue = 0;
      deck.peaks = this.makePeaks(rendered.buffer);
      return deck;
    }

    async loadArrayBufferOnDeck(deckId, arrayBuffer, name) {
      await this.ensureContext();
      const buffer = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      const deck = this.decks[deckId];
      this.stopDeck(deckId, true);
      deck.buffer = buffer;
      deck.name = name || "Imported audio";
      deck.libraryId = "";
      deck.source = "file";
      deck.nativeBpm = 120;
      deck.loop = true;
      deck.offset = 0;
      deck.cue = 0;
      deck.peaks = this.makePeaks(buffer);
      return deck;
    }

    async loadFileOnDeck(deckId, file) {
      const data = await file.arrayBuffer();
      return this.loadArrayBufferOnDeck(deckId, data, file.name);
    }

    async loadBlobOnDeck(deckId, blob, name) {
      const data = await blob.arrayBuffer();
      return this.loadArrayBufferOnDeck(deckId, data, name);
    }

    stopSource(nodes) {
      if (nodes && nodes.source) {
        try { nodes.source.stop(); } catch (e) {}
        try { nodes.source.disconnect(); } catch (e) {}
        nodes.source = null;
      }
    }

    startDeckSource(deckId) {
      const deck = this.decks[deckId];
      const nodes = this.graph.decks[deckId];
      this.stopSource(nodes);
      if (!deck.buffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = deck.buffer;
      src.loop = !!deck.loop;
      src.playbackRate.value = this.deckPlaybackRate(deck);
      src.connect(nodes.input);
      const offset = clamp(deck.offset, 0, Math.max(0, deck.buffer.duration - 0.001));
      src.start(0, offset);
      src.onended = () => {
        if (!deck.loop && deck.playing && nodes.source === src) {
          deck.playing = false;
          deck.offset = deck.buffer.duration;
        }
      };
      nodes.source = src;
      deck.startedAt = this.ctx.currentTime;
      deck.playing = true;
    }

    async playDeck(deckId) {
      await this.ensureContext();
      const deck = this.decks[deckId];
      if (!deck.buffer) return;
      if (deck.offset >= deck.buffer.duration - 0.01) deck.offset = deck.cue || 0;
      this.startDeckSource(deckId);
    }

    pauseDeck(deckId) {
      const deck = this.decks[deckId];
      if (!deck.playing) return;
      deck.offset = this.deckElapsed(deck);
      deck.playing = false;
      if (this.graph) this.stopSource(this.graph.decks[deckId]);
    }

    stopDeck(deckId, keepCue) {
      const deck = this.decks[deckId];
      deck.playing = false;
      deck.offset = keepCue ? deck.offset : (deck.cue || 0);
      if (this.graph) this.stopSource(this.graph.decks[deckId]);
    }

    cueDeck(deckId) {
      const deck = this.decks[deckId];
      if (deck.playing) {
        this.pauseDeck(deckId);
        deck.offset = deck.cue || 0;
      } else {
        deck.cue = deck.offset;
      }
    }

    restartDeck(deckId) {
      const deck = this.decks[deckId];
      const wasPlaying = deck.playing;
      deck.offset = 0;
      deck.cue = 0;
      if (wasPlaying) this.startDeckSource(deckId);
      else if (this.graph) this.stopSource(this.graph.decks[deckId]);
    }

    seekDeck(deckId, ratio) {
      const deck = this.decks[deckId];
      if (!deck.buffer) return;
      const wasPlaying = deck.playing;
      deck.offset = clamp(ratio, 0, 1) * deck.buffer.duration;
      if (wasPlaying) this.startDeckSource(deckId);
    }

    setDeckLoop(deckId, loop) {
      const deck = this.decks[deckId];
      deck.loop = !!loop;
      if (deck.playing) this.startDeckSource(deckId);
    }

    setMasterBpm(bpm) {
      this.masterBpm = clamp(Math.round(bpm), 60, 180);
      this.applyMix();
      Object.keys(this.padLoops).forEach((id) => {
        const loop = this.padLoops[id];
        if (loop && loop.source) {
          loop.source.playbackRate.setTargetAtTime(this.masterBpm / Synth.NATIVE_BPM, this.ctx.currentTime, 0.03);
        }
      });
    }

    tapTempo() {
      const now = performance.now();
      this.tapTimes = this.tapTimes.filter((t) => now - t < 2500);
      this.tapTimes.push(now);
      if (this.tapTimes.length < 2) return this.masterBpm;
      const gaps = [];
      for (let i = 1; i < this.tapTimes.length; i++) gaps.push(this.tapTimes[i] - this.tapTimes[i - 1]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      this.setMasterBpm(clamp(Math.round(60000 / avg), 60, 180));
      return this.masterBpm;
    }

    async togglePad(id) {
      await this.ensureContext();
      const item = Synth.itemById(id);
      if (!item) return;
      if (item.loop) {
        if (this.padLoops[id]) {
          this.stopPadLoop(id);
          return { id, looping: false };
        }
        await this.startPadLoop(id);
        return { id, looping: true };
      }
      await this.playOneShot(id);
      return { id, looping: false, oneShot: true };
    }

    async startPadLoop(id) {
      const rendered = await this.ensureLibraryItem(id);
      this.stopPadLoop(id);
      const src = this.ctx.createBufferSource();
      src.buffer = rendered.buffer;
      src.loop = true;
      src.playbackRate.value = this.masterBpm / Synth.NATIVE_BPM;
      const g = this.ctx.createGain();
      g.gain.value = 0.9;
      src.connect(g);
      g.connect(this.graph.pads);
      src.start(0);
      this.padLoops[id] = { source: src, gain: g };
    }

    stopPadLoop(id) {
      const loop = this.padLoops[id];
      if (!loop) return;
      try { loop.source.stop(); } catch (e) {}
      try { loop.source.disconnect(); } catch (e) {}
      delete this.padLoops[id];
    }

    stopAllPads() {
      Object.keys(this.padLoops).forEach((id) => this.stopPadLoop(id));
    }

    async playOneShot(id) {
      const rendered = await this.ensureLibraryItem(id);
      const src = this.ctx.createBufferSource();
      src.buffer = rendered.buffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.95;
      src.connect(g);
      g.connect(this.graph.pads);
      src.start(0);
      this.oneShots.push(src);
      src.onended = () => {
        this.oneShots = this.oneShots.filter((s) => s !== src);
      };
    }

    captureRecordChunk(left, right) {
      if (!this.recording || !left) return;
      this.recordLeft.push(new Float32Array(left));
      this.recordRight.push(new Float32Array(right || left));
    }

    async ensureRecorderWorklet() {
      if (!this.ctx || !this.ctx.audioWorklet || this._recorderWorkletReady) return !!this._recorderWorkletReady;
      const code = "class DjRecorderProcessor extends AudioWorkletProcessor{process(inputs){const input=inputs[0];if(input&&input[0]){this.port.postMessage({l:input[0],r:input[1]||input[0]});}return true;}}registerProcessor('dj-recorder',DjRecorderProcessor);";
      const url = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
      try {
        await this.ctx.audioWorklet.addModule(url);
        this._recorderWorkletReady = true;
      } catch (e) {
        this._recorderWorkletReady = false;
      }
      try { URL.revokeObjectURL(url); } catch (e) {}
      return !!this._recorderWorkletReady;
    }

    connectScriptProcessorRecorder() {
      const proc = this.ctx.createScriptProcessor(4096, 2, 2);
      const mute = this.ctx.createGain();
      mute.gain.value = 0;
      proc.onaudioprocess = (ev) => {
        const right = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : ev.inputBuffer.getChannelData(0);
        this.captureRecordChunk(ev.inputBuffer.getChannelData(0), right);
      };
      this.graph.limiter.connect(proc);
      proc.connect(mute);
      mute.connect(this.ctx.destination);
      this.graph.recorder = proc;
      this.graph.recorderMute = mute;
      this.graph.recorderKind = "script";
    }

    async startRecording() {
      await this.ensureContext();
      if (!this.ctx || !this.graph || this.recording) return;
      this.recordLeft = [];
      this.recordRight = [];
      const usedWorklet = await this.ensureRecorderWorklet();
      if (usedWorklet) {
        const node = new AudioWorkletNode(this.ctx, "dj-recorder", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        const mute = this.ctx.createGain();
        mute.gain.value = 0;
        node.port.onmessage = (ev) => {
          this.captureRecordChunk(ev.data && ev.data.l, ev.data && ev.data.r);
        };
        this.graph.limiter.connect(node);
        node.connect(mute);
        mute.connect(this.ctx.destination);
        this.graph.recorder = node;
        this.graph.recorderMute = mute;
        this.graph.recorderKind = "worklet";
      } else {
        this.connectScriptProcessorRecorder();
      }
      this.recording = true;
      this.recordStartedAt = this.ctx.currentTime;
    }

    stopRecording() {
      if (!this.recording) return null;
      this.recording = false;
      if (this.graph && this.graph.recorder) {
        try { this.graph.limiter.disconnect(this.graph.recorder); } catch (e) {}
        try { this.graph.recorder.disconnect(); } catch (e) {}
        try { this.graph.recorderMute.disconnect(); } catch (e) {}
        if (this.graph.recorder.port) this.graph.recorder.port.onmessage = null;
        if (this.graph.recorder.onaudioprocess) this.graph.recorder.onaudioprocess = null;
        this.graph.recorder = null;
        this.graph.recorderMute = null;
        this.graph.recorderKind = null;
      }
      if (!this.recordLeft.length) return null;
      const buffer = Wav.interleaveToBuffer(this.ctx, this.recordLeft, this.recordRight, this.ctx.sampleRate);
      const encoded = Wav.encodeWav(buffer, { normalize: true });
      this.recordLeft = [];
      this.recordRight = [];
      return { buffer, encoded };
    }

    recordElapsed() {
      if (!this.recording || !this.ctx) return 0;
      return Math.max(0, this.ctx.currentTime - this.recordStartedAt);
    }

    async playPreview(buffer) {
      await this.ensureContext();
      this.stopPreview();
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.graph.master);
      src.start(0);
      this.previewSource = src;
      src.onended = () => {
        if (this.previewSource === src) this.previewSource = null;
      };
    }

    stopPreview() {
      if (!this.previewSource) return;
      try { this.previewSource.stop(); } catch (e) {}
      this.previewSource = null;
    }

    readLevel(analyser) {
      if (!analyser) return 0;
      const data = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      return clamp(Math.sqrt(sum / data.length) * 2.4, 0, 1);
    }

    meterLoop() {
      if (this.raf) return;
      const tick = () => {
        this.raf = requestAnimationFrame(tick);
        if (this.graph) {
          this.masterLevel = this.readLevel(this.graph.analyser);
          this.deckLevels.A = this.readLevel(this.graph.decks.A.analyser);
          this.deckLevels.B = this.readLevel(this.graph.decks.B.analyser);
        }
        ["A", "B"].forEach((id) => {
          const deck = this.decks[id];
          if (deck.playing && deck.buffer && !deck.loop && this.deckElapsed(deck) >= deck.buffer.duration - 0.01) {
            deck.playing = false;
            deck.offset = deck.buffer.duration;
          }
        });
        if (this.onTick) this.onTick();
      };
      this.raf = requestAnimationFrame(tick);
    }

    snapshotLibraryIds() {
      return Synth.LIBRARY.map((item) => item.id);
    }
  }

  global.DjEngine = DjEngine;
  global.DjAudio = { dbFromGain, equalPower, clamp };
})(window);
