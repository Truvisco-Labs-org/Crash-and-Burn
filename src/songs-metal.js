// Heavy metal song book for Crash 'N' Burn: Redline 2044.
// Three original heavy metal songs:
//   Crash Course - "Slag Hammer"   (thrash / speed metal, E minor, 184 BPM)
//   Wasteland    - "Winterfang"    (heavy / doom-flavoured metal, F# minor, 100 BPM)
//   Deathdrome   - "The Last Burn" (power metal anthem, A minor, 172 BPM, twin guitars)
// Every riff, groove and melody here is original and written for this project.
// Notation is the same as src/songs.js. These songs add the heavy metal guitar
// token P/p (a tight palm-muted power-chord chug) and the tight double-kick
// drum tokens T/t. A bar has 16 sixteenth-note steps.

// Sixteenth-step pattern from "step token" pairs: s16('0 O 2 P 3 P') -> 'O.PP............'.
const s16 = (spec) => {
  const out = Array(16).fill('.');
  const parts = spec.trim().split(/\s+/);
  if (parts.length % 2) throw new Error(`bad step spec "${spec}"`);
  for (let i = 0; i < parts.length; i += 2) {
    const step = Number(parts[i]);
    const tok = parts[i + 1];
    if (!Number.isInteger(step) || step < 0 || step > 15 || !/^[A-Za-z]$/.test(tok)) throw new Error(`bad step token "${parts[i]} ${tok}"`);
    out[step] = tok;
  }
  return out.join('');
};

// Run of lead notes: one note per sixteenth step, starting at `step`.
const run = (step, notes, dur = 1, o = null) => notes.map((m, i) => [step + i, m, dur, o]);

// Shared heavy metal patterns.
const GALLOP_GTR = 'O.PPO.PPO.PPO.PP';     // power chord on each beat, two 16th chugs between
const GALLOP_BASS = 'R.rrR.rrR.rrR.rr';
const GALLOP_KICK = 'T.ttT.ttT.ttT.tt';    // tight kick gallop locked to the guitar
const DBL_KICK = 'TtttTtttTtttTttt';       // 16th-note double kick, accent on each beat
const CHORUS_GTR = 'O.OPO.OPO.OPO.OP';     // 8th-note power chords with 16th chug pick-ups
const CHORUS_BASS = 'R.RRR.RRR.RRR.RR';
const OPEN_GTR = 'O.O.O.O.O.O.O.O.';       // big open 8th-note power chords
const SN = '....X.......X...';              // snare on beats 2 and 4
const REST16 = '................';
const HAT8M = 'x.x.x.x.x.x.x.x.';
const RIDE8 = 'X.x.X.x.X.x.X.x.';
const CRASH1 = 'X...............';

// ------------------------------------------------------------------ Crash Course: Slag Hammer
// E minor, 184 BPM. Thrash / speed heavy metal for the volcanic foundry:
// galloping E5 riff, Phrygian F and B7 (harmonic-minor V), 16th-note double
// kick, a driving minor-key chorus and a shredding 16th-note solo.

const SH_V1 = s16('0 P 1 P 3 P 4 P 5 P 7 P 8 P 9 P 11 P 12 P 13 P 15 P');
const SH_V2 = s16('0 P 1 P 3 P 4 P 5 P 7 P 8 P 9 P 11 P 12 P 13 P 14 P 15 P');
const SH_VB1 = s16('0 R 1 R 3 R 4 R 5 R 7 R 8 R 9 R 11 R 12 R 13 R 15 R');
const SH_VB2 = s16('0 R 1 R 3 R 4 R 5 R 7 R 8 R 9 R 11 R 12 R 13 R 14 R 15 R');
const SH_T3 = s16('0 O 3 P 6 O 8 O 11 P 14 O');
const SH_T3_BASS = s16('0 R 3 R 6 R 8 R 11 R 14 R');
const SH_T3_KICK = s16('0 T 3 t 6 T 8 T 11 t 14 T');

