// Core game data for Crash 'N' Burn: Redline 2044.
// Names and structure are a tribute to Crystal Dynamics' 1993 original.

export const DISPLAY_SPEED_FACTOR = 4.22;

export const SURFACES = {
  asphalt: { label: 'ASPHALT', grip: 1.0, speed: 1.0, drag: 0, color: '#20232b', desc: 'Neutral grip and speed.' },
  water: { label: 'WATER', grip: 0.72, speed: 0.84, drag: 0.16, color: '#0e5c6d', desc: 'Heavy drag. Steering floats.' },
  mud: { label: 'MUD', grip: 0.8, speed: 0.78, drag: 0.24, color: '#5a3a22', desc: 'Thick drag and lazy steering.' },
  ice: { label: 'ICE', grip: 0.52, speed: 0.95, drag: 0.03, color: '#9bd5e8', desc: 'Very low grip. Slide wide.' },
  oil: { label: 'OIL', grip: 0.66, speed: 0.96, drag: 0.04, color: '#121019', desc: 'Slick, glossy and unpredictable.' },
  steel: { label: 'STEEL GRATE', grip: 1.06, speed: 1.03, drag: 0, color: '#4a505c', desc: 'High bite. Slight speed boost.' },
  glass: { label: 'GLASS', grip: 0.9, speed: 1.07, drag: 0, color: '#1b5c70', desc: 'Fast, bright and fragile-feeling.' },
};

export const DRIVERS = [
  {
    id: 'fang',
    name: 'FANG',
    car: 'HAMMERHEAD',
    strength: 'FIREPOWER',
    tagline: 'Big gun. Bigger grudge.',
    bio: 'Fang learned to drive in a demolition pit and never bothered to learn anything else. The Hammerhead hits like a freight elevator and shrugs off hits that would fold anything else. Slow off the line? She calls that a head start for the rest of you.',
    img: '/drivers/fang.jpg',
    color: '#ff7a1f',
    color2: '#ffd447',
    dark: '#2a1106',
    stats: { topSpeed: 64, accel: 1.18, handling: 0.87, armor: 1.2, firepower: 1.18 },
    skill: 0.52,
    specialty: 'Heavy armor + hard-hitting weapons',
  },
  {
    id: 'druger',
    name: 'DRUGER',
    car: 'VORTEX',
    strength: 'SPEED',
    tagline: 'You saw a blur. That was polite.',
    bio: 'Druger is a chrome-plated narcissist who treats every straight as a personal insult. The Vortex is the quickest car on the grid, but its armor is held together by attitude and polish. Keep moving and nobody gets a clean shot.',
    img: '/drivers/druger.jpg',
    color: '#26e3ff',
    color2: '#92f8ff',
    dark: '#041a22',
    stats: { topSpeed: 73.5, accel: 0.88, handling: 1.12, armor: 0.86, firepower: 0.98 },
    skill: 0.8,
    specialty: 'Top speed + sharp steering',
  },
  {
    id: 'tasman',
    name: 'TASMAN TWIX',
    car: 'CARETAKER',
    strength: 'BALANCE',
    tagline: 'Every race is already over in his head.',
    bio: 'Tasman reads a track like a balance sheet and finds the profit in every corner. The Caretaker has no obvious weakness and no wasted motion. He would rather win by three careful seconds than by a reckless inch.',
    img: '/drivers/tasman.jpg',
    color: '#ffc24b',
    color2: '#ffe7a6',
    dark: '#201707',
    stats: { topSpeed: 71, accel: 0.97, handling: 1.03, armor: 1.08, firepower: 1.02 },
    skill: 0.66,
    specialty: 'Balanced speed, grip and armor',
  },
  {
    id: 'max',
    name: 'MAX AMILLION',
    car: 'ASSASSIN',
    strength: 'SPEED',
    tagline: 'Second place is for people with hobbies.',
    bio: 'Max has spent a fortune turning himself into a headline. The Assassin is a missile with headlights: blistering top speed, glacial acceleration and armor made of sponsorship promises. Miss the start and you will hear about it for a week.',
    img: '/drivers/max.jpg',
    color: '#ff3655',
    color2: '#ffb03a',
    dark: '#25060d',
    stats: { topSpeed: 76, accel: 0.84, handling: 0.98, armor: 0.8, firepower: 0.95 },
    skill: 0.95,
    specialty: 'Highest top speed, fragile armor',
  },
  {
    id: 'klaw',
    name: 'KLAW',
    car: 'SNIPER',
    strength: 'BALANCE',
    tagline: 'Three shots. Three names crossed off.',
    bio: 'Nobody has seen Klaw\'s face and lived to describe it accurately. The Sniper is tuned for patient, precise violence with a long-nose railgun and enough grip to hold a line. Klaw does not chase. Klaw waits.',
    img: '/drivers/klaw.jpg',
    color: '#b07bff',
    color2: '#eadbff',
    dark: '#160b2b',
    stats: { topSpeed: 70, accel: 1.03, handling: 1.04, armor: 0.96, firepower: 1.08 },
    skill: 0.74,
    specialty: 'Balanced chassis + bonus weapon damage',
  },
  {
    id: 'rocker',
    name: 'ROCKER',
    car: 'FLATLINER',
    strength: 'FIREPOWER',
    tagline: 'Loud, fast, and about to crash the party.',
    bio: 'Rocker treats the Deathdrome like a stadium gig and the other drivers like a mosh pit. The Flatliner launches hard, carries a huge rear wing and refuses to stay quiet. Subtlety is for cars that intend to survive.',
    img: '/drivers/rocker.jpg',
    color: '#b9ff3b',
    color2: '#f1ff8a',
    dark: '#12200a',
    stats: { topSpeed: 68.8, accel: 1.1, handling: 0.97, armor: 1.06, firepower: 1.1 },
    skill: 0.58,
    specialty: 'Fast launch + strong weapons',
  },
];

