(function () {
  const Compose = window.SongCompose;
  const Player = window.SongPlayer;
  const Bridge = window.StudioAudioBridge;
  const SAVE_KEY = "michaels-song-studio-saves";
  const player = new Player();

  const state = {
    genre: "goa",
    blendGenre: "",
    mood: "epic",
    bpm: 140,
    lengthSec: 30,
    seed: Date.now(),
    candidates: [],
    song: null,
    selectedBlockId: null,
    previewId: null,
    rendering: false,
  };

  const els = {
    genreRow: document.getElementById("genreRow"),
    blendSelect: document.getElementById("blendSelect"),
    moodRow: document.getElementById("moodRow"),
    bpmSlider: document.getElementById("bpmSlider"),
    bpmValue: document.getElementById("bpmValue"),
    bpmDown: document.getElementById("bpmDown"),
    bpmUp: document.getElementById("bpmUp"),
    lenSlider: document.getElementById("lenSlider"),
    lenValue: document.getElementById("lenValue"),
    lenDown: document.getElementById("lenDown"),
    lenUp: document.getElementById("lenUp"),
    lengthPresets: document.getElementById("lengthPresets"),
    btnGenerate: document.getElementById("btnGenerate"),
    createStatus: document.getElementById("createStatus"),
    candidateList: document.getElementById("candidateList"),
    editorPanel: document.getElementById("editorPanel"),
    exportPanel: document.getElementById("exportPanel"),
    songTitle: document.getElementById("songTitle"),
    songLength: document.getElementById("songLength"),
    songKey: document.getElementById("songKey"),
    btnPlaySong: document.getElementById("btnPlaySong"),
    btnStopSong: document.getElementById("btnStopSong"),
    blockRow: document.getElementById("blockRow"),
    blockStatus: document.getElementById("blockStatus"),
    layerList: document.getElementById("layerList"),
    btnAddBlock: document.getElementById("btnAddBlock"),
    btnDupBlock: document.getElementById("btnDupBlock"),
    btnDelBlock: document.getElementById("btnDelBlock"),
    btnBlockLeft: document.getElementById("btnBlockLeft"),
    btnBlockRight: document.getElementById("btnBlockRight"),
    btnKeyDown: document.getElementById("btnKeyDown"),
    btnKeyUp: document.getElementById("btnKeyUp"),
    editBpmDown: document.getElementById("editBpmDown"),
    editBpmUp: document.getElementById("editBpmUp"),
    editBpmValue: document.getElementById("editBpmValue"),
    btnExportWav: document.getElementById("btnExportWav"),
    btnExportStems: document.getElementById("btnExportStems"),
    btnSendMixer: document.getElementById("btnSendMixer"),
    btnSendDj: document.getElementById("btnSendDj"),
    exportStatus: document.getElementById("exportStatus"),
    songName: document.getElementById("songName"),
    btnSaveSong: document.getElementById("btnSaveSong"),
    savedSongs: document.getElementById("savedSongs"),
    btnLoadSong: document.getElementById("btnLoadSong"),
    btnDeleteSong: document.getElementById("btnDeleteSong"),
    saveStatus: document.getElementById("saveStatus"),
    bpmChip: document.getElementById("bpmChip"),
    playChip: document.getElementById("playChip"),
  };

  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = Math.round(s % 60);
    return m + ":" + String(r).padStart(2, "0");
  }

  function lengthLabel(sec) {
    if (sec < 60) return sec + " seconds";
    if (sec % 60 === 0) return (sec / 60) + (sec === 60 ? " minute" : " minutes");
    return formatTime(sec);
  }

  function energyMark(energy) {
    if (energy === "low") return "○ Low";
    if (energy === "high") return "● High";
    return "◐ Medium";
  }

  function setPlayChip(text, live) {
    els.playChip.textContent = text;
    els.playChip.classList.toggle("live", !!live);
  }

  function syncCreateUi() {
    els.bpmSlider.value = String(state.bpm);
    els.bpmValue.textContent = state.bpm + " BPM";
    els.bpmChip.textContent = state.bpm + " BPM";
    els.lenSlider.value = String(state.lengthSec);
    els.lenValue.textContent = lengthLabel(state.lengthSec);
    els.genreRow.querySelectorAll("[data-genre]").forEach((btn) => {
      btn.classList.toggle("on", btn.getAttribute("data-genre") === state.genre);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-genre") === state.genre ? "true" : "false");
    });
    els.moodRow.querySelectorAll("[data-mood]").forEach((btn) => {
      btn.classList.toggle("on", btn.getAttribute("data-mood") === state.mood);
      btn.setAttribute("aria-pressed", btn.getAttribute("data-mood") === state.mood ? "true" : "false");
    });
    els.lengthPresets.querySelectorAll("[data-length]").forEach((btn) => {
      btn.classList.toggle("on", Number(btn.getAttribute("data-length")) === state.lengthSec);
    });
    els.blendSelect.value = state.blendGenre;
  }

  function renderChoices() {
    els.genreRow.innerHTML = "";
    Compose.GENRES.forEach((genre) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn choice";
      btn.setAttribute("data-genre", genre.id);
      btn.textContent = genre.name;
      btn.addEventListener("click", () => {
        state.genre = genre.id;
        state.bpm = genre.bpm;
        if (state.blendGenre === genre.id) state.blendGenre = "";
        syncCreateUi();
      });
      els.genreRow.appendChild(btn);
    });

    els.blendSelect.innerHTML = "";
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "No blend";
    els.blendSelect.appendChild(none);
    Compose.GENRES.forEach((genre) => {
      const opt = document.createElement("option");
      opt.value = genre.id;
      opt.textContent = genre.name;
      els.blendSelect.appendChild(opt);
    });
    els.blendSelect.addEventListener("change", () => {
      state.blendGenre = els.blendSelect.value === state.genre ? "" : els.blendSelect.value;
      els.blendSelect.value = state.blendGenre;
    });

    els.moodRow.innerHTML = "";
    Compose.MOODS.forEach((mood) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn choice";
      btn.setAttribute("data-mood", mood.id);
      btn.textContent = mood.mark + " " + mood.name;
      btn.addEventListener("click", () => {
        state.mood = mood.id;
        syncCreateUi();
      });
      els.moodRow.appendChild(btn);
    });

    [15, 30, 60, 120, 180].forEach((sec) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn duration";
      btn.setAttribute("data-length", String(sec));
      btn.textContent = sec < 60 ? sec + "s" : (sec / 60) + " min";
      btn.addEventListener("click", () => {
        state.lengthSec = sec;
        syncCreateUi();
      });
      els.lengthPresets.appendChild(btn);
    });
  }

  function renderCandidates() {
    els.candidateList.innerHTML = "";
    if (!state.candidates.length) {
      const p = document.createElement("p");
      p.className = "hint";
      p.id = "emptyCandidates";
      p.textContent = "No songs yet. Choose a style and tap Generate Songs.";
      els.candidateList.appendChild(p);
      return;
    }
    state.candidates.forEach((song, index) => {
      const card = document.createElement("article");
      card.className = "candidate" + (state.song && state.song.seed === song.seed && state.song.title === song.title ? " selected" : "");
      card.setAttribute("data-candidate", String(index));
      const title = document.createElement("h3");
      title.textContent = (index + 1) + ". " + song.title;
      const meta = document.createElement("p");
      meta.className = "candidate-meta";
      meta.textContent = Compose.genreById(song.genre).name
        + (song.blendGenre ? " + " + Compose.genreById(song.blendGenre).name : "")
        + " · " + Compose.moodById(song.mood).name
        + " · " + song.bpm + " BPM · " + song.keyName
        + " · " + lengthLabel(song.lengthSec)
        + " · " + song.blocks.length + " blocks";
      const actions = document.createElement("div");
      actions.className = "candidate-actions";
      const play = document.createElement("button");
      play.type = "button";
      play.className = "btn play";
      play.textContent = state.previewId === song.seed ? "Stop" : "Play";
      play.addEventListener("click", () => togglePreview(song));
      const select = document.createElement("button");
      select.type = "button";
      select.className = "btn";
      select.textContent = "Select";
      select.addEventListener("click", () => selectSong(song));
      actions.appendChild(play);
      actions.appendChild(select);
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(actions);
      els.candidateList.appendChild(card);
    });
  }

  function renderEditor() {
    const song = state.song;
    if (!song) {
      els.editorPanel.hidden = true;
      els.exportPanel.hidden = true;
      return;
    }
    els.editorPanel.hidden = false;
    els.exportPanel.hidden = false;
    els.songTitle.textContent = song.title;
    els.songLength.textContent = formatTime(song.lengthSec) + " · " + song.lengthSec + "s";
    els.songKey.textContent = song.keyName;
    els.editBpmValue.textContent = song.bpm + " BPM";
    els.bpmChip.textContent = song.bpm + " BPM";
    if (!state.selectedBlockId || !song.blocks.some((b) => b.id === state.selectedBlockId)) {
      state.selectedBlockId = song.blocks[0] && song.blocks[0].id;
    }
    els.blockRow.innerHTML = "";
    song.blocks.forEach((block, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "block-card energy-" + block.energy + (block.id === state.selectedBlockId ? " selected" : "");
      btn.setAttribute("data-block", block.id);
      btn.innerHTML = "<strong>Block " + (index + 1) + "</strong><br>"
        + formatTime(block.start) + "–" + formatTime(block.start + block.duration)
        + "<br>" + block.label
        + "<div class='energy-mark'>" + energyMark(block.energy) + "</div>"
        + (block.id === state.selectedBlockId ? "<div>Selected</div>" : "");
      btn.addEventListener("click", () => {
        state.selectedBlockId = block.id;
        renderEditor();
      });
      els.blockRow.appendChild(btn);
    });
    const selected = song.blocks.find((b) => b.id === state.selectedBlockId);
    els.blockStatus.textContent = selected
      ? "Selected Block " + (selected.index + 1) + " · " + selected.label + " · " + energyMark(selected.energy) + " · " + selected.duration + " seconds."
      : "Select a block to edit it.";
    document.querySelectorAll("#energyRow [data-energy]").forEach((btn) => {
      btn.classList.toggle("on", selected && btn.getAttribute("data-energy") === selected.energy);
    });

    els.layerList.innerHTML = "";
    Compose.LAYER_META.forEach((meta) => {
      const layer = song.layers[meta.id];
      const card = document.createElement("article");
      card.className = "layer-card";
      card.setAttribute("data-layer", meta.id);
      const head = document.createElement("div");
      head.className = "layer-head";
      const name = document.createElement("strong");
      name.textContent = meta.mark + " " + meta.name;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "btn toggle" + (layer.on ? " on" : "");
      toggle.textContent = layer.on ? "On" : "Off";
      toggle.setAttribute("aria-pressed", layer.on ? "true" : "false");
      toggle.addEventListener("click", () => applySong(Compose.setLayer(song, meta.id, { on: !layer.on })));
      head.appendChild(name);
      head.appendChild(toggle);
      const level = document.createElement("label");
      level.className = "slider-label";
      level.innerHTML = "<span>Level " + Math.round(layer.level * 100) + "%</span>";
      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "0";
      slider.max = "100";
      slider.value = String(Math.round(layer.level * 100));
      slider.addEventListener("change", () => applySong(Compose.setLayer(state.song, meta.id, { level: Number(slider.value) / 100 })));
      level.appendChild(slider);
      const inst = document.createElement("label");
      inst.className = "select-label";
      inst.textContent = "Instrument";
      const select = document.createElement("select");
      Compose.INSTRUMENTS[meta.id].forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = item.name;
        if (item.id === layer.instrument) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener("change", () => applySong(Compose.setLayer(state.song, meta.id, { instrument: select.value })));
      inst.appendChild(select);
      card.appendChild(head);
      card.appendChild(level);
      card.appendChild(inst);
      els.layerList.appendChild(card);
    });
  }

  function applySong(song) {
    state.song = song;
    player.stop();
    state.previewId = null;
    setPlayChip("Stopped", false);
    renderEditor();
    renderCandidates();
  }

  async function renderAndPlay(song, preview) {
    player.unlockAudioSync();
    setPlayChip(preview ? "Rendering preview" : "Rendering song", true);
    const buffer = await player.render(song, preview ? { duration: Math.min(12, song.lengthSec) } : undefined);
    await player.playBuffer(buffer);
    state.previewId = preview ? song.seed : "full";
    setPlayChip(preview ? "Playing preview" : "Playing song", true);
    renderCandidates();
    return buffer;
  }

  async function togglePreview(song) {
    if (state.previewId === song.seed && player.playing) {
      player.stop();
      state.previewId = null;
      setPlayChip("Stopped", false);
      renderCandidates();
      return;
    }
    try {
      await renderAndPlay(song, true);
    } catch (err) {
      els.createStatus.textContent = "Could not play that preview. Tap Play again.";
      setPlayChip("Stopped", false);
    }
  }

  function selectSong(song) {
    player.stop();
    state.previewId = null;
    state.song = Compose.cloneSong(song);
    state.selectedBlockId = state.song.blocks[0] && state.song.blocks[0].id;
    els.songName.value = state.song.title.slice(0, 40);
    setPlayChip("Stopped", false);
    renderEditor();
    renderCandidates();
    els.editorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function generate() {
    player.unlockAudioSync();
    player.stop();
    state.previewId = null;
    state.seed = Date.now();
    state.candidates = Compose.generateCandidates({
      genre: state.genre,
      blendGenre: state.blendGenre,
      mood: state.mood,
      bpm: state.bpm,
      lengthSec: state.lengthSec,
      seed: state.seed,
      count: 5,
    });
    els.createStatus.textContent = "Generated " + state.candidates.length + " songs. Tap Play to preview, then Select to edit.";
    setPlayChip("Stopped", false);
    renderCandidates();
  }

  function loadSaves() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }

  function storeSaves(list) {
    localStorage.setItem(SAVE_KEY, JSON.stringify(list));
  }

  function refreshSaved() {
    const saves = loadSaves();
    els.savedSongs.innerHTML = "";
    if (!saves.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No saved songs";
      els.savedSongs.appendChild(opt);
      return;
    }
    saves.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.name;
      opt.textContent = item.name;
      els.savedSongs.appendChild(opt);
    });
  }

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  }

  async function exportCurrent() {
    if (!state.song) return null;
    els.exportStatus.textContent = "Rendering the song to WAV…";
    const result = await player.renderWav(state.song);
    return result;
  }

  els.bpmSlider.addEventListener("input", () => {
    state.bpm = Number(els.bpmSlider.value);
    syncCreateUi();
  });
  els.bpmDown.addEventListener("click", () => { state.bpm = Math.max(60, state.bpm - 1); syncCreateUi(); });
  els.bpmUp.addEventListener("click", () => { state.bpm = Math.min(180, state.bpm + 1); syncCreateUi(); });
  els.lenSlider.addEventListener("input", () => {
    state.lengthSec = Number(els.lenSlider.value);
    syncCreateUi();
  });
  els.lenDown.addEventListener("click", () => { state.lengthSec = Math.max(10, state.lengthSec - 1); syncCreateUi(); });
  els.lenUp.addEventListener("click", () => { state.lengthSec = Math.min(300, state.lengthSec + 1); syncCreateUi(); });
  els.btnGenerate.addEventListener("click", generate);

  document.querySelectorAll("#energyRow [data-energy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.song || !state.selectedBlockId) return;
      applySong(Compose.setBlockEnergy(state.song, state.selectedBlockId, btn.getAttribute("data-energy")));
    });
  });
  els.btnAddBlock.addEventListener("click", () => {
    if (!state.song) return;
    applySong(Compose.addBlock(state.song, state.selectedBlockId));
  });
  els.btnDupBlock.addEventListener("click", () => {
    if (!state.song || !state.selectedBlockId) return;
    applySong(Compose.duplicateBlock(state.song, state.selectedBlockId));
  });
  els.btnDelBlock.addEventListener("click", () => {
    if (!state.song || !state.selectedBlockId) return;
    applySong(Compose.deleteBlock(state.song, state.selectedBlockId));
  });
  els.btnBlockLeft.addEventListener("click", () => {
    if (!state.song || !state.selectedBlockId) return;
    applySong(Compose.moveBlock(state.song, state.selectedBlockId, -1));
  });
  els.btnBlockRight.addEventListener("click", () => {
    if (!state.song || !state.selectedBlockId) return;
    applySong(Compose.moveBlock(state.song, state.selectedBlockId, 1));
  });
  els.btnKeyDown.addEventListener("click", () => {
    if (state.song) applySong(Compose.nudgeKey(state.song, -1));
  });
  els.btnKeyUp.addEventListener("click", () => {
    if (state.song) applySong(Compose.nudgeKey(state.song, 1));
  });
  els.editBpmDown.addEventListener("click", () => {
    if (state.song) applySong(Compose.setTempo(state.song, state.song.bpm - 1));
  });
  els.editBpmUp.addEventListener("click", () => {
    if (state.song) applySong(Compose.setTempo(state.song, state.song.bpm + 1));
  });

  els.btnPlaySong.addEventListener("click", async () => {
    if (!state.song) return;
    try {
      await renderAndPlay(state.song, false);
    } catch (err) {
      els.exportStatus.textContent = "Could not play the song. Tap Play Song again.";
    }
  });
  els.btnStopSong.addEventListener("click", () => {
    player.stop();
    state.previewId = null;
    setPlayChip("Stopped", false);
    renderCandidates();
  });

  els.btnExportWav.addEventListener("click", async () => {
    try {
      const result = await exportCurrent();
      if (!result) return;
      downloadBlob(result.blob, (state.song.title || "song").replace(/[^\w.\-]+/g, "-") + ".wav");
      els.exportStatus.textContent = "Downloaded a normalized WAV · " + result.duration.toFixed(2) + "s · peak " + result.outPeak.toFixed(2) + ".";
    } catch (err) {
      els.exportStatus.textContent = "Could not export that WAV.";
    }
  });

  els.btnExportStems.addEventListener("click", async () => {
    if (!state.song) return;
    els.exportStatus.textContent = "Rendering stems…";
    try {
      const stems = await player.renderStems(state.song);
      Compose.LAYER_IDS.forEach((id) => {
        downloadBlob(stems[id].blob, (state.song.title || "song").replace(/[^\w.\-]+/g, "-") + "-" + id + ".wav");
      });
      els.exportStatus.textContent = "Downloaded one WAV stem for Melody, Chords, Bass, Drums, and Fills.";
    } catch (err) {
      els.exportStatus.textContent = "Could not export stems.";
    }
  });

  async function sendSong(direction) {
    if (!state.song || !Bridge) return;
    els.exportStatus.textContent = "Rendering the song for the studio bridge…";
    const result = await player.renderWav(state.song);
    const payload = {
      name: state.song.title,
      blob: result.blob,
      duration: result.duration,
      source: "song-studio",
    };
    if (direction === "mixer") await Bridge.putToMixer(payload);
    else await Bridge.putToDj(payload);
    els.exportStatus.textContent = direction === "mixer"
      ? "Sent “" + state.song.title + "” to Studio Mixer. Open Studio Mixer to hear it on the imported audio track."
      : "Sent “" + state.song.title + "” to DJ Studio. Open DJ Studio and load the clip onto a deck.";
  }

  els.btnSendMixer.addEventListener("click", () => sendSong("mixer").catch(() => {
    els.exportStatus.textContent = "Could not send the song to Studio Mixer.";
  }));
  els.btnSendDj.addEventListener("click", () => sendSong("dj").catch(() => {
    els.exportStatus.textContent = "Could not send the song to DJ Studio.";
  }));

  els.btnSaveSong.addEventListener("click", () => {
    if (!state.song) return;
    const name = (els.songName.value || state.song.title || "Song").trim().slice(0, 40);
    const saves = loadSaves().filter((item) => item.name !== name);
    saves.unshift({ name, savedAt: Date.now(), song: state.song });
    storeSaves(saves.slice(0, 20));
    refreshSaved();
    els.saveStatus.textContent = "Saved “" + name + "” on this device.";
  });
  els.btnLoadSong.addEventListener("click", () => {
    const name = els.savedSongs.value;
    const item = loadSaves().find((save) => save.name === name);
    if (!item) {
      els.saveStatus.textContent = "Choose a saved song first.";
      return;
    }
    const song = Compose.rebuildEvents(Compose.cloneSong(item.song));
    state.song = song;
    state.selectedBlockId = song.blocks[0] && song.blocks[0].id;
    renderEditor();
    els.saveStatus.textContent = "Loaded “" + name + "”.";
  });
  els.btnDeleteSong.addEventListener("click", () => {
    const name = els.savedSongs.value;
    storeSaves(loadSaves().filter((item) => item.name !== name));
    refreshSaved();
    els.saveStatus.textContent = name ? "Deleted “" + name + "”." : "Nothing to delete.";
  });

  function syncHallUi() {
    const slider = document.getElementById("hallReverb");
    const value = document.getElementById("hallReverbValue");
    if (!slider || !window.StudioOrchestra) return;
    const pct = Math.round(StudioOrchestra.getReverbAmount() * 100);
    slider.value = String(pct);
    if (value) value.textContent = pct + "%";
  }
  const hallSlider = document.getElementById("hallReverb");
  if (hallSlider) {
    hallSlider.addEventListener("input", () => {
      if (window.StudioOrchestra) StudioOrchestra.setReverbAmount(Number(hallSlider.value) / 100);
      syncHallUi();
    });
  }
  const hallDown = document.getElementById("hallReverbDown");
  const hallUp = document.getElementById("hallReverbUp");
  if (hallDown) hallDown.addEventListener("click", () => {
    if (window.StudioOrchestra) StudioOrchestra.setReverbAmount(StudioOrchestra.getReverbAmount() - 0.05);
    syncHallUi();
  });
  if (hallUp) hallUp.addEventListener("click", () => {
    if (window.StudioOrchestra) StudioOrchestra.setReverbAmount(StudioOrchestra.getReverbAmount() + 0.05);
    syncHallUi();
  });

  renderChoices();
  syncCreateUi();
  syncHallUi();
  refreshSaved();
  player.bindAudioUnlockListeners();

  window.SongStudio = {
    state,
    player,
    generate,
    selectSong,
    compose: Compose,
    renderSong: (song, opts) => player.render(song, opts),
    renderWav: (song) => player.renderWav(song),
    unlockAudioSync: () => player.unlockAudioSync(),
  };
})();
