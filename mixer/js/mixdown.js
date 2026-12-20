/* Live Mixdown helpers: fader-ride capture, interpolation, save/load. */
(function (global) {
  const MIXDOWN_DURATION_MODES = [41, 70, 0];
  const MAX_MIXDOWN_POINTS = 2400;
  const SAMPLE_INTERVAL = 0.03;
  const HOLD_INTERVAL = 0.25;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function defaultMixdownState() {
    return {
      recorded: false,
      playAutomated: false,
      durationMode: 41,
      durationSec: 0,
      master: [],
      tracks: {},
    };
  }

  function clonePoint(pt) {
    return {
      t: Math.max(0, Number(pt && pt.t) || 0),
      v: clamp(pt && pt.v == null ? 0 : Number(pt.v), 0, 1),
      mute: !!(pt && pt.mute),
      solo: !!(pt && pt.solo),
    };
  }

  function cloneCurve(curve) {
    if (!Array.isArray(curve)) return [];
    return curve.map(clonePoint).sort((a, b) => a.t - b.t);
  }

  function cloneMixdownState(src) {
    return restoreMixdownState(src);
  }

  function restoreMixdownState(saved) {
    const next = defaultMixdownState();
    if (!saved || typeof saved !== "object") return next;
    next.durationMode = MIXDOWN_DURATION_MODES.indexOf(Number(saved.durationMode)) >= 0 ? Number(saved.durationMode) : 41;
    next.durationSec = Math.max(0, Number(saved.durationSec) || 0);
    next.master = downsampleCurve(cloneCurve(saved.master), MAX_MIXDOWN_POINTS);
    next.tracks = {};
    if (saved.tracks && typeof saved.tracks === "object") {
      Object.keys(saved.tracks).forEach((id) => {
        next.tracks[id] = downsampleCurve(cloneCurve(saved.tracks[id]), MAX_MIXDOWN_POINTS);
      });
    }
    next.recorded = !!(saved.recorded && (next.master.length || Object.keys(next.tracks).length));
    next.playAutomated = next.recorded && saved.playAutomated !== false;
    if (!next.recorded) {
      next.playAutomated = false;
      next.durationSec = 0;
    }
    return next;
  }

  function downsampleCurve(curve, maxPoints) {
    const src = cloneCurve(curve);
    if (src.length <= maxPoints) return src;
    const out = [];
    const last = src.length - 1;
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.round((i / (maxPoints - 1)) * last);
      out.push(src[idx]);
    }
    return out;
  }

  function sameMixPoint(a, b) {
    if (!a || !b) return false;
    return Math.abs(a.v - b.v) < 0.0008 && !!a.mute === !!b.mute && !!a.solo === !!b.solo;
  }

  function pushMixPoint(curve, point, force) {
    const pts = Array.isArray(curve) ? curve : [];
    const next = clonePoint(point);
    if (!pts.length) {
      pts.push(next);
      return pts;
    }
    const last = pts[pts.length - 1];
    if (!force && sameMixPoint(last, next) && next.t - last.t < HOLD_INTERVAL) {
      return pts;
    }
    if (next.t - last.t < SAMPLE_INTERVAL && !force) {
      pts[pts.length - 1] = next;
      return pts;
    }
    if (Math.abs(next.t - last.t) < 0.0005) {
      pts[pts.length - 1] = next;
      return pts;
    }
    pts.push(next);
    return pts;
  }

  function sampleCurve(curve, t, fallback) {
    const pts = Array.isArray(curve) ? curve : [];
    const fb = fallback || { v: 0, mute: false, solo: false };
    if (!pts.length) return { v: fb.v, mute: !!fb.mute, solo: !!fb.solo };
    const tt = Math.max(0, Number(t) || 0);
    if (tt <= pts[0].t) return { v: pts[0].v, mute: !!pts[0].mute, solo: !!pts[0].solo };
    for (let i = 1; i < pts.length; i++) {
      if (tt <= pts[i].t) {
        const a = pts[i - 1];
        const b = pts[i];
        const span = Math.max(0.0001, b.t - a.t);
        const u = (tt - a.t) / span;
        return {
          v: a.v + (b.v - a.v) * u,
          mute: !!a.mute,
          solo: !!a.solo,
        };
      }
    }
    const last = pts[pts.length - 1];
    return { v: last.v, mute: !!last.mute, solo: !!last.solo };
  }

  function mixdownHasAutomation(state) {
    if (!state || !state.recorded) return false;
    if (state.master && state.master.length) return true;
    return !!(state.tracks && Object.keys(state.tracks).some((id) => state.tracks[id] && state.tracks[id].length));
  }

  function captureSnapshotFrame(engine, t) {
    const frame = {
      t: Math.max(0, Number(t) || 0),
      master: {
        t: Math.max(0, Number(t) || 0),
        v: clamp(engine.masterVolume, 0, 1),
        mute: false,
        solo: false,
      },
      tracks: {},
    };
    (engine.tracks || []).forEach((track) => {
      frame.tracks[track.id] = {
        t: frame.t,
        v: clamp(track.volume, 0, 1),
        mute: !!track.mute,
        solo: !!track.solo,
      };
    });
    return frame;
  }

  function audibleGainFromState(trackState, anySolo) {
    if (!trackState) return 0;
    if (trackState.mute) return 0;
    if (anySolo && !trackState.solo) return 0;
    return clamp(trackState.v, 0, 1);
  }

  function sampleMixdownAt(state, t, trackIds) {
    const ids = trackIds || Object.keys((state && state.tracks) || {});
    const sampled = {};
    let anySolo = false;
    ids.forEach((id) => {
      const pt = sampleCurve(state && state.tracks ? state.tracks[id] : [], t, { v: 0, mute: false, solo: false });
      sampled[id] = pt;
      if (pt.solo && !pt.mute) anySolo = true;
    });
    const master = sampleCurve(state && state.master, t, { v: 0.85, mute: false, solo: false });
    const gains = {};
    ids.forEach((id) => {
      gains[id] = audibleGainFromState(sampled[id], anySolo);
    });
    return { master: master.v, tracks: sampled, gains, anySolo };
  }

  global.StudioMixdown = {
    MIXDOWN_DURATION_MODES,
    MAX_MIXDOWN_POINTS,
    SAMPLE_INTERVAL,
    defaultMixdownState,
    cloneMixdownState,
    restoreMixdownState,
    cloneCurve,
    downsampleCurve,
    pushMixPoint,
    sampleCurve,
    mixdownHasAutomation,
    captureSnapshotFrame,
    audibleGainFromState,
    sampleMixdownAt,
  };
})(window);