export const DRIVER_MAP = Object.fromEntries(DRIVERS.map((d) => [d.id, d]));

export const WEAPON_DEFS = [
  {
    id: 'gun',
    name: 'VULCAN MG',
    short: 'VULCAN',
    glyph: '▣',
    shape: 'square',
    desc: 'High-rate tracer fire. Short range, big ammo pool. Hold FIRE to shred armor.',
  },
  {
    id: 'energy',
    name: 'PULSE LASER',
    short: 'LASER',
    glyph: '◭',
    shape: 'triangle',
    desc: 'Instant beam with a slower rhythm. Reliable damage at medium range.',
  },
  {
    id: 'missile',
    name: 'ODIN MISSILE',
    short: 'MISSILE',
    glyph: '◉',
    shape: 'round',
    desc: 'Homing warhead. Needs a lock and hits hard. Rivals can juke it with hard steering.',
  },
  {
    id: 'mine',
    name: 'HEAV MINE',
    short: 'MINE',
    glyph: '✸',
    shape: 'hazard',
    desc: 'Rear-dropped charge. Punishes anyone tailgating you. Only you are immune.',
  },
];

export const WEAPON_MAP = Object.fromEntries(WEAPON_DEFS.map((w) => [w.id, w]));

// Effects are indexed by the upgrade level (0 = stock, 3 = fully upgraded).
export const UPGRADE_EFFECTS = {
  guns: { dmg: [1, 1.3, 1.65, 2.05], ammo: [140, 175, 215, 260], cooldown: [0.085, 0.08, 0.075, 0.07] },
  energy: { dmg: [1, 1.35, 1.7, 2.15], ammo: [22, 28, 36, 46], cooldown: [0.62, 0.58, 0.54, 0.5] },
  missiles: { dmg: [1, 1.35, 1.72, 2.15], ammo: [4, 6, 8, 10], homing: [46, 54, 62, 72] },
  hazards: { dmg: [1, 1.4, 1.85, 2.35], ammo: [4, 6, 8, 11] },
  armor: { mult: [1, 1.25, 1.52, 1.85], regen: [0, 0.12, 0.24, 0.42] },
  special: {
    top: [1, 1.0, 1.02, 1.045],
    nitroCap: [2.8, 3.4, 4.0, 4.8],
    nitroPower: [1.26, 1.32, 1.38, 1.45],
    grip: [1, 1, 1.04, 1.1],
  },
};