const SH_CHORUS_LEAD = [
  // bar 1 (C)
  [0, 76, 3], [4, 79, 3], [8, 83, 4], [12, 81, 1], [13, 79, 1], [14, 76, 2],
  // bar 2 (G)
  [16, 74, 3], [20, 71, 1], [22, 74, 1], [24, 79, 4], [28, 78, 2], [30, 76, 2],
  // bar 3 (D)
  [32, 78, 3], [36, 81, 3], [40, 86, 4], [44, 83, 2], [46, 81, 2],
  // bar 4 (Em)
  [48, 79, 3], [52, 76, 1], [54, 79, 1], [56, 83, 4, { vib: 1 }], [60, 81, 1], [61, 79, 1], [62, 76, 2],
  // bar 5 (C)
  [64, 76, 3], [68, 79, 3], [72, 84, 4], [76, 83, 1], [77, 81, 1], [78, 79, 2],
  // bar 6 (G)
  [80, 79, 3], [84, 74, 1], [86, 74, 1], [88, 79, 3], [92, 81, 2], [94, 83, 2],
  // bar 7 (D)
  [96, 86, 3], [100, 83, 1], [102, 81, 1], [104, 78, 3], [108, 81, 2], [110, 83, 2],
  // bar 8 (B7)
  [112, 83, 3], [116, 81, 1], [118, 78, 1], [120, 75, 4, { vib: 1 }], [124, 78, 2], [126, 83, 2],
];

// Second guitar a diatonic third below for the final chorus.
const SH_CHORUS_LEAD2 = [
  [0, 72, 3], [4, 76, 3], [8, 79, 4], [12, 78, 1], [13, 76, 1], [14, 72, 2],
  [16, 71, 3], [20, 67, 1], [22, 71, 1], [24, 76, 4], [28, 74, 2], [30, 72, 2],
  [32, 74, 3], [36, 78, 3], [40, 83, 4], [44, 79, 2], [46, 78, 2],
  [48, 76, 3], [52, 72, 1], [54, 76, 1], [56, 79, 4, { vib: 1 }], [60, 78, 1], [61, 76, 1], [62, 72, 2],
  [64, 72, 3], [68, 76, 3], [72, 81, 4], [76, 79, 1], [77, 78, 1], [78, 76, 2],
  [80, 76, 3], [84, 71, 1], [86, 71, 1], [88, 76, 3], [92, 78, 2], [94, 79, 2],
  [96, 83, 3], [100, 79, 1], [102, 78, 1], [104, 74, 3], [108, 78, 2], [110, 79, 2],
  [112, 79, 3], [116, 78, 1], [118, 75, 1], [120, 71, 4, { vib: 1 }], [124, 75, 2], [126, 78, 2],
];

const slagVerse = () => ({
  chords: ['Em', 'Em', 'Em', 'Em F', 'Em', 'Em', 'F', 'G'],
  gtr: [SH_V1, SH_V2, SH_V1, SH_V1, SH_V1, SH_V2, GALLOP_GTR, GALLOP_GTR],
  bass: [SH_VB1, SH_VB2, SH_VB1, SH_VB1, SH_VB1, SH_VB2, GALLOP_BASS, GALLOP_BASS],
  drums: {
    kick: [DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, GALLOP_KICK, 'T.ttT.ttT.ttTtTt'],
    snare: [SN, SN, SN, SN, SN, SN, SN, SN],
    hat: HAT8M,
    crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, REST16],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '............hmml'],
  },
  lead: [
    // bar 8 pick-up: E minor run up to E6 and back into the chorus
    ...run(112, [76, 78, 79, 81, 83, 84, 86, 88]),
    [120, 86, 1], [121, 83, 1], [122, 79, 1], [123, 83, 1], [124, 86, 2, { vib: 1 }], [126, 88, 2, { bend: -2 }],
  ],
});

const slagChorus = (final = false) => ({
  chords: ['C', 'G', 'D', 'Em', 'C', 'G', 'D', 'B7'],
  gtr: CHORUS_GTR,
  bass: CHORUS_BASS,
  drums: {
    kick: [DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, 'TtttTtttTtttTTTT'],
    snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
    ...(final ? { ride: RIDE8 } : { hat: HAT8M }),
    crash: [CRASH1, REST16, CRASH1, REST16, CRASH1, REST16, CRASH1, REST16],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '..............ml'],
  },
  lead: SH_CHORUS_LEAD,
  ...(final ? { lead2: SH_CHORUS_LEAD2 } : {}),
});

