/* Shared VSCO 2 CE recorded-orchestra sampler for Mixer, DJ Studio, and Song Studio. */
(function (global) {
  const VOICE_TO_INSTRUMENT = {
    recViolin: "violinSection",
    recViola: "violaSection",
    recCello: "celloSection",
    recSoloViolin: "soloViolin",
    recBass: "contrabass",
    recHarp: "harp",
    recFlute: "flute",
    recOboe: "oboe",
    recClarinet: "clarinet",
    recBassoon: "bassoon",
    recHorn: "horn",
    recTrumpet: "trumpet",
    recTrombone: "trombone",
    recTuba: "tuba",
    recPiano: "piano",
    recOrgan: "organ",
    recTimpani: "timpani",
    recAmbViolin: "violinSection",
    recAmbCello: "celloSection",
    recAmbFlute: "flute",
    recAmbHorn: "horn",
    recAmbOrgan: "organ",
    violinSection: "violinSection",
    violaSection: "violaSection",
    celloSection: "celloSection",
    soloViolin: "soloViolin",
    contrabass: "contrabass",
    harp: "harp",
    flute: "flute",
    oboe: "oboe",
    clarinet: "clarinet",
    bassoon: "bassoon",
    horn: "horn",
    trumpet: "trumpet",
    trombone: "trombone",
    tuba: "tuba",
    piano: "piano",
    organ: "organ",
    timpani: "timpani",
    crash: "crash",
    susCymbal: "susCymbal",
    bassDrum: "bassDrum",
    snare: "snare",
    triangle: "triangle",
    gong: "gong",
  };

  const SHORT_ARTS = { pizzicato: true, spiccato: true, staccato: true, hit: true };
  const state = {
    baseUrl: null,
    manifest: null,
    webManifest: null,
    manifestPromise: null,
    raw: {},
    decoded: typeof WeakMap === "function" ? new WeakMap() : null,
    decodedFallback: {},
    loading: {},
    rr: {},
    reverbAmount: 0.28,
    articulation: "auto",
    humanize: true,
    libraryMode: "web",
    fullHandles: {},
    fullInstrumentCount: 0,
    fallbackInstruments: {},
  };

  function samplesBase() {
    if (state.baseUrl) return state.baseUrl;
    const scripts = document.getElementsByTagName("script");
    for (let i = 0; i < scripts.length; i++) {
      const src = scripts[i].src || "";
      if (src.indexOf("orchestra.js") >= 0) {
        state.baseUrl = src.replace(/orchestra\.js(?:\?.*)?$/, "");
        return state.baseUrl;
      }
    }
    state.baseUrl = "../samples/";
    return state.baseUrl;
  }

  function instrumentId(voice) {
    return VOICE_TO_INSTRUMENT[voice] || null;
  }

  function isRecordedVoice(voice) {
    return !!instrumentId(voice);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  async function loadManifest() {
    if (state.manifest) return state.manifest;
    if (state.manifestPromise) return state.manifestPromise;
    state.manifestPromise = fetch(samplesBase() + "manifest.json").then((res) => {
      if (!res.ok) throw new Error("Could not load orchestra manifest");
      return res.json();
    }).then((json) => {
      state.webManifest = json;
      if (state.libraryMode !== "full") state.manifest = json;
      return state.manifest;
    });
    return state.manifestPromise;
  }

  function decodedMap(ctx) {
    if (!ctx) return state.decodedFallback;
    if (!state.decoded) return state.decodedFallback;
    let map = state.decoded.get(ctx);
    if (!map) {
      map = {};
      state.decoded.set(ctx, map);
    }
    return map;
  }

  function clearSampleCaches() {
    state.raw = {};
    state.loading = {};
    state.decodedFallback = {};
    state.decoded = typeof WeakMap === "function" ? new WeakMap() : null;
    state.fallbackInstruments = {};
  }

  function isFullFile(rel) {
    return String(rel || "").indexOf("full:") === 0;
  }

  async function fetchRaw(rel) {
    if (state.raw[rel]) return state.raw[rel];
    if (isFullFile(rel)) {
      const handle = state.fullHandles[rel];
      if (!handle) throw new Error("Missing sample " + rel);
      const Full = global.StudioVscoFull;
      const buf = Full && Full.readFileHandle ? await Full.readFileHandle(handle) : await (await handle.getFile()).arrayBuffer();
      state.raw[rel] = buf;
      return buf;
    }
    const res = await fetch(samplesBase() + "vsco/" + rel.split("/").map(encodeURIComponent).join("/"));
    if (!res.ok) throw new Error("Missing sample " + rel);
    const buf = await res.arrayBuffer();
    state.raw[rel] = buf;
    return buf;
  }

  async function decodeRel(ctx, rel) {
    const map = decodedMap(ctx);
    if (map[rel]) return map[rel];
    const raw = await fetchRaw(rel);
    const copy = raw.slice(0);
    const buffer = await ctx.decodeAudioData(copy);
    map[rel] = buffer;
    return buffer;
  }

  function instrumentFiles(inst) {
    const files = [];
    Object.keys(inst.articulations || {}).forEach((art) => {
      (inst.articulations[art].zones || []).forEach((zone) => files.push(zone.file));
    });
    return files;
  }

  async function loadInstrumentFiles(inst, ctx) {
    const files = instrumentFiles(inst);
    await Promise.all(files.map((file) => fetchRaw(file).then((raw) => {
      if (!ctx) return raw;
      return decodeRel(ctx, file);
    })));
    return inst;
  }

  async function fallbackInstrumentToWeb(id) {
    await loadManifest();
    const webInst = state.webManifest && state.webManifest.instruments[id];
    if (!webInst || !state.manifest) return null;
    state.manifest.instruments[id] = webInst;
    state.fallbackInstruments[id] = true;
    return webInst;
  }

  async function ensureInstrument(voiceOrId, ctx) {
    const id = instrumentId(voiceOrId) || voiceOrId;
    const manifest = await loadManifest();
    let inst = manifest.instruments[id];
    if (!inst) return null;
    if (state.loading[id]) await state.loading[id];
    inst = state.manifest.instruments[id];
    state.loading[id] = loadInstrumentFiles(inst, ctx).catch(async (err) => {
      if (state.libraryMode === "full" && !state.fallbackInstruments[id]) {
        const webInst = await fallbackInstrumentToWeb(id);
        if (webInst) return loadInstrumentFiles(webInst, ctx);
      }
      throw err;
    });
    try {
      await state.loading[id];
    } finally {
      delete state.loading[id];
    }
    return state.manifest.instruments[id];
  }

  async function ensureInstruments(ids, ctx) {
    const unique = [];
    (ids || []).forEach((id) => {
      const mapped = instrumentId(id) || id;
      if (mapped && unique.indexOf(mapped) < 0) unique.push(mapped);
    });
    for (let i = 0; i < unique.length; i++) await ensureInstrument(unique[i], ctx);
    if (ctx) await ensureReverb(ctx);
    return unique;
  }

  async function ensureReverb(ctx) {
    const manifest = await loadManifest();
    const rel = (manifest.ir && manifest.ir.file) || "ir/konsa-hall.mp3";
    if (!state.raw[rel]) {
      const res = await fetch(samplesBase() + rel.split("/").map(encodeURIComponent).join("/"));
      if (!res.ok) throw new Error("Missing hall impulse");
      state.raw[rel] = await res.arrayBuffer();
    }
    if (ctx) {
      const map = decodedMap(ctx);
      if (!map[rel]) {
        map[rel] = await ctx.decodeAudioData(state.raw[rel].slice(0));
      }
      return map[rel];
    }
    return state.raw[rel];
  }

  function isReady(voiceOrId, ctx) {
    const id = instrumentId(voiceOrId) || voiceOrId;
    const inst = state.manifest && state.manifest.instruments[id];
    if (!inst) return false;
    const files = instrumentFiles(inst);
    if (!files.length) return false;
    if (!ctx) return files.every((file) => !!state.raw[file]);
    const map = decodedMap(ctx);
    return files.every((file) => !!map[file]);
  }

  function chooseArticulation(inst, requested, duration) {
    const arts = inst.articulations || {};
    const names = Object.keys(arts);
    if (requested && requested !== "auto" && arts[requested]) return requested;
    if (state.articulation && state.articulation !== "auto" && arts[state.articulation]) return state.articulation;
    if (requested && requested !== "auto" && !arts[requested]) {
      if (requested === "tremolo" && arts.sustain) return "sustain";
      if (requested === "mute" && arts.sustain) return "sustain";
    }
    const short = duration != null && duration < 0.28;
    if (short) {
      if (arts.spiccato) return "spiccato";
      if (arts.staccato) return "staccato";
      if (arts.pizzicato) return "pizzicato";
      if (arts.hit) return "hit";
    }
    if (arts.sustain) return "sustain";
    if (arts.hit) return "hit";
    return names[0];
  }

  function nextRoundRobin(key, maxRr) {
    const n = Math.max(1, maxRr || 1);
    const prev = state.rr[key] || 0;
    const next = (prev % n) + 1;
    state.rr[key] = next;
    return next;
  }

  function selectZone(voiceOrId, midi, vel, articulation, opts) {
    const options = opts || {};
    const id = instrumentId(voiceOrId) || voiceOrId;
    const inst = state.manifest && state.manifest.instruments[id];
    if (!inst) return null;
    const artName = chooseArticulation(inst, articulation, options.duration);
    const art = inst.articulations[artName];
    if (!art || !art.zones || !art.zones.length) return null;
    const velocity = clamp(vel == null ? 0.8 : vel, 0.01, 1);
    const velMin = art.velMin;
    const velMax = art.velMax;
    const targetVel = velMin + velocity * (velMax - velMin);
    let bestMidi = art.zones[0].midi;
    let bestDist = Math.abs(bestMidi - midi);
    art.zones.forEach((zone) => {
      const dist = Math.abs(zone.midi - midi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = zone.midi;
      }
    });
    const sameNote = art.zones.filter((zone) => zone.midi === bestMidi);
    let bestVel = sameNote[0].vel;
    let velDist = Math.abs(bestVel - targetVel);
    sameNote.forEach((zone) => {
      const dist = Math.abs(zone.vel - targetVel);
      if (dist < velDist) {
        velDist = dist;
        bestVel = zone.vel;
      }
    });
    const layer = sameNote.filter((zone) => zone.vel === bestVel);
    const rrMax = Math.max.apply(null, layer.map((zone) => zone.rr || 1));
    const rr = options.rr || nextRoundRobin(id + ":" + artName + ":" + bestMidi + ":" + bestVel, rrMax);
    const zone = layer.find((item) => item.rr === rr) || layer[0];
    return {
      instrument: id,
      articulation: artName,
      zone,
      midi: zone.midi,
      vel: zone.vel,
      rr: zone.rr,
      file: zone.file,
      playbackRate: Math.pow(2, (midi - zone.midi) / 12),
      short: !!SHORT_ARTS[artName],
    };
  }

  function humanizeTime() {
    if (!state.humanize) return 0;
    return (Math.random() - 0.5) * 0.018;
  }

  function humanizeGain(vel) {
    const base = 0.55 + clamp(vel, 0, 1) * 0.45;
    if (!state.humanize) return base;
    return base * (0.94 + Math.random() * 0.12);
  }

  function play(ctx, dest, time, midi, duration, vel, voiceOrId, opts) {
    const options = opts || {};
    const id = instrumentId(voiceOrId) || voiceOrId;
    if (!isReady(id, ctx)) return null;
    const picked = selectZone(id, midi, vel, options.articulation, { duration });
    if (!picked) return null;
    const buffer = decodedMap(ctx)[picked.file];
    if (!buffer) return null;
    const inst = state.manifest.instruments[id];
    const when = Math.max(0, time + (options.humanize === false ? 0 : humanizeTime()));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rateJitter = state.humanize && options.humanize !== false ? 1 + (Math.random() - 0.5) * 0.006 : 1;
    src.playbackRate.value = Math.max(0.25, picked.playbackRate * rateJitter);
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const peak = humanizeGain(vel) * (options.gain == null ? 0.9 : options.gain);
    const attack = picked.short ? 0.004 : 0.02;
    const hold = Math.max(0.04, duration || 0.4);
    const release = options.release != null ? options.release : (picked.short ? 0.18 : 0.38);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
    const releaseAt = when + attack + hold;
    gain.gain.setValueAtTime(Math.max(0.0002, peak * 0.92), releaseAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + release);
    src.connect(gain);
    if (pan) {
      pan.pan.value = inst.pan || 0;
      gain.connect(pan);
      pan.connect(dest);
    } else {
      gain.connect(dest);
    }
    src.start(when);
    const stopAt = Math.min(when + buffer.duration / src.playbackRate.value + 0.02, releaseAt + release + 0.04);
    try { src.stop(stopAt); } catch (e) {}
    return { src, gain, pan, stopAt, picked };
  }

  function startHeld(ctx, dest, time, midi, vel, voiceOrId, opts) {
    const played = play(ctx, dest, time, midi, 8, vel, voiceOrId, Object.assign({ release: 0.45, articulation: "sustain" }, opts || {}));
    if (!played) return null;
    return {
      held: true,
      gate: played.gain,
      src: played.src,
      release: function (when) {
        const now = when || ctx.currentTime;
        try {
          played.gain.gain.cancelScheduledValues(now);
          played.gain.gain.setTargetAtTime(0.0001, now, 0.08);
          played.src.stop(now + 0.45);
        } catch (e) {}
      },
    };
  }

  function createAmbientVoice(ctx, dest, voiceId) {
    const id = instrumentId(voiceId);
    if (!id || !isReady(id, ctx)) return null;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 4200;
    filter.Q.value = 0.7;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const inst = state.manifest.instruments[id];
    env.connect(filter);
    if (pan) {
      pan.pan.value = inst.pan || 0;
      filter.connect(pan);
      pan.connect(dest);
    } else {
      filter.connect(dest);
    }
    const picked = selectZone(id, 60, 0.7, "sustain", { duration: 2 });
    const buffer = picked && decodedMap(ctx)[picked.file];
    if (!buffer) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const loopStart = Math.min(0.35, buffer.duration * 0.25);
    const loopEnd = Math.max(loopStart + 0.2, buffer.duration - 0.12);
    src.loopStart = loopStart;
    src.loopEnd = loopEnd;
    src.playbackRate.value = Math.pow(2, (60 - picked.midi) / 12);
    src.connect(env);
    src.start(0);
    return {
      recorded: true,
      voiceId,
      spec: { attack: 0.18 },
      env,
      filter,
      oscs: [],
      extras: [src],
      src,
      zoneMidi: picked.midi,
      baseRate: src.playbackRate.value,
    };
  }

  function applyAmbientTone(nodes, freq) {
    if (!nodes || !nodes.recorded || !nodes.src) return false;
    const midi = 69 + 12 * Math.log2(Math.max(20, freq) / 440);
    const rate = Math.pow(2, (midi - nodes.zoneMidi) / 12);
    nodes.src.playbackRate.setTargetAtTime(Math.max(0.25, rate), nodes.src.context.currentTime, 0.05);
    return true;
  }

  async function attachHall(ctx, dryNode, destination) {
    const buffer = await ensureReverb(ctx);
    const convolver = ctx.createConvolver();
    convolver.buffer = buffer;
    const wet = ctx.createGain();
    wet.gain.value = state.reverbAmount;
    dryNode.connect(convolver);
    convolver.connect(wet);
    wet.connect(destination);
    return { convolver, wet };
  }

  function setReverbAmount(amount) {
    state.reverbAmount = clamp(Number(amount) || 0, 0, 1);
    return state.reverbAmount;
  }

  function setArticulation(name) {
    state.articulation = name || "auto";
    return state.articulation;
  }

  function setHumanize(on) {
    state.humanize = !!on;
  }

  async function applyFullLibrary(scanResult) {
    await loadManifest();
    const Full = global.StudioVscoFull;
    if (!Full) throw new Error("Full library mapper is missing");
    const mapped = scanResult && scanResult.mapped ? scanResult.mapped : scanResult;
    if (!mapped || !mapped.instruments) throw new Error("Full library scan did not return instruments");
    clearSampleCaches();
    state.fullHandles = mapped.handles || {};
    state.fullInstrumentCount = mapped.instrumentCount || Object.keys(mapped.instruments).length;
    state.manifest = Full.buildManifest(mapped, state.webManifest);
    state.libraryMode = "full";
    state.rr = {};
    return {
      mode: "full",
      instrumentCount: state.fullInstrumentCount,
      mappedFiles: mapped.mappedFiles,
    };
  }

  async function useWebSubset() {
    await loadManifest();
    clearSampleCaches();
    state.fullHandles = {};
    state.fullInstrumentCount = 0;
    state.manifest = state.webManifest;
    state.libraryMode = "web";
    state.rr = {};
    return { mode: "web", instrumentCount: Object.keys((state.webManifest && state.webManifest.instruments) || {}).length };
  }

  function getLibraryStatus() {
    return {
      mode: state.libraryMode,
      fullInstrumentCount: state.fullInstrumentCount,
      fallbackInstruments: Object.keys(state.fallbackInstruments),
    };
  }

  function songInstrumentIds(song) {
    const ids = [];
    if (!song || !song.layers) return ids;
    Object.keys(song.layers).forEach((layer) => {
      const inst = song.layers[layer] && song.layers[layer].instrument;
      if (isRecordedVoice(inst)) ids.push(inst);
    });
    if (song.layers.drums && isRecordedVoice(song.layers.drums.instrument)) ids.push(song.layers.drums.instrument);
    if (song.layers.fills && /timpani|crash|gong|brassHit|orch/.test(song.layers.fills.instrument || "")) {
      ids.push("timpani", "crash", "horn", "trumpet");
    }
    return ids;
  }

  global.StudioOrchestra = {
    VOICE_TO_INSTRUMENT,
    samplesBase,
    instrumentId,
    isRecordedVoice,
    loadManifest,
    ensureInstrument,
    ensureInstruments,
    ensureReverb,
    isReady,
    selectZone,
    chooseArticulation,
    play,
    startHeld,
    createAmbientVoice,
    applyAmbientTone,
    attachHall,
    setReverbAmount,
    setArticulation,
    setHumanize,
    songInstrumentIds,
    applyFullLibrary,
    useWebSubset,
    getLibraryStatus,
    getManifest: () => state.manifest,
    getWebManifest: () => state.webManifest,
    getReverbAmount: () => state.reverbAmount,
    getArticulation: () => state.articulation,
    resetRoundRobin: () => { state.rr = {}; },
  };
})(window);