export const UPGRADE_CATEGORIES = [
  {
    id: 'guns',
    label: 'GUNS',
    tagline: 'Slug throwers',
    blurb: 'More lead, more often. Upgrades raise bullet damage and drum size.',
    tiers: [
      { name: 'Twin .30 Cal', price: 0, stat: '1.00× damage · 140 rounds', desc: 'The bare-bones starter. Two linked rifles with a deep belt of ammunition.' },
      { name: 'Vulcan Minigun', price: 700, stat: '1.30× damage · 175 rounds', desc: 'A fast-cycling drum gun that puts a wall of tracers into the target.' },
      { name: 'Hellfire Rotogun', price: 1600, stat: '1.65× damage · 215 rounds', desc: 'Depleted-uranium rounds in a huge drum. Kevlar starts to feel decorative.' },
      { name: '120mm Gauss Gun', price: 3000, stat: '2.05× damage · 260 rounds', desc: 'Heavy magnetic slugs with brutal punch. Every burst feels like a demolition.' },
    ],
  },
  {
    id: 'energy',
    label: 'ENERGY',
    tagline: 'Directed light',
    blurb: 'Beams trade rate of fire for heavy, accurate bursts.',
    tiers: [
      { name: 'Pulse Laser', price: 0, stat: '1.00× damage · 22 cells', desc: 'A rugged single-lens laser. Cheap, simple and effective on stock armor.' },
      { name: 'Twin Laser', price: 700, stat: '1.35× damage · 28 cells', desc: 'Two pulse emitters fired as one. Doubles the sting without doubling the wait.' },
      { name: 'Photon Gun', price: 1600, stat: '1.70× damage · 36 cells', desc: 'A slug of ionized particles that breaks down metal and plastics on contact.' },
      { name: 'Plasma Sun Gun', price: 3000, stat: '2.15× damage · 46 cells', desc: 'Focus rings and field coils launch a concentrated ball of pure plasma.' },
    ],
  },
  {
    id: 'missiles',
    label: 'MISSILES',
    tagline: 'Fire and forget',
    blurb: 'Homing rockets with longer reach and much more boom.',
    tiers: [
      { name: 'Rocket Pack', price: 0, stat: '1.00× damage · 4 rockets', desc: 'A compact pod of direct-fire rockets. Line up the target and let them fly.' },
      { name: 'Odin\'s Eye', price: 700, stat: '1.35× damage · 6 rockets', desc: 'Radar-guided fire-and-forget missiles that hunt a locked target.' },
      { name: 'Wild Devil IR', price: 1600, stat: '1.72× damage · 8 rockets', desc: 'Long-range infrared missiles with armor-piercing high-explosive tips.' },
      { name: 'Doomsday Missile', price: 3000, stat: '2.15× damage · 10 rockets', desc: 'A terrifying warhead that turns whole armor zones into a bad memory.' },
    ],
  },
  {
    id: 'hazards',
    label: 'HAZARDS',
    tagline: 'Bad news behind you',
    blurb: 'Rear-dropped mines that make tailgating expensive.',
    tiers: [
      { name: 'HEAV Road Mine', price: 0, stat: '1.00× damage · 4 mines', desc: 'A basic high-explosive anti-vehicle package. Drop it and keep moving.' },
      { name: 'Penetrator Mine', price: 700, stat: '1.40× damage · 6 mines', desc: 'A focused shaped charge that channels the blast through armor plates.' },
      { name: 'M.A.G. Mine', price: 1600, stat: '1.85× damage · 8 mines', desc: 'A magnetic-accelerated charge that reaches toward passing cars.' },
      { name: 'Vortex Mine', price: 3000, stat: '2.35× damage · 11 mines', desc: 'A spinning shaped charge that fires a barbed plate up into the chassis.' },
    ],
  },
  {
    id: 'armor',
    label: 'ARMOR',
    tagline: 'Stay in one piece',
    blurb: 'Raises armor on all four quadrants. Late tiers slowly repair in-race.',
    tiers: [
      { name: 'Steel Plate', price: 0, stat: '100% armor · no repair', desc: 'Standard bulk steel. It stops a hit, then it stops being useful.' },
      { name: 'Kevlar Weave', price: 800, stat: '125% armor · +0.12/s repair', desc: 'A high-tech fiber mesh that shrugs off most slugs and patches light damage.' },
      { name: 'Reactive Plating', price: 1800, stat: '152% armor · +0.24/s repair', desc: 'Reactive cells blunt missile blasts while the backing layer knits itself together.' },
      { name: 'Regenerative Mesh', price: 3400, stat: '185% armor · +0.42/s repair', desc: 'Cellular armor that repairs almost as fast as the enemy can ruin it.' },
    ],
  },
  {
    id: 'special',
    label: 'SPECIAL',
    tagline: 'Nitro and grip',
    blurb: 'Improves the chassis: top speed, nitro tank, boost power and handling.',
    tiers: [
      { name: 'Stock Injectors', price: 0, stat: '2.8s nitro · 26% boost', desc: 'Factory nitrous and stock tires. Enough to get a rookie into trouble.' },
      { name: 'Nitro Boost', price: 650, stat: '3.4s nitro · 32% boost', desc: 'A larger bottle and a richer mix. Hold NITRO for a serious shove.' },
      { name: 'Combat Tires', price: 1500, stat: '4.0s nitro · +2% top speed · +4% grip', desc: 'Tough slicks and a wider bottle. More bite in corners and more pace on straights.' },
      { name: 'Afterburner Rig', price: 2800, stat: '4.8s nitro · 45% boost · +4.5% top speed · +10% grip', desc: 'A full race-spec chassis. The rear of your car becomes a small blue sun.' },
    ],
  },
];