const SLAG_HAMMER = {
  id: 'crash-course', name: 'Slag Hammer', bpm: 184, swing: 0, clean: false, key: 'E minor', style: 'Thrash metal', metal: true,
  sections: [
    {
      // Intro (4 bars): galloping E5 riff in E Phrygian (F natural), kick locked to the gallop.
      chords: ['Em', 'Em', 'Em', 'Em F'],
      gtr: [GALLOP_GTR, 'O.PPO.PPO.PPPPPP', GALLOP_GTR, GALLOP_GTR],
      bass: [GALLOP_BASS, s16('0 R 2 r 3 r 4 R 6 r 7 r 8 R 10 r 11 r 12 R 13 r 14 r 15 r'), GALLOP_BASS, GALLOP_BASS],
      drums: {
        kick: [GALLOP_KICK, 'T.ttT.ttT.ttTttt', GALLOP_KICK, 'T.ttT.ttT.ttTtTt'],
        snare: [SN, SN, SN, '....X.......X.xx'],
        hat: HAT8M,
        crash: [CRASH1, REST16, CRASH1, REST16],
        tom: [REST16, REST16, REST16, '..............ml'],
      },
    },
    slagVerse(),
    slagChorus(),
    slagVerse(),
    slagChorus(),
    {
      // Bridge (4 bars): syncopated 3+3+2 stomp over Em, F and G.
      chords: ['Em', 'Em', 'F', 'G'],
      gtr: [SH_T3, SH_T3, SH_T3, SH_T3],
      bass: [SH_T3_BASS, SH_T3_BASS, SH_T3_BASS, s16('0 R 3 R 6 R 8 R 11 R 14 R 15 R')],
      drums: {
        kick: [SH_T3_KICK, SH_T3_KICK, SH_T3_KICK, s16('0 T 3 t 6 T 8 T 11 t 12 t 14 T 15 t')],
        snare: [SN, SN, SN, '....X.......X.xx'],
        hat: HAT8M,
        crash: [CRASH1, REST16, CRASH1, REST16],
        tom: [REST16, REST16, REST16, '............hmml'],
      },
    },
    {
      // Solo (8 bars) over Em, C, D and B7: 16th-note runs, arpeggios and a harmonic-minor B7 sweep.
      chords: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'C', 'B7'],
      gtr: GALLOP_GTR,
      bass: GALLOP_BASS,
      drums: {
        kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK],
        snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, CRASH1],
        tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '.............hml'],
      },
      lead: [
        // bar 1 (Em)
        [0, 79, 3, { bend: -2 }], ...run(4, [78, 76, 74, 72]), ...run(8, [71, 74, 76, 78, 79, 81, 83, 84]),
        // bar 2 (Em)
        ...run(16, [86, 84, 83, 81, 79, 78, 76, 74]), ...run(24, [76, 78, 79, 81, 83, 84, 86, 88]),
        // bar 3 (C)
        ...run(32, [84, 79, 76, 79, 84, 79, 76, 79, 86, 84, 79, 84, 88, 86, 84, 79]),
        // bar 4 (D)
        ...run(48, [74, 78, 81, 86, 81, 78, 74, 78, 81, 86, 88, 86, 81, 78, 74, 78]),
        // bar 5 (Em)
        ...run(64, [64, 66, 67, 69, 71, 72, 74, 76, 78, 79, 81, 83, 84, 86, 88, 86]),
        // bar 6 (Em)
        ...run(80, [76, 78, 79, 81, 83, 84, 86, 88]), ...run(88, [88, 86, 84, 83, 81, 79, 78, 76]),
        // bar 7 (C)
        ...run(96, [84, 81, 79, 76, 79, 81, 84, 88, 86, 84, 81, 79, 84, 81, 79, 76]),
        // bar 8 (B7)
        ...run(112, [71, 75, 78, 81, 83, 87, 83, 81, 78, 75, 78, 81, 83, 87, 90, 87]),
      ],
    },
    slagChorus(true),
  ],
};

// ------------------------------------------------------------------ Wasteland: Winterfang
// F# minor, 100 BPM. Heavy, doom-flavoured metal for the frozen badlands:
// syncopated 3+3+2 power-chord stomp, 16th double-kick chorus, a wide-open
// eight-bar chorus hook and a long singing solo.

const WF_W1 = s16('0 O 3 P 6 O 8 O 11 P 14 O');
const WF_W2 = s16('0 O 3 P 6 O 8 O 11 P 12 P 14 P 15 P');
const WF_WB1 = s16('0 R 3 R 6 R 8 R 11 R 14 R');
const WF_WB2 = s16('0 R 3 R 6 R 8 R 11 R 12 R 14 R 15 R');
const WF_WK1 = s16('0 T 3 t 6 T 8 T 11 t 14 T');
const WF_WK2 = s16('0 T 3 t 6 T 8 T 11 t 12 t 14 T 15 t');

