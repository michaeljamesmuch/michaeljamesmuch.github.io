(function () {
  const engine = new MixerEngine();
  const { PRESETS, PRESET_ORDER } = window.StudioPatterns;
  const SAVE_KEY = "michaels-studio-mixer-saves";

  const els = {
    presetRow: document.getElementById("presetRow"),
    channelRack: document.getElementById("channelRack"),
    btnPlay: document.getElementById("btnPlay"),
    btnPause: document.getElementById("btnPause"),
    btnStop: document.getElementById("btnStop"),
    btnLoop: document.getElementById("btnLoop"),
    barBeat: document.getElementById("barBeat"),
    clockReadout: document.getElementById("clockReadout"),
    flashToggle: document.getElementById("flashToggle"),
    cutFlash: document.getElementById("cutFlash"),
    btnMasterSync: document.getElementById("btnMasterSync"),
    masterBpm: document.getElementById("masterBpm"),
    masterBpmValue: document.getElementById("masterBpmValue"),
    masterBpmDown: document.getElementById("masterBpmDown"),
    masterBpmUp: document.getElementById("masterBpmUp"),
    masterVol: document.getElementById("masterVol"),
    masterVolValue: document.getElementById("masterVolValue"),
    masterVolDown: document.getElementById("masterVolDown"),
    masterVolUp: document.getElementById("masterVolUp"),
    masterVuFill: document.getElementById("masterVuFill"),
    playStateChip: document.getElementById("playStateChip"),
    masterBpmChip: document.getElementById("masterBpmChip"),
    btnAddTrack: document.getElementById("btnAddTrack"),
    hiddenFile: document.getElementById("hiddenFile"),
    mixName: document.getElementById("mixName"),
    btnSaveMix: document.getElementById("btnSaveMix"),
    savedMixes: document.getElementById("savedMixes"),
    btnLoadMix: document.getElementById("btnLoadMix"),
    btnDeleteMix: document.getElementById("btnDeleteMix"),
    mixStatus: document.getElementById("mixStatus"),
    btnExport: document.getElementById("btnExport"),
    exportStatus: document.getElementById("exportStatus"),
    dur41: document.getElementById("dur41"),
    dur70: document.getElementById("dur70"),
  };

  let pendingTrackId = null;
  let lastBeatIndex = -1;

  function volLabel(gain) {
    return Math.round(gain * 100) + "% · " + StudioAudio.dbFromGain(gain);
  }

  function loadSaves() {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }

  function storeSaves(list) {
    localStorage.setItem(SAVE_KEY, JSON.stringify(list));
  }

  function refreshSavedSelect() {
    const saves = loadSaves();
    els.savedMixes.innerHTML = "";
    if (!saves.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No saved mixes yet";
      els.savedMixes.appendChild(opt);
      return;
    }
    saves.forEach((s, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = s.name;
      els.savedMixes.appendChild(opt);
    });
  }

  function renderPresets() {
    els.presetRow.innerHTML = "";
    PRESET_ORDER.forEach((id) => {
      const preset = PRESETS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn preset" + (engine.presetId === id ? " on" : "");
      btn.textContent = preset.name + " (120 BPM)";
      btn.setAttribute("data-preset", id);
      btn.addEventListener("click", () => {
        const wasPlaying = engine.playing;
        engine.stop();
        engine.setPreset(id);
        syncMasterControls();
        renderPresets();
        renderChannels();
        if (wasPlaying) engine.play();
      });
      els.presetRow.appendChild(btn);
    });
  }

  function channelHtml(track) {
    const bpm = engine.effectiveBpm(track);
    return `
      <article class="channel${track.custom ? " custom" : ""}" data-track="${track.id}">
        <div class="channel-accent" style="background:${track.color}"></div>
        <div class="channel-head">
          <h3>${track.name}</h3>
        </div>
        <p class="role">${track.role}</p>
        <div class="vu" aria-label="${track.name} level meter"><div class="vu-fill" data-vu="${track.id}"></div></div>
        <div class="fader-block">
          <div class="fader-readout">
            <span>Volume</span>
            <strong data-vol-label="${track.id}">${volLabel(track.volume)}</strong>
          </div>
          <div class="desktop-fader">
            <div class="nudge-col">
              <button type="button" class="btn nudge" data-vol-up="${track.id}" aria-label="Increase ${track.name} volume">+</button>
              <button type="button" class="btn nudge" data-vol-down="${track.id}" aria-label="Decrease ${track.name} volume">−</button>
            </div>
            <input type="range" min="0" max="100" step="1" value="${Math.round(track.volume * 100)}" data-vol="${track.id}" aria-label="${track.name} volume fader" />
          </div>
          <div class="mobile-fader">
            <div class="nudge-group">
              <button type="button" class="btn nudge" data-vol-down="${track.id}" aria-label="Decrease ${track.name} volume">−</button>
              <input type="range" min="0" max="100" step="1" value="${Math.round(track.volume * 100)}" data-vol="${track.id}" aria-label="${track.name} volume slider" />
              <button type="button" class="btn nudge" data-vol-up="${track.id}" aria-label="Increase ${track.name} volume">+</button>
            </div>
          </div>
        </div>
        <div class="bpm-block">
          <div class="bpm-readout">
            <span>Track BPM</span>
            <strong data-bpm-label="${track.id}">${bpm}</strong>
          </div>
          <div class="nudge-group">
            <button type="button" class="btn nudge" data-bpm-down="${track.id}" aria-label="Decrease ${track.name} BPM">−</button>
            <input type="range" min="60" max="180" step="1" value="${track.bpm}" data-bpm="${track.id}" aria-label="${track.name} BPM" />
            <button type="button" class="btn nudge" data-bpm-up="${track.id}" aria-label="Increase ${track.name} BPM">+</button>
          </div>
          <div class="lock-row">
            <button type="button" class="btn toggle${track.locked && engine.masterSync ? " on" : ""}" data-lock="${track.id}">
              ${track.locked && engine.masterSync ? "Locked to Master" : "Independent Tempo"}
            </button>
          </div>
        </div>
        <div class="ms-row">
          <button type="button" class="btn mute${track.mute ? " on" : ""}" data-mute="${track.id}" aria-pressed="${track.mute}">M</button>
          <button type="button" class="btn solo${track.solo ? " on" : ""}" data-solo="${track.id}" aria-pressed="${track.solo}">S</button>
        </div>
        <div class="file-row">
          <button type="button" class="btn" data-import="${track.id}">Load WAV/MP3</button>
          ${track.custom ? "" : `<button type="button" class="btn" data-synth="${track.id}">Use Synth</button>`}
        </div>
        <p class="file-name">${track.source === "file" && track.fileName ? "File: " + track.fileName : track.custom ? "No file loaded yet" : "Playing original synth stem"}</p>
      </article>
    `;
  }

  function renderChannels() {
    els.channelRack.innerHTML = engine.tracks.map(channelHtml).join("");
    bindChannelEvents();
  }

  function setTrackVolume(id, pct) {
    const track = engine.tracks.find((t) => t.id === id);
    if (!track) return;
    track.volume = Math.max(0, Math.min(1, pct / 100));
    engine.applyMix();
    document.querySelectorAll(`[data-vol="${id}"]`).forEach((el) => {
      el.value = String(Math.round(track.volume * 100));
    });
    const label = document.querySelector(`[data-vol-label="${id}"]`);
    if (label) label.textContent = volLabel(track.volume);
  }

  function setTrackBpm(id, bpm) {
    const track = engine.tracks.find((t) => t.id === id);
    if (!track) return;
    track.bpm = Math.max(60, Math.min(180, bpm));
    if (engine.masterSync && track.locked) {
      track.locked = false;
    }
    engine.applyMix();
    const label = document.querySelector(`[data-bpm-label="${id}"]`);
    if (label) label.textContent = String(engine.effectiveBpm(track));
    const slider = document.querySelector(`[data-bpm="${id}"]`);
    if (slider) slider.value = String(track.bpm);
    const lockBtn = document.querySelector(`[data-lock="${id}"]`);
    if (lockBtn) {
      const locked = track.locked && engine.masterSync;
      lockBtn.classList.toggle("on", locked);
      lockBtn.textContent = locked ? "Locked to Master" : "Independent Tempo";
    }
  }

  function bindChannelEvents() {
    els.channelRack.querySelectorAll("[data-vol]").forEach((el) => {
      el.addEventListener("input", () => setTrackVolume(el.getAttribute("data-vol"), Number(el.value)));
    });
    els.channelRack.querySelectorAll("[data-vol-up]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-vol-up");
        const track = engine.tracks.find((t) => t.id === id);
        setTrackVolume(id, Math.round(track.volume * 100) + 5);
      });
    });
    els.channelRack.querySelectorAll("[data-vol-down]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-vol-down");
        const track = engine.tracks.find((t) => t.id === id);
        setTrackVolume(id, Math.round(track.volume * 100) - 5);
      });
    });
    els.channelRack.querySelectorAll("[data-bpm]").forEach((el) => {
      el.addEventListener("input", () => setTrackBpm(el.getAttribute("data-bpm"), Number(el.value)));
    });
    els.channelRack.querySelectorAll("[data-bpm-up]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-bpm-up");
        const track = engine.tracks.find((t) => t.id === id);
        setTrackBpm(id, track.bpm + 1);
      });
    });
    els.channelRack.querySelectorAll("[data-bpm-down]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-bpm-down");
        const track = engine.tracks.find((t) => t.id === id);
        setTrackBpm(id, track.bpm - 1);
      });
    });
    els.channelRack.querySelectorAll("[data-lock]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-lock");
        const track = engine.tracks.find((t) => t.id === id);
        track.locked = !track.locked;
        if (track.locked && !engine.masterSync) engine.masterSync = true;
        syncMasterControls();
        renderChannels();
        engine.applyMix();
      });
    });
    els.channelRack.querySelectorAll("[data-mute]").forEach((el) => {
      el.addEventListener("click", () => {
        const track = engine.tracks.find((t) => t.id === el.getAttribute("data-mute"));
        track.mute = !track.mute;
        engine.applyMix();
        renderChannels();
      });
    });
    els.channelRack.querySelectorAll("[data-solo]").forEach((el) => {
      el.addEventListener("click", () => {
        const track = engine.tracks.find((t) => t.id === el.getAttribute("data-solo"));
        track.solo = !track.solo;
        engine.applyMix();
        renderChannels();
      });
    });
    els.channelRack.querySelectorAll("[data-import]").forEach((el) => {
      el.addEventListener("click", () => {
        pendingTrackId = el.getAttribute("data-import");
        els.hiddenFile.value = "";
        els.hiddenFile.click();
      });
    });
    els.channelRack.querySelectorAll("[data-synth]").forEach((el) => {
      el.addEventListener("click", () => {
        engine.useSynth(el.getAttribute("data-synth"));
        renderChannels();
      });
    });
  }

  function syncMasterControls() {
    els.masterBpm.value = String(engine.masterBpm);
    els.masterBpmValue.textContent = String(engine.masterBpm);
    els.masterBpmChip.textContent = engine.masterBpm + " BPM";
    els.masterVol.value = String(Math.round(engine.masterVolume * 100));
    els.masterVolValue.textContent = volLabel(engine.masterVolume);
    els.btnMasterSync.classList.toggle("on", engine.masterSync);
    els.btnMasterSync.setAttribute("aria-pressed", String(engine.masterSync));
    els.btnMasterSync.textContent = engine.masterSync ? "Sync Lock On" : "Sync Lock Off";
    els.btnLoop.classList.toggle("on", engine.loop);
    els.btnLoop.textContent = engine.loop ? "Loop On" : "Loop Off";
    els.btnLoop.setAttribute("aria-pressed", String(engine.loop));
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return m + ":" + r.toFixed(1).padStart(4, "0");
  }

  function updateTransportUi() {
    const playing = engine.playing;
    els.playStateChip.textContent = playing ? "Playing" : engine.paused ? "Paused" : "Stopped";
    els.playStateChip.classList.toggle("live", playing);
    const elapsed = engine.ctx ? engine.elapsed() : 0;
    els.clockReadout.textContent = formatTime(elapsed);
    const beatDur = 60 / engine.masterBpm;
    const beatIndex = Math.floor(elapsed / beatDur);
    const bar = Math.floor(beatIndex / 4) + 1;
    const beat = (beatIndex % 4) + 1;
    els.barBeat.textContent = "Bar " + bar + " · Beat " + beat;
    const flashOn = els.flashToggle.checked && playing;
    if (flashOn && beatIndex !== lastBeatIndex) {
      lastBeatIndex = beatIndex;
      els.cutFlash.classList.add("pulse");
      setTimeout(() => els.cutFlash.classList.remove("pulse"), Math.min(180, beatDur * 350));
    }
    if (!playing) {
      els.cutFlash.classList.remove("pulse");
      lastBeatIndex = -1;
    }
    els.masterVuFill.style.width = Math.round((engine.masterLevel || 0) * 100) + "%";
    engine.tracks.forEach((track) => {
      const fill = document.querySelector(`[data-vu="${track.id}"]`);
      if (fill) fill.style.width = Math.round((engine.levels[track.id] || 0) * 100) + "%";
    });
  }

  engine.onTick = updateTransportUi;

  els.btnPlay.addEventListener("click", () => engine.play());
  els.btnPause.addEventListener("click", () => engine.pause());
  els.btnStop.addEventListener("click", () => engine.stop());
  els.btnLoop.addEventListener("click", () => {
    engine.loop = !engine.loop;
    syncMasterControls();
  });

  els.btnMasterSync.addEventListener("click", () => {
    engine.masterSync = !engine.masterSync;
    if (engine.masterSync) engine.tracks.forEach((t) => { t.locked = true; });
    syncMasterControls();
    renderChannels();
    engine.applyMix();
  });

  function setMasterBpm(bpm) {
    engine.masterBpm = Math.max(60, Math.min(180, bpm));
    syncMasterControls();
    engine.tracks.forEach((t) => {
      const label = document.querySelector(`[data-bpm-label="${t.id}"]`);
      if (label) label.textContent = String(engine.effectiveBpm(t));
    });
    engine.applyMix();
  }

  els.masterBpm.addEventListener("input", () => setMasterBpm(Number(els.masterBpm.value)));
  els.masterBpmDown.addEventListener("click", () => setMasterBpm(engine.masterBpm - 1));
  els.masterBpmUp.addEventListener("click", () => setMasterBpm(engine.masterBpm + 1));

  function setMasterVol(pct) {
    engine.masterVolume = Math.max(0, Math.min(1, pct / 100));
    els.masterVol.value = String(Math.round(engine.masterVolume * 100));
    els.masterVolValue.textContent = volLabel(engine.masterVolume);
    engine.applyMix();
  }
  els.masterVol.addEventListener("input", () => setMasterVol(Number(els.masterVol.value)));
  els.masterVolDown.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) - 5));
  els.masterVolUp.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) + 5));

  els.btnAddTrack.addEventListener("click", () => {
    engine.addCustomTrack();
    renderChannels();
  });

  els.hiddenFile.addEventListener("change", async () => {
    const file = els.hiddenFile.files && els.hiddenFile.files[0];
    if (!file || !pendingTrackId) return;
    try {
      await engine.loadFileOnTrack(pendingTrackId, file);
      renderChannels();
    } catch (err) {
      alert("Could not load that audio file. Please try a WAV or MP3.");
    }
  });

  els.btnSaveMix.addEventListener("click", () => {
    const name = (els.mixName.value || "").trim() || "My Mix";
    const saves = loadSaves();
    saves.push({ name, snap: engine.snapshot(), savedAt: Date.now() });
    storeSaves(saves);
    refreshSavedSelect();
    els.mixStatus.textContent = "Saved “" + name + "” on this device.";
  });

  els.btnLoadMix.addEventListener("click", () => {
    const saves = loadSaves();
    const idx = Number(els.savedMixes.value);
    if (!saves[idx]) {
      els.mixStatus.textContent = "Choose a saved mix first.";
      return;
    }
    engine.restoreSnapshot(saves[idx].snap);
    syncMasterControls();
    renderPresets();
    renderChannels();
    els.mixStatus.textContent = "Loaded “" + saves[idx].name + "”.";
  });

  els.btnDeleteMix.addEventListener("click", () => {
    const saves = loadSaves();
    const idx = Number(els.savedMixes.value);
    if (!saves[idx]) return;
    const name = saves[idx].name;
    saves.splice(idx, 1);
    storeSaves(saves);
    refreshSavedSelect();
    els.mixStatus.textContent = "Deleted “" + name + "”.";
  });

  function setDuration(sec) {
    engine.exportDuration = sec;
    els.dur41.classList.toggle("on", sec === 41);
    els.dur70.classList.toggle("on", sec === 70);
  }
  els.dur41.addEventListener("click", () => setDuration(41));
  els.dur70.addEventListener("click", () => setDuration(70));

  els.btnExport.addEventListener("click", async () => {
    els.exportStatus.textContent = "Rendering your mix…";
    els.btnExport.disabled = true;
    try {
      const result = await engine.renderWav(engine.exportDuration);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(result.blob);
      a.download = "michaels-studio-mix-" + engine.exportDuration + "s.wav";
      a.click();
      els.exportStatus.textContent = "Downloaded a " + result.duration.toFixed(1) + "s WAV. Peak was normalized for clean playback.";
      window.__lastExport = result;
    } catch (err) {
      console.error(err);
      els.exportStatus.textContent = "Export failed. Try again after pressing Play once.";
    } finally {
      els.btnExport.disabled = false;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target === document.body) {
      e.preventDefault();
      if (engine.playing) engine.pause();
      else engine.play();
    }
  });

  renderPresets();
  renderChannels();
  syncMasterControls();
  refreshSavedSelect();
  updateTransportUi();

  window.StudioMixer = {
    engine,
    play: () => engine.play(),
    pause: () => engine.pause(),
    stop: () => engine.stop(),
    setPreset: (id) => {
      engine.setPreset(id);
      syncMasterControls();
      renderPresets();
      renderChannels();
    },
    setTrackVolume,
    setTrackBpm,
    exportWav: (sec) => engine.renderWav(sec || engine.exportDuration),
    getLevels: () => ({ master: engine.masterLevel, tracks: { ...engine.levels }, playing: engine.playing }),
    snapshot: () => engine.snapshot(),
  };
})();