export const UPGRADE_MAP = Object.fromEntries(UPGRADE_CATEGORIES.map((c) => [c.id, c]));

export const DEFAULT_UPGRADES = { guns: 0, energy: 0, missiles: 0, hazards: 0, armor: 0, special: 0 };

export const POSITION_POINTS = [10, 8, 5, 3, 2, 1];
export const POSITION_MONEY = [2000, 750, 500, 0, 0, 0];
export const SCORING = {
  driverKillPoints: 8,
  driverKillMoney: 500,
  droneKillPoints: 1,
  droneKillMoney: 100,
  championKillPoints: 16,
  championKillMoney: 1000,
  recordMoney: 2000,
  continues: 3,
};

export const CIRCUITS = [
  {
    id: 'crash-course',
    name: 'CRASH COURSE',
    subtitle: 'SUNSET SCRAPYARD',
    blurb: 'Rust, neon and a highway that forgot to end. The rookie circuit teaches you to steer, shoot and survive.',
    theme: 'dusk',
    accent: '#ff7a2a',
    accent2: '#ffd35a',
    surfacePool: ['oil', 'water'],
    unlock: null,
    baseRadius: 180,
    hillAmp: 6.5,
    width: 12.6,
    bankGain: 40,
    tracks: ['RUST BELT RUN', 'NEON OVERPASS', 'SCRAPYARD SPRINT', 'DOCKYARD DETOUR', 'SKYLINE SHAKEDOWN'],
  },
  {
    id: 'whiplash',
    name: 'WHIPLASH',
    subtitle: 'RED MESA QUARRY',
    blurb: 'Long sightlines, hard esses and mud that grabs a tire like a bad debt. Keep the nose pointed at the horizon.',
    theme: 'canyon',
    accent: '#ff5d36',
    accent2: '#ffc057',
    surfacePool: ['mud', 'oil'],
    unlock: null,
    baseRadius: 176,
    hillAmp: 10,
    width: 12.1,
    bankGain: 44,
    tracks: ['RED MESA RUSH', 'COYOTE CUT', 'RUST CANYON', 'DRY RIVER RUN', 'CANYON CRUCIBLE'],
  },
  {
    id: 'shockwave',
    name: 'SHOCKWAVE',
    subtitle: 'DROWNED BREAKWATER',
    blurb: 'A flooded sea wall under a sky full of lightning. Water drags you down while the pack pulls away.',
    theme: 'storm',
    accent: '#2de2ff',
    accent2: '#9bfff3',
    surfacePool: ['water', 'mud'],
    unlock: null,
    baseRadius: 182,
    hillAmp: 8.5,
    width: 12.3,
    bankGain: 42,
    tracks: ['TIDAL SURGE', 'BREAKWATER BLITZ', 'DROWNED HIGHWAY', 'RIPTIDE RUN', 'TYPHOON ALLEY'],
  },
  {
    id: 'firestorm',
    name: 'FIRESTORM',
    subtitle: 'VOLCANIC FOUNDRY',
    blurb: 'The air tastes like sulfur and the road glows between slag hills. Win here in first place to earn a shot at Wasteland.',
    theme: 'lava',
    accent: '#ff4a22',
    accent2: '#ffb42e',
    surfacePool: ['oil', 'steel'],
    unlock: null,
    baseRadius: 172,
    hillAmp: 12,
    width: 11.7,
    bankGain: 46,
    tracks: ['SLAG HEAP SPRINT', 'FOUNDRY FURY', 'CINDER CIRCUIT', 'MAGMA MILE', 'INFERNO LOOP'],
  },
  {
    id: 'wasteland',
    name: 'WASTELAND',
    subtitle: 'FROZEN TOXIC BADLANDS',
    blurb: 'Aurora light on black ice. The turns arrive before your tires do. Win Firestorm in 1st place to race here.',
    theme: 'ice',
    accent: '#83f5ff',
    accent2: '#bdff80',
    surfacePool: ['ice', 'water'],
    unlock: { circuit: 3, place: 1, text: 'WIN FIRESTORM IN 1ST PLACE' },
    baseRadius: 170,
    hillAmp: 10,
    width: 11.3,
    bankGain: 44,
    tracks: ['FROSTBITE FLATS', 'TOXIC TUNDRA', 'GLACIER GAUNTLET', 'WHITEOUT PASS', 'AURORA ABYSS'],
  },
  {
    id: 'deathdrome',
    name: 'DEATHDROME',
    subtitle: 'ORBITAL CHAMPIONSHIP ARENA',
    blurb: 'A glass ribbon in orbit and one last crown. Win Wasteland in 1st place to unlock the ultimate nightmare.',
    theme: 'orbital',
    accent: '#ff3d9a',
    accent2: '#2de2ff',
    surfacePool: ['glass', 'ice'],
    unlock: { circuit: 4, place: 1, text: 'WIN WASTELAND IN 1ST PLACE' },
    baseRadius: 166,
    hillAmp: 13,
    width: 10.9,
    bankGain: 50,
    tracks: ['ORBITAL GATE', 'ZERO-G RING', 'STARLIGHT CIRCUIT', 'EVENT HORIZON', 'THE LAST BURN'],
  },
];

