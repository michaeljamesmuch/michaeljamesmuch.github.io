(function () {
  const engine = new DjEngine();
  const Synth = window.DjSynth;
  const Bridge = window.StudioAudioBridge;
  const TAKES_KEY = "michaels-dj-studio-takes";

  const els = {
    bpmChip: document.getElementById("bpmChip"),
    recordChip: document.getElementById("recordChip"),
    masterBpm: document.getElementById("masterBpm"),
    masterBpmValue: document.getElementById("masterBpmValue"),
    bpmDown: document.getElementById("bpmDown"),
    bpmUp: document.getElementById("bpmUp"),
    btnTapTempo: document.getElementById("btnTapTempo"),
    masterVol: document.getElementById("masterVol"),
    masterVolValue: document.getElementById("masterVolValue"),
    masterVolDown: document.getElementById("masterVolDown"),
    masterVolUp: document.getElementById("masterVolUp"),
    masterVuFill: document.getElementById("masterVuFill"),
    crossfader: document.getElementById("crossfader"),
    crossfaderValue: document.getElementById("crossfaderValue"),
    btnCenterXf: document.getElementById("btnCenterXf"),
    bankRow: document.getElementById("bankRow"),
    padGrid: document.getElementById("padGrid"),
    btnStopPads: document.getElementById("btnStopPads"),
    btnRecord: document.getElementById("btnRecord"),
    btnStopRecord: document.getElementById("btnStopRecord"),
    recordClock: document.getElementById("recordClock"),
    recordStatus: document.getElementById("recordStatus"),
    takesList: document.getElementById("takesList"),
    hiddenFile: document.getElementById("hiddenFile"),
    libraryA: document.getElementById("libraryA"),
    libraryB: document.getElementById("libraryB"),
    deckATitle: document.getElementById("deckATitle"),
    deckBTitle: document.getElementById("deckBTitle"),
    platterA: document.getElementById("platterA"),
    platterB: document.getElementById("platterB"),
    waveA: document.getElementById("waveA"),
    waveB: document.getElementById("waveB"),
    vuA: document.getElementById("vuA"),
    vuB: document.getElementById("vuB"),
  };

  let activeBank = "beats";
  let pendingDeck = null;
  let takes = [];
  let previewId = null;

  function volLabel(gain) {
    return Math.round(gain * 100) + "% · " + DjAudio.dbFromGain(gain);
  }

  function formatTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return m + ":" + r.toFixed(1).padStart(4, "0");
  }

  function fillLibrarySelects() {
    const loops = Synth.LIBRARY.filter((item) => item.loop);
    [els.libraryA, els.libraryB].forEach((sel, idx) => {
      sel.innerHTML = loops.map((item) => `<option value="${item.id}">${item.name}</option>`).join("");
      sel.value = idx === 0 ? "houseFour" : "goaAcid";
    });
  }

  function filterLabel(amount) {
    if (amount < 0.48) return "Low-pass " + Math.round((0.48 - amount) / 0.48 * 100) + "%";
    if (amount > 0.52) return "High-pass " + Math.round((amount - 0.52) / 0.48 * 100) + "%";
    return "Flat";
  }

  function xfLabel(v) {
    if (v < 0.46) return "Deck A";
    if (v > 0.54) return "Deck B";
    return "Center";
  }

  function syncMasterUi() {
    els.masterBpm.value = String(engine.masterBpm);
    els.masterBpmValue.textContent = String(engine.masterBpm);
    els.bpmChip.textContent = engine.masterBpm + " BPM";
    els.masterVol.value = String(Math.round(engine.masterVolume * 100));
    els.masterVolValue.textContent = volLabel(engine.masterVolume);
    els.crossfader.value = String(Math.round(engine.crossfader * 100));
    els.crossfaderValue.textContent = xfLabel(engine.crossfader);
  }

  function syncDeckUi(id) {
    const deck = engine.decks[id];
    document.getElementById(id === "A" ? "deckATitle" : "deckBTitle").textContent = deck.name;
    const playBtn = document.querySelector(`[data-play="${id}"]`);
    playBtn.textContent = deck.playing ? "Pause" : "Play";
    const loopBtn = document.querySelector(`[data-loop="${id}"]`);
    loopBtn.classList.toggle("on", !!deck.loop);
    loopBtn.textContent = deck.loop ? "Loop On" : "Loop Off";
    loopBtn.setAttribute("aria-pressed", String(!!deck.loop));
    const syncBtn = document.querySelector(`[data-sync="${id}"]`);
    syncBtn.classList.toggle("on", !!deck.sync);
    syncBtn.setAttribute("aria-pressed", String(!!deck.sync));
    syncBtn.textContent = deck.sync ? "Sync to Master BPM" : "Independent Rate";
    document.querySelector(`[data-rate="${id}"]`).value = String(Math.round(deck.rate * 100));
    document.querySelector(`[data-rate-label="${id}"]`).textContent = Math.round(deck.rate * 100) + "%";
    document.querySelector(`[data-vol="${id}"]`).value = String(Math.round(deck.volume * 100));
    document.querySelector(`[data-vol-label="${id}"]`).textContent = Math.round(deck.volume * 100) + "%";
    document.querySelector(`[data-filter="${id}"]`).value = String(Math.round(deck.filter * 100));
    document.querySelector(`[data-filter-label="${id}"]`).textContent = filterLabel(deck.filter);
    ["low", "mid", "high"].forEach((band) => {
      const key = band === "low" ? "eqLow" : band === "mid" ? "eqMid" : "eqHigh";
      document.querySelector(`[data-eq="${id}-${band}"]`).value = String(deck[key]);
      document.querySelector(`[data-eq-label="${id}-${band}"]`).textContent = deck[key] + " dB";
    });
    drawPlatter(id);
    drawWave(id);
  }

  function drawPlatter(id) {
    const canvas = id === "A" ? els.platterA : els.platterB;
    const deck = engine.decks[id];
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const pos = deck.buffer ? engine.deckElapsed(deck) / deck.buffer.duration : 0;
    const angle = pos * Math.PI * 8;
    ctx.fillStyle = "#161a20";
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = id === "A" ? "#e0a23a" : "#3dcc8a";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(240,195,106,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(w * 0.4, 0);
      ctx.stroke();
    }
    ctx.fillStyle = "#f0c36a";
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#f3efe6";
    ctx.font = "700 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(deck.playing ? "SPIN" : "CUE", cx, cy + 48);
  }

  function drawWave(id) {
    const canvas = id === "A" ? els.waveA : els.waveB;
    const deck = engine.decks[id];
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#101318";
    ctx.fillRect(0, 0, w, h);
    const peaks = deck.peaks || [];
    const mid = h / 2;
    ctx.fillStyle = id === "A" ? "#e0a23a" : "#3dcc8a";
    peaks.forEach((peak, i) => {
      const x = (i / Math.max(1, peaks.length)) * w;
      const ph = Math.max(2, peak * (h * 0.86));
      ctx.fillRect(x, mid - ph / 2, Math.max(1, w / peaks.length - 0.5), ph);
    });
    if (deck.buffer) {
      const x = (engine.deckElapsed(deck) / deck.buffer.duration) * w;
      ctx.fillStyle = "#fff4d2";
      ctx.fillRect(x, 0, 3, h);
    }
  }

  function renderBanks() {
    els.bankRow.innerHTML = "";
    Synth.BANKS.forEach((bank) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn bank" + (activeBank === bank.id ? " on" : "");
      btn.textContent = bank.name;
      btn.setAttribute("data-bank", bank.id);
      btn.addEventListener("click", () => {
        activeBank = bank.id;
        renderBanks();
        renderPads();
      });
      els.bankRow.appendChild(btn);
    });
  }

  function renderPads() {
    els.padGrid.innerHTML = "";
    Synth.bankItems(activeBank).forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pad" + (engine.padLoops[item.id] ? " on" : "");
      btn.style.background = item.color;
      btn.textContent = item.name;
      btn.setAttribute("data-pad", item.id);
      btn.addEventListener("pointerdown", async (ev) => {
        ev.preventDefault();
        engine.unlockAudioSync();
        await engine.togglePad(item.id);
        renderPads();
      });
      els.padGrid.appendChild(btn);
    });
  }

  function loadTakes() {
    try {
      const raw = JSON.parse(localStorage.getItem(TAKES_KEY) || "[]");
      takes = Array.isArray(raw) ? raw : [];
    } catch (e) {
      takes = [];
    }
  }

  function persistTakes() {
    const slim = takes.map((take) => ({
      id: take.id,
      name: take.name,
      createdAt: take.createdAt,
      duration: take.duration,
      wavBase64: take.wavBase64,
    }));
    try {
      localStorage.setItem(TAKES_KEY, JSON.stringify(slim));
    } catch (e) {
      els.recordStatus.textContent = "This take is ready, but the browser could not store every recording on this device.";
    }
  }

  function blobToBase64(blob) {
    return blob.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    });
  }

  function base64ToBlob(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: "audio/wav" });
  }

  async function takeBlob(take) {
    if (take.blob) return take.blob;
    take.blob = base64ToBlob(take.wavBase64);
    return take.blob;
  }

  async function takeBuffer(take) {
    if (take.buffer) return take.buffer;
    await engine.ensureContext();
    const blob = await takeBlob(take);
    take.buffer = await engine.ctx.decodeAudioData((await blob.arrayBuffer()).slice(0));
    return take.buffer;
  }

  function renderTakes() {
    els.takesList.innerHTML = "";
    if (!takes.length) {
      els.takesList.innerHTML = `<p class="hint">No recorded mixes yet. Tap Record Set to capture a performance.</p>`;
      return;
    }
    takes.forEach((take) => {
      const card = document.createElement("article");
      card.className = "take-card";
      card.innerHTML = `
        <h3>${take.name}</h3>
        <p class="hint">${formatTime(take.duration)} · saved on this device</p>
        <div class="take-actions">
          <button type="button" class="btn play" data-take-play="${take.id}">Play</button>
          <button type="button" class="btn" data-take-stop="${take.id}">Stop</button>
          <button type="button" class="btn" data-take-download="${take.id}">Download WAV</button>
          <button type="button" class="btn" data-take-mixer="${take.id}">Send to Studio Mixer</button>
          <button type="button" class="btn" data-take-deck="${take.id}" data-deck="A">Load to Deck A</button>
          <button type="button" class="btn" data-take-deck="${take.id}" data-deck="B">Load to Deck B</button>
          <button type="button" class="btn" data-take-delete="${take.id}">Delete</button>
        </div>
      `;
      els.takesList.appendChild(card);
    });
    els.takesList.querySelectorAll("[data-take-play]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const take = takes.find((t) => t.id === btn.getAttribute("data-take-play"));
        const buffer = await takeBuffer(take);
        await engine.playPreview(buffer);
        previewId = take.id;
        els.recordStatus.textContent = "Playing “" + take.name + "”.";
      });
    });
    els.takesList.querySelectorAll("[data-take-stop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.stopPreview();
        previewId = null;
        els.recordStatus.textContent = "Preview stopped.";
      });
    });
    els.takesList.querySelectorAll("[data-take-download]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const take = takes.find((t) => t.id === btn.getAttribute("data-take-download"));
        const blob = await takeBlob(take);
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = take.name.replace(/[^\w.\-]+/g, "-") + ".wav";
        a.click();
      });
    });
    els.takesList.querySelectorAll("[data-take-mixer]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const take = takes.find((t) => t.id === btn.getAttribute("data-take-mixer"));
        const blob = await takeBlob(take);
        await Bridge.putToMixer({
          name: take.name,
          blob,
          duration: take.duration,
          source: "dj-studio",
        });
        els.recordStatus.textContent = "Sent “" + take.name + "” to Studio Mixer. Open Studio Mixer and tap Import DJ Recording.";
        const jump = document.createElement("a");
        jump.href = "../mixer/";
        jump.className = "btn";
        jump.textContent = "Open Studio Mixer";
        btn.replaceWith(jump);
      });
    });
    els.takesList.querySelectorAll("[data-take-deck]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const take = takes.find((t) => t.id === btn.getAttribute("data-take-deck"));
        const blob = await takeBlob(take);
        await engine.loadBlobOnDeck(btn.getAttribute("data-deck"), blob, take.name);
        syncDeckUi(btn.getAttribute("data-deck"));
        els.recordStatus.textContent = "Loaded “" + take.name + "” onto Deck " + btn.getAttribute("data-deck") + ".";
      });
    });
    els.takesList.querySelectorAll("[data-take-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-take-delete");
        takes = takes.filter((t) => t.id !== id);
        persistTakes();
        renderTakes();
      });
    });
  }

  function updateChrome() {
    els.masterVuFill.style.width = Math.round((engine.masterLevel || 0) * 100) + "%";
    els.vuA.style.width = Math.round((engine.deckLevels.A || 0) * 100) + "%";
    els.vuB.style.width = Math.round((engine.deckLevels.B || 0) * 100) + "%";
    drawPlatter("A");
    drawPlatter("B");
    drawWave("A");
    drawWave("B");
    if (engine.recording) {
      els.recordClock.textContent = formatTime(engine.recordElapsed());
      els.recordChip.textContent = "Recording";
      els.recordChip.classList.add("rec");
    } else {
      els.recordChip.classList.remove("rec");
      if (!previewId) els.recordChip.textContent = "Ready";
    }
    ["A", "B"].forEach((id) => {
      const playBtn = document.querySelector(`[data-play="${id}"]`);
      if (playBtn) playBtn.textContent = engine.decks[id].playing ? "Pause" : "Play";
    });
  }

  engine.onTick = updateChrome;

  function setMasterBpm(bpm) {
    engine.setMasterBpm(bpm);
    syncMasterUi();
  }

  function setMasterVol(pct) {
    engine.masterVolume = Math.max(0, Math.min(1, pct / 100));
    engine.applyMix();
    syncMasterUi();
  }

  els.masterBpm.addEventListener("input", () => setMasterBpm(Number(els.masterBpm.value)));
  els.bpmDown.addEventListener("click", () => setMasterBpm(engine.masterBpm - 1));
  els.bpmUp.addEventListener("click", () => setMasterBpm(engine.masterBpm + 1));
  els.btnTapTempo.addEventListener("click", () => {
    engine.unlockAudioSync();
    setMasterBpm(engine.tapTempo());
  });
  els.masterVol.addEventListener("input", () => setMasterVol(Number(els.masterVol.value)));
  els.masterVolDown.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) - 5));
  els.masterVolUp.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) + 5));
  els.crossfader.addEventListener("input", () => {
    engine.crossfader = Number(els.crossfader.value) / 100;
    engine.applyMix();
    els.crossfaderValue.textContent = xfLabel(engine.crossfader);
  });
  els.btnCenterXf.addEventListener("click", () => {
    engine.crossfader = 0.5;
    engine.applyMix();
    syncMasterUi();
  });

  ["A", "B"].forEach((id) => {
    document.querySelector(`[data-play="${id}"]`).addEventListener("click", async () => {
      engine.unlockAudioSync();
      if (engine.decks[id].playing) engine.pauseDeck(id);
      else await engine.playDeck(id);
      syncDeckUi(id);
    });
    document.querySelector(`[data-cue="${id}"]`).addEventListener("click", () => {
      engine.cueDeck(id);
      if (!engine.decks[id].playing) engine.restartDeck(id);
      syncDeckUi(id);
    });
    document.querySelector(`[data-loop="${id}"]`).addEventListener("click", () => {
      engine.setDeckLoop(id, !engine.decks[id].loop);
      syncDeckUi(id);
    });
    document.querySelector(`[data-sync="${id}"]`).addEventListener("click", () => {
      engine.decks[id].sync = !engine.decks[id].sync;
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-load-lib="${id}"]`).addEventListener("click", async () => {
      const sel = document.querySelector(`[data-library="${id}"]`);
      await engine.loadLibraryOnDeck(id, sel.value);
      syncDeckUi(id);
    });
    document.querySelector(`[data-load-file="${id}"]`).addEventListener("click", () => {
      pendingDeck = id;
      els.hiddenFile.value = "";
      els.hiddenFile.click();
    });
    document.querySelector(`[data-load-bridge="${id}"]`).addEventListener("click", async () => {
      const clip = await Bridge.peekLatest("to-dj");
      if (!clip) {
        els.recordStatus.textContent = "No Studio Mixer or Song Studio clip is waiting. Send a mix from Studio Mixer or a song from Song Studio.";
        return;
      }
      await engine.loadBlobOnDeck(id, clip.blob, clip.name);
      await Bridge.removeClip(clip.id);
      syncDeckUi(id);
      els.recordStatus.textContent = "Loaded “" + clip.name + "” onto Deck " + id + ".";
    });
    document.querySelector(`[data-rate="${id}"]`).addEventListener("input", (ev) => {
      engine.decks[id].rate = Number(ev.target.value) / 100;
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-rate-down="${id}"]`).addEventListener("click", () => {
      engine.decks[id].rate = Math.max(0.5, engine.decks[id].rate - 0.05);
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-rate-up="${id}"]`).addEventListener("click", () => {
      engine.decks[id].rate = Math.min(1.5, engine.decks[id].rate + 0.05);
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-vol="${id}"]`).addEventListener("input", (ev) => {
      engine.decks[id].volume = Number(ev.target.value) / 100;
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-vol-down="${id}"]`).addEventListener("click", () => {
      engine.decks[id].volume = Math.max(0, engine.decks[id].volume - 0.05);
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-vol-up="${id}"]`).addEventListener("click", () => {
      engine.decks[id].volume = Math.min(1, engine.decks[id].volume + 0.05);
      engine.applyMix();
      syncDeckUi(id);
    });
    document.querySelector(`[data-filter="${id}"]`).addEventListener("input", (ev) => {
      engine.decks[id].filter = Number(ev.target.value) / 100;
      engine.applyMix();
      syncDeckUi(id);
    });
    ["low", "mid", "high"].forEach((band) => {
      document.querySelector(`[data-eq="${id}-${band}"]`).addEventListener("input", (ev) => {
        const key = band === "low" ? "eqLow" : band === "mid" ? "eqMid" : "eqHigh";
        engine.decks[id][key] = Number(ev.target.value);
        engine.applyMix();
        syncDeckUi(id);
      });
    });
    const wave = id === "A" ? els.waveA : els.waveB;
    const scrub = (ev) => {
      const rect = wave.getBoundingClientRect();
      const ratio = (ev.clientX - rect.left) / Math.max(1, rect.width);
      engine.seekDeck(id, ratio);
    };
    wave.addEventListener("pointerdown", (ev) => {
      engine.unlockAudioSync();
      wave.setPointerCapture(ev.pointerId);
      scrub(ev);
    });
    wave.addEventListener("pointermove", (ev) => {
      if (!wave.hasPointerCapture(ev.pointerId)) return;
      scrub(ev);
    });
  });

  els.hiddenFile.addEventListener("change", async () => {
    const file = els.hiddenFile.files && els.hiddenFile.files[0];
    if (!file || !pendingDeck) return;
    try {
      await engine.loadFileOnDeck(pendingDeck, file);
      syncDeckUi(pendingDeck);
    } catch (err) {
      alert("Could not load that audio file. Please try WAV, MP3, M4A, or OGG.");
    }
  });

  els.btnStopPads.addEventListener("click", () => {
    engine.stopAllPads();
    renderPads();
  });

  els.btnRecord.addEventListener("click", async () => {
    await engine.ensureContext();
    await engine.startRecording();
    els.btnRecord.classList.add("recording");
    els.btnRecord.textContent = "Recording…";
    els.recordStatus.textContent = "Recording the live master output. Mix the decks, pads, EQ, and crossfader, then tap Stop.";
  });

  els.btnStopRecord.addEventListener("click", async () => {
    const result = engine.stopRecording();
    els.btnRecord.classList.remove("recording");
    els.btnRecord.textContent = "Record Set";
    els.recordClock.textContent = "0:00.0";
    if (!result) {
      els.recordStatus.textContent = "Nothing was captured. Tap Record Set, play some sound, then tap Stop.";
      return;
    }
    const take = {
      id: "take-" + Date.now(),
      name: "DJ Mix " + new Date().toLocaleString(),
      createdAt: Date.now(),
      duration: result.encoded.duration,
      blob: result.encoded.blob,
      buffer: result.buffer,
      wavBase64: await blobToBase64(result.encoded.blob),
    };
    takes.unshift(take);
    persistTakes();
    renderTakes();
    els.recordStatus.textContent = "Saved “" + take.name + "” as a normalized WAV.";
  });

  fillLibrarySelects();
  renderBanks();
  renderPads();
  loadTakes();
  renderTakes();
  syncMasterUi();
  syncDeckUi("A");
  syncDeckUi("B");
  updateChrome();

    Promise.all([
      engine.loadLibraryOnDeck("A", "houseFour").then(() => syncDeckUi("A")).catch(() => {}),
      engine.loadLibraryOnDeck("B", "goaAcid").then(() => syncDeckUi("B")).catch(() => {}),
    ]).then(async () => {
      if (!Bridge) return;
      try {
        const clip = await Bridge.peekLatest("to-dj");
        if (!clip || clip.source !== "song-studio") return;
        await engine.loadBlobOnDeck("A", clip.blob, clip.name);
        await Bridge.removeClip(clip.id);
        syncDeckUi("A");
        els.recordStatus.textContent = "Loaded “" + clip.name + "” from Song Studio onto Deck A.";
      } catch (e) {}
    });
    window.addEventListener("resize", () => {
      drawPlatter("A");
      drawPlatter("B");
      drawWave("A");
      drawWave("B");
    });

  window.DjStudio = {
    engine,
    loadLibraryOnDeck: (deck, id) => engine.loadLibraryOnDeck(deck, id).then(() => { syncDeckUi(deck); return engine.decks[deck]; }),
    playDeck: (deck) => engine.playDeck(deck),
    pauseDeck: (deck) => engine.pauseDeck(deck),
    setCrossfader: (v) => { engine.crossfader = v; engine.applyMix(); syncMasterUi(); },
    togglePad: (id) => engine.togglePad(id),
    stopAllPads: () => engine.stopAllPads(),
    unlockAudioSync: () => engine.unlockAudioSync(),
    startRecording: () => engine.startRecording(),
    stopRecording: () => engine.stopRecording(),
  };
})();
