/* Full VSCO 2 CE folder mapping and File System Access loader.
   The 3 GB WAV library stays on the PC. This file only maps names and reads
   chosen files in the browser. */
(function (global) {
  const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const DYN_VEL = { pppp: 1, ppp: 1, pp: 1, p: 2, mp: 3, mf: 4, f: 5, ff: 6, fff: 7 };
  const TIMPANI_MIDI = { 1: 42, 2: 46, 3: 49, 4: 52, 5: 54 };
  const PERC_MIDI = {
    crash: 60,
    susCymbal: 60,
    bassDrum: 36,
    snare: 50,
    triangle: 84,
    gong: 40,
  };
  const IDB_NAME = "michaels-vsco-full-library";
  const IDB_STORE = "handles";
  const IDB_KEY = "vsco-2-ce";
  const MIN_INSTRUMENTS = 12;

  const INSTRUMENT_META = {
    violinSection: { name: "Recorded Violin Section", family: "strings", pan: -0.55, kind: "pitched" },
    violaSection: { name: "Recorded Viola Section", family: "strings", pan: -0.28, kind: "pitched" },
    celloSection: { name: "Recorded Cello Section", family: "strings", pan: 0.22, kind: "pitched" },
    soloViolin: { name: "Recorded Solo Violin", family: "strings", pan: -0.38, kind: "pitched" },
    contrabass: { name: "Recorded Double Bass", family: "strings", pan: 0.48, kind: "pitched" },
    harp: { name: "Recorded Harp", family: "strings", pan: -0.12, kind: "pitched" },
    flute: { name: "Recorded Flute", family: "woodwinds", pan: -0.18, kind: "pitched" },
    oboe: { name: "Recorded Oboe", family: "woodwinds", pan: 0.08, kind: "pitched" },
    clarinet: { name: "Recorded Clarinet", family: "woodwinds", pan: 0.16, kind: "pitched" },
    bassoon: { name: "Recorded Bassoon", family: "woodwinds", pan: 0.28, kind: "pitched" },
    horn: { name: "Recorded French Horn", family: "brass", pan: -0.3, kind: "pitched" },
    trumpet: { name: "Recorded Trumpet", family: "brass", pan: 0.18, kind: "pitched" },
    trombone: { name: "Recorded Trombone", family: "brass", pan: 0.32, kind: "pitched" },
    tuba: { name: "Recorded Tuba", family: "brass", pan: 0.42, kind: "pitched" },
    piano: { name: "Recorded Upright Piano", family: "keys", pan: 0, kind: "pitched" },
    organ: { name: "Recorded Pipe Organ", family: "keys", pan: 0, kind: "pitched" },
    timpani: { name: "Recorded Timpani", family: "percussion", pan: 0.22, kind: "pitched" },
    crash: { name: "Recorded Crash Cymbal", family: "percussion", pan: 0.35, kind: "oneshot" },
    susCymbal: { name: "Recorded Suspended Cymbal", family: "percussion", pan: 0.4, kind: "oneshot" },
    bassDrum: { name: "Recorded Bass Drum", family: "percussion", pan: 0, kind: "oneshot" },
    snare: { name: "Recorded Concert Snare", family: "percussion", pan: -0.08, kind: "oneshot" },
    triangle: { name: "Recorded Triangle", family: "percussion", pan: -0.28, kind: "oneshot" },
    gong: { name: "Recorded Gong", family: "percussion", pan: 0.12, kind: "oneshot" },
  };

  function normalizePath(path) {
    return String(path || "").replace(/\\/g, "/").replace(/^\/+/, "");
  }

  function partsOf(path) {
    return normalizePath(path).split("/").filter(Boolean);
  }

  function lowerParts(path) {
    return partsOf(path).map((part) => part.toLowerCase());
  }

  function scientificMidi(letter, accidental, octave) {
    let pc = NOTE_INDEX[letter.toUpperCase()];
    if (pc == null) return null;
    if (accidental === "#" || accidental === "s") pc += 1;
    if (accidental === "b") pc -= 1;
    return (Number(octave) + 1) * 12 + pc;
  }

  function parseNoteToken(filename) {
    const match = String(filename).match(/(?:^|[_\-])([A-Ga-g])([#s]?)(-?\d)(?=[_.\-]|$)/);
    if (!match) return null;
    return { letter: match[1], accidental: match[2], octave: match[3], raw: match[1] + match[2] + match[3] };
  }

  function parseVelocity(filename) {
    const text = String(filename);
    const dyn = text.match(/_dyn(\d+)/i);
    if (dyn) return Number(dyn[1]);
    const numbered = text.match(/_v(\d+)/i);
    if (numbered) return Number(numbered[1]);
    const named = text.match(/_(pppp|ppp|pp|mp|mf|fff|ff|p|f)(?:_|\.|$)/i);
    if (named) return DYN_VEL[named[1].toLowerCase()] || 1;
    return 1;
  }

  function parseRoundRobin(filename) {
    const text = String(filename).replace(/\.wav$/i, "");
    const named = text.match(/_rr(\d+)/i);
    if (named) return Number(named[1]);
    const trailing = text.match(/_(\d+)$/);
    if (trailing && !/_v\d+$/i.test(text) && !/_dyn\d+$/i.test(text)) return Number(trailing[1]);
    return 1;
  }

  function pitchFor(instrument, articulation, filename) {
    if (instrument === "piano") {
      const match = filename.match(/_(\d{3})\.wav$/i);
      if (!match) return null;
      const index = Number(match[1]);
      if (index === 44) return 108;
      return 21 + 2 * index;
    }
    if (instrument === "organ") {
      const loud = filename.match(/Man3Open_(\d+)/i);
      if (loud) return 35 + Number(loud[1]);
      const quiet = filename.match(/Man3Quiet_(\d+)/i);
      if (quiet) return Number(quiet[1]) - 86;
      return null;
    }
    if (instrument === "timpani") {
      const match = filename.match(/Timpani(\d+)/i);
      return match ? TIMPANI_MIDI[Number(match[1])] || null : null;
    }
    if (PERC_MIDI[instrument]) return PERC_MIDI[instrument];
    const note = parseNoteToken(filename);
    if (!note) return null;
    let midi = scientificMidi(note.letter, note.accidental, note.octave);
    if (midi == null) return null;
    const scientific = instrument === "harp"
      || (instrument === "soloViolin" && (articulation === "sustain" || articulation === "pizzicato"));
    if (!scientific) midi += 12;
    if (instrument === "clarinet" && /F#5/i.test(filename)) midi = 89;
    return midi;
  }

  function classifyPath(path) {
    const parts = lowerParts(path);
    const file = parts[parts.length - 1] || "";
    if (!/\.wav$/i.test(file)) return null;
    const joined = parts.join("/");

    if (joined.indexOf("strings/violin section/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "violinSection", art: "sustain" };
      if (joined.indexOf("/pizz/") >= 0) return { id: "violinSection", art: "pizzicato" };
      if (joined.indexOf("/spic/") >= 0) return { id: "violinSection", art: "spiccato" };
      if (joined.indexOf("/trem/") >= 0) return { id: "violinSection", art: "tremolo" };
    }
    if (joined.indexOf("strings/viola section/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "violaSection", art: "sustain" };
      if (joined.indexOf("/pizz/") >= 0) return { id: "violaSection", art: "pizzicato" };
      if (joined.indexOf("/spic/") >= 0) return { id: "violaSection", art: "spiccato" };
      if (joined.indexOf("/trem/") >= 0) return { id: "violaSection", art: "tremolo" };
    }
    if (joined.indexOf("strings/cello section/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "celloSection", art: "sustain" };
      if (joined.indexOf("/pizzt/") >= 0) return { id: "celloSection", art: "pizzicato" };
      if (joined.indexOf("/spic/") >= 0) return { id: "celloSection", art: "spiccato" };
      if (joined.indexOf("/trem/") >= 0) return { id: "celloSection", art: "tremolo" };
    }
    if (joined.indexOf("strings/solo violin/") >= 0) {
      if (joined.indexOf("/arco vib/") >= 0) return { id: "soloViolin", art: "sustain" };
      if (joined.indexOf("/pizz/") >= 0) return { id: "soloViolin", art: "pizzicato" };
      if (joined.indexOf("/spic/") >= 0) return { id: "soloViolin", art: "spiccato" };
      if (joined.indexOf("/trem/") >= 0) return { id: "soloViolin", art: "tremolo" };
    }
    if (joined.indexOf("strings/solo contrabass/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "contrabass", art: "sustain", prefer: 2 };
      if (joined.indexOf("/susnv/") >= 0) return { id: "contrabass", art: "sustain", prefer: 1 };
      if (joined.indexOf("/pizz/") >= 0) return { id: "contrabass", art: "pizzicato" };
      if (joined.indexOf("/spic/") >= 0) return { id: "contrabass", art: "spiccato" };
      if (joined.indexOf("/trem/") >= 0) return { id: "contrabass", art: "tremolo" };
    }
    if (joined.indexOf("strings/harp/") >= 0) return { id: "harp", art: "sustain" };

    if (joined.indexOf("woodwinds/flute/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "flute", art: "sustain", prefer: 2 };
      if (joined.indexOf("/susnv/") >= 0) return { id: "flute", art: "sustain", prefer: 1 };
      if (joined.indexOf("/stac/") >= 0) return { id: "flute", art: "staccato" };
    }
    if (joined.indexOf("woodwinds/oboe/") >= 0) {
      if (joined.indexOf("/vib/") >= 0) return { id: "oboe", art: "sustain", prefer: 2 };
      if (joined.indexOf("/sus/") >= 0) return { id: "oboe", art: "sustain", prefer: 1 };
      if (joined.indexOf("/stacc/") >= 0) return { id: "oboe", art: "staccato" };
    }
    if (joined.indexOf("woodwinds/clarinet/") >= 0) {
      if (joined.indexOf("/suslong/") >= 0) return { id: "clarinet", art: "sustain" };
      if (joined.indexOf("/stac/") >= 0) return { id: "clarinet", art: "staccato" };
    }
    if (joined.indexOf("woodwinds/bassoon/") >= 0) {
      if (joined.indexOf("/vib/") >= 0) return { id: "bassoon", art: "sustain", prefer: 2 };
      if (joined.indexOf("/sus/") >= 0) return { id: "bassoon", art: "sustain", prefer: 1 };
      if (joined.indexOf("/stac/") >= 0) return { id: "bassoon", art: "staccato" };
    }

    if (joined.indexOf("brass/f horn/") >= 0) {
      if (joined.indexOf("/sus/") >= 0) return { id: "horn", art: "sustain" };
      if (joined.indexOf("/stac/") >= 0) return { id: "horn", art: "staccato" };
      if (joined.indexOf("/mute/") >= 0) return { id: "horn", art: "mute" };
    }
    if (joined.indexOf("brass/trumpet/") >= 0) {
      if (joined.indexOf("/susvib/") >= 0) return { id: "trumpet", art: "sustain", prefer: 2 };
      if (joined.indexOf("/sus/") >= 0 && joined.indexOf("mute") < 0) return { id: "trumpet", art: "sustain", prefer: 1 };
      if (joined.indexOf("/stac/") >= 0) return { id: "trumpet", art: "staccato" };
      if (joined.indexOf("mute") >= 0) return { id: "trumpet", art: "mute" };
    }
    if (joined.indexOf("brass/tenor trombone/") >= 0) {
      if (joined.indexOf("/vib/") >= 0) return { id: "trombone", art: "sustain", prefer: 2 };
      if (joined.indexOf("/sus/") >= 0) return { id: "trombone", art: "sustain", prefer: 1 };
      if (joined.indexOf("/stac/") >= 0) return { id: "trombone", art: "staccato" };
    }
    if (joined.indexOf("brass/tuba/") >= 0) {
      if (joined.indexOf("/sus/") >= 0) return { id: "tuba", art: "sustain" };
      if (joined.indexOf("/stac/") >= 0) return { id: "tuba", art: "staccato" };
    }

    if (joined.indexOf("keys/upright piano/") >= 0) return { id: "piano", art: "sustain" };
    if (joined.indexOf("keys/organ/quiet/") >= 0 && /man3quiet_/i.test(file)) return { id: "organ", art: "sustain", vel: 1 };
    if (joined.indexOf("keys/organ/loud/") >= 0 && /man3open_/i.test(file)) return { id: "organ", art: "sustain", vel: 2 };

    if (joined.indexOf("percussion/timpani/") >= 0 && /_hit_/i.test(file)) return { id: "timpani", art: "hit" };
    if (parts.indexOf("percussion") >= 0 && parts.length >= 2) {
      if (/^cymbal-crash1_/i.test(file)) return { id: "crash", art: "hit" };
      if (/^suscymb1-hit_/i.test(file)) return { id: "susCymbal", art: "hit" };
      if (/^bdrumnewhit_/i.test(file)) return { id: "bassDrum", art: "hit" };
      if (/^snare2-hitsn_/i.test(file)) return { id: "snare", art: "hit" };
      if (/^triangle3-hit_/i.test(file)) return { id: "triangle", art: "hit" };
      if (/^gonghit_/i.test(file)) return { id: "gong", art: "hit" };
    }
    return null;
  }

  function zoneKey(zone) {
    return zone.midi + ":" + zone.vel + ":" + zone.rr;
  }

  function finishArticulation(zones) {
    const midiVals = zones.map((zone) => zone.midi);
    const velVals = zones.map((zone) => zone.vel);
    const rrVals = zones.map((zone) => zone.rr);
    return {
      zones,
      midiMin: Math.min.apply(null, midiVals),
      midiMax: Math.max.apply(null, midiVals),
      velMin: Math.min.apply(null, velVals),
      velMax: Math.max.apply(null, velVals),
      rrMax: Math.max.apply(null, rrVals),
    };
  }

  function mapLibraryFiles(entries) {
    const instruments = {};
    const handles = {};
    let mappedFiles = 0;
    (entries || []).forEach((entry) => {
      const path = normalizePath(entry.path || entry.name);
      const filename = partsOf(path).pop();
      const classified = classifyPath(path);
      if (!classified) return;
      const midi = pitchFor(classified.id, classified.art, filename);
      if (midi == null) return;
      const vel = classified.vel || parseVelocity(filename);
      const rr = parseRoundRobin(filename);
      const file = "full:" + path;
      const meta = INSTRUMENT_META[classified.id];
      if (!instruments[classified.id]) {
        instruments[classified.id] = {
          id: classified.id,
          name: meta.name,
          family: meta.family,
          pan: meta.pan,
          kind: meta.kind,
          articulations: {},
        };
      }
      const arts = instruments[classified.id].articulations;
      if (!arts[classified.art]) arts[classified.art] = { zones: [], prefer: {} };
      const zone = { midi, vel, rr, file, prefer: classified.prefer || 1 };
      const key = zoneKey(zone);
      const existing = arts[classified.art].prefer[key];
      if (existing && existing.prefer > zone.prefer) return;
      arts[classified.art].prefer[key] = zone;
      handles[file] = entry.handle || null;
      mappedFiles += 1;
    });

    Object.keys(instruments).forEach((id) => {
      const arts = instruments[id].articulations;
      Object.keys(arts).forEach((art) => {
        const zones = Object.keys(arts[art].prefer).map((key) => {
          const zone = arts[art].prefer[key];
          return { midi: zone.midi, vel: zone.vel, rr: zone.rr, file: zone.file };
        });
        arts[art] = finishArticulation(zones);
      });
    });

    return {
      instruments,
      handles,
      mappedFiles,
      instrumentCount: Object.keys(instruments).length,
    };
  }

  function looksLikeVscoRoot(names) {
    const set = {};
    (names || []).forEach((name) => { set[String(name).toLowerCase()] = true; });
    return !!(set.brass && set.strings && set.woodwinds);
  }

  async function listNames(dir) {
    const names = [];
    for await (const entry of dir.entries()) names.push(entry[0]);
    return names;
  }

  async function findLibraryRoot(dir, depth) {
    if (!dir) return null;
    const names = await listNames(dir);
    if (looksLikeVscoRoot(names)) return dir;
    if ((depth || 0) >= 3) return null;
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind !== "directory") continue;
      if (String(name).toLowerCase() === "vsco-2-ce") {
        const nested = await findLibraryRoot(handle, (depth || 0) + 1);
        if (nested) return nested;
      }
    }
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind !== "directory") continue;
      const nested = await findLibraryRoot(handle, (depth || 0) + 1);
      if (nested) return nested;
    }
    return null;
  }

  async function walkWavs(dir, prefix, out) {
    for await (const [name, handle] of dir.entries()) {
      const path = prefix ? prefix + "/" + name : name;
      if (handle.kind === "directory") await walkWavs(handle, path, out);
      else if (/\.wav$/i.test(name)) out.push({ path, name, handle });
    }
    return out;
  }

  async function scanDirectoryHandle(dir) {
    const root = await findLibraryRoot(dir, 0);
    if (!root) {
      return {
        ok: false,
        error: "That folder is not the VSCO-2-CE orchestra library. Choose the VSCO-2-CE folder, or the folder that contains it.",
      };
    }
    const files = await walkWavs(root, "", []);
    const mapped = mapLibraryFiles(files);
    if (mapped.instrumentCount < MIN_INSTRUMENTS) {
      return {
        ok: false,
        error: "That folder is not the VSCO-2-CE orchestra library. Choose the VSCO-2-CE folder, or the folder that contains it.",
        mapped,
      };
    }
    return {
      ok: true,
      rootName: root.name,
      mapped,
      wavCount: files.length,
    };
  }

  function isIPhoneLike() {
    const ua = String((global.navigator && navigator.userAgent) || "");
    if (/iPhone|iPod/i.test(ua)) return true;
    if (/iPad/i.test(ua)) return true;
    if (global.navigator && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
    return false;
  }

  function canUseFolderPicker() {
    if (isIPhoneLike()) return false;
    return typeof global.showDirectoryPicker === "function";
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB is not available"));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Could not open library storage"));
    });
  }

  async function rememberHandle(handle) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  async function loadRememberedHandle() {
    try {
      const db = await openDb();
      const handle = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return handle;
    } catch (err) {
      return null;
    }
  }

  async function queryHandlePermission(handle) {
    if (!handle || typeof handle.queryPermission !== "function") return "granted";
    return handle.queryPermission({ mode: "read" });
  }

  async function requestHandlePermission(handle) {
    if (!handle) return "denied";
    if (typeof handle.requestPermission === "function") {
      return handle.requestPermission({ mode: "read" });
    }
    return queryHandlePermission(handle);
  }

  async function readFileHandle(handle) {
    const file = await handle.getFile();
    return file.arrayBuffer();
  }

  function buildManifest(mapped, webManifest) {
    const instruments = {};
    const webInstruments = (webManifest && webManifest.instruments) || {};
    Object.keys(webInstruments).forEach((id) => {
      instruments[id] = webInstruments[id];
    });
    Object.keys(mapped.instruments || {}).forEach((id) => {
      const full = mapped.instruments[id];
      const web = webInstruments[id] || {};
      instruments[id] = {
        id,
        name: web.name || full.name,
        family: web.family || full.family,
        pan: web.pan != null ? web.pan : full.pan,
        kind: web.kind || full.kind,
        articulations: full.articulations,
      };
    });
    return {
      library: "VSCO 2 Community Edition (full PC library)",
      source: "https://github.com/sgossner/VSCO-2-CE",
      license: "CC0-1.0",
      format: "wav",
      sampleRate: 44100,
      ir: webManifest && webManifest.ir,
      instruments,
      fileCount: mapped.mappedFiles,
      fullLibrary: true,
    };
  }

  global.StudioVscoFull = {
    INSTRUMENT_META,
    MIN_INSTRUMENTS,
    normalizePath,
    parseNoteToken,
    parseVelocity,
    parseRoundRobin,
    pitchFor,
    classifyPath,
    mapLibraryFiles,
    looksLikeVscoRoot,
    findLibraryRoot,
    scanDirectoryHandle,
    isIPhoneLike,
    canUseFolderPicker,
    rememberHandle,
    loadRememberedHandle,
    queryHandlePermission,
    requestHandlePermission,
    readFileHandle,
    buildManifest,
  };
})(window);