export function getTrackInfo(globalIndex) {
  const circuitIndex = Math.floor(globalIndex / 5);
  const trackInCircuit = globalIndex % 5;
  const circuit = CIRCUITS[circuitIndex];
  return {
    globalIndex,
    circuitIndex,
    trackInCircuit,
    circuit,
    trackName: circuit.tracks[trackInCircuit],
    trackId: `${circuit.id}-${trackInCircuit}`,
    label: `${circuit.name} · ${trackInCircuit + 1}/5`,
  };
}

export function getOrdinal(n) {
  const s = ['TH', 'ST', 'ND', 'RD'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const ms = Math.max(0, Math.round(seconds * 1000));
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}

export function formatMoney(value) {
  const n = Math.round(value);
  return `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
}

export function computePlayerStats(driver, mode, upgrades = DEFAULT_UPGRADES) {
  const base = mode === 'rally'
    ? { ...driver.stats }
    : { topSpeed: 68, accel: 1.0, handling: 1.0, armor: 1.0, firepower: 1.0 };
  const sp = UPGRADE_EFFECTS.special;
  const ar = UPGRADE_EFFECTS.armor;
  const special = upgrades.special || 0;
  const armor = upgrades.armor || 0;
  const maxArmor = 100 * base.armor * ar.mult[armor];
  return {
    topSpeed: base.topSpeed * sp.top[special],
    accel: base.accel * (1 + 0.025 * special),
    handling: base.handling * sp.grip[special],
    firepower: base.firepower,
    maxArmor,
    regen: ar.regen[armor],
    nitroCap: sp.nitroCap[special],
    nitroPower: sp.nitroPower[special],
    weapons: {
      gun: { dmg: UPGRADE_EFFECTS.guns.dmg[upgrades.guns || 0] * base.firepower, ammo: UPGRADE_EFFECTS.guns.ammo[upgrades.guns || 0], cooldown: UPGRADE_EFFECTS.guns.cooldown[upgrades.guns || 0] },
      energy: { dmg: UPGRADE_EFFECTS.energy.dmg[upgrades.energy || 0] * base.firepower, ammo: UPGRADE_EFFECTS.energy.ammo[upgrades.energy || 0], cooldown: UPGRADE_EFFECTS.energy.cooldown[upgrades.energy || 0] },
      missile: { dmg: UPGRADE_EFFECTS.missiles.dmg[upgrades.missiles || 0] * base.firepower, ammo: UPGRADE_EFFECTS.missiles.ammo[upgrades.missiles || 0], homing: UPGRADE_EFFECTS.missiles.homing[upgrades.missiles || 0] },
      mine: { dmg: UPGRADE_EFFECTS.hazards.dmg[upgrades.hazards || 0] * base.firepower, ammo: UPGRADE_EFFECTS.hazards.ammo[upgrades.hazards || 0] },
    },
  };
}

export function computeAiTopSpeed(driver, circuitIndex, trackInCircuit, globalIndex, champion = false) {
  // AI pace is normalized so every player car has a fair fight. Skill, circuit and the champion add spice.
  const difficulty = 1 + circuitIndex * 0.011 + Math.min(globalIndex, 29) * 0.0012;
  return (63.6 + driver.skill * 2.1 + (champion ? 0.85 : 0)) * difficulty + trackInCircuit * 0.12;
}

export function circuitMoneyMultiplier(circuitIndex) {
  return 1 + circuitIndex * 0.35;
}

export function isCircuitUnlocked(save, circuitIndex) {
  if (circuitIndex < 4) return true;
  return Boolean(save.rally?.unlocked?.[circuitIndex]);
}

export function championName(save) {
  return save.champion ? DRIVER_MAP[save.champion.driverId]?.name || 'CHAMPION' : null;
}
