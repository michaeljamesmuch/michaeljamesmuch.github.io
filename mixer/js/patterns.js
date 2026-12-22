/* Original 120 BPM patterns for Michael's Studio Mixer. No samples. */
(function (global) {
  const STEPS = 64; // 4 bars of 16th notes

  function empty() {
    return Array(STEPS).fill(0);
  }

  function hits(pairs) {
    const a = empty();
    pairs.forEach(([i, v]) => {
      a[i] = v;
    });
    return a;
  }

  function every(interval, vel, offset) {
    const a = empty();
    for (let i = offset || 0; i < STEPS; i += interval) a[i] = vel;
    return a;
  }

  function merge(a, b) {
    return a.map((v, i) => Math.max(v, b[i] || 0));
  }

  const TRACKS = [
    { id: "drums", name: "Drums", role: "Kick, snare, hats, claps, ghosts", color: "#e0a23a" },
    { id: "pads", name: "Pads & Strings", role: "Warm chords and airy strings", color: "#6aa7e0" },
    { id: "horns", name: "Horns & Brass", role: "Low horns, stabs, and swells", color: "#e0c36a" },
    { id: "keys", name: "Rhodes & Keys", role: "Electric piano chords and arps", color: "#3dcc8a" },
    { id: "bass", name: "Bass", role: "Warm bassline and sub groove", color: "#c9844a" },
    { id: "perc", name: "Percussion & Fills", role: "Shakers, congas, toms, risers", color: "#d46a8a" },
  ];

  const PRESETS = {
    boomBap: {
      id: "boomBap",
      name: "Classic Boom-Bap",
      bpm: 120,
      volumes: { drums: 0.9, pads: 0.52, horns: 0.4, keys: 0.64, bass: 0.8, perc: 0.46 },
      chords: [
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [48, 52, 55, 59],
        [55, 59, 62, 65],
      ],
      padHold: 16,
      drums: {
        kick: hits([[0, 1], [6, 0.72], [10, 0.88], [16, 1], [22, 0.7], [26, 0.9], [32, 1], [38, 0.74], [42, 0.86], [48, 1], [54, 0.68], [58, 0.92], [61, 0.4]]),
        snare: hits([[4, 1], [12, 1], [20, 1], [28, 1], [36, 1], [44, 1], [52, 1], [60, 1], [63, 0.55]]),
        hat: merge(every(2, 0.42), hits([[3, 0.28], [7, 0.3], [11, 0.26], [15, 0.34], [19, 0.28], [23, 0.3], [27, 0.26], [31, 0.36], [35, 0.28], [39, 0.3], [43, 0.26], [47, 0.34], [51, 0.28], [55, 0.3], [59, 0.32], [63, 0.4]])),
        openHat: hits([[14, 0.45], [30, 0.45], [46, 0.45], [62, 0.5]]),
        clap: hits([[12, 0.55], [28, 0.55], [44, 0.55], [60, 0.6]]),
        ghost: hits([[2, 0.22], [9, 0.18], [18, 0.22], [25, 0.18], [34, 0.22], [41, 0.18], [50, 0.22], [57, 0.2]]),
      },
      bass: [
        { step: 0, midi: 33, dur: 3 }, { step: 6, midi: 33, dur: 2 }, { step: 10, midi: 36, dur: 2 },
        { step: 16, midi: 29, dur: 3 }, { step: 22, midi: 29, dur: 2 }, { step: 26, midi: 33, dur: 2 },
        { step: 32, midi: 24, dur: 3 }, { step: 38, midi: 24, dur: 2 }, { step: 42, midi: 28, dur: 2 },
        { step: 48, midi: 31, dur: 3 }, { step: 54, midi: 31, dur: 2 }, { step: 58, midi: 35, dur: 2 }, { step: 62, midi: 33, dur: 2 },
      ],
      keys: {
        chords: true,
        arp: [69, 72, 76, 79, 76, 72, 65, 69, 72, 76, 72, 69, 64, 67, 71, 74, 71, 67, 67, 71, 74, 77, 74, 71],
        arpEvery: 2,
      },
      horns: {
        low: [{ step: 0, midi: 45, dur: 8, vel: 0.45 }, { step: 32, midi: 41, dur: 8, vel: 0.42 }],
        stabs: [{ step: 12, notes: [64, 67, 71], dur: 2 }, { step: 28, notes: [60, 64, 67], dur: 2 }, { step: 44, notes: [59, 62, 67], dur: 2 }, { step: 60, notes: [64, 67, 72], dur: 3 }],
        swells: [{ step: 48, notes: [52, 55, 59], dur: 14 }],
      },
      perc: {
        shaker: every(2, 0.28, 1),
        conga: hits([[7, 0.4], [15, 0.35], [23, 0.4], [31, 0.38], [39, 0.4], [47, 0.35], [55, 0.42], [63, 0.45]]),
        tamb: hits([[4, 0.3], [12, 0.3], [20, 0.3], [28, 0.3], [36, 0.3], [44, 0.3], [52, 0.3], [60, 0.34]]),
        toms: [{ step: 60, midi: 50, vel: 0.55 }, { step: 61, midi: 47, vel: 0.6 }, { step: 62, midi: 45, vel: 0.7 }, { step: 63, midi: 43, vel: 0.8 }],
        riser: [{ step: 56, dur: 8 }],
      },
    },

    arena: {
      id: "arena",
      name: "Arena Bounce",
      bpm: 120,
      volumes: { drums: 0.92, pads: 0.48, horns: 0.7, keys: 0.5, bass: 0.78, perc: 0.55 },
      chords: [
        [52, 55, 59, 62],
        [48, 52, 55, 59],
        [45, 48, 52, 55],
        [47, 50, 54, 57],
      ],
      padHold: 16,
      drums: {
        kick: every(4, 1),
        snare: hits([[4, 0.7], [12, 0.7], [20, 0.7], [28, 0.7], [36, 0.7], [44, 0.7], [52, 0.7], [60, 0.75]]),
        hat: every(2, 0.38),
        openHat: hits([[6, 0.4], [14, 0.4], [22, 0.4], [30, 0.4], [38, 0.4], [46, 0.4], [54, 0.4], [62, 0.45]]),
        clap: hits([[4, 1], [12, 1], [20, 1], [28, 1], [36, 1], [44, 1], [52, 1], [60, 1]]),
        ghost: hits([[3, 0.16], [11, 0.16], [19, 0.16], [27, 0.16], [35, 0.16], [43, 0.16], [51, 0.16], [59, 0.18]]),
      },
      bass: [
        { step: 0, midi: 28, dur: 3 }, { step: 4, midi: 28, dur: 2 }, { step: 8, midi: 31, dur: 2 }, { step: 12, midi: 28, dur: 3 },
        { step: 16, midi: 24, dur: 3 }, { step: 20, midi: 24, dur: 2 }, { step: 24, midi: 28, dur: 2 }, { step: 28, midi: 31, dur: 3 },
        { step: 32, midi: 21, dur: 3 }, { step: 36, midi: 21, dur: 2 }, { step: 40, midi: 24, dur: 2 }, { step: 44, midi: 28, dur: 3 },
        { step: 48, midi: 23, dur: 3 }, { step: 52, midi: 23, dur: 2 }, { step: 56, midi: 26, dur: 2 }, { step: 60, midi: 28, dur: 3 },
      ],
      keys: {
        chords: true,
        arp: [76, 79, 83, 79, 72, 76, 79, 76, 69, 72, 76, 72, 71, 74, 78, 74],
        arpEvery: 4,
      },
      horns: {
        low: [{ step: 0, midi: 40, dur: 6, vel: 0.5 }, { step: 16, midi: 36, dur: 6, vel: 0.48 }, { step: 32, midi: 33, dur: 6, vel: 0.5 }, { step: 48, midi: 35, dur: 6, vel: 0.5 }],
        stabs: [
          { step: 0, notes: [64, 67, 71], dur: 2 }, { step: 6, notes: [64, 67, 71], dur: 1 },
          { step: 16, notes: [60, 64, 67], dur: 2 }, { step: 22, notes: [60, 64, 67], dur: 1 },
          { step: 32, notes: [57, 60, 64], dur: 2 }, { step: 38, notes: [57, 60, 64], dur: 1 },
          { step: 48, notes: [59, 62, 66], dur: 2 }, { step: 54, notes: [62, 66, 69], dur: 2 }, { step: 60, notes: [64, 67, 71], dur: 3 },
        ],
        swells: [{ step: 28, notes: [55, 59, 62], dur: 4 }, { step: 60, notes: [59, 62, 66], dur: 4 }],
      },
      perc: {
        shaker: every(1, 0.22),
        conga: hits([[2, 0.45], [6, 0.35], [10, 0.45], [14, 0.4], [18, 0.45], [22, 0.35], [26, 0.45], [30, 0.4], [34, 0.45], [38, 0.35], [42, 0.45], [46, 0.4], [50, 0.45], [54, 0.35], [58, 0.5], [62, 0.55]]),
        tamb: every(4, 0.32, 2),
        toms: [{ step: 61, midi: 48, vel: 0.6 }, { step: 62, midi: 45, vel: 0.7 }, { step: 63, midi: 41, vel: 0.85 }],
        riser: [{ step: 48, dur: 16 }],
      },
    },

    drumline: {
      id: "drumline",
      name: "Drumline Cadence",
      bpm: 120,
      volumes: { drums: 0.95, pads: 0.38, horns: 0.62, keys: 0.36, bass: 0.7, perc: 0.72 },
      chords: [
        [50, 53, 57],
        [50, 53, 57],
        [45, 48, 52],
        [47, 50, 53],
      ],
      padHold: 16,
      drums: {
        kick: hits([[0, 1], [3, 0.7], [6, 0.85], [8, 1], [11, 0.7], [14, 0.9], [16, 1], [19, 0.7], [22, 0.85], [24, 1], [27, 0.7], [30, 0.9], [32, 1], [35, 0.7], [38, 0.85], [40, 1], [43, 0.7], [46, 0.9], [48, 1], [51, 0.7], [54, 0.85], [56, 1], [58, 0.8], [60, 0.9], [62, 1]]),
        snare: merge(every(2, 0.55), hits([[0, 0.9], [4, 1], [8, 0.9], [12, 1], [16, 0.9], [20, 1], [24, 0.9], [28, 1], [32, 0.9], [36, 1], [40, 0.9], [44, 1], [48, 0.9], [52, 1], [56, 0.85], [57, 0.7], [58, 0.8], [59, 0.75], [60, 0.9], [61, 0.85], [62, 0.95], [63, 1]])),
        hat: every(1, 0.2),
        openHat: hits([[7, 0.35], [15, 0.35], [23, 0.35], [31, 0.35], [39, 0.35], [47, 0.35], [55, 0.4], [63, 0.45]]),
        clap: hits([[4, 0.4], [12, 0.4], [20, 0.4], [28, 0.4], [36, 0.4], [44, 0.4], [52, 0.4], [60, 0.5]]),
        ghost: every(2, 0.18, 1),
      },
      bass: [
        { step: 0, midi: 26, dur: 4 }, { step: 8, midi: 26, dur: 4 },
        { step: 16, midi: 26, dur: 4 }, { step: 24, midi: 29, dur: 4 },
        { step: 32, midi: 21, dur: 4 }, { step: 40, midi: 21, dur: 4 },
        { step: 48, midi: 23, dur: 4 }, { step: 56, midi: 26, dur: 4 },
      ],
      keys: {
        chords: true,
        arp: [62, 65, 69, 65, 62, 65, 69, 72, 57, 60, 64, 60, 59, 62, 65, 69],
        arpEvery: 4,
      },
      horns: {
        low: [{ step: 0, midi: 38, dur: 8, vel: 0.55 }, { step: 16, midi: 38, dur: 8, vel: 0.5 }, { step: 32, midi: 33, dur: 8, vel: 0.55 }, { step: 48, midi: 35, dur: 8, vel: 0.55 }],
        stabs: [
          { step: 0, notes: [62, 65, 69], dur: 3 }, { step: 8, notes: [62, 65, 69], dur: 2 },
          { step: 16, notes: [62, 65, 69], dur: 3 }, { step: 24, notes: [65, 69, 72], dur: 2 },
          { step: 32, notes: [57, 60, 64], dur: 3 }, { step: 40, notes: [57, 60, 64], dur: 2 },
          { step: 48, notes: [59, 62, 65], dur: 3 }, { step: 56, notes: [62, 65, 69], dur: 4 },
        ],
        swells: [{ step: 56, notes: [50, 53, 57, 62], dur: 8 }],
      },
      perc: {
        shaker: every(1, 0.18),
        conga: hits([[4, 0.5], [12, 0.5], [20, 0.5], [28, 0.5], [36, 0.5], [44, 0.5], [52, 0.5], [60, 0.6]]),
        tamb: every(2, 0.28),
        toms: [
          { step: 14, midi: 50, vel: 0.5 }, { step: 15, midi: 47, vel: 0.55 },
          { step: 30, midi: 50, vel: 0.5 }, { step: 31, midi: 45, vel: 0.6 },
          { step: 46, midi: 48, vel: 0.55 }, { step: 47, midi: 43, vel: 0.65 },
          { step: 60, midi: 50, vel: 0.6 }, { step: 61, midi: 47, vel: 0.7 }, { step: 62, midi: 45, vel: 0.8 }, { step: 63, midi: 41, vel: 0.9 },
        ],
        riser: [{ step: 56, dur: 8 }],
      },
    },

    funk: {
      id: "funk",
      name: "Old-School Funk Groove",
      bpm: 120,
      volumes: { drums: 0.86, pads: 0.42, horns: 0.58, keys: 0.72, bass: 0.88, perc: 0.6 },
      chords: [
        [52, 56, 59, 62],
        [52, 56, 59, 62],
        [45, 49, 52, 55],
        [47, 50, 54, 57],
      ],
      padHold: 16,
      drums: {
        kick: hits([[0, 1], [3, 0.55], [6, 0.8], [10, 0.7], [16, 1], [19, 0.5], [22, 0.82], [26, 0.68], [32, 1], [35, 0.55], [38, 0.8], [42, 0.72], [48, 1], [51, 0.5], [54, 0.84], [58, 0.7], [61, 0.45]]),
        snare: hits([[4, 1], [12, 1], [20, 1], [28, 1], [36, 1], [44, 1], [52, 1], [60, 1]]),
        hat: merge(every(1, 0.22), every(2, 0.18, 1)),
        openHat: hits([[7, 0.38], [15, 0.42], [23, 0.38], [31, 0.42], [39, 0.38], [47, 0.42], [55, 0.38], [63, 0.48]]),
        clap: hits([[12, 0.35], [28, 0.35], [44, 0.35], [60, 0.4]]),
        ghost: hits([[2, 0.28], [5, 0.2], [9, 0.26], [11, 0.18], [14, 0.24], [18, 0.28], [21, 0.2], [25, 0.26], [27, 0.18], [30, 0.24], [34, 0.28], [37, 0.2], [41, 0.26], [43, 0.18], [46, 0.24], [50, 0.28], [53, 0.2], [57, 0.26], [59, 0.2], [62, 0.3]]),
      },
      bass: [
        { step: 0, midi: 28, dur: 2 }, { step: 3, midi: 28, dur: 1 }, { step: 4, midi: 31, dur: 1 }, { step: 6, midi: 33, dur: 2 }, { step: 8, midi: 35, dur: 1 }, { step: 10, midi: 33, dur: 2 }, { step: 12, midi: 31, dur: 2 }, { step: 14, midi: 28, dur: 2 },
        { step: 16, midi: 28, dur: 2 }, { step: 19, midi: 28, dur: 1 }, { step: 20, midi: 31, dur: 1 }, { step: 22, midi: 33, dur: 2 }, { step: 24, midi: 35, dur: 1 }, { step: 26, midi: 38, dur: 2 }, { step: 28, midi: 35, dur: 2 }, { step: 30, midi: 33, dur: 2 },
        { step: 32, midi: 21, dur: 2 }, { step: 35, midi: 21, dur: 1 }, { step: 36, midi: 24, dur: 1 }, { step: 38, midi: 26, dur: 2 }, { step: 40, midi: 28, dur: 1 }, { step: 42, midi: 26, dur: 2 }, { step: 44, midi: 24, dur: 2 }, { step: 46, midi: 21, dur: 2 },
        { step: 48, midi: 23, dur: 2 }, { step: 51, midi: 23, dur: 1 }, { step: 52, midi: 26, dur: 1 }, { step: 54, midi: 28, dur: 2 }, { step: 56, midi: 30, dur: 1 }, { step: 58, midi: 28, dur: 2 }, { step: 60, midi: 26, dur: 2 }, { step: 62, midi: 28, dur: 2 },
      ],
      keys: {
        chords: true,
        arp: [76, 79, 83, 80, 76, 79, 83, 86, 69, 73, 76, 73, 71, 74, 78, 81],
        arpEvery: 2,
      },
      horns: {
        low: [{ step: 8, midi: 40, dur: 4, vel: 0.4 }, { step: 24, midi: 40, dur: 4, vel: 0.4 }, { step: 40, midi: 33, dur: 4, vel: 0.4 }, { step: 56, midi: 35, dur: 4, vel: 0.42 }],
        stabs: [
          { step: 4, notes: [64, 68, 71], dur: 1 }, { step: 10, notes: [64, 68, 71], dur: 1 },
          { step: 20, notes: [64, 68, 71], dur: 1 }, { step: 26, notes: [66, 69, 73], dur: 1 },
          { step: 36, notes: [57, 61, 64], dur: 1 }, { step: 42, notes: [57, 61, 64], dur: 1 },
          { step: 52, notes: [59, 62, 66], dur: 1 }, { step: 58, notes: [62, 66, 69], dur: 2 },
        ],
        swells: [{ step: 28, notes: [52, 56, 59], dur: 4 }],
      },
      perc: {
        shaker: every(1, 0.26),
        conga: hits([[0, 0.5], [3, 0.35], [6, 0.45], [8, 0.3], [11, 0.4], [14, 0.5], [16, 0.5], [19, 0.35], [22, 0.45], [24, 0.3], [27, 0.4], [30, 0.5], [32, 0.5], [35, 0.35], [38, 0.45], [40, 0.3], [43, 0.4], [46, 0.5], [48, 0.5], [51, 0.35], [54, 0.45], [56, 0.3], [59, 0.45], [62, 0.55]]),
        tamb: every(2, 0.3, 1),
        toms: [{ step: 61, midi: 49, vel: 0.5 }, { step: 62, midi: 46, vel: 0.6 }, { step: 63, midi: 42, vel: 0.7 }],
        riser: [{ step: 60, dur: 4 }],
      },
    },

    bond: {
      id: "bond",
      name: "Cinematic Bond Score",
      bpm: 120,
      volumes: { drums: 0.72, pads: 0.78, horns: 0.74, keys: 0.58, bass: 0.76, perc: 0.4 },
      chords: [
        [50, 53, 57, 60],
        [46, 50, 53, 57],
        [43, 46, 50, 53],
        [45, 49, 52, 55],
      ],
      padHold: 16,
      drums: {
        kick: hits([[0, 1], [8, 0.7], [16, 1], [24, 0.72], [32, 1], [40, 0.7], [48, 1], [56, 0.8], [60, 0.55]]),
        snare: hits([[4, 0.55], [12, 0.85], [20, 0.55], [28, 0.9], [36, 0.55], [44, 0.85], [52, 0.55], [60, 0.95]]),
        hat: every(4, 0.28),
        openHat: hits([[14, 0.3], [30, 0.3], [46, 0.3], [62, 0.35]]),
        clap: hits([[12, 0.4], [28, 0.45], [44, 0.4], [60, 0.5]]),
        ghost: hits([[6, 0.16], [10, 0.14], [22, 0.16], [26, 0.14], [38, 0.16], [42, 0.14], [54, 0.16], [58, 0.18]]),
      },
      bass: [
        { step: 0, midi: 26, dur: 8 }, { step: 8, midi: 26, dur: 6 }, { step: 14, midi: 29, dur: 2 },
        { step: 16, midi: 22, dur: 8 }, { step: 24, midi: 22, dur: 6 }, { step: 30, midi: 26, dur: 2 },
        { step: 32, midi: 19, dur: 8 }, { step: 40, midi: 19, dur: 6 }, { step: 46, midi: 22, dur: 2 },
        { step: 48, midi: 21, dur: 8 }, { step: 56, midi: 21, dur: 4 }, { step: 60, midi: 25, dur: 4 },
      ],
      keys: {
        chords: true,
        arp: [62, 65, 69, 72, 74, 72, 69, 65, 58, 62, 65, 69, 70, 69, 65, 62, 55, 58, 62, 65, 67, 65, 62, 58, 57, 61, 64, 69, 73, 69, 64, 61],
        arpEvery: 2,
      },
      horns: {
        low: [{ step: 0, midi: 38, dur: 16, vel: 0.5 }, { step: 16, midi: 34, dur: 16, vel: 0.48 }, { step: 32, midi: 31, dur: 16, vel: 0.5 }, { step: 48, midi: 33, dur: 16, vel: 0.52 }],
        stabs: [
          { step: 0, notes: [62, 65, 69], dur: 3 },
          { step: 8, notes: [65, 69, 72], dur: 2 },
          { step: 16, notes: [58, 62, 65], dur: 3 },
          { step: 24, notes: [62, 65, 70], dur: 2 },
          { step: 32, notes: [55, 58, 62], dur: 3 },
          { step: 40, notes: [58, 62, 67], dur: 2 },
          { step: 48, notes: [57, 61, 64], dur: 3 },
          { step: 56, notes: [61, 64, 69], dur: 4 },
        ],
        swells: [{ step: 0, notes: [50, 53, 57], dur: 16 }, { step: 32, notes: [46, 50, 53], dur: 16 }, { step: 48, notes: [49, 52, 57, 61], dur: 16 }],
      },
      perc: {
        shaker: every(4, 0.2, 2),
        conga: hits([[8, 0.3], [24, 0.3], [40, 0.3], [56, 0.35]]),
        tamb: hits([[12, 0.22], [28, 0.22], [44, 0.22], [60, 0.28]]),
        toms: [{ step: 60, midi: 47, vel: 0.45 }, { step: 62, midi: 43, vel: 0.55 }, { step: 63, midi: 40, vel: 0.65 }],
        riser: [{ step: 48, dur: 16 }],
      },
    },
  };

  const PRESET_ORDER = ["boomBap", "arena", "drumline", "funk", "bond"];

  const SEQ_MAX_STEPS = 32;
  const SEQ_DRUMS = [
    { id: "kick", name: "Kick", padName: "Kick" },
    { id: "snare", name: "Snare", padName: "Snare" },
    { id: "hat", name: "Hi-Hat", padName: "Hi-Hat" },
    { id: "tom", name: "Tom/Clap", padName: "Tom" },
    { id: "conga", name: "Conga", padName: "Conga" },
    { id: "cymbal", name: "Heavy Cymbal", padName: "Heavy Cymbal" },
    { id: "triangle", name: "Triangle", padName: "Triangle" },
    { id: "shaker", name: "Shaker", padName: "Shaker" },
  ];
  const SEQ_DRUM_IDS = SEQ_DRUMS.map((drum) => drum.id);
  const SEQ_SCALES = {
    cMinor: { id: "cMinor", name: "C Minor", notes: [72, 70, 67, 65, 63, 60], root: 60, fifth: 67 },
    cMajor: { id: "cMajor", name: "C Major", notes: [72, 69, 67, 64, 62, 60], root: 60, fifth: 67 },
    dDorian: { id: "dDorian", name: "D Dorian", notes: [74, 72, 71, 69, 67, 65, 64, 62], root: 62, fifth: 69 },
  };
  const SEQ_SCALE_ORDER = ["cMinor", "cMajor", "dDorian"];
  const SEQ_VOICES = [
    { id: "piano", name: "Piano", sustainDefault: false },
    { id: "organ", name: "Organ", sustainDefault: true },
    { id: "synth", name: "Synth", sustainDefault: true },
    { id: "harpsichord", name: "Harpsichord", sustainDefault: false },
    { id: "rhodes", name: "Rhodes & Keys", sustainDefault: false },
    { id: "bass", name: "Bass", sustainDefault: false },
    { id: "brass", name: "Horns & Brass", sustainDefault: true },
    { id: "pads", name: "Pads & Strings", sustainDefault: true },
    { id: "marimba", name: "Marimba", sustainDefault: false },
    { id: "sax", name: "Saxophone (Solo)", sustainDefault: true },
    { id: "trumpet", name: "Trumpet (Solo)", sustainDefault: true },
    { id: "vibraphone", name: "Vibraphone", sustainDefault: false },
    { id: "guitar", name: "Plucked Guitar", sustainDefault: false },
    { id: "recViolin", name: "Recorded Violin Section", sustainDefault: true, recorded: true },
    { id: "recViola", name: "Recorded Viola Section", sustainDefault: true, recorded: true },
    { id: "recCello", name: "Recorded Cello Section", sustainDefault: true, recorded: true },
    { id: "recSoloViolin", name: "Recorded Solo Violin", sustainDefault: true, recorded: true },
    { id: "recBass", name: "Recorded Double Bass", sustainDefault: true, recorded: true },
    { id: "recHarp", name: "Recorded Harp", sustainDefault: false, recorded: true },
    { id: "recFlute", name: "Recorded Flute", sustainDefault: true, recorded: true },
    { id: "recOboe", name: "Recorded Oboe", sustainDefault: true, recorded: true },
    { id: "recClarinet", name: "Recorded Clarinet", sustainDefault: true, recorded: true },
    { id: "recBassoon", name: "Recorded Bassoon", sustainDefault: true, recorded: true },
    { id: "recHorn", name: "Recorded French Horn", sustainDefault: true, recorded: true },
    { id: "recTrumpet", name: "Recorded Trumpet", sustainDefault: true, recorded: true },
    { id: "recTrombone", name: "Recorded Trombone", sustainDefault: true, recorded: true },
    { id: "recTuba", name: "Recorded Tuba", sustainDefault: true, recorded: true },
    { id: "recPiano", name: "Recorded Upright Piano", sustainDefault: false, recorded: true },
    { id: "recOrgan", name: "Recorded Pipe Organ", sustainDefault: true, recorded: true },
    { id: "recTimpani", name: "Recorded Timpani", sustainDefault: false, recorded: true },
  ];
  const SEQ_VOICE_IDS = SEQ_VOICES.map((v) => v.id);
  const KEYS_VOICES = SEQ_VOICE_IDS.slice();
  const SUSTAIN_VOICES = SEQ_VOICES.filter((v) => v.sustainDefault).map((v) => v.id);
  const MAX_INSTRUMENT_TRACKS = 6;
  const INSTRUMENT_TRACK_COLORS = ["#7ad0b0", "#e0a23a", "#6aa7e0", "#d46a8a", "#c9844a", "#d4af37"];
  const NEW_TRACK_VOICES = ["marimba", "sax", "harpsichord", "trumpet", "vibraphone", "guitar"];
  const SEQ_TRACKS = [
    { id: "seqBeat", name: "Seq Drums", role: "Kick, snare, hats, toms, and percussion", color: "#e0a23a", sequencer: true },
    { id: "seqBass", name: "Seq Bass", role: "Rhythm-locked bassline", color: "#c9844a", sequencer: true },
    { id: "seqKeys", name: "Seq Keys", role: "Rhythm-locked Rhodes and keys", color: "#3dcc8a", sequencer: true },
    { id: "seqHorns", name: "Seq Horns", role: "Rhythm-locked brass stabs", color: "#e0c36a", sequencer: true },
    { id: "seqPads", name: "Seq Pads", role: "Rhythm-locked pad swells", color: "#6aa7e0", sequencer: true },
    { id: "seqPerc", name: "Seq Perc", role: "Rhythm-locked shaker, rim, and conga", color: "#d46a8a", sequencer: true },
    { id: "seqMelody", name: "Track 2 · Melody", role: "Scale-locked instrument grid", color: "#7ad0b0", sequencer: true, instrumentTrack: true },
  ];
  const ASSIGN_TARGETS = [
    { id: "drums", trackId: "seqBeat", name: "Drums (Beat Grid)" },
    { id: "bass", trackId: "seqBass", name: "Bass" },
    { id: "keys", trackId: "seqKeys", name: "Rhodes & Keys" },
    { id: "horns", trackId: "seqHorns", name: "Horns & Brass" },
    { id: "pads", trackId: "seqPads", name: "Pads & Strings" },
    { id: "perc", trackId: "seqPerc", name: "Percussion" },
  ];

  function emptySeqRow() {
    return Array(SEQ_MAX_STEPS).fill(0);
  }

  function emptyBeatRows() {
    const beat = {};
    SEQ_DRUM_IDS.forEach((id) => {
      beat[id] = emptySeqRow();
    });
    return beat;
  }

  function emptyPart() {
    return Array(SEQ_MAX_STEPS).fill(null);
  }

  function voiceMeta(id) {
    return SEQ_VOICES.find((v) => v.id === id) || SEQ_VOICES.find((v) => v.id === "rhodes");
  }

  function voiceName(id) {
    return voiceMeta(id).name;
  }

  function defaultSustainForVoice(voice) {
    return SUSTAIN_VOICES.indexOf(voice) >= 0;
  }

  function mixerIdForInstrument(track) {
    if (!track || track.id === "melody" || track.number === 2) return "seqMelody";
    return "seqInst" + track.number;
  }

  function instrumentTrackTitle(track) {
    return "Track " + track.number + " · " + voiceName(track.voice);
  }

  function makeInstrumentTrack(number, voice, notes, sustain, drive) {
    const n = Math.max(2, Number(number) || 2);
    const v = SEQ_VOICE_IDS.indexOf(voice) >= 0 ? voice : (n === 2 ? "rhodes" : NEW_TRACK_VOICES[(n - 3) % NEW_TRACK_VOICES.length]);
    const drivePct = Math.max(0, Math.min(100, drive == null ? 0 : Number(drive) || 0));
    return {
      id: n === 2 ? "melody" : "inst" + n,
      number: n,
      voice: v,
      sustain: sustain == null ? defaultSustainForVoice(v) : !!sustain,
      drive: drivePct,
      notes: notes ? notes : emptyPart(),
    };
  }

  function clonePartCells(part) {
    const next = emptyPart();
    const src = Array.isArray(part) ? part : [];
    for (let i = 0; i < SEQ_MAX_STEPS; i++) next[i] = src[i] ? Object.assign({}, src[i]) : null;
    return next;
  }

  function cloneInstrumentTrack(track) {
    return makeInstrumentTrack(track.number, track.voice, clonePartCells(track.notes), track.sustain, track.drive);
  }

  function defaultInstrumentTracks(voice, melody) {
    return [makeInstrumentTrack(2, voice || "rhodes", clonePartCells(melody), defaultSustainForVoice(voice || "rhodes"))];
  }

  function cellMidi(cell) {
    return cell && cell.midi ? cell.midi : null;
  }

  function tiedRunLength(notes, start, steps) {
    const midi = cellMidi(notes[start]);
    if (!midi) return 0;
    let len = 1;
    while (len < steps) {
      const next = notes[(start + len) % steps];
      if (cellMidi(next) !== midi) break;
      len += 1;
    }
    return len;
  }

  function isTiedRunStart(notes, step, steps) {
    const midi = cellMidi(notes[step]);
    if (!midi) return false;
    const prev = notes[(step - 1 + steps) % steps];
    return cellMidi(prev) !== midi;
  }

  function tiedNoteRuns(notes, steps, sustain) {
    const n = steps === 32 ? 32 : 16;
    const src = Array.isArray(notes) ? notes : [];
    const runs = [];
    if (!sustain) {
      for (let s = 0; s < n; s++) {
        if (cellMidi(src[s])) runs.push({ start: s, length: 1, midi: src[s].midi, cell: src[s] });
      }
      return runs;
    }
    let allSame = true;
    const firstMidi = cellMidi(src[0]);
    if (firstMidi) {
      for (let s = 1; s < n; s++) {
        if (cellMidi(src[s]) !== firstMidi) {
          allSame = false;
          break;
        }
      }
      if (allSame) {
        runs.push({ start: 0, length: n, midi: firstMidi, cell: src[0] });
        return runs;
      }
    }
    for (let s = 0; s < n; s++) {
      if (!isTiedRunStart(src, s, n)) continue;
      runs.push({ start: s, length: tiedRunLength(src, s, n), midi: src[s].midi, cell: src[s] });
    }
    return runs;
  }

  function tieRoleAt(notes, step, steps, sustain) {
    if (!sustain) return cellMidi(notes[step]) ? "single" : "";
    const n = steps === 32 ? 32 : 16;
    const midi = cellMidi(notes[step]);
    if (!midi) return "";
    const prevSame = cellMidi(notes[(step - 1 + n) % n]) === midi;
    const nextSame = cellMidi(notes[(step + 1) % n]) === midi;
    if (prevSame && nextSame) return "mid";
    if (!prevSame && nextSame) return "start";
    if (prevSame && !nextSame) return "end";
    return "single";
  }

  function emptySequencer() {
    const melody = emptyPart();
    return {
      steps: 16,
      scale: "cMinor",
      voice: "rhodes",
      keysVoice: "rhodes",
      liveVoice: "rhodes",
      activeTrackId: "melody",
      beat: emptyBeatRows(),
      melody,
      melodyTracks: defaultInstrumentTracks("rhodes", melody),
      parts: {
        bass: emptyPart(),
        keys: emptyPart(),
        horns: emptyPart(),
        pads: emptyPart(),
        perc: emptyPart(),
      },
    };
  }

  global.StudioPatterns = {
    STEPS,
    TRACKS,
    PRESETS,
    PRESET_ORDER,
    SEQ_MAX_STEPS,
    SEQ_DRUMS,
    SEQ_DRUM_IDS,
    SEQ_SCALES,
    SEQ_SCALE_ORDER,
    SEQ_VOICES,
    SEQ_VOICE_IDS,
    KEYS_VOICES,
    SUSTAIN_VOICES,
    MAX_INSTRUMENT_TRACKS,
    INSTRUMENT_TRACK_COLORS,
    NEW_TRACK_VOICES,
    SEQ_TRACKS,
    ASSIGN_TARGETS,
    emptySequencer,
    emptyBeatRows,
    emptyPart,
    voiceMeta,
    voiceName,
    defaultSustainForVoice,
    mixerIdForInstrument,
    instrumentTrackTitle,
    makeInstrumentTrack,
    cloneInstrumentTrack,
    clonePartCells,
    defaultInstrumentTracks,
    tiedNoteRuns,
    tieRoleAt,
    isTiedRunStart,
    tiedRunLength,
  };
})(window);