const WF_CHORUS_LEAD = [
  // bar 1 (D)
  [0, 81, 2], [2, 83, 2], [4, 85, 3], [8, 83, 1], [10, 81, 2], [12, 78, 2], [14, 81, 2],
  // bar 2 (E)
  [16, 80, 2], [18, 83, 2], [20, 88, 3, { vib: 1 }], [24, 85, 1], [26, 83, 1], [28, 80, 2], [30, 76, 2],
  // bar 3 (F#m)
  [32, 78, 3], [36, 81, 1], [38, 78, 1], [40, 85, 3, { vib: 1 }], [44, 83, 1], [46, 81, 2],
  // bar 4 (F#m)
  [48, 78, 2], [50, 80, 2], [52, 81, 2], [54, 83, 2], [56, 78, 3, { vib: 1 }], [60, 80, 1], [61, 81, 1], [62, 83, 2],
  // bar 5 (D)
  [64, 81, 2], [66, 83, 2], [68, 85, 3], [72, 86, 2], [74, 85, 1], [75, 83, 1], [76, 81, 2], [78, 78, 2],
  // bar 6 (E)
  [80, 80, 2], [82, 83, 2], [84, 88, 3, { vib: 1 }], [88, 86, 1], [90, 83, 1], [92, 80, 2], [94, 76, 2],
  // bar 7 (C#7)
  [96, 80, 1], [97, 83, 1], [98, 85, 2], [100, 83, 2], [102, 80, 2], [104, 77, 2], [106, 80, 2], [108, 83, 2], [110, 85, 2],
  // bar 8 (C#7)
  [112, 85, 2], [114, 83, 1], [115, 80, 1], [116, 85, 2], [118, 83, 1], [119, 80, 1], [120, 77, 2], [122, 80, 1], [123, 83, 1], [124, 85, 2], [126, 83, 1], [127, 80, 1],
];

const WF_CHORUS_LEAD2 = [
  [0, 78, 2], [2, 80, 2], [4, 81, 3], [8, 80, 1], [10, 78, 2], [12, 74, 2], [14, 78, 2],
  [16, 76, 2], [18, 80, 2], [20, 85, 3, { vib: 1 }], [24, 81, 1], [26, 80, 1], [28, 76, 2], [30, 73, 2],
  [32, 74, 3], [36, 78, 1], [38, 74, 1], [40, 81, 3, { vib: 1 }], [44, 80, 1], [46, 78, 2],
  [48, 74, 2], [50, 76, 2], [52, 78, 2], [54, 80, 2], [56, 74, 3, { vib: 1 }], [60, 76, 1], [61, 78, 1], [62, 80, 2],
  [64, 78, 2], [66, 80, 2], [68, 81, 3], [72, 83, 2], [74, 81, 1], [75, 80, 1], [76, 78, 2], [78, 74, 2],
  [80, 76, 2], [82, 80, 2], [84, 85, 3, { vib: 1 }], [88, 83, 1], [90, 80, 1], [92, 76, 2], [94, 73, 2],
  [96, 77, 1], [97, 80, 1], [98, 81, 2], [100, 80, 2], [102, 77, 2], [104, 73, 2], [106, 77, 2], [108, 80, 2], [110, 81, 2],
  [112, 81, 2], [114, 80, 1], [115, 77, 1], [116, 81, 2], [118, 80, 1], [119, 77, 1], [120, 73, 2], [122, 77, 1], [123, 80, 1], [124, 81, 2], [126, 80, 1], [127, 77, 1],
];

const winterVerse = () => ({
  chords: ['F#m', 'F#m', 'F#m', 'F#m', 'D', 'D', 'E', 'F#m'],
  gtr: [WF_W1, WF_W2, WF_W1, WF_W2, WF_W1, WF_W2, GALLOP_GTR, GALLOP_GTR],
  bass: [WF_WB1, WF_WB2, WF_WB1, WF_WB2, WF_WB1, WF_WB2, GALLOP_BASS, GALLOP_BASS],
  drums: {
    kick: [WF_WK1, WF_WK2, WF_WK1, WF_WK2, WF_WK1, WF_WK2, GALLOP_KICK, GALLOP_KICK],
    snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
    hat: HAT8M,
    crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, CRASH1, REST16],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '..............ml'],
  },
});

