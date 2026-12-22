/* Song Studio playback, iOS unlock, render, and export. */
(function (global) {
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

  class SongPlayer {
    constructor() {
      this.ctx = null;
      this.graph = null;
      this.source = null;
      this.buffer = null;
      this.playing = false;
      this.startedAt = 0;
      this.offset = 0;
      this.masterVolume = 0.85;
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
      return this.ctx;
    }

    async ensureContext() {
      this.unlockAudioSync();
      if (this.ctx && this.ctx.state !== "running") {
        try {
          await this.ctx.resume();
        } catch (e) {}
      }
    }

    buildLiveGraph() {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = this.masterVolume;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 3;
      comp.attack.value = 0.008;
      comp.release.value = 0.16;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.graph = { master, comp };
    }

    stop() {
      if (this.source) {
        try { this.source.stop(); } catch (e) {}
        try { this.source.disconnect(); } catch (e) {}
      }
      this.source = null;
      this.playing = false;
      this.offset = 0;
    }

    async playBuffer(buffer) {
      await this.ensureContext();
      this.stop();
      this.buffer = buffer;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.graph.master);
      src.onended = () => {
        if (this.source === src) {
          this.playing = false;
          this.source = null;
        }
      };
      src.start(0);
      this.source = src;
      this.playing = true;
      this.startedAt = this.ctx.currentTime;
    }

    async render(song, opts) {
      return SongSynth.renderSong(song, opts);
    }

    async renderWav(song, opts) {
      const buffer = await this.render(song, opts);
      const encoded = SongWav.encodeWav(buffer, { normalize: true });
      encoded.audio = buffer;
      return encoded;
    }

    async renderStems(song) {
      const stems = {};
      for (let i = 0; i < SongCompose.LAYER_IDS.length; i++) {
        const id = SongCompose.LAYER_IDS[i];
        const buffer = await this.render(song, { soloLayer: id });
        stems[id] = SongWav.encodeWav(buffer, { normalize: true });
      }
      return stems;
    }
  }

  global.SongPlayer = SongPlayer;
})(window);
