(function () {
  const engine = new MixerEngine();
  const {
    PRESETS,
    PRESET_ORDER,
    SEQ_DRUMS,
    SEQ_SCALES,
    SEQ_SCALE_ORDER,
    SEQ_VOICES,
    KEYS_VOICES,
    ASSIGN_TARGETS,
    MAX_INSTRUMENT_TRACKS,
    voiceName,
    mixerIdForInstrument,
    instrumentTrackTitle,
    tieRoleAt,
  } = window.StudioPatterns;
  const {
    AMBIENT_VOICES,
    AMBIENT_VOICE_GROUPS,
    AMBIENT_RANGES,
    WAVE_SLOT_COUNT,
    rootChoices,
    noteName,
    waveSlotLabel,
    slotHasRecording,
    isAmbientWaveTrackId,
  } = window.StudioAmbient;
  const SAVE_KEY = "michaels-studio-mixer-saves";
  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const KEY_SHORTCUTS = {
    KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
  };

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
    btnSteps16: document.getElementById("btnSteps16"),
    btnSteps32: document.getElementById("btnSteps32"),
    btnClearBeat: document.getElementById("btnClearBeat"),
    btnClearMelody: document.getElementById("btnClearMelody"),
    btnQuickFill: document.getElementById("btnQuickFill"),
    scaleSelect: document.getElementById("scaleSelect"),
    voiceSelect: document.getElementById("voiceSelect"),
    articulationSelect: document.getElementById("articulationSelect"),
    hallReverb: document.getElementById("hallReverb"),
    hallReverbValue: document.getElementById("hallReverbValue"),
    hallReverbDown: document.getElementById("hallReverbDown"),
    hallReverbUp: document.getElementById("hallReverbUp"),
    orchestraStatus: document.getElementById("orchestraStatus"),
    assignSelect: document.getElementById("assignSelect"),
    beatGrid: document.getElementById("beatGrid"),
    melodyGrid: document.getElementById("melodyGrid"),
    instrumentTracks: document.getElementById("instrumentTracks"),
    btnAddInstrumentTrack: document.getElementById("btnAddInstrumentTrack"),
    seqStatus: document.getElementById("seqStatus"),
    btnModeBeatbox: document.getElementById("btnModeBeatbox"),
    btnModeDotDash: document.getElementById("btnModeDotDash"),
    btnOverwrite: document.getElementById("btnOverwrite"),
    btnLayer: document.getElementById("btnLayer"),
    btnDotBeat: document.getElementById("btnDotBeat"),
    btnDotMelody: document.getElementById("btnDotMelody"),
    assignRow: document.getElementById("assignRow"),
    sendTakeRow: document.getElementById("sendTakeRow"),
    btnRecordBeat: document.getElementById("btnRecordBeat"),
    btnReanalyze: document.getElementById("btnReanalyze"),
    btnHearTake: document.getElementById("btnHearTake"),
    sensitivity: document.getElementById("sensitivity"),
    sensitivityValue: document.getElementById("sensitivityValue"),
    sensDown: document.getElementById("sensDown"),
    sensUp: document.getElementById("sensUp"),
    countIn: document.getElementById("countIn"),
    recordProgress: document.getElementById("recordProgress"),
    micLevel: document.getElementById("micLevel"),
    voiceStatus: document.getElementById("voiceStatus"),
    btnLiveRecord: document.getElementById("btnLiveRecord"),
    drumPads: document.getElementById("drumPads"),
    keysVoiceRow: document.getElementById("keysVoiceRow"),
    btnOctaveDown: document.getElementById("btnOctaveDown"),
    btnOctaveUp: document.getElementById("btnOctaveUp"),
    octaveReadout: document.getElementById("octaveReadout"),
    btnScaleHighlight: document.getElementById("btnScaleHighlight"),
    btnScaleOnly: document.getElementById("btnScaleOnly"),
    keyboard: document.getElementById("keyboard"),
    waveSlotRow: document.getElementById("waveSlotRow"),
    mixdownBar: document.getElementById("mixdownBar"),
    mixdownDur41: document.getElementById("mixdownDur41"),
    mixdownDur70: document.getElementById("mixdownDur70"),
    mixdownDurFree: document.getElementById("mixdownDurFree"),
    btnRecordMixdown: document.getElementById("btnRecordMixdown"),
    btnStopMixdown: document.getElementById("btnStopMixdown"),
    btnPlayAutomated: document.getElementById("btnPlayAutomated"),
    btnExportMixdown: document.getElementById("btnExportMixdown"),
    btnSendMixdownToDj: document.getElementById("btnSendMixdownToDj"),
    btnClearMixdown: document.getElementById("btnClearMixdown"),
    btnSendMixToDj: document.getElementById("btnSendMixToDj"),
    btnImportDjClip: document.getElementById("btnImportDjClip"),
    btnImportDjFile: document.getElementById("btnImportDjFile"),
    btnClearDjImport: document.getElementById("btnClearDjImport"),
    djImportBadge: document.getElementById("djImportBadge"),
    djImportStatus: document.getElementById("djImportStatus"),
    mixdownClock: document.getElementById("mixdownClock"),
    mixdownProgress: document.getElementById("mixdownProgress"),
    mixdownStatus: document.getElementById("mixdownStatus"),
    ambientPad: document.getElementById("ambientPad"),
    ambientCanvas: document.getElementById("ambientCanvas"),
    ambientReadout: document.getElementById("ambientReadout"),
    ambientVoiceRow: document.getElementById("ambientVoiceRow"),
    ambientRoot: document.getElementById("ambientRoot"),
    ambientRange: document.getElementById("ambientRange"),
    btnAmbientSmooth: document.getElementById("btnAmbientSmooth"),
    btnAmbientScale: document.getElementById("btnAmbientScale"),
    btnAmbientHold: document.getElementById("btnAmbientHold"),
    btnAmbientPulse: document.getElementById("btnAmbientPulse"),
    btnAmbientRecord: document.getElementById("btnAmbientRecord"),
    btnAmbientStopRec: document.getElementById("btnAmbientStopRec"),
    btnAmbientClear: document.getElementById("btnAmbientClear"),
    btnAmbientBars2: document.getElementById("btnAmbientBars2"),
    btnAmbientBars4: document.getElementById("btnAmbientBars4"),
    btnAmbientBars8: document.getElementById("btnAmbientBars8"),
    ambientProgress: document.getElementById("ambientProgress"),
    ambientStatus: document.getElementById("ambientStatus"),
    ambientSilenceBanner: document.getElementById("ambientSilenceBanner"),
    ambientSilenceText: document.getElementById("ambientSilenceText"),
    btnAmbientFixSound: document.getElementById("btnAmbientFixSound"),
  };

  let pendingTrackId = null;
  let lastBeatIndex = -1;
  let lastSeqStep = -1;
  let fillIndex = 0;
  let assignTarget = "drums";
  let voiceMode = "beatbox";
  let overwriteTake = true;
  let dotDashTarget = "beat";
  let liveRecord = false;
  let octaveShift = 0;
  let scaleHighlight = true;
  let scaleOnly = false;
  let lastTake = null;
  let lastAnalysis = null;
  let recording = false;
  let recState = null;
  let ambientTrail = [];
  let ambientPadBound = false;
  let ambientPadHeld = false;
  let ambientPadPointerId = null;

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

  function currentScale() {
    return SEQ_SCALES[engine.sequencer.scale] || SEQ_SCALES.cMinor;
  }

  function scalePitchClasses() {
    return currentScale().notes.map((n) => n % 12);
  }

  function renderPresets() {
    els.presetRow.innerHTML = "";
    PRESET_ORDER.forEach((id) => {
      const preset = PRESETS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn preset" + (!engine.blankActive && engine.presetId === id ? " on" : "");
      btn.textContent = preset.name + " (120 BPM)";
      btn.setAttribute("data-preset", id);
      btn.addEventListener("click", () => {
        const wasPlaying = engine.playing;
        engine.stop();
        engine.setPreset(id);
        syncMasterControls();
        renderPresets();
        renderChannels();
        renderSequencer();
        renderAmbientPad();
        if (wasPlaying) engine.play();
      });
      els.presetRow.appendChild(btn);
    });
    const blank = document.createElement("button");
    blank.type = "button";
    blank.className = "btn preset blank" + (engine.blankActive ? " on" : "");
    blank.id = "btnBlankMix";
    blank.textContent = "Blank Mix";
    blank.addEventListener("click", () => {
      const wasPlaying = engine.playing;
      engine.stop();
      engine.blankMix();
      syncMasterControls();
      renderPresets();
      renderChannels();
      renderSequencer();
      renderAmbientPad();
      els.seqStatus.textContent = "Blank Mix: built-in stems are muted and every sequencer grid is clear. Tap a preset anytime to bring the styles back.";
      if (wasPlaying) engine.play();
    });
    els.presetRow.appendChild(blank);
  }

  function channelHtml(track) {
    const bpm = engine.effectiveBpm(track);
    const seq = !!track.sequencer;
    const pct = Math.round(track.volume * 100);
    return `
      <article class="channel${track.custom ? " custom" : ""}${seq ? " sequencer" : ""}${isAmbientWaveTrackId(track.id) ? " ambient" : ""}${track.id === "djImport" ? " dj-import" : ""}" data-track="${track.id}">
        <div class="channel-accent" style="background:${track.color}"></div>
        <div class="channel-head">
          <h3>${track.name}</h3>
        </div>
        <p class="role">${track.role}</p>
        <div class="channel-mix">
        <div class="vu" aria-label="${track.name} level meter"><div class="vu-fill" data-vu="${track.id}"></div></div>
        <div class="fader-block">
          <div class="fader-readout">
            <span>Volume</span>
            <strong data-vol-label="${track.id}"><span class="vol-pct">${Math.round(track.volume * 100)}%</span><span class="vol-db"> · ${StudioAudio.dbFromGain(track.volume)}</span></strong>
          </div>
          <div class="desktop-fader">
            <div class="nudge-col">
              <button type="button" class="btn nudge" data-vol-up="${track.id}" aria-label="Increase ${track.name} volume">+</button>
              <button type="button" class="btn nudge" data-vol-down="${track.id}" aria-label="Decrease ${track.name} volume">−</button>
            </div>
            <div class="v-fader" data-vfader="${track.id}" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${track.name} volume fader" style="--fader:${pct}">
              <div class="v-fader-rail"><div class="v-fader-level"></div></div>
              <div class="v-fader-thumb"></div>
            </div>
            <input type="range" min="0" max="100" step="1" value="${pct}" data-vol="${track.id}" aria-label="${track.name} volume fader" />
          </div>
          <div class="mobile-fader">
            <div class="nudge-group">
              <button type="button" class="btn nudge" data-vol-down="${track.id}" aria-label="Decrease ${track.name} volume">−</button>
              <input type="range" min="0" max="100" step="1" value="${pct}" data-vol="${track.id}" aria-label="${track.name} volume slider" />
              <button type="button" class="btn nudge" data-vol-up="${track.id}" aria-label="Increase ${track.name} volume">+</button>
            </div>
          </div>
        </div>
        </div>
        <div class="bpm-block">
          <div class="bpm-readout">
            <span>Track BPM</span>
            <strong data-bpm-label="${track.id}">${bpm}</strong>
          </div>
          ${seq ? `<p class="hint">Follows Master BPM</p>` : `
          <div class="nudge-group">
            <button type="button" class="btn nudge" data-bpm-down="${track.id}" aria-label="Decrease ${track.name} BPM">−</button>
            <input type="range" min="60" max="180" step="1" value="${track.bpm}" data-bpm="${track.id}" aria-label="${track.name} BPM" />
            <button type="button" class="btn nudge" data-bpm-up="${track.id}" aria-label="Increase ${track.name} BPM">+</button>
          </div>
          <div class="lock-row">
            <button type="button" class="btn toggle${track.locked && engine.masterSync ? " on" : ""}" data-lock="${track.id}">
              ${track.locked && engine.masterSync ? "Locked to Master" : "Independent Tempo"}
            </button>
          </div>`}
        </div>
        <div class="ms-row">
          <button type="button" class="btn mute${track.mute ? " on" : ""}" data-mute="${track.id}" aria-pressed="${track.mute}">M</button>
          <button type="button" class="btn solo${track.solo ? " on" : ""}" data-solo="${track.id}" aria-pressed="${track.solo}">S</button>
        </div>
        ${isAmbientWaveTrackId(track.id) ? `<p class="file-name">${slotHasRecording(engine.ambientSlots[StudioAmbient.waveSlotIndexFromTrackId(track.id)]) ? "Playing this recorded Ambient Wave slot" : "Record a wave on this slot to hear it in the mix"}</p>` : seq ? `<p class="file-name">Playing your sequenced pattern</p>` : track.id === "djImport" ? `
        <div class="file-row">
          <button type="button" class="btn" data-import="${track.id}">Load WAV/MP3</button>
          <button type="button" class="btn" id="btnChannelImportDj">Import DJ / Song</button>
          <button type="button" class="btn" data-clear-dj="${track.id}">Clear / Replace</button>
        </div>
        <p class="file-name">${track.fileName ? "Loaded: " + track.fileName : "No DJ or imported audio yet"}</p>` : `
        <div class="file-row">
          <button type="button" class="btn" data-import="${track.id}">Load WAV/MP3</button>
          ${track.custom ? "" : `<button type="button" class="btn" data-synth="${track.id}">Use Synth</button>`}
        </div>
        <p class="file-name">${track.source === "file" && track.fileName ? "File: " + track.fileName : track.custom ? "No file loaded yet" : "Playing original synth stem"}</p>`}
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
    if (engine.mixdownRecording) engine.captureMixdownSample(true);
    syncFaderUi(id);
    updateAmbientChrome();
  }

  function syncFaderUi(id) {
    const track = engine.tracks.find((t) => t.id === id);
    if (!track) return;
    document.querySelectorAll(`[data-vol="${id}"]`).forEach((el) => {
      el.value = String(Math.round(track.volume * 100));
    });
    const label = document.querySelector(`[data-vol-label="${id}"]`);
    if (label) {
      const pctEl = label.querySelector(".vol-pct");
      const dbEl = label.querySelector(".vol-db");
      if (pctEl && dbEl) {
        pctEl.textContent = Math.round(track.volume * 100) + "%";
        dbEl.textContent = " · " + StudioAudio.dbFromGain(track.volume);
      } else {
        label.textContent = volLabel(track.volume);
      }
    }
    const pct = Math.round(track.volume * 100);
    document.querySelectorAll(`[data-vfader="${id}"]`).forEach((el) => {
      el.style.setProperty("--fader", String(pct));
      el.setAttribute("aria-valuenow", String(pct));
    });
    const muteBtn = document.querySelector(`[data-mute="${id}"]`);
    if (muteBtn) {
      muteBtn.classList.toggle("on", !!track.mute);
      muteBtn.setAttribute("aria-pressed", String(!!track.mute));
    }
    const soloBtn = document.querySelector(`[data-solo="${id}"]`);
    if (soloBtn) {
      soloBtn.classList.toggle("on", !!track.solo);
      soloBtn.setAttribute("aria-pressed", String(!!track.solo));
    }
  }

  function syncAutomatedDeskUi() {
    if (!(engine.mixdown.playAutomated && engine.mixdown.recorded && engine.playing && !engine.mixdownRecording)) return;
    engine.tracks.forEach((track) => syncFaderUi(track.id));
    els.masterVol.value = String(Math.round(engine.masterVolume * 100));
    els.masterVolValue.textContent = volLabel(engine.masterVolume);
  }

  function setTrackBpm(id, bpm) {
    const track = engine.tracks.find((t) => t.id === id);
    if (!track || track.sequencer) return;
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

  function faderPctFromPointer(fader, clientY) {
    const rect = fader.getBoundingClientRect();
    const thumb = 44;
    const usable = Math.max(1, rect.height - thumb);
    const y = clientY - rect.top - thumb / 2;
    const ratio = 1 - (y / usable);
    return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  }

  function bindVerticalFaders() {
    els.channelRack.querySelectorAll("[data-vfader]").forEach((fader) => {
      const id = fader.getAttribute("data-vfader");
      const applyPointer = (ev) => {
        setTrackVolume(id, faderPctFromPointer(fader, ev.clientY));
      };
      fader.addEventListener("pointerdown", (ev) => {
        if (ev.button != null && ev.button !== 0) return;
        ev.preventDefault();
        fader.setPointerCapture(ev.pointerId);
        fader.classList.add("dragging");
        applyPointer(ev);
      });
      fader.addEventListener("pointermove", (ev) => {
        if (!fader.hasPointerCapture(ev.pointerId)) return;
        ev.preventDefault();
        applyPointer(ev);
      });
      const endDrag = (ev) => {
        if (fader.hasPointerCapture(ev.pointerId)) fader.releasePointerCapture(ev.pointerId);
        fader.classList.remove("dragging");
      };
      fader.addEventListener("pointerup", endDrag);
      fader.addEventListener("pointercancel", endDrag);
      fader.addEventListener("keydown", (ev) => {
        const track = engine.tracks.find((t) => t.id === id);
        if (!track) return;
        const current = Math.round(track.volume * 100);
        if (ev.key === "ArrowUp" || ev.key === "ArrowRight") {
          ev.preventDefault();
          setTrackVolume(id, current + 1);
        } else if (ev.key === "ArrowDown" || ev.key === "ArrowLeft") {
          ev.preventDefault();
          setTrackVolume(id, current - 1);
        } else if (ev.key === "Home") {
          ev.preventDefault();
          setTrackVolume(id, 100);
        } else if (ev.key === "End") {
          ev.preventDefault();
          setTrackVolume(id, 0);
        }
      });
    });
  }

  function bindChannelEvents() {
    els.channelRack.querySelectorAll("[data-vol]").forEach((el) => {
      el.addEventListener("input", () => setTrackVolume(el.getAttribute("data-vol"), Number(el.value)));
    });
    bindVerticalFaders();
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
        if (engine.mixdownRecording) engine.captureMixdownSample(true);
        renderChannels();
        updateAmbientChrome();
      });
    });
    els.channelRack.querySelectorAll("[data-solo]").forEach((el) => {
      el.addEventListener("click", () => {
        const track = engine.tracks.find((t) => t.id === el.getAttribute("data-solo"));
        track.solo = !track.solo;
        engine.applyMix();
        if (engine.mixdownRecording) engine.captureMixdownSample(true);
        renderChannels();
        updateAmbientChrome();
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
    els.channelRack.querySelectorAll("[data-clear-dj]").forEach((el) => {
      el.addEventListener("click", () => clearDjImport());
    });
    const channelImportDj = document.getElementById("btnChannelImportDj");
    if (channelImportDj) {
      channelImportDj.addEventListener("click", () => importWaitingDjClip());
    }
  }

  function currentAssignTargets() {
    const stacked = engine.instrumentTracks().map((track) => ({
      id: track.id,
      trackId: mixerIdForInstrument(track),
      name: instrumentTrackTitle(track),
      stacked: true,
    }));
    return ASSIGN_TARGETS.concat(stacked);
  }

  function fillSelects() {
    els.scaleSelect.innerHTML = SEQ_SCALE_ORDER.map((id) => `<option value="${id}">${SEQ_SCALES[id].name}</option>`).join("");
    els.voiceSelect.innerHTML = SEQ_VOICES.map((v) => `<option value="${v.id}">${v.name}</option>`).join("");
    const targets = currentAssignTargets();
    els.assignSelect.innerHTML = targets.map((t) => `<option value="${t.id}">${t.name}</option>`).join("");
    els.scaleSelect.value = engine.sequencer.scale;
    els.voiceSelect.value = engine.sequencer.voice;
    if (!targets.some((t) => t.id === assignTarget)) assignTarget = "drums";
    els.assignSelect.value = assignTarget;
  }

  function renderAssignButtons() {
    const paint = (row, send) => {
      row.innerHTML = "";
      currentAssignTargets().forEach((target) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn assign" + (!send && assignTarget === target.id ? " on" : "");
        btn.textContent = send ? "Send Take To " + target.name : target.name;
        btn.setAttribute(send ? "data-send" : "data-assign", target.id);
        btn.addEventListener("click", () => {
          if (send) sendTakeTo(target.id);
          else setAssignTarget(target.id);
        });
        row.appendChild(btn);
      });
    };
    paint(els.assignRow, false);
    paint(els.sendTakeRow, true);
  }

  function setAssignTarget(id) {
    assignTarget = id;
    els.assignSelect.value = id;
    renderAssignButtons();
  }

  function renderBeatGrid() {
    const steps = engine.sequencer.steps;
    const play = engine.currentSeqStep();
    let html = `<div class="seq-grid beat" style="--steps:${steps}">`;
    html += `<div class="seq-label"></div>`;
    for (let s = 0; s < steps; s++) html += `<div class="seq-num${s % 4 === 0 ? " group" : ""}${play === s ? " play" : ""}">${(s % 4) + 1}</div>`;
    SEQ_DRUMS.forEach((drum) => {
      html += `<div class="seq-label">${drum.name}</div>`;
      for (let s = 0; s < steps; s++) {
        const on = engine.sequencer.beat[drum.id][s] > 0;
        html += `<button type="button" class="seq-cell${on ? " on" : ""}${s % 4 === 0 ? " group" : ""}${play === s ? " play" : ""}" data-beat="${drum.id}" data-step="${s}" aria-pressed="${on}" aria-label="${drum.name} step ${s + 1}"></button>`;
      }
    });
    html += `</div>`;
    els.beatGrid.innerHTML = html;
    els.beatGrid.querySelectorAll("[data-beat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.toggleBeatCell(btn.getAttribute("data-beat"), Number(btn.getAttribute("data-step")));
        renderBeatGrid();
      });
    });
  }

  function voiceOptions(selected) {
    return SEQ_VOICES.map((v) => `<option value="${v.id}"${v.id === selected ? " selected" : ""}>${v.name}</option>`).join("");
  }

  function renderMelodyGrid() {
    renderInstrumentTracks();
  }

  function renderInstrumentTracks() {
    const steps = engine.sequencer.steps;
    const notes = currentScale().notes;
    const play = engine.currentSeqStep();
    const tracks = engine.instrumentTracks();
    els.instrumentTracks.innerHTML = tracks.map((track) => {
      const mixerId = mixerIdForInstrument(track);
      const mixer = engine.tracks.find((t) => t.id === mixerId) || { mute: false, solo: false };
      const active = engine.sequencer.activeTrackId === track.id;
      let grid = `<div class="seq-scroll"><div class="seq-grid melody" style="--steps:${steps}">`;
      grid += `<div class="seq-label"></div>`;
      for (let s = 0; s < steps; s++) grid += `<div class="seq-num${s % 4 === 0 ? " group" : ""}${play === s ? " play" : ""}">${(s % 4) + 1}</div>`;
      notes.forEach((midi) => {
        grid += `<div class="seq-label">${NOTE_NAMES[midi % 12]}</div>`;
        for (let s = 0; s < steps; s++) {
          const cell = track.notes[s];
          const on = cell && cell.midi === midi;
          const role = on ? tieRoleAt(track.notes, s, steps, track.sustain) : "";
          const tiedNext = on && track.sustain && (role === "start" || role === "mid");
          grid += `<button type="button" class="seq-cell note${on ? " on" : ""}${role && role !== "single" ? " tie-" + role : ""}${tiedNext ? " tied-next" : ""}${s % 4 === 0 ? " group" : ""}${play === s ? " play" : ""}" data-track="${track.id}" data-midi="${midi}" data-step="${s}" aria-pressed="${!!on}" aria-label="${instrumentTrackTitle(track)} ${NOTE_NAMES[midi % 12]} step ${s + 1}"></button>`;
        }
      });
      grid += `</div></div>`;
      return `
        <article class="inst-track${active ? " active" : ""}" data-inst-track="${track.id}">
          <div class="inst-track-head">
            <h3 class="inst-track-title">${instrumentTrackTitle(track)}</h3>
            <div class="inst-track-actions">
              <button type="button" class="btn mute${mixer.mute ? " on" : ""}" data-inst-mute="${track.id}" aria-pressed="${!!mixer.mute}">Mute</button>
              <button type="button" class="btn solo${mixer.solo ? " on" : ""}" data-inst-solo="${track.id}" aria-pressed="${!!mixer.solo}">Solo</button>
              <button type="button" class="btn" data-inst-clear="${track.id}">Clear</button>
              ${track.number > 2 ? `<button type="button" class="btn" data-inst-remove="${track.id}">Remove</button>` : ""}
            </div>
          </div>
          <div class="inst-track-tools">
            <label class="select-label">Instrument Voice
              <select data-inst-voice="${track.id}">${voiceOptions(track.voice)}</select>
            </label>
            <button type="button" class="btn toggle${track.sustain ? " on" : ""}" data-inst-sustain="${track.id}" aria-pressed="${!!track.sustain}">Hold Connected Notes</button>
            <button type="button" class="btn active-track${active ? " on" : ""}" data-inst-active="${track.id}" aria-pressed="${active}">${active ? "Active for Keyboard / Voice" : "Make Active for Keyboard / Voice"}</button>
            <label class="select-label">Drive
              <strong class="drive-readout" data-drive-label="${track.id}">${Math.round(track.drive || 0)}%</strong>
              <input type="range" min="0" max="100" step="1" value="${Math.round(track.drive || 0)}" data-inst-drive="${track.id}" aria-label="${instrumentTrackTitle(track)} distortion drive" />
            </label>
          </div>
          ${grid}
        </article>
      `;
    }).join("");
    els.btnAddInstrumentTrack.disabled = tracks.length >= MAX_INSTRUMENT_TRACKS;
    els.btnAddInstrumentTrack.textContent = tracks.length >= MAX_INSTRUMENT_TRACKS ? "Track Limit Reached" : "+ Add Track";
    els.instrumentTracks.querySelectorAll("[data-midi]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.setMelodyCell(Number(btn.getAttribute("data-step")), Number(btn.getAttribute("data-midi")), btn.getAttribute("data-track"));
        renderInstrumentTracks();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-voice]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const id = sel.getAttribute("data-inst-voice");
        engine.setInstrumentVoice(id, sel.value);
        if (id === "melody") {
          els.voiceSelect.value = sel.value;
          engine.sequencer.liveVoice = sel.value;
          renderKeysVoices();
        }
        loadRecordedVoice(sel.value);
        fillSelects();
        renderAssignButtons();
        renderInstrumentTracks();
        renderChannels();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-sustain]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-inst-sustain");
        const track = engine.findInstrumentTrack(id);
        engine.setInstrumentSustain(id, !track.sustain);
        renderInstrumentTracks();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-active]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.setActiveInstrumentTrack(btn.getAttribute("data-inst-active"));
        renderInstrumentTracks();
        renderWheels();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-clear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.clearInstrumentTrack(btn.getAttribute("data-inst-clear"));
        renderInstrumentTracks();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.removeInstrumentTrack(btn.getAttribute("data-inst-remove"));
        fillSelects();
        renderAssignButtons();
        renderInstrumentTracks();
        renderChannels();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-mute]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const track = engine.findInstrumentTrack(btn.getAttribute("data-inst-mute"));
        const mixer = engine.tracks.find((t) => t.id === mixerIdForInstrument(track));
        if (!mixer) return;
        mixer.mute = !mixer.mute;
        engine.applyMix();
        renderInstrumentTracks();
        renderChannels();
        updateAmbientChrome();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-solo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const track = engine.findInstrumentTrack(btn.getAttribute("data-inst-solo"));
        const mixer = engine.tracks.find((t) => t.id === mixerIdForInstrument(track));
        if (!mixer) return;
        mixer.solo = !mixer.solo;
        engine.applyMix();
        renderInstrumentTracks();
        renderChannels();
        updateAmbientChrome();
      });
    });
    els.instrumentTracks.querySelectorAll("[data-inst-drive]").forEach((el) => {
      el.addEventListener("input", () => {
        const id = el.getAttribute("data-inst-drive");
        engine.setInstrumentDrive(id, Number(el.value));
        const label = els.instrumentTracks.querySelector(`[data-drive-label="${id}"]`);
        if (label) label.textContent = Math.round(engine.findInstrumentTrack(id).drive) + "%";
        if (engine.sequencer.activeTrackId === id) renderWheels();
      });
    });
    renderWheels();
  }

  function renderSequencer() {
    els.btnSteps16.classList.toggle("on", engine.sequencer.steps === 16);
    els.btnSteps32.classList.toggle("on", engine.sequencer.steps === 32);
    els.btnSteps16.setAttribute("aria-pressed", String(engine.sequencer.steps === 16));
    els.btnSteps32.setAttribute("aria-pressed", String(engine.sequencer.steps === 32));
    els.scaleSelect.value = engine.sequencer.scale;
    els.voiceSelect.value = engine.sequencer.voice;
    renderBeatGrid();
    renderInstrumentTracks();
    renderKeyboard();
  }

  function updatePlayhead() {
    const step = engine.currentSeqStep();
    if (step === lastSeqStep) return;
    lastSeqStep = step;
    document.querySelectorAll(".seq-cell, .seq-num").forEach((el) => el.classList.remove("play"));
    if (step < 0) return;
    document.querySelectorAll(`.seq-cell[data-step="${step}"]`).forEach((el) => el.classList.add("play"));
    document.querySelectorAll(".seq-grid").forEach((grid) => {
      const nums = grid.querySelectorAll(".seq-num");
      if (nums[step]) nums[step].classList.add("play");
    });
  }

  function renderKeysVoices() {
    els.keysVoiceRow.innerHTML = "";
    SEQ_VOICES.forEach((voice) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn toggle" + (engine.sequencer.liveVoice === voice.id ? " on" : "");
      btn.textContent = voice.name;
      btn.setAttribute("data-live-voice", voice.id);
      btn.addEventListener("click", () => {
        engine.sequencer.liveVoice = voice.id;
        if (KEYS_VOICES.indexOf(voice.id) >= 0) engine.sequencer.keysVoice = voice.id;
        engine.sequencer.liveVoice = voice.id;
        if (KEYS_VOICES.indexOf(voice.id) >= 0) engine.sequencer.keysVoice = voice.id;
        renderKeysVoices();
        loadRecordedVoice(voice.id);
      });
      els.keysVoiceRow.appendChild(btn);
    });
  }

  function keyboardNotes() {
    const start = 60 + octaveShift * 12;
    const notes = [];
    for (let i = 0; i < 18; i++) notes.push(start + i);
    if (!scaleOnly) return notes;
    const pcs = scalePitchClasses();
    return notes.filter((n) => pcs.indexOf(n % 12) >= 0);
  }

  function renderKeyboard() {
    const notes = keyboardNotes();
    const pcs = scalePitchClasses();
    els.keyboard.innerHTML = "";
    els.keyboard.classList.toggle("scale-only", scaleOnly);
    notes.forEach((midi) => {
      const btn = document.createElement("button");
      const black = [1, 3, 6, 8, 10].indexOf(midi % 12) >= 0;
      const inScale = pcs.indexOf(midi % 12) >= 0;
      btn.type = "button";
      btn.className = "key" + (black && !scaleOnly ? " black" : " white") + (scaleHighlight && inScale ? " in-scale" : "");
      btn.textContent = NOTE_NAMES[midi % 12];
      btn.setAttribute("data-key", String(midi));
      const down = (ev) => {
        ev.preventDefault();
        pressKey(midi, btn);
      };
      const up = () => releaseKey(midi, btn);
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointerleave", up);
      btn.addEventListener("pointercancel", up);
      els.keyboard.appendChild(btn);
    });
    els.octaveReadout.textContent = "Octave " + (octaveShift > 0 ? "+" : "") + octaveShift;
    els.btnScaleHighlight.classList.toggle("on", scaleHighlight);
    els.btnScaleOnly.classList.toggle("on", scaleOnly);
  }

  function liveInstrument() {
    return engine.sequencer.liveVoice || "rhodes";
  }

  function wheelFaceTop(el, ratioFromBottom) {
    const travel = Math.max(0, el.clientHeight - 36);
    return (1 - ratioFromBottom) * travel + 4;
  }

  function renderWheels() {
    const driveWheel = document.getElementById("driveWheel");
    const pitchWheel = document.getElementById("pitchWheel");
    const modWheel = document.getElementById("modWheel");
    if (!driveWheel) return;
    const track = engine.activeInstrumentTrack();
    const drive = Math.round(track.drive || 0);
    const pitch = engine.pitchBend || 0;
    const mod = Math.round((engine.modAmount || 0) * 100);
    document.getElementById("driveWheelValue").textContent = drive + "% · " + instrumentTrackTitle(track);
    document.getElementById("pitchWheelValue").textContent = Math.abs(pitch) < 0.02 ? "Center" : (pitch > 0 ? "+" : "") + Math.round(pitch * 100);
    document.getElementById("modWheelValue").textContent = mod + "%";
    driveWheel.setAttribute("aria-valuenow", String(drive));
    pitchWheel.setAttribute("aria-valuenow", String(Math.round(pitch * 100)));
    modWheel.setAttribute("aria-valuenow", String(mod));
    document.getElementById("driveWheelFace").style.top = wheelFaceTop(driveWheel, drive / 100) + "px";
    document.getElementById("pitchWheelFace").style.top = wheelFaceTop(pitchWheel, (pitch + 1) / 2) + "px";
    document.getElementById("modWheelFace").style.top = wheelFaceTop(modWheel, mod / 100) + "px";
    const hint = document.getElementById("wheelHint");
    if (hint) hint.textContent = "Drag a wheel up or down. Distortion is " + drive + "% on " + instrumentTrackTitle(track) + " and on live keyboard notes.";
  }

  function bindWheel(el, onChange, onRelease) {
    const setFromEvent = (ev) => {
      const rect = el.getBoundingClientRect();
      const y = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const ratio = 1 - y / rect.height;
      onChange(ratio);
    };
    el.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      engine.ensureContext();
      setFromEvent(ev);
    });
    el.addEventListener("pointermove", (ev) => {
      if (!el.hasPointerCapture(ev.pointerId)) return;
      setFromEvent(ev);
    });
    const end = (ev) => {
      if (el.hasPointerCapture && ev.pointerId != null && el.hasPointerCapture(ev.pointerId)) {
        try { el.releasePointerCapture(ev.pointerId); } catch (e) {}
      }
      if (onRelease) onRelease();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function currentRecordStep() {
    if (!engine.playing) return -1;
    const step = engine.currentSeqStep();
    return step < 0 ? 0 : step;
  }

  async function pressKey(midi, btn) {
    if (btn) btn.classList.add("held");
    const instrument = liveInstrument();
    await engine.startLiveNote(instrument, midi, 0.9);
    if (liveRecord && engine.playing) {
      const step = currentRecordStep();
      engine.writeLiveNote("active", midi, step);
      renderInstrumentTracks();
    }
  }

  function releaseKey(midi, btn) {
    if (btn) btn.classList.remove("held");
    engine.stopLiveNote(liveInstrument(), midi);
  }

  async function tapPad(kind) {
    await engine.playDrumNow(kind, 0.95);
    if (liveRecord && engine.playing) {
      engine.writeLiveDrum(kind, currentRecordStep());
      renderBeatGrid();
    }
  }

  function setVoiceMode(mode) {
    voiceMode = mode;
    els.btnModeBeatbox.classList.toggle("on", mode === "beatbox");
    els.btnModeDotDash.classList.toggle("on", mode === "dotdash");
    els.btnModeBeatbox.setAttribute("aria-pressed", String(mode === "beatbox"));
    els.btnModeDotDash.setAttribute("aria-pressed", String(mode === "dotdash"));
    if (lastTake) reanalyzeTake(true);
  }

  function setOverwrite(on) {
    overwriteTake = on;
    els.btnOverwrite.classList.toggle("on", on);
    els.btnLayer.classList.toggle("on", !on);
    els.btnOverwrite.setAttribute("aria-pressed", String(on));
    els.btnLayer.setAttribute("aria-pressed", String(!on));
  }

  function setDotDashTarget(target) {
    dotDashTarget = target;
    els.btnDotBeat.classList.toggle("on", target === "beat");
    els.btnDotMelody.classList.toggle("on", target === "melody");
    if (lastTake && voiceMode === "dotdash") reanalyzeTake(true);
  }

  function applyAnalysis(analysis, instrument) {
    const target = instrument || assignTarget;
    const scale = currentScale();
    const stacked = engine.instrumentTracks().find((t) => t.id === target);
    if (voiceMode === "dotdash" && dotDashTarget === "melody" && (target === "drums" || stacked)) {
      const dest = stacked || engine.activeInstrumentTrack();
      const mapped = StudioVoiceBeat.applyHitsToBeat(analysis.hits, {
        mode: "dotdash",
        target: "melody",
        steps: engine.sequencer.steps,
        overwrite: overwriteTake,
        existingMelody: dest.notes,
        scale,
      });
      dest.notes = mapped.melody;
      if (dest.id === "melody") engine.sequencer.melody = dest.notes;
    } else if (stacked) {
      const mapped = StudioVoiceBeat.applyHitsToBeat(analysis.hits, {
        mode: voiceMode === "dotdash" ? "dotdash" : "dotdash",
        target: "melody",
        steps: engine.sequencer.steps,
        overwrite: overwriteTake,
        existingMelody: stacked.notes,
        scale,
      });
      stacked.notes = mapped.melody;
      if (stacked.id === "melody") engine.sequencer.melody = stacked.notes;
    } else if (target === "drums") {
      const mapped = StudioVoiceBeat.applyHitsToBeat(analysis.hits, {
        mode: voiceMode,
        target: "beat",
        steps: engine.sequencer.steps,
        overwrite: overwriteTake,
        existingBeat: engine.sequencer.beat,
        scale,
      });
      engine.sequencer.beat = mapped.beat;
    } else {
      const mapped = StudioVoiceBeat.applyHitsToInstrument(analysis.hits, {
        instrument: target,
        mode: voiceMode,
        steps: engine.sequencer.steps,
        overwrite: overwriteTake,
        existingPart: engine.sequencer.parts[target],
        scale,
      });
      engine.sequencer.parts[target] = mapped.part;
    }
    renderSequencer();
  }

  function analyzeLastTake() {
    if (!lastTake) return null;
    lastAnalysis = StudioVoiceBeat.analyzeTake(lastTake.samples, {
      sampleRate: lastTake.sampleRate,
      bpm: engine.masterBpm,
      steps: engine.sequencer.steps,
      sensitivity: Number(els.sensitivity.value),
      mode: voiceMode,
    });
    return lastAnalysis;
  }

  async function reanalyzeTake(playAfter) {
    const analysis = analyzeLastTake();
    if (!analysis) {
      els.voiceStatus.textContent = "Record a vocal take first, then re-analyze or send it to an instrument.";
      return;
    }
    applyAnalysis(analysis, assignTarget);
    els.voiceStatus.textContent = "Re-analyzed " + analysis.hits.length + " hits in " + (voiceMode === "dotdash" ? "Dot-Dash" : "Beatbox") + " Mode onto " + assignTarget + ".";
    if (playAfter) {
      engine.stop();
      await engine.play();
    }
  }

  async function sendTakeTo(instrument) {
    setAssignTarget(instrument);
    const analysis = analyzeLastTake();
    if (!analysis) {
      els.voiceStatus.textContent = "Record a vocal take first, then send it to an instrument.";
      return;
    }
    applyAnalysis(analysis, instrument);
    els.voiceStatus.textContent = "Sent the last take to " + instrument + " without erasing the other instrument layers.";
    engine.stop();
    await engine.play();
  }

  function micErrorMessage(err) {
    const name = err && err.name;
    if (!window.isSecureContext) {
      return "Microphone recording needs a secure page. Open the mixer with https, or use localhost while testing.";
    }
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Microphone access was blocked. On iPhone, open Settings, then Safari, then Microphone, and allow this site. On Windows Chrome, click the lock icon in the address bar and allow the microphone. Then tap Record Vocal Beat again.";
    }
    if (name === "NotFoundError") {
      return "No microphone was found. Plug in or enable a mic, or use the Live Drum Pads instead.";
    }
    return "The microphone could not start. Check permission, then try again, or tap the Live Drum Pads.";
  }

  async function recordVocalBeat() {
    if (recording) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      els.voiceStatus.textContent = micErrorMessage({ name: "NotFoundError" });
      return;
    }
    recording = true;
    els.btnRecordBeat.disabled = true;
    try {
      await engine.ensureContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = engine.ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      const chunks = [];
      proc.onaudioprocess = (ev) => {
        chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
        const data = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        els.micLevel.style.width = Math.min(100, Math.round(Math.sqrt(sum / data.length) * 220)) + "%";
      };
      source.connect(proc);
      proc.connect(mute);
      mute.connect(ctx.destination);

      const beatDur = 60 / engine.masterBpm;
      els.voiceStatus.textContent = "Count-in: listen for 1, 2, 3, 4.";
      for (let i = 1; i <= 4; i++) {
        els.countIn.textContent = String(i);
        engine.playClick(ctx.currentTime + 0.02, i === 1);
        await wait(beatDur * 1000);
      }
      els.countIn.textContent = "GO";
      chunks.length = 0;
      const bars = engine.sequencer.steps === 32 ? 2 : 1;
      const recMs = bars * 4 * beatDur * 1000;
      const started = performance.now();
      els.voiceStatus.textContent = "Recording… speak your rhythm now.";
      await new Promise((resolve) => {
        const tick = () => {
          const p = Math.min(1, (performance.now() - started) / recMs);
          els.recordProgress.style.width = Math.round(p * 100) + "%";
          if (p >= 1) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      });

      proc.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const length = chunks.reduce((n, c) => n + c.length, 0);
      const samples = new Float32Array(length);
      let offset = 0;
      chunks.forEach((c) => {
        samples.set(c, offset);
        offset += c.length;
      });
      lastTake = { samples, sampleRate: ctx.sampleRate };
      els.countIn.textContent = "Done";
      els.recordProgress.style.width = "100%";
      await reanalyzeTake(true);
    } catch (err) {
      els.voiceStatus.textContent = micErrorMessage(err);
      els.countIn.textContent = "Ready";
    } finally {
      recording = false;
      els.btnRecordBeat.disabled = false;
      els.micLevel.style.width = "0%";
    }
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function hearTake() {
    if (!lastTake) {
      els.voiceStatus.textContent = "No voice take yet. Record a vocal beat first.";
      return;
    }
    await engine.ensureContext();
    const buf = engine.ctx.createBuffer(1, lastTake.samples.length, lastTake.sampleRate);
    buf.getChannelData(0).set(lastTake.samples);
    const src = engine.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(engine.graph.master);
    src.start();
    els.voiceStatus.textContent = "Playing your last voice take.";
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
      if (fill) {
        const pct = Math.round((engine.levels[track.id] || 0) * 100) + "%";
        fill.style.width = pct;
        fill.style.height = pct;
      }
    });
    updatePlayhead();
    drawAmbientPad();
    updateAmbientChrome();
    updateMixdownChrome();
    syncAutomatedDeskUi();
  }

  engine.onTick = updateTransportUi;

  els.btnPlay.addEventListener("click", async () => {
    await engine.play();
    updateTransportUi();
  });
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
    if (engine.mixdownRecording) engine.captureMixdownSample(true);
    updateAmbientChrome();
  }
  els.masterVol.addEventListener("input", () => setMasterVol(Number(els.masterVol.value)));
  els.masterVolDown.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) - 5));
  els.masterVolUp.addEventListener("click", () => setMasterVol(Math.round(engine.masterVolume * 100) + 5));

  els.btnAddTrack.addEventListener("click", () => {
    engine.addCustomTrack();
    renderChannels();
  });

  els.btnAddInstrumentTrack.addEventListener("click", () => {
    const track = engine.addInstrumentTrack();
    if (!track) {
      els.seqStatus.textContent = "You can stack up to " + MAX_INSTRUMENT_TRACKS + " instrument tracks.";
      return;
    }
    fillSelects();
    renderAssignButtons();
    renderInstrumentTracks();
    renderChannels();
    els.seqStatus.textContent = instrumentTrackTitle(track) + " is ready. Tap notes on its grid, or make it Active for Keyboard / Voice.";
  });

  els.hiddenFile.addEventListener("change", async () => {
    const file = els.hiddenFile.files && els.hiddenFile.files[0];
    if (!file || !pendingTrackId) return;
    try {
      await engine.loadFileOnTrack(pendingTrackId, file);
      renderChannels();
      if (pendingTrackId === "djImport") refreshDjImportUi();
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
    fillSelects();
    renderAssignButtons();
    renderPresets();
    renderChannels();
    renderSequencer();
    renderKeysVoices();
    renderWheels();
    renderAmbientPad();
    updateMixdownChrome();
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

  async function sendRenderedMixToDj(duration, mixdown) {
    const result = await engine.renderWav(duration, mixdown ? { mixdown: true } : undefined);
    await StudioAudioBridge.putToDj({
      name: mixdown ? "Studio Mixer Live Mixdown" : "Studio Mixer Mix",
      blob: result.blob,
      duration: result.duration,
      source: "studio-mixer",
    });
    return result;
  }

  async function refreshDjImportUi() {
    const track = engine.tracks.find((t) => t.id === "djImport");
    let waiting = null;
    try {
      waiting = window.StudioAudioBridge ? await StudioAudioBridge.peekLatest("to-mixer") : null;
    } catch (e) {
      waiting = null;
    }
    if (els.djImportBadge) els.djImportBadge.hidden = !waiting;
    const fromSong = waiting && waiting.source === "song-studio";
    if (els.djImportBadge) {
      els.djImportBadge.hidden = !waiting;
      els.djImportBadge.textContent = fromSong ? "A Song Studio track is waiting" : "A DJ Studio recording is waiting";
    }
    if (els.btnImportDjClip) {
      els.btnImportDjClip.textContent = waiting ? (fromSong ? "Import Song · Waiting" : "Import DJ Recording · Waiting") : "Import DJ / Song";
      els.btnImportDjClip.classList.toggle("on", !!waiting);
    }
    if (els.djImportStatus) {
      if (track && track.fileName) els.djImportStatus.textContent = "Loaded “" + track.fileName + "” on the DJ / Imported Audio channel.";
      else if (waiting) els.djImportStatus.textContent = fromSong
        ? "A Song Studio track is waiting. Tap Import Song."
        : "A DJ Studio recording is waiting. Tap Import DJ Recording.";
      else els.djImportStatus.textContent = "No DJ or imported audio loaded yet.";
    }
  }

  async function importWaitingDjClip() {
    if (!window.StudioAudioBridge) {
      if (els.djImportStatus) els.djImportStatus.textContent = "The DJ bridge is not available in this browser.";
      return;
    }
    const clip = await StudioAudioBridge.peekLatest("to-mixer");
    if (!clip) {
      if (els.djImportStatus) els.djImportStatus.textContent = "No DJ Studio recording or Song Studio track is waiting. Send one from DJ Studio or Song Studio.";
      return;
    }
    try {
      await engine.loadBlobOnTrack("djImport", clip.blob, clip.name);
      await StudioAudioBridge.removeClip(clip.id);
      renderChannels();
      await refreshDjImportUi();
    } catch (err) {
      if (els.djImportStatus) els.djImportStatus.textContent = "Could not import that recording. Try a WAV file instead.";
    }
  }

  async function maybeAutoImportSong() {
    if (!window.StudioAudioBridge) return;
    try {
      const clip = await StudioAudioBridge.peekLatest("to-mixer");
      const track = engine.tracks.find((t) => t.id === "djImport");
      if (clip && clip.source === "song-studio" && track && !track.buffer) {
        await importWaitingDjClip();
      }
    } catch (e) {}
  }

  function clearDjImport() {
    engine.clearImportedTrack("djImport");
    renderChannels();
    refreshDjImportUi();
  }

  els.btnExport.addEventListener("click", async () => {
    els.exportStatus.textContent = "Rendering your mix…";
    els.btnExport.disabled = true;
    try {
      const result = await engine.renderWav(engine.exportDuration, {
        mixdown: !!(engine.mixdown.recorded && engine.mixdown.playAutomated),
      });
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

  els.btnSteps16.addEventListener("click", () => {
    engine.sequencer.steps = 16;
    renderSequencer();
  });
  els.btnSteps32.addEventListener("click", () => {
    engine.sequencer.steps = 32;
    renderSequencer();
  });
  els.btnClearBeat.addEventListener("click", () => {
    engine.clearBeatGrid();
    renderBeatGrid();
  });
  els.btnClearMelody.addEventListener("click", () => {
    engine.clearMelodyGrid();
    renderMelodyGrid();
  });
  els.btnQuickFill.addEventListener("click", () => {
    const grooves = ["boom", "four", "funk"];
    engine.applyQuickFill(grooves[fillIndex % grooves.length]);
    fillIndex += 1;
    renderBeatGrid();
    els.seqStatus.textContent = "Loaded a Quick Fill groove. Tap any step to tweak it.";
  });
  els.scaleSelect.addEventListener("change", () => {
    engine.sequencer.scale = els.scaleSelect.value;
    engine.applyAmbientXY(engine.ambient.x, engine.ambient.y, false);
    renderSequencer();
    drawAmbientPad();
  });
  async function loadRecordedVoice(voice) {
    if (!window.StudioOrchestra || !StudioOrchestra.isRecordedVoice(voice)) return;
    if (els.orchestraStatus) els.orchestraStatus.textContent = "Loading recorded " + voiceName(voice) + "…";
    try {
      engine.unlockAudioSync();
      await StudioOrchestra.ensureInstrument(voice, engine.ctx);
      await engine.ensureHallReverb();
      if (els.orchestraStatus) els.orchestraStatus.textContent = voiceName(voice) + " is loaded and ready to play.";
    } catch (err) {
      if (els.orchestraStatus) els.orchestraStatus.textContent = "Could not load that recorded instrument. The synthesized voices still work.";
    }
  }

  function syncHallReverbUi() {
    if (!els.hallReverb) return;
    const pct = Math.round((window.StudioOrchestra ? StudioOrchestra.getReverbAmount() : 0.28) * 100);
    els.hallReverb.value = String(pct);
    if (els.hallReverbValue) els.hallReverbValue.textContent = pct + "%";
  }

  els.voiceSelect.addEventListener("change", () => {
    engine.setInstrumentVoice("melody", els.voiceSelect.value);
    if (KEYS_VOICES.indexOf(engine.sequencer.voice) >= 0) engine.sequencer.keysVoice = engine.sequencer.voice;
    engine.sequencer.liveVoice = engine.sequencer.voice;
    fillSelects();
    renderAssignButtons();
    renderInstrumentTracks();
    renderChannels();
    renderKeysVoices();
    loadRecordedVoice(engine.sequencer.voice);
  });
  if (els.articulationSelect) {
    els.articulationSelect.addEventListener("change", () => {
      if (window.StudioOrchestra) StudioOrchestra.setArticulation(els.articulationSelect.value);
    });
  }
  function nudgeHall(delta) {
    const next = Math.max(0, Math.min(100, Number(els.hallReverb.value) + delta));
    engine.setHallReverb(next / 100);
    syncHallReverbUi();
  }
  if (els.hallReverb) {
    els.hallReverb.addEventListener("input", () => {
      engine.setHallReverb(Number(els.hallReverb.value) / 100);
      syncHallReverbUi();
    });
  }
  if (els.hallReverbDown) els.hallReverbDown.addEventListener("click", () => nudgeHall(-5));
  if (els.hallReverbUp) els.hallReverbUp.addEventListener("click", () => nudgeHall(5));
  els.assignSelect.addEventListener("change", () => setAssignTarget(els.assignSelect.value));
  els.btnModeBeatbox.addEventListener("click", () => setVoiceMode("beatbox"));
  els.btnModeDotDash.addEventListener("click", () => setVoiceMode("dotdash"));
  els.btnOverwrite.addEventListener("click", () => setOverwrite(true));
  els.btnLayer.addEventListener("click", () => setOverwrite(false));
  els.btnDotBeat.addEventListener("click", () => setDotDashTarget("beat"));
  els.btnDotMelody.addEventListener("click", () => setDotDashTarget("melody"));
  els.btnRecordBeat.addEventListener("click", () => recordVocalBeat());
  els.btnReanalyze.addEventListener("click", () => reanalyzeTake(true));
  els.btnHearTake.addEventListener("click", () => hearTake());
  function setSensitivity(v) {
    els.sensitivity.value = String(Math.max(10, Math.min(95, v)));
    els.sensitivityValue.textContent = els.sensitivity.value;
    if (lastTake) reanalyzeTake(false);
  }
  els.sensitivity.addEventListener("input", () => setSensitivity(Number(els.sensitivity.value)));
  els.sensDown.addEventListener("click", () => setSensitivity(Number(els.sensitivity.value) - 5));
  els.sensUp.addEventListener("click", () => setSensitivity(Number(els.sensitivity.value) + 5));
  els.btnLiveRecord.addEventListener("click", () => {
    liveRecord = !liveRecord;
    els.btnLiveRecord.classList.toggle("on", liveRecord);
    els.btnLiveRecord.setAttribute("aria-pressed", String(liveRecord));
    els.btnLiveRecord.textContent = liveRecord ? "Live Record to Grid On" : "Live Record to Grid";
  });
  els.drumPads.querySelectorAll("[data-pad]").forEach((btn) => {
    btn.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      tapPad(btn.getAttribute("data-pad"));
    });
  });
  els.btnOctaveDown.addEventListener("click", () => {
    octaveShift = Math.max(-2, octaveShift - 1);
    renderKeyboard();
  });
  els.btnOctaveUp.addEventListener("click", () => {
    octaveShift = Math.min(2, octaveShift + 1);
    renderKeyboard();
  });
  els.btnScaleHighlight.addEventListener("click", () => {
    scaleHighlight = !scaleHighlight;
    renderKeyboard();
  });
  els.btnScaleOnly.addEventListener("click", () => {
    scaleOnly = !scaleOnly;
    renderKeyboard();
  });

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target === document.body) {
      e.preventDefault();
      if (engine.playing) engine.pause();
      else engine.play();
      return;
    }
    if (e.repeat) return;
    if (e.code === "KeyZ") {
      octaveShift = Math.max(-2, octaveShift - 1);
      renderKeyboard();
      return;
    }
    if (e.code === "KeyX") {
      octaveShift = Math.min(2, octaveShift + 1);
      renderKeyboard();
      return;
    }
    if (KEY_SHORTCUTS[e.code] != null && e.target === document.body) {
      const midi = 60 + octaveShift * 12 + KEY_SHORTCUTS[e.code];
      pressKey(midi);
    }
  });
  document.addEventListener("keyup", (e) => {
    if (KEY_SHORTCUTS[e.code] != null) {
      const midi = 60 + octaveShift * 12 + KEY_SHORTCUTS[e.code];
      releaseKey(midi);
    }
  });

  bindWheel(document.getElementById("driveWheel"), (ratio) => {
    engine.setInstrumentDrive(engine.activeInstrumentTrack().id, Math.round(ratio * 100));
    renderInstrumentTracks();
  });
  bindWheel(document.getElementById("pitchWheel"), (ratio) => {
    engine.setPitchBend(ratio * 2 - 1);
    renderWheels();
  }, () => {
    engine.setPitchBend(0);
    renderWheels();
  });
  bindWheel(document.getElementById("modWheel"), (ratio) => {
    engine.setModAmount(ratio);
    renderWheels();
  });
  document.getElementById("btnResetDrive").addEventListener("click", () => {
    engine.setInstrumentDrive(engine.activeInstrumentTrack().id, 0);
    renderInstrumentTracks();
  });
  document.getElementById("btnCenterPitch").addEventListener("click", () => {
    engine.setPitchBend(0);
    renderWheels();
  });
  document.getElementById("btnResetMod").addEventListener("click", () => {
    engine.setModAmount(0);
    renderWheels();
  });

  function ambientPadPoint(ev) {
    const src = (ev.touches && ev.touches[0]) || (ev.changedTouches && ev.changedTouches[0]) || ev;
    const rect = els.ambientPad.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (src.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, 1 - (src.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  }

  function resizeAmbientCanvas() {
    const canvas = els.ambientCanvas;
    const rect = els.ambientPad.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawAmbientPad() {
    if (!els.ambientCanvas) return;
    resizeAmbientCanvas();
    const canvas = els.ambientCanvas;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, h, w, 0);
    bg.addColorStop(0, "#10141a");
    bg.addColorStop(0.55, "#16120c");
    bg.addColorStop(1, "#1c1810");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(212, 175, 55, 0.16)";
    ctx.lineWidth = Math.max(1, w / 420);
    for (let i = 1; i < 8; i++) {
      const x = (i / 8) * w;
      const y = (i / 8) * h;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(240, 195, 106, 0.28)";
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    const curve = engine.ambient.curve || [];
    if (curve.length > 1) {
      ctx.strokeStyle = "rgba(240, 195, 106, 0.38)";
      ctx.lineWidth = Math.max(2, w / 180);
      ctx.beginPath();
      curve.forEach((pt, i) => {
        const px = pt.x * w;
        const py = (1 - pt.y) * h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    const now = performance.now();
    ambientTrail = ambientTrail.filter((pt) => now - pt.t < 1400);
    if (ambientTrail.length > 1) {
      for (let i = 1; i < ambientTrail.length; i++) {
        const a = ambientTrail[i - 1];
        const b = ambientTrail[i];
        const age = (now - b.t) / 1400;
        ctx.strokeStyle = "rgba(255, 214, 120," + Math.max(0.05, 0.85 - age) + ")";
        ctx.lineWidth = Math.max(2, (1 - age) * (w / 90));
        ctx.beginPath();
        ctx.moveTo(a.x * w, (1 - a.y) * h);
        ctx.lineTo(b.x * w, (1 - b.y) * h);
        ctx.stroke();
      }
    }

    const px = engine.ambient.x * w;
    const py = (1 - engine.ambient.y) * h;
    const glow = ctx.createRadialGradient(px, py, 2, px, py, w * 0.09);
    glow.addColorStop(0, "rgba(255, 236, 180, 0.95)");
    glow.addColorStop(0.35, "rgba(224, 162, 58, 0.55)");
    glow.addColorStop(1, "rgba(224, 162, 58, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, w * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4d2";
    ctx.beginPath();
    ctx.arc(px, py, Math.max(8, w * 0.022), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = Math.max(2, w / 220);
    ctx.stroke();

    const lastTrail = ambientTrail[ambientTrail.length - 1];
    if (!lastTrail || Math.abs(lastTrail.x - engine.ambient.x) > 0.002 || Math.abs(lastTrail.y - engine.ambient.y) > 0.002) {
      ambientTrail.push({ x: engine.ambient.x, y: engine.ambient.y, t: now });
      if (ambientTrail.length > 90) ambientTrail.shift();
    }

    const tone = engine.ambientToneFromXY(engine.ambient.x, engine.ambient.y);
    els.ambientReadout.textContent = tone.readout;
  }

  let lastAmbientRecording = false;
  let lastAmbientCurveLen = 0;

  function updateAmbientChrome() {
    if (!els.btnAmbientRecord) return;
    const rec = engine.ambientRecording;
    const curveLen = (engine.ambient.curve || []).length;
    if (lastAmbientRecording && !rec) {
      renderWaveSlots();
      renderChannels();
    } else if (curveLen !== lastAmbientCurveLen) {
      renderWaveSlots();
    }
    lastAmbientRecording = rec;
    lastAmbientCurveLen = curveLen;
    els.btnAmbientRecord.classList.toggle("on", rec);
    els.btnAmbientRecord.textContent = rec ? "Recording Wave…" : "Record Wave";
    els.ambientProgress.style.width = Math.round((rec ? engine.ambientRecordProgress() : (engine.ambientLooping && engine.playing ? ((engine.elapsed() % engine.ambientLoopDuration()) / engine.ambientLoopDuration()) : 0)) * 100) + "%";
    if (rec) els.ambientStatus.textContent = "Recording your wave. Drag up, down, left, and right until the loop finishes.";
    else if (engine.ambient.curve.length) els.ambientStatus.textContent = "Recorded wave is looping with the mix. Drag the pad to play live, or tap Clear Wave to erase it.";
    else if (engine.ambient.holdTone) els.ambientStatus.textContent = "Hold Tone is on. The pad stays humming after you lift your finger.";
    else els.ambientStatus.textContent = "Touch the square and drag. Hold Tone keeps the wave humming after you lift your finger. Trance Pulse is off for pure ambient waves.";
    updateAmbientSilenceBanner();
  }

  function updateAmbientSilenceBanner() {
    if (!els.ambientSilenceBanner || !els.ambientSilenceText) return;
    const silence = engine.activeWavePadSilence();
    if (!silence) {
      els.ambientSilenceBanner.hidden = true;
      els.ambientSilenceText.textContent = "";
      return;
    }
    els.ambientSilenceBanner.hidden = false;
    els.ambientSilenceText.textContent = silence.message;
  }

  function renderAmbientPad() {
    if (!els.ambientVoiceRow) return;
    els.ambientVoiceRow.innerHTML = "";
    (AMBIENT_VOICE_GROUPS || [{ id: "", name: "" }]).forEach((group) => {
      const voices = AMBIENT_VOICES.filter((voice) => !group.id || voice.group === group.id);
      if (!voices.length) return;
      if (group.name) {
        const label = document.createElement("div");
        label.className = "ambient-voice-group";
        label.textContent = group.name;
        els.ambientVoiceRow.appendChild(label);
      }
      voices.forEach((voice) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn toggle" + (engine.ambient.voice === voice.id ? " on" : "");
        btn.textContent = voice.name;
        btn.setAttribute("data-ambient-voice", voice.id);
        btn.addEventListener("click", () => {
          engine.setAmbientVoice(voice.id);
          renderAmbientPad();
          renderChannels();
          loadRecordedVoice(voice.id);
        });
        els.ambientVoiceRow.appendChild(btn);
      });
    });
    if (!els.ambientRoot.options.length) {
      rootChoices().forEach((note) => {
        const opt = document.createElement("option");
        opt.value = String(note.midi);
        opt.textContent = note.name;
        els.ambientRoot.appendChild(opt);
      });
    }
    if (!els.ambientRange.options.length) {
      AMBIENT_RANGES.forEach((range) => {
        const opt = document.createElement("option");
        opt.value = range.id;
        opt.textContent = range.name;
        els.ambientRange.appendChild(opt);
      });
    }
    els.ambientRoot.value = String(engine.ambient.rootMidi);
    els.ambientRange.value = engine.ambient.range;
    els.btnAmbientSmooth.classList.toggle("on", engine.ambient.glide !== "scale");
    els.btnAmbientScale.classList.toggle("on", engine.ambient.glide === "scale");
    els.btnAmbientSmooth.setAttribute("aria-pressed", String(engine.ambient.glide !== "scale"));
    els.btnAmbientScale.setAttribute("aria-pressed", String(engine.ambient.glide === "scale"));
    els.btnAmbientHold.classList.toggle("on", !!engine.ambient.holdTone);
    els.btnAmbientHold.setAttribute("aria-pressed", String(!!engine.ambient.holdTone));
    els.btnAmbientPulse.classList.toggle("on", !!engine.ambient.trancePulse);
    els.btnAmbientPulse.setAttribute("aria-pressed", String(!!engine.ambient.trancePulse));
    [2, 4, 8].forEach((bars) => {
      const btn = els["btnAmbientBars" + bars];
      btn.classList.toggle("on", engine.ambient.loopBars === bars);
      btn.setAttribute("aria-pressed", String(engine.ambient.loopBars === bars));
    });
    renderWaveSlots();
    drawAmbientPad();
    updateAmbientChrome();
  }

  function renderWaveSlots() {
    if (!els.waveSlotRow) return;
    els.waveSlotRow.innerHTML = "";
    for (let i = 0; i < WAVE_SLOT_COUNT; i++) {
      const state = engine.ambientSlots[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn toggle" + (engine.activeAmbientSlot === i ? " on" : "");
      btn.setAttribute("data-wave-slot", String(i));
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(engine.activeAmbientSlot === i));
      const recorded = slotHasRecording(state);
      btn.innerHTML = (recorded ? '<span class="slot-dot" aria-hidden="true"></span>' : "") + waveSlotLabel(i, state);
      btn.addEventListener("click", () => {
        engine.selectAmbientSlot(i);
        ambientTrail = [];
        renderAmbientPad();
        renderChannels();
      });
      els.waveSlotRow.appendChild(btn);
    }
  }

  function formatMixdownTime(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1);
  }

  function updateMixdownChrome() {
    if (!els.btnRecordMixdown) return;
    const rec = engine.mixdownRecording;
    const mode = engine.mixdownDurationMode;
    els.mixdownDur41.classList.toggle("on", mode === 41);
    els.mixdownDur70.classList.toggle("on", mode === 70);
    els.mixdownDurFree.classList.toggle("on", mode === 0);
    els.btnRecordMixdown.classList.toggle("recording", rec);
    els.btnRecordMixdown.classList.toggle("on", rec);
    els.btnRecordMixdown.textContent = rec ? "Recording Mixdown…" : "Record Mixdown";
    els.mixdownBar.classList.toggle("recording", rec);
    els.btnPlayAutomated.classList.toggle("on", !!engine.mixdown.playAutomated);
    els.btnPlayAutomated.setAttribute("aria-pressed", String(!!engine.mixdown.playAutomated));
    els.btnPlayAutomated.disabled = !engine.mixdown.recorded;
    const clock = rec ? engine.mixdownRecordElapsed() : (engine.mixdown.recorded ? engine.mixdown.durationSec : 0);
    els.mixdownClock.textContent = formatMixdownTime(clock);
    const progress = rec
      ? (mode ? engine.mixdownRecordProgress() : Math.min(1, clock / 70))
      : (engine.mixdown.recorded && engine.playing && engine.mixdown.playAutomated
        ? Math.min(1, engine.elapsed() / Math.max(0.05, engine.mixdown.durationSec))
        : (engine.mixdown.recorded ? 1 : 0));
    els.mixdownProgress.style.width = Math.round(progress * 100) + "%";
    if (rec) {
      els.mixdownStatus.textContent = mode
        ? "Recording your live fader ride. Move any slider, Mute, or Solo. Auto-stops at " + mode + " seconds."
        : "Free Run recording. Ride the faders, then tap Stop Mixdown when the performance is finished.";
    } else if (engine.mixdown.recorded) {
      els.mixdownStatus.textContent = engine.mixdown.playAutomated
        ? "Live Mixdown saved. Play Automated Mix is on — press Play to watch the faders ride themselves, or export the performance to WAV."
        : "Live Mixdown saved. Turn on Play Automated Mix to replay the fader ride, or export it to WAV.";
    } else {
      els.mixdownStatus.textContent = "Choose 41s, 70s, or Free Run, then tap Record Mixdown and ride the faders.";
    }
  }

  function bindAmbientPad() {
    if (ambientPadBound || !els.ambientPad) return;
    ambientPadBound = true;
    const pad = els.ambientPad;

    const startPadGesture = (ev) => {
      engine.unlockAudioSync();
      if (ambientPadHeld) {
        if (ev.pointerId != null && ambientPadPointerId == null) {
          ambientPadPointerId = ev.pointerId;
          try { pad.setPointerCapture(ev.pointerId); } catch (e) {}
        }
        return;
      }
      ambientPadHeld = true;
      if (ev.pointerId != null) {
        ambientPadPointerId = ev.pointerId;
        try { pad.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      const pt = ambientPadPoint(ev);
      engine.beginAmbientDrag(pt.x, pt.y);
      drawAmbientPad();
    };

    const movePadGesture = (ev) => {
      if (!ambientPadHeld) return;
      if (ambientPadPointerId != null && ev.pointerId != null && ev.pointerId !== ambientPadPointerId) return;
      const pt = ambientPadPoint(ev);
      engine.moveAmbientDrag(pt.x, pt.y);
      drawAmbientPad();
    };

    const endPadGesture = (ev) => {
      if (!ambientPadHeld) return;
      if (ambientPadPointerId != null && ev && ev.pointerId != null && ev.pointerId !== ambientPadPointerId) return;
      if (pad.hasPointerCapture && ambientPadPointerId != null && pad.hasPointerCapture(ambientPadPointerId)) {
        try { pad.releasePointerCapture(ambientPadPointerId); } catch (e) {}
      }
      ambientPadHeld = false;
      ambientPadPointerId = null;
      engine.endAmbientDrag();
      drawAmbientPad();
    };

    pad.addEventListener("touchstart", (ev) => {
      engine.unlockAudioSync();
      ev.preventDefault();
      startPadGesture(ev);
    }, { passive: false });
    pad.addEventListener("touchmove", (ev) => {
      ev.preventDefault();
      movePadGesture(ev);
    }, { passive: false });
    pad.addEventListener("touchend", (ev) => {
      ev.preventDefault();
      endPadGesture(ev);
    }, { passive: false });
    pad.addEventListener("touchcancel", (ev) => {
      ev.preventDefault();
      endPadGesture(ev);
    }, { passive: false });
    pad.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      engine.unlockAudioSync();
      startPadGesture(ev);
    });
    pad.addEventListener("pointermove", (ev) => {
      movePadGesture(ev);
    });
    pad.addEventListener("pointerup", endPadGesture);
    pad.addEventListener("pointercancel", endPadGesture);
  }

  els.ambientRoot.addEventListener("change", () => {
    engine.setAmbientRoot(Number(els.ambientRoot.value));
    drawAmbientPad();
  });
  els.ambientRange.addEventListener("change", () => {
    engine.setAmbientRange(els.ambientRange.value);
    drawAmbientPad();
  });
  els.btnAmbientSmooth.addEventListener("click", () => {
    engine.setAmbientGlide("smooth");
    renderAmbientPad();
  });
  els.btnAmbientScale.addEventListener("click", () => {
    engine.setAmbientGlide("scale");
    renderAmbientPad();
  });
  els.btnAmbientHold.addEventListener("click", () => {
    engine.setAmbientHold(!engine.ambient.holdTone);
    renderAmbientPad();
  });
  els.btnAmbientPulse.addEventListener("click", () => {
    engine.setAmbientPulse(!engine.ambient.trancePulse);
    renderAmbientPad();
  });
  els.btnAmbientRecord.addEventListener("click", async () => {
    await engine.startAmbientRecord();
    renderAmbientPad();
  });
  els.btnAmbientStopRec.addEventListener("click", () => {
    engine.finishAmbientRecord(false);
    renderAmbientPad();
    renderChannels();
  });
  els.btnAmbientClear.addEventListener("click", () => {
    engine.clearAmbientWave();
    ambientTrail = [];
    renderAmbientPad();
    renderChannels();
  });
  [2, 4, 8].forEach((bars) => {
    els["btnAmbientBars" + bars].addEventListener("click", () => {
      engine.setAmbientLoopBars(bars);
      renderAmbientPad();
    });
  });
  if (els.btnAmbientFixSound) {
    els.btnAmbientFixSound.addEventListener("click", () => {
      engine.unlockAudioSync();
      engine.fixActiveWavePadSound();
      renderChannels();
      syncMasterControls();
      updateAmbientChrome();
      drawAmbientPad();
    });
  }
  window.addEventListener("resize", () => drawAmbientPad());

  function setMixdownDuration(mode) {
    engine.setMixdownDurationMode(mode);
    updateMixdownChrome();
  }
  els.mixdownDur41.addEventListener("click", () => setMixdownDuration(41));
  els.mixdownDur70.addEventListener("click", () => setMixdownDuration(70));
  els.mixdownDurFree.addEventListener("click", () => setMixdownDuration(0));
  els.btnRecordMixdown.addEventListener("click", async () => {
    await engine.startMixdownRecord();
    updateMixdownChrome();
  });
  els.btnStopMixdown.addEventListener("click", () => {
    engine.stopMixdownRecord(false);
    updateMixdownChrome();
    renderChannels();
    syncMasterControls();
  });
  els.btnPlayAutomated.addEventListener("click", () => {
    engine.setPlayAutomatedMix(!engine.mixdown.playAutomated);
    updateMixdownChrome();
  });
  els.btnClearMixdown.addEventListener("click", () => {
    engine.clearMixdown();
    updateMixdownChrome();
  });
  els.btnExportMixdown.addEventListener("click", async () => {
    if (!engine.mixdown.recorded) {
      els.mixdownStatus.textContent = "Record a Live Mixdown first, then export it to WAV.";
      return;
    }
    const duration = engine.mixdown.durationMode || engine.mixdown.durationSec || engine.exportDuration;
    els.mixdownStatus.textContent = "Rendering your Live Mixdown…";
    els.btnExportMixdown.disabled = true;
    try {
      const prev = engine.mixdown.playAutomated;
      engine.mixdown.playAutomated = true;
      const result = await engine.renderWav(duration, { mixdown: true });
      engine.mixdown.playAutomated = prev || true;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(result.blob);
      a.download = "michaels-studio-live-mixdown-" + Math.round(duration) + "s.wav";
      a.click();
      window.__lastMixdownExport = result;
      els.mixdownStatus.textContent = "Downloaded a " + result.duration.toFixed(1) + "s Live Mixdown WAV. Peak was normalized for clean playback.";
      updateMixdownChrome();
    } catch (err) {
      console.error(err);
      els.mixdownStatus.textContent = "Live Mixdown export failed. Try again after pressing Play once.";
    } finally {
      els.btnExportMixdown.disabled = false;
    }
  });

  if (els.btnSendMixToDj) {
    els.btnSendMixToDj.addEventListener("click", async () => {
      els.exportStatus.textContent = "Rendering your mix for DJ Studio…";
      els.btnSendMixToDj.disabled = true;
      try {
        const result = await sendRenderedMixToDj(engine.exportDuration, !!(engine.mixdown.recorded && engine.mixdown.playAutomated));
        els.exportStatus.textContent = "Sent a " + result.duration.toFixed(1) + "s mix to DJ Studio. Open DJ Studio and tap Load Mixer / DJ Clip.";
      } catch (err) {
        console.error(err);
        els.exportStatus.textContent = "Could not send the mix to DJ Studio. Try again after pressing Play once.";
      } finally {
        els.btnSendMixToDj.disabled = false;
      }
    });
  }

  if (els.btnSendMixdownToDj) {
    els.btnSendMixdownToDj.addEventListener("click", async () => {
      if (!engine.mixdown.recorded) {
        els.mixdownStatus.textContent = "Record a Live Mixdown first, then send it to DJ Studio.";
        return;
      }
      const duration = engine.mixdown.durationMode || engine.mixdown.durationSec || engine.exportDuration;
      els.mixdownStatus.textContent = "Rendering your Live Mixdown for DJ Studio…";
      els.btnSendMixdownToDj.disabled = true;
      try {
        const prev = engine.mixdown.playAutomated;
        engine.mixdown.playAutomated = true;
        const result = await sendRenderedMixToDj(duration, true);
        engine.mixdown.playAutomated = prev || true;
        els.mixdownStatus.textContent = "Sent a " + result.duration.toFixed(1) + "s Live Mixdown to DJ Studio.";
        updateMixdownChrome();
      } catch (err) {
        console.error(err);
        els.mixdownStatus.textContent = "Could not send the Live Mixdown to DJ Studio.";
      } finally {
        els.btnSendMixdownToDj.disabled = false;
      }
    });
  }

  if (els.btnImportDjClip) els.btnImportDjClip.addEventListener("click", () => importWaitingDjClip());
  if (els.btnImportDjFile) {
    els.btnImportDjFile.addEventListener("click", () => {
      pendingTrackId = "djImport";
      els.hiddenFile.value = "";
      els.hiddenFile.click();
    });
  }
  if (els.btnClearDjImport) els.btnClearDjImport.addEventListener("click", () => clearDjImport());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshDjImportUi();
  });

  fillSelects();
  renderAssignButtons();
  renderPresets();
  renderChannels();
  renderSequencer();
  renderKeysVoices();
  renderWheels();
  renderAmbientPad();
  bindAmbientPad();
  syncMasterControls();
  refreshSavedSelect();
  updateTransportUi();
  refreshDjImportUi();
  maybeAutoImportSong();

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
    blankMix: () => {
      engine.blankMix();
      renderPresets();
      renderChannels();
      renderSequencer();
      renderAmbientPad();
      updateMixdownChrome();
    },
    setTrackVolume,
    setTrackBpm,
    exportWav: (sec) => engine.renderWav(sec || engine.exportDuration),
    measureDrumVoice: (kind, vel) => engine.measureDrumVoice(kind, vel),
    measureAmbientVoice: (voice, x, y) => engine.measureAmbientVoice(voice, x, y),
    getLevels: () => ({ master: engine.masterLevel, tracks: { ...engine.levels }, playing: engine.playing }),
    snapshot: () => engine.snapshot(),
    analyzeSynthetic: (kind, mode) => {
      const take = StudioVoiceBeat.makeSyntheticTake(kind, { bpm: engine.masterBpm, steps: engine.sequencer.steps });
      lastTake = take;
      return StudioVoiceBeat.analyzeTake(take.samples, {
        sampleRate: take.sampleRate,
        bpm: take.bpm,
        steps: take.steps,
        sensitivity: 55,
        mode: mode || (kind === "dotdash" ? "dotdash" : "beatbox"),
        latencySec: take.latencySec,
      });
    },
    applyLastAnalysis: (instrument) => {
      if (!lastAnalysis && lastTake) analyzeLastTake();
      if (lastAnalysis) applyAnalysis(lastAnalysis, instrument || assignTarget);
      return engine.cloneSequencer();
    },
    addInstrumentTrack: () => {
      const track = engine.addInstrumentTrack();
      fillSelects();
      renderAssignButtons();
      renderInstrumentTracks();
      renderChannels();
      return track;
    },
    removeInstrumentTrack: (id) => {
      const ok = engine.removeInstrumentTrack(id);
      fillSelects();
      renderAssignButtons();
      renderInstrumentTracks();
      renderChannels();
      return ok;
    },
    setInstrumentVoice: (id, voice) => {
      engine.setInstrumentVoice(id, voice);
      fillSelects();
      renderAssignButtons();
      renderInstrumentTracks();
      renderChannels();
    },
    setActiveInstrumentTrack: (id) => {
      engine.setActiveInstrumentTrack(id);
      renderInstrumentTracks();
    },
    tiedRuns: (id) => engine.instrumentTrackRuns(id || "melody"),
    setDrive: (id, pct) => {
      engine.setInstrumentDrive(id || engine.activeInstrumentTrack().id, pct);
      renderInstrumentTracks();
    },
    setPitchBend: (v) => {
      engine.setPitchBend(v);
      renderWheels();
    },
    setModAmount: (v) => {
      engine.setModAmount(v);
      renderWheels();
    },
    setLastTake: (take) => {
      lastTake = take;
    },
    renderAmbientPad,
    renderChannels,
    updateAmbientChrome,
    unlockAudioSync: () => engine.unlockAudioSync(),
    activeWavePadSilence: () => engine.activeWavePadSilence(),
    fixActiveWavePadSound: () => {
      const ok = engine.fixActiveWavePadSound();
      renderChannels();
      syncMasterControls();
      updateAmbientChrome();
      return ok;
    },
    ambientTone: () => engine.ambientToneFromXY(engine.ambient.x, engine.ambient.y),
    selectAmbientSlot: (i) => {
      engine.selectAmbientSlot(i);
      renderAmbientPad();
      renderChannels();
      return engine.activeAmbientSlot;
    },
    startMixdownRecord: () => engine.startMixdownRecord(),
    stopMixdownRecord: () => engine.stopMixdownRecord(false),
    clearMixdown: () => {
      engine.clearMixdown();
      updateMixdownChrome();
    },
    exportMixdownWav: (sec) => engine.renderWav(sec || engine.mixdown.durationSec || engine.exportDuration, { mixdown: true }),
    importWaitingDjClip,
    clearDjImport,
    refreshDjImportUi,
    sendRenderedMixToDj,
  };
})();