const winterChorus = (final = false) => ({
  chords: ['D', 'E', 'F#m', 'F#m', 'D', 'E', 'C#7', 'C#7'],
  gtr: OPEN_GTR,
  bass: 'R.R.o.R.R.R.o.R.',
  drums: {
    kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, 'T.ttT.ttT.ttTtTt'],
    snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
    ride: RIDE8,
    crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, CRASH1, REST16],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '.............hml'],
  },
  lead: WF_CHORUS_LEAD,
  ...(final ? { lead2: WF_CHORUS_LEAD2 } : {}),
});

const WINTERFANG = {
  id: 'wasteland', name: 'Winterfang', bpm: 100, swing: 0, clean: false, key: 'F# minor', style: 'Doom metal', metal: true,
  sections: [
    {
      // Intro (4 bars): stomping 3+3+2 F#5 riff with kick locked to the guitar.
      chords: ['F#m', 'F#m', 'F#m', 'F#m'],
      gtr: [WF_W1, WF_W2, WF_W1, WF_W2],
      bass: [WF_WB1, WF_WB2, WF_WB1, WF_WB2],
      drums: {
        kick: [WF_WK1, WF_WK2, WF_WK1, WF_WK2],
        snare: [SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, CRASH1, REST16],
        tom: [REST16, REST16, REST16, '..............ml'],
      },
    },
    winterVerse(),
    winterChorus(),
    winterVerse(),
    winterChorus(),
    {
      // Solo (8 bars) over F#m, D, E and C#7, with 16th-note runs and a held C#6 finish.
      chords: ['F#m', 'F#m', 'D', 'E', 'F#m', 'F#m', 'D', 'C#7'],
      gtr: CHORUS_GTR,
      bass: CHORUS_BASS,
      drums: {
        kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK],
        snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, CRASH1],
        tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '.............hml'],
      },
      lead: [
        // bar 1 (F#m)
        [0, 81, 3, { bend: -2 }], [3, 80, 1], ...run(4, [78, 76, 74, 76]), [8, 78, 2], [10, 81, 2], [12, 83, 2], [14, 85, 2],
        // bar 2 (F#m)
        ...run(16, [86, 85, 83, 81, 80, 78, 81, 83]), [24, 85, 2], [26, 83, 1], [27, 81, 1], [28, 83, 3, { vib: 1 }],
        // bar 3 (D)
        ...run(32, [86, 81, 78, 81, 86, 81, 78, 81, 86, 83, 86, 88, 86, 83, 81, 78]),
        // bar 4 (E)
        ...run(48, [76, 80, 83, 88, 83, 80, 76, 80, 83, 88, 86, 88, 83, 80, 76, 80]),
        // bar 5 (F#m)
        ...run(64, [66, 68, 69, 71, 73, 74, 76, 78, 80, 81, 83, 85, 86, 88, 86, 85]),
        // bar 6 (F#m)
        ...run(80, [83, 81, 80, 78, 76, 74, 78, 76, 73, 74, 76, 78, 80, 81, 83, 85]),
        // bar 7 (D)
        ...run(96, [86, 83, 81, 78, 81, 83, 86, 88, 86, 83, 81, 83, 86, 83, 81, 78]),
        // bar 8 (C#7)
        ...run(112, [73, 77, 80, 85, 80, 77, 80, 85, 83, 80, 77, 80]), [124, 85, 4, { vib: 1 }],
      ],
    },
    winterChorus(true),
  ],
};

// ------------------------------------------------------------------ Deathdrome: The Last Burn
// A minor, 172 BPM. Power metal anthem for the finale: double-kick drive,
// a heroic gallop intro hook, big open chorus chords, a twin-guitar harmony
// section in diatonic thirds and a solo that ends on a harmonic-minor E sweep.

const LB_RV1 = s16('0 P 2 P 3 P 6 P 7 P 8 P 10 P 11 P 14 P 15 P');
const LB_RV2 = s16('0 P 2 P 3 P 6 O 7 P 8 P 10 P 11 P 12 P 14 P 15 P');
const LB_RB1 = s16('0 R 2 R 3 R 6 R 7 R 8 R 10 R 11 R 14 R 15 R');
const LB_RB2 = s16('0 R 2 R 3 R 6 R 7 R 8 R 10 R 11 R 12 R 14 R 15 R');

