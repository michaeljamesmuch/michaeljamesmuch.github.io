/* Same-origin IndexedDB bridge between DJ Studio, Studio Mixer, and Song Studio. */
(function (global) {
  const DB_NAME = "michaels-studio-audio-bridge";
  const DB_VERSION = 1;
  const STORE = "clips";

  function uid() {
    return "clip-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB is not available"));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: "id" });
          store.createIndex("direction", "direction", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Could not open audio bridge"));
    });
  }

  function withStore(mode, fn) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      try {
        result = fn(store, tx);
      } catch (err) {
        db.close();
        reject(err);
        return;
      }
      tx.oncomplete = () => {
        db.close();
        resolve(result && result.__req ? result.__req.result : result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error("Audio bridge transaction failed"));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error("Audio bridge transaction aborted"));
      };
    }));
  }

  function requestToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function putClip(direction, payload) {
    const blob = payload && payload.blob;
    if (!blob) throw new Error("A WAV or audio blob is required");
    const record = {
      id: payload.id || uid(),
      direction: direction === "to-dj" ? "to-dj" : "to-mixer",
      name: String((payload && payload.name) || "Studio clip"),
      mime: (payload && payload.mime) || blob.type || "audio/wav",
      duration: Math.max(0, Number(payload && payload.duration) || 0),
      source: String((payload && payload.source) || "studio"),
      createdAt: Date.now(),
      blob,
    };
    await withStore("readwrite", (store) => {
      store.put(record);
    });
    return record;
  }

  async function listClips(direction) {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readonly");
      const store = tx.objectStore(STORE);
      const all = await requestToPromise(store.getAll());
      const wanted = direction === "to-dj" || direction === "to-mixer" ? direction : null;
      return (all || [])
        .filter((clip) => !wanted || clip.direction === wanted)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    } finally {
      db.close();
    }
  }

  async function getClip(id) {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, "readonly");
      return await requestToPromise(tx.objectStore(STORE).get(id));
    } finally {
      db.close();
    }
  }

  async function removeClip(id) {
    await withStore("readwrite", (store) => {
      store.delete(id);
    });
    return true;
  }

  async function peekLatest(direction) {
    const list = await listClips(direction);
    return list[0] || null;
  }

  async function clearDirection(direction) {
    const list = await listClips(direction);
    await withStore("readwrite", (store) => {
      list.forEach((clip) => store.delete(clip.id));
    });
    return list.length;
  }

  async function clearAll() {
    await withStore("readwrite", (store) => {
      store.clear();
    });
    return true;
  }

  function clipToFile(clip) {
    if (!clip || !clip.blob) return null;
    const name = (clip.name || "studio-clip").replace(/[^\w.\-]+/g, "-") + (/\.wav$/i.test(clip.name || "") ? "" : ".wav");
    try {
      return new File([clip.blob], name, { type: clip.mime || "audio/wav" });
    } catch (e) {
      clip.blob.name = name;
      return clip.blob;
    }
  }

  global.StudioAudioBridge = {
    DB_NAME,
    DB_VERSION,
    STORE,
    putToMixer: (payload) => putClip("to-mixer", payload),
    putToDj: (payload) => putClip("to-dj", payload),
    listToMixer: () => listClips("to-mixer"),
    listToDj: () => listClips("to-dj"),
    listClips,
    getClip,
    removeClip,
    peekLatest,
    clearDirection,
    clearAll,
    clipToFile,
  };
})(window);
