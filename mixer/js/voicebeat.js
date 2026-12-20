/* Client-side Voice-to-Beat analysis: onsets, Beatbox spectral class, Dot-Dash duration. */
(function (global) {
  const DEFAULT_LATENCY_SEC = 0.045;

  function mixToMono(buffer) {
    if (!buffer) return new Float32Array(0);
    if (buffer instanceof Float32Array) return buffer;
    if (Array.isArray(buffer)) return Float32Array.from(buffer);
    const length = buffer.length;
    const channels = buffer.numberOfChannels || 1;
    const out = new Float32Array(length);
    for (let c = 0; c < channels; c++) {
      const data = buffer.getChannelData ? buffer.getChannelData(c) : buffer[c];
      for (let i = 0; i < length; i++) out[i] += data[i] / channels;
    }
    return out;
  }

  function rmsWindow(samples, start, win) {
    let sum = 0;
    const end = Math.min(samples.length, start + win);
    const n = Math.max(1, end - start);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / n);
  }

  function envelope(samples, sampleRate) {
    const hop = Math.max(1, Math.floor(sampleRate * 0.005));
    const win = Math.max(hop, Math.floor(sampleRate * 0.018));
    const values = [];
    for (let i = 0; i + win < samples.length; i += hop) {
      values.push(rmsWindow(samples, i, win));
    }
    return { values, hop, win };
  }

  function percentile(values, p) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p)));
    return sorted[idx];
  }

  function detectOnsets(samples, sampleRate, sensitivity) {
    const env = envelope(samples, sampleRate);
    const values = env.values;
    if (values.length < 8) return [];
    const sens = Math.max(0, Math.min(1, (sensitivity == null ? 55 : sensitivity) / 100));
    const noise = percentile(values, 0.2);
    const peak = percentile(values, 0.97);
    const span = Math.max(0.0008, peak - noise);
    const thresh = noise + span * (0.28 - sens * 0.16);
    const riseNeed = span * (0.08 - sens * 0.05);
    const minGapFrames = Math.max(3, Math.round((0.07 - sens * 0.02) / 0.005));
    const onsets = [];
    let last = -999;
    for (let i = 6; i < values.length - 2; i++) {
      const lookback = Math.max(0, i - 6);
      let floor = values[lookback];
      for (let k = lookback; k < i; k++) floor = Math.min(floor, values[k]);
      const rise = values[i] - floor;
      const isPeak = values[i] >= values[i - 1] && values[i] >= values[i + 1] && values[i] >= values[i + 2];
      if (values[i] >= thresh && rise >= riseNeed && isPeak && i - last >= minGapFrames) {
        let start = i;
        while (start > lookback && values[start] > floor + rise * 0.35) start--;
        const time = (start * env.hop) / sampleRate;
        onsets.push({
          time,
          frame: start,
          strength: values[i],
          sample: Math.min(samples.length - 1, start * env.hop),
        });
        last = i;
      }
    }
    return onsets;
  }

  function sliceAround(samples, start, length) {
    const from = Math.max(0, start);
    const to = Math.min(samples.length, from + length);
    return samples.subarray(from, to);
  }

  function goertzel(samples, sampleRate, freq) {
    const n = samples.length;
    if (!n) return 0;
    const k = Math.round((n * freq) / sampleRate);
    const w = (2 * Math.PI * k) / n;
    const coeff = 2 * Math.cos(w);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s0 = samples[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    return s1 * s1 + s2 * s2 - coeff * s1 * s2;
  }

  function zeroCrossingRate(samples) {
    if (samples.length < 2) return 0;
    let zc = 0;
    for (let i = 1; i < samples.length; i++) {
      if ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0)) zc++;
    }
    return zc / (samples.length - 1);
  }

  function bandEnergy(samples, sampleRate) {
    const low = goertzel(samples, sampleRate, 80) + goertzel(samples, sampleRate, 120) + goertzel(samples, sampleRate, 170);
    const mid = goertzel(samples, sampleRate, 320) + goertzel(samples, sampleRate, 550) + goertzel(samples, sampleRate, 900);
    const high = goertzel(samples, sampleRate, 4200) + goertzel(samples, sampleRate, 6800) + goertzel(samples, sampleRate, 9000);
    const total = low + mid + high + 1e-12;
    return {
      low,
      mid,
      high,
      lowRatio: low / total,
      midRatio: mid / total,
      highRatio: high / total,
      zcr: zeroCrossingRate(samples),
    };
  }

  function classifyBeatbox(samples, sampleRate, onset) {
    const win = Math.floor(sampleRate * 0.07);
    const slice = sliceAround(samples, onset.sample, win);
    const bands = bandEnergy(slice, sampleRate);
    if (bands.highRatio > 0.42 && bands.high > bands.low * 1.15 && (bands.zcr > 0.14 || bands.highRatio > 0.55)) {
      return { drum: "hat", bands };
    }
    if (bands.lowRatio > 0.46 && bands.low > bands.mid * 1.05 && bands.zcr < 0.16) {
      return { drum: "kick", bands };
    }
    if (bands.midRatio >= bands.highRatio && bands.lowRatio > 0.28 && bands.highRatio < 0.28) {
      return { drum: "tom", bands };
    }
    return { drum: "snare", bands };
  }

  function measureDuration(samples, sampleRate, onset, nextOnsetTime) {
    const hop = Math.max(1, Math.floor(sampleRate * 0.005));
    const win = Math.max(hop, Math.floor(sampleRate * 0.016));
    const start = onset.sample;
    const limitTime = nextOnsetTime != null ? nextOnsetTime - 0.012 : onset.time + 0.7;
    const limit = Math.min(samples.length - win, Math.floor(limitTime * sampleRate));
    const peak = Math.max(onset.strength, rmsWindow(samples, start, win));
    const floor = Math.max(0.008, peak * 0.18);
    let lastLoud = start;
    for (let i = start; i < limit; i += hop) {
      if (rmsWindow(samples, i, win) >= floor) lastLoud = i;
      else if (i - lastLoud > hop * 3) break;
    }
    return Math.max(0.02, (lastLoud + win - start) / sampleRate);
  }

  function classifyDotDash(duration, bpm) {
    const beat = 60 / (bpm || 120);
    const cutoff = Math.max(0.135, Math.min(0.19, beat * 0.3));
    return duration >= cutoff ? "dash" : "dot";
  }

  function quantizeStep(time, bpm, steps, latencySec) {
    const stepDur = 60 / bpm / 4;
    const compensated = Math.max(0, time - (latencySec == null ? DEFAULT_LATENCY_SEC : latencySec));
    let step = Math.round(compensated / stepDur);
    if (step < 0) step = 0;
    if (step >= steps) step = steps - 1;
    return step;
  }

  function analyzeTake(buffer, options) {
    const opts = options || {};
    const sampleRate = opts.sampleRate || (buffer && buffer.sampleRate) || 44100;
    const samples = mixToMono(buffer);
    const bpm = opts.bpm || 120;
    const steps = opts.steps === 32 ? 32 : 16;
    const sensitivity = opts.sensitivity == null ? 55 : opts.sensitivity;
    const mode = opts.mode === "dotdash" ? "dotdash" : "beatbox";
    const latencySec = opts.latencySec == null ? DEFAULT_LATENCY_SEC : opts.latencySec;
    const onsets = detectOnsets(samples, sampleRate, sensitivity);
    const hits = onsets.map((onset, i) => {
      const nextTime = onsets[i + 1] ? onsets[i + 1].time : null;
      const duration = measureDuration(samples, sampleRate, onset, nextTime);
      const step = quantizeStep(onset.time, bpm, steps, latencySec);
      const hit = {
        time: onset.time,
        duration,
        step,
        strength: onset.strength,
        vel: Math.max(0.45, Math.min(1, onset.strength * 8)),
      };
      if (mode === "dotdash") {
        hit.symbol = classifyDotDash(duration, bpm);
      } else {
        const classified = classifyBeatbox(samples, sampleRate, onset);
        hit.drum = classified.drum;
        hit.bands = classified.bands;
      }
      return hit;
    });
    return { hits, mode, steps, bpm, sensitivity, sampleRate };
  }

  const BEAT_ROWS = ["kick", "snare", "hat", "tom", "conga", "cymbal", "triangle", "shaker"];

  function emptyBeat() {
    const beat = {};
    BEAT_ROWS.forEach((row) => {
      beat[row] = Array(32).fill(0);
    });
    return beat;
  }

  function applyHitsToBeat(hits, options) {
    const opts = options || {};
    const steps = opts.steps === 32 ? 32 : 16;
    const overwrite = opts.overwrite !== false;
    const target = opts.target || "beat";
    const beat = emptyBeat();
    if (!overwrite && opts.existingBeat) {
      BEAT_ROWS.forEach((row) => {
        const src = opts.existingBeat[row] || [];
        for (let i = 0; i < 32; i++) beat[row][i] = src[i] || 0;
      });
    }
    const melody = Array(32).fill(null);
    if (!overwrite && opts.existingMelody) {
      for (let i = 0; i < 32; i++) melody[i] = opts.existingMelody[i] || null;
    }
    const scale = opts.scale || { notes: [72, 70, 67, 65, 63, 60], root: 60, fifth: 67 };
    hits.forEach((hit, idx) => {
      const step = Math.max(0, Math.min(steps - 1, hit.step));
      if (opts.mode === "dotdash" && target === "melody") {
        if (hit.symbol === "dash") {
          melody[step] = { midi: scale.root, vel: 0.95, dur: 3, fifth: scale.fifth };
        } else {
          const notes = scale.notes;
          melody[step] = { midi: notes[idx % notes.length], vel: 0.72, dur: 1 };
        }
        return;
      }
      if (opts.mode === "dotdash") {
        if (hit.symbol === "dash") {
          beat.kick[step] = Math.max(beat.kick[step], 1);
          beat.tom[step] = Math.max(beat.tom[step], 0.78);
        } else {
          beat.snare[step] = Math.max(beat.snare[step], 0.92);
          beat.hat[step] = Math.max(beat.hat[step], 0.58);
        }
        return;
      }
      const drum = hit.drum || "snare";
      if (!beat[drum]) return;
      beat[drum][step] = Math.max(beat[drum][step], hit.vel || 0.9);
    });
    return { beat, melody };
  }

  function clonePart(src) {
    const part = Array(32).fill(null);
    if (!src) return part;
    for (let i = 0; i < 32; i++) part[i] = src[i] ? Object.assign({}, src[i]) : null;
    return part;
  }

  function isStrongHit(hit, mode) {
    if (mode === "dotdash") return hit.symbol === "dash";
    return hit.drum === "kick" || hit.drum === "tom" || (hit.duration && hit.duration >= 0.15);
  }

  function applyHitsToInstrument(hits, options) {
    const opts = options || {};
    const instrument = opts.instrument || "drums";
    if (instrument === "drums" || instrument === "melody") {
      return applyHitsToBeat(hits, Object.assign({}, opts, { target: instrument === "melody" ? "melody" : "beat" }));
    }
    const steps = opts.steps === 32 ? 32 : 16;
    const overwrite = opts.overwrite !== false;
    const mode = opts.mode === "dotdash" ? "dotdash" : "beatbox";
    const scale = opts.scale || { notes: [72, 70, 67, 65, 63, 60], root: 60, fifth: 67 };
    const part = overwrite ? Array(32).fill(null) : clonePart(opts.existingPart);
    const third = scale.notes[Math.max(0, scale.notes.length - 2)];
    hits.forEach((hit, idx) => {
      const step = Math.max(0, Math.min(steps - 1, hit.step));
      const strong = isStrongHit(hit, mode);
      const vel = hit.vel || (strong ? 0.95 : 0.72);
      if (instrument === "bass") {
        part[step] = strong
          ? { midi: scale.root - 12, fifth: scale.fifth - 12, vel: 0.96, dur: 3 }
          : { midi: scale.root - 12, vel: 0.74, dur: 1 };
      } else if (instrument === "keys") {
        part[step] = strong
          ? { midi: scale.root, fifth: scale.fifth, third: third, vel: 0.86, dur: 3 }
          : { midi: scale.notes[idx % scale.notes.length], vel: 0.7, dur: 1 };
      } else if (instrument === "horns") {
        part[step] = strong
          ? { midi: scale.root + 12, fifth: scale.fifth + 12, vel: 0.92, dur: 2 }
          : { midi: scale.fifth + 12, vel: 0.78, dur: 1 };
      } else if (instrument === "pads") {
        part[step] = strong
          ? { midi: scale.root, fifth: scale.fifth, third: third, vel: 0.7, dur: 6, swell: true }
          : { midi: scale.notes[idx % scale.notes.length], vel: 0.42, dur: 2 };
      } else if (instrument === "perc") {
        let kind = "shaker";
        if (mode === "dotdash") kind = strong ? "conga" : "shaker";
        else if (hit.drum === "kick") kind = "conga";
        else if (hit.drum === "snare") kind = "rim";
        else if (hit.drum === "tom") kind = "clave";
        else kind = "shaker";
        part[step] = { kind, vel: strong ? 0.9 : 0.62 };
      }
    });
    return { part, instrument };
  }

  function makeRng(seed) {
    let s = seed || 1234567;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function writeToneBurst(samples, sampleRate, startSec, durationSec, freq, amp, noiseAmt, rng) {
    const start = Math.floor(startSec * sampleRate);
    const n = Math.floor(durationSec * sampleRate);
    const rand = rng || Math.random;
    for (let i = 0; i < n; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= samples.length) continue;
      const attack = Math.min(1, i / Math.max(1, sampleRate * 0.004));
      const release = Math.min(1, (n - 1 - i) / Math.max(1, sampleRate * 0.012));
      const env = attack * release;
      const tone = Math.sin((2 * Math.PI * freq * i) / sampleRate);
      const noise = (rand() * 2 - 1) * (noiseAmt || 0);
      samples[idx] += (tone * (1 - (noiseAmt || 0)) + noise) * amp * env;
    }
  }

  function writeNoiseBurst(samples, sampleRate, startSec, durationSec, amp, highpass, rng) {
    const start = Math.floor(startSec * sampleRate);
    const n = Math.floor(durationSec * sampleRate);
    const rand = rng || Math.random;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= samples.length) continue;
      const attack = Math.min(1, i / Math.max(1, sampleRate * 0.003));
      const release = Math.min(1, (n - 1 - i) / Math.max(1, sampleRate * 0.01));
      const env = attack * release;
      let x = rand() * 2 - 1;
      if (highpass) {
        const y = x - prev;
        prev = x;
        x = y;
      }
      samples[idx] += x * amp * env;
    }
  }

  function makeSyntheticTake(kind, options) {
    const opts = options || {};
    const sampleRate = opts.sampleRate || 44100;
    const bpm = opts.bpm || 120;
    const steps = opts.steps === 32 ? 32 : 16;
    const latency = opts.latencySec == null ? DEFAULT_LATENCY_SEC : opts.latencySec;
    const duration = (steps * 60) / bpm / 4 + 0.08;
    const samples = new Float32Array(Math.floor(duration * sampleRate));
    const stepDur = 60 / bpm / 4;
    const place = (step) => step * stepDur + latency;
    const rng = makeRng(kind === "dotdash" ? 99 : 42);

    if (kind === "beatbox") {
      writeToneBurst(samples, sampleRate, place(0), 0.11, 90, 0.9, 0.04, rng);
      writeToneBurst(samples, sampleRate, place(4), 0.08, 480, 0.7, 0.35, rng);
      writeNoiseBurst(samples, sampleRate, place(8), 0.05, 0.55, true, rng);
      writeToneBurst(samples, sampleRate, place(12), 0.09, 380, 0.72, 0.28, rng);
    } else if (kind === "dotdash") {
      writeToneBurst(samples, sampleRate, place(0), 0.055, 420, 0.75, 0.2, rng);
      writeToneBurst(samples, sampleRate, place(2), 0.06, 420, 0.75, 0.2, rng);
      writeToneBurst(samples, sampleRate, place(4), 0.28, 300, 0.8, 0.12, rng);
      writeToneBurst(samples, sampleRate, place(8), 0.05, 420, 0.75, 0.2, rng);
      writeToneBurst(samples, sampleRate, place(10), 0.3, 280, 0.82, 0.1, rng);
      writeToneBurst(samples, sampleRate, place(14), 0.055, 420, 0.75, 0.2, rng);
    }
    return { samples, sampleRate, bpm, steps, latencySec: latency };
  }

  global.StudioVoiceBeat = {
    DEFAULT_LATENCY_SEC,
    mixToMono,
    detectOnsets,
    classifyBeatbox,
    classifyDotDash,
    measureDuration,
    analyzeTake,
    applyHitsToBeat,
    applyHitsToInstrument,
    makeSyntheticTake,
    quantizeStep,
  };
})(window);