const LB_CHORUS_LEAD = [
  // bar 1 (F)
  [0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 83, 1], [9, 84, 1], [10, 81, 2], [12, 79, 1], [13, 81, 1], [14, 77, 2],
  // bar 2 (G)
  [16, 79, 2], [18, 83, 2], [20, 86, 4], [24, 84, 1], [25, 83, 1], [26, 79, 2], [28, 81, 2], [30, 83, 2],
  // bar 3 (Am)
  [32, 81, 3], [36, 84, 3], [40, 88, 4], [44, 86, 2], [46, 84, 2],
  // bar 4 (Am)
  [48, 83, 2], [50, 81, 1], [51, 79, 1], [52, 76, 2], [54, 79, 2], [56, 81, 4, { vib: 1 }], [60, 84, 2], [62, 81, 2],
  // bar 5 (F)
  [64, 77, 2], [66, 81, 2], [68, 84, 4], [72, 84, 2], [74, 86, 2], [76, 84, 1], [77, 81, 1], [78, 77, 2],
  // bar 6 (G)
  [80, 79, 2], [82, 83, 2], [84, 86, 4], [88, 88, 2], [90, 86, 1], [91, 83, 1], [92, 79, 2], [94, 86, 2],
  // bar 7 (E)
  [96, 80, 2], [98, 83, 2], [100, 88, 4], [104, 86, 1], [105, 83, 1], [106, 80, 2], [108, 83, 2], [110, 88, 2],
  // bar 8 (E)
  [112, 88, 3, { vib: 1 }], [116, 86, 1], [117, 83, 1], [118, 80, 2], [120, 83, 2], [122, 80, 2], [124, 76, 2], [126, 80, 2],
];

// Lower harmony guitar for the final chorus: thirds below, with chord-tone fourths on the E chord.
const LB_CHORUS_LEAD2 = [
  [0, 74, 2], [2, 77, 2], [4, 81, 4], [8, 79, 1], [9, 81, 1], [10, 77, 2], [12, 76, 1], [13, 77, 1], [14, 74, 2],
  [16, 76, 2], [18, 79, 2], [20, 83, 4], [24, 81, 1], [25, 79, 1], [26, 76, 2], [28, 77, 2], [30, 79, 2],
  [32, 77, 3], [36, 81, 3], [40, 84, 4], [44, 83, 2], [46, 81, 2],
  [48, 79, 2], [50, 77, 1], [51, 76, 1], [52, 72, 2], [54, 76, 2], [56, 77, 4, { vib: 1 }], [60, 81, 2], [62, 77, 2],
  [64, 74, 2], [66, 77, 2], [68, 81, 4], [72, 81, 2], [74, 83, 2], [76, 81, 1], [77, 77, 1], [78, 74, 2],
  [80, 76, 2], [82, 79, 2], [84, 83, 4], [88, 84, 2], [90, 83, 1], [91, 79, 1], [92, 76, 2], [94, 83, 2],
  [96, 76, 2], [98, 80, 2], [100, 83, 4], [104, 83, 1], [105, 80, 1], [106, 76, 2], [108, 80, 2], [110, 83, 2],
  [112, 83, 3], [116, 83, 1], [117, 80, 1], [118, 76, 2], [120, 80, 2], [122, 76, 2], [124, 72, 2], [126, 76, 2],
];

// Twin-guitar harmony melody for the bridge: lead + lead2 in diatonic thirds.
const LB_HARMONY_LEAD = [
  // bar 1 (Am)
  [0, 76, 2], [2, 81, 2], [4, 83, 1], [5, 84, 1], [6, 83, 2], [8, 81, 2], [10, 79, 2], [12, 76, 2], [14, 79, 2],
  // bar 2 (Am)
  [16, 81, 2], [18, 84, 2], [20, 88, 3, { vib: 1 }], [24, 86, 1], [25, 84, 1], [26, 83, 1], [27, 81, 1], [28, 79, 2], [30, 81, 2],
  // bar 3 (F)
  [32, 84, 2], [34, 81, 2], [36, 77, 2], [38, 81, 2], [40, 84, 2], [42, 86, 1], [43, 84, 1], [44, 81, 2], [46, 79, 1], [47, 81, 1],
  // bar 4 (G)
  [48, 83, 2], [50, 86, 2], [52, 88, 2], [54, 86, 1], [55, 83, 1], [56, 86, 2], [58, 83, 2], [60, 79, 2], [62, 83, 2],
  // bar 5 (Am)
  [64, 81, 2], [66, 84, 2], [68, 88, 3, { vib: 1 }], [72, 86, 1], [73, 88, 1], [74, 84, 2], [76, 83, 2], [78, 81, 2],
  // bar 6 (Am)
  [80, 84, 2], [82, 83, 1], [83, 81, 1], [84, 84, 2], [86, 88, 2], [88, 86, 1], [89, 84, 1], [90, 83, 2], [92, 81, 4, { vib: 1 }],
  // bar 7 (F)
  [96, 84, 1], [97, 86, 1], [98, 84, 1], [99, 81, 1], [100, 84, 2], [102, 81, 2], [104, 77, 2], [106, 81, 2], [108, 84, 2], [110, 81, 2],
  // bar 8 (E)
  [112, 80, 2], [114, 83, 2], [116, 88, 3, { vib: 1 }], [120, 86, 1], [121, 83, 1], [122, 80, 2], [124, 83, 2], [126, 80, 1], [127, 83, 1],
];

const LB_HARMONY_LEAD2 = [
  [0, 72, 2], [2, 77, 2], [4, 79, 1], [5, 81, 1], [6, 79, 2], [8, 77, 2], [10, 76, 2], [12, 72, 2], [14, 76, 2],
  [16, 77, 2], [18, 81, 2], [20, 84, 3, { vib: 1 }], [24, 83, 1], [25, 81, 1], [26, 79, 1], [27, 77, 1], [28, 76, 2], [30, 77, 2],
  [32, 81, 2], [34, 77, 2], [36, 74, 2], [38, 77, 2], [40, 81, 2], [42, 83, 1], [43, 81, 1], [44, 77, 2], [46, 76, 1], [47, 77, 1],
  [48, 79, 2], [50, 83, 2], [52, 84, 2], [54, 83, 1], [55, 79, 1], [56, 83, 2], [58, 79, 2], [60, 76, 2], [62, 79, 2],
  [64, 77, 2], [66, 81, 2], [68, 84, 3, { vib: 1 }], [72, 83, 1], [73, 84, 1], [74, 81, 2], [76, 79, 2], [78, 77, 2],
  [80, 81, 2], [82, 79, 1], [83, 77, 1], [84, 81, 2], [86, 84, 2], [88, 83, 1], [89, 81, 1], [90, 79, 2], [92, 77, 4, { vib: 1 }],
  [96, 81, 1], [97, 83, 1], [98, 81, 1], [99, 77, 1], [100, 81, 2], [102, 77, 2], [104, 74, 2], [106, 77, 2], [108, 81, 2], [110, 77, 2],
  [112, 76, 2], [114, 80, 2], [116, 83, 3, { vib: 1 }], [120, 83, 1], [121, 80, 1], [122, 76, 2], [124, 80, 2], [126, 76, 1], [127, 80, 1],
];

const lastBurnVerse = () => ({
  chords: ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E'],
  gtr: [LB_RV1, LB_RV2, LB_RV1, LB_RV2, LB_RV1, LB_RV2, LB_RV1, LB_RV2],
  bass: [LB_RB1, LB_RB2, LB_RB1, LB_RB2, LB_RB1, LB_RB2, LB_RB1, LB_RB2],
  drums: {
    kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, 'T.ttT.ttT.ttTtTt'],
    snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
    hat: HAT8M,
    crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, REST16],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '............hmml'],
  },
});

const lastBurnChorus = (final = false) => ({
  chords: ['F', 'G', 'Am', 'Am', 'F', 'G', 'E', 'E'],
  gtr: OPEN_GTR,
  bass: 'R.R.R.o.R.R.R.o.',
  drums: {
    kick: [DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK, 'TtttTtttTtttTTTT'],
    snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
    ride: RIDE8,
    crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, CRASH1],
    tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '..............ml'],
  },
  lead: LB_CHORUS_LEAD,
  ...(final ? { lead2: LB_CHORUS_LEAD2 } : {}),
});

const THE_LAST_BURN = {
  id: 'deathdrome', name: 'The Last Burn', bpm: 172, swing: 0, clean: false, key: 'A minor', style: 'Power metal', metal: true,
  sections: [
    {
      // Intro (4 bars): double-kick gallop under a heroic A minor lead hook.
      chords: ['Am', 'Am', 'F', 'G'],
      gtr: GALLOP_GTR,
      bass: GALLOP_BASS,
      drums: {
        kick: [DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK],
        snare: [SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, CRASH1, REST16],
        tom: [REST16, REST16, REST16, '.............hml'],
      },
      lead: [
        // bar 1 (Am)
        [0, 76, 1], [1, 79, 1], [2, 81, 2], [4, 83, 1], [5, 84, 1], [6, 81, 2], [8, 79, 1], [9, 81, 1], [10, 76, 2], [12, 72, 1], [13, 76, 1], [14, 81, 2],
        // bar 2 (Am)
        [16, 83, 2], [18, 84, 1], [19, 81, 1], [20, 79, 2], [22, 81, 1], [23, 83, 1], [24, 84, 2], [26, 86, 2], [28, 88, 4, { vib: 1 }],
        // bar 3 (F)
        [32, 84, 2], [34, 81, 1], [35, 79, 1], [36, 81, 2], [38, 84, 2], [40, 84, 1], [41, 81, 1], [42, 79, 1], [43, 77, 1], [44, 81, 2], [46, 84, 2],
        // bar 4 (G)
        [48, 86, 2], [50, 83, 2], [52, 79, 2], [54, 83, 2], [56, 86, 2], [58, 83, 1], [59, 86, 1], [60, 88, 4, { vib: 1 }],
      ],
    },
    lastBurnVerse(),
    lastBurnChorus(),
    lastBurnVerse(),
    lastBurnChorus(),
    {
      // Twin-guitar harmony bridge (8 bars): lead and lead2 in diatonic thirds.
      chords: ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E'],
      gtr: GALLOP_GTR,
      bass: GALLOP_BASS,
      drums: {
        kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK],
        snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, REST16],
        tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '.............hml'],
      },
      lead: LB_HARMONY_LEAD,
      lead2: LB_HARMONY_LEAD2,
    },
    {
      // Solo (8 bars) over Am, F, G and E: 16th-note runs and an E major sweep.
      chords: ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E'],
      gtr: GALLOP_GTR,
      bass: GALLOP_BASS,
      drums: {
        kick: [GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, GALLOP_KICK, DBL_KICK, DBL_KICK, DBL_KICK, DBL_KICK],
        snare: [SN, SN, SN, SN, SN, SN, SN, '....X.......X.xx'],
        ride: RIDE8,
        crash: [CRASH1, REST16, REST16, REST16, CRASH1, REST16, REST16, REST16],
        tom: [REST16, REST16, REST16, REST16, REST16, REST16, REST16, '.............hml'],
      },
      lead: [
        // bar 1 (Am)
        [0, 84, 3, { bend: -2 }], [3, 83, 1], ...run(4, [81, 79, 76, 79]), [8, 81, 2], [10, 83, 2], [12, 84, 2], [14, 86, 2],
        // bar 2 (Am)
        ...run(16, [88, 86, 84, 83, 81, 79, 81, 83]), [24, 84, 2], [26, 86, 1], [27, 88, 1], [28, 84, 3, { vib: 1 }],
        // bar 3 (F)
        ...run(32, [77, 81, 84, 86, 84, 81, 77, 81, 84, 86, 88, 86, 84, 81, 77, 81]),
        // bar 4 (G)
        ...run(48, [79, 83, 86, 88, 86, 83, 79, 83, 86, 88, 86, 83, 79, 83, 86, 83]),
        // bar 5 (Am)
        ...run(64, [69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 86, 84, 83, 81]),
        // bar 6 (Am)
        ...run(80, [76, 77, 79, 81, 83, 84, 86, 88]), ...run(88, [88, 86, 84, 83, 81, 79, 77, 76]),
        // bar 7 (F)
        ...run(96, [84, 81, 77, 81, 84, 86, 84, 81, 77, 81, 84, 88, 86, 84, 81, 77]),
        // bar 8 (E)
        ...run(112, [76, 80, 83, 88, 83, 80, 76, 80]), [120, 83, 2], [122, 88, 2, { vib: 1 }], [124, 86, 1], [125, 83, 1], [126, 80, 1], [127, 76, 1],
      ],
    },
    lastBurnChorus(true),
  ],
};

export { SLAG_HAMMER, WINTERFANG, THE_LAST_BURN };
