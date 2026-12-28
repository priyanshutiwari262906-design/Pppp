export type GameMode = 'br' | 'clash';
export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';
export type MatchPhase = 'aircraft' | 'parachute' | 'combat' | 'buy' | 'round_end';
export type Stance = 'stand' | 'crouch' | 'prone' | 'slide';
export type WeaponId = 'm4a1' | 'mp40' | 'm1887' | 'awm' | 'glock' | 'pan';
export type WeaponCategory = 'ar' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'melee';
export type LootKind = 'weapon' | 'ammo' | 'medkit' | 'gloo' | 'grenade' | 'armor' | 'helmet' | 'attachment';
export type CharacterId = 'aegis' | 'zephyr' | 'pulse';
export type PetId = 'hound' | 'falcon' | 'aegisbot';
export type SkinId = 'sunset_runner' | 'cobalt_recon' | 'jade_striker';
export type GunSkinId = 'factory' | 'amber_stripe' | 'reef_teal';
export type EmoteId = 'wave' | 'salute' | 'victory' | 'taunt';
export type BotPolicy = 'rusher' | 'kiter' | 'zone_runner' | 'scavenger';
export type Difficulty = 'casual' | 'standard' | 'pro';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  category: WeaponCategory;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number;
  range: number;
  hipSpread: number; // radians
  adsSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  moveSpeedMult: number;
  pellets: number;
  cost: number; // Clash Squad cost
  color: string;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  activeName: string;
  activeDesc: string;
  passiveDesc: string;
  cooldown: number;
  duration: number;
  accent: string;
  suitColor: string;
  trimColor: string;
}

export interface PetDef {
  id: PetId;
  name: string;
  perk: string;
  accent: string;
}

export interface CosmeticOutfit {
  id: SkinId;
  name: string;
  primary: string;
  secondary: string;
  visor: string;
}

export interface GunSkinDef {
  id: GunSkinId;
  name: string;
  body: string;
  accent: string;
}

export interface EmoteDef {
  id: EmoteId;
  label: string;
  duration: number;
}

export interface CustomRoomConfig {
  botCount: number; // 16..49 for BR
  difficulty: Difficulty;
  zoneSpeed: number; // 0.75..1.75
  startGloo: number; // 0..6
  headshotOnly: boolean;
}

export interface PlayerProfile {
  callsign: string;
  rp: number;
  wins: number;
  matches: number;
  kills: number;
  bestDamage: number;
  characterId: CharacterId;
  petId: PetId;
  outfitId: SkinId;
  gunSkinId: GunSkinId;
  customRoom: CustomRoomConfig;
  touchControlsMode: 'auto' | 'on' | 'off';
  muted: boolean;
}

export interface PoiDef {
  id: string;
  name: string;
  biome: 'urban' | 'coastal' | 'industrial' | 'ridge';
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag: 'building' | 'wall' | 'container' | 'rock' | 'gloo' | 'crate' | 'prop';
  glooId?: number;
}

export interface SafeZonePhase {
  phase: number;
  waitSeconds: number;
  shrinkSeconds: number;
  targetRadius: number;
  dps: number;
}

export interface SafeZoneState {
  phase: number;
  centerX: number;
  centerZ: number;
  currentRadius: number;
  startX: number;
  startZ: number;
  startRadius: number;
  targetX: number;
  targetZ: number;
  targetRadius: number;
  timer: number;
  shrinking: boolean;
  dps: number;
  outsideWarning: boolean;
}

export interface WeaponSlot {
  id: WeaponId;
  ammo: number;
  reserve: number;
  attachmentLevel: 0 | 1 | 2; // 0 stock, 1 grip/red-dot, 2 suppressor/ext mag
}

export interface DamageNumberUI {
  id: number;
  x: number;
  y: number;
  amount: number;
  headshot: boolean;
  shield: boolean;
  alpha: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayer: boolean;
}

export interface DirectionalCue {
  id: number;
  angle: number; // radians relative to camera forward (0=front, pi/2=right)
  kind: 'gunfire' | 'damage' | 'footstep';
  alpha: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'ally' | 'loot' | 'gunfire' | 'radar';
}

export interface MatchStats {
  victory: boolean;
  mode: GameMode;
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damage: number;
  survivalSeconds: number;
  rpDelta: number;
  newRp: number;
  tierName: string;
  clashScore: string;
  antiCheatFlags: number;
}

export interface HudSnapshot {
  screen: AppScreen;
  mode: GameMode;
  phase: MatchPhase;
  hp: number;
  maxHp: number;
  hpGhost: number;
  ep: number;
  maxEp: number;
  armor: number;
  maxArmor: number;
  helmet: number;
  alive: number;
  totalPlayers: number;
  kills: number;
  damage: number;
  stance: Stance;
  ads: boolean;
  sprinting: boolean;
  altitude: number;
  aircraftProgress: number;
  canJump: boolean;
  zone: SafeZoneState;
  slots: (WeaponSlot | null)[];
  activeSlot: number;
  reloading: boolean;
  reloadProgress: number;
  glooCount: number;
  maxGloo: number;
  glooCooldown: number;
  glooMaxCooldown: number;
  glooSmartBlock: boolean;
  glooPreviewActive: boolean;
  glooBlockedDamage: number;
  medkitCount: number;
  grenadeCount: number;
  healing: boolean;
  healProgress: number;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActiveTimer: number;
  characterId: CharacterId;
  petId: PetId;
  hitMarker: 'none' | 'body' | 'head' | 'kill';
  radialOpen: boolean;
  killFeed: KillFeedEntry[];
  cues: DirectionalCue[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapBlips: MinimapBlip[];
  // Clash Squad fields
  clashRound: number;
  clashAllyWins: number;
  clashEnemyWins: number;
  clashCash: number;
  buyTimer: number;
  roundBanner: string;
  nearbyLootLabel: string;
  fps: number;
  pointerLocked: boolean;
  damageNumbers: DamageNumberUI[];
  emoteLabel: string;
  worldSize: number;
}

export const WORLD_HALF = 115; // 230m x 230m compact high-action island
export const CLASH_HALF = 46; // 92m x 92m tight 4v4 Clash Squad arena

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 Vanguard',
    shortName: 'M4A1',
    category: 'ar',
    damage: 25,
    headshotMult: 2.1,
    fireRate: 8.5,
    magSize: 30,
    reloadTime: 1.7,
    range: 115,
    hipSpread: 0.036,
    adsSpread: 0.008,
    recoilPitch: 0.014,
    recoilYaw: 0.008,
    moveSpeedMult: 0.94,
    pellets: 1,
    cost: 1200,
    color: '#38bdf8',
  },
  mp40: {
    id: 'mp40',
    name: 'MP40 Viper',
    shortName: 'MP40',
    category: 'smg',
    damage: 19,
    headshotMult: 1.9,
    fireRate: 12.2,
    magSize: 28,
    reloadTime: 1.35,
    range: 55,
    hipSpread: 0.044,
    adsSpread: 0.016,
    recoilPitch: 0.011,
    recoilYaw: 0.01,
    moveSpeedMult: 1.0,
    pellets: 1,
    cost: 1000,
    color: '#f59e0b',
  },
  m1887: {
    id: 'm1887',
    name: 'M1887 Breaker',
    shortName: 'M1887',
    category: 'shotgun',
    damage: 18,
    headshotMult: 1.75,
    fireRate: 1.6,
    magSize: 6,
    reloadTime: 1.6,
    range: 28,
    hipSpread: 0.095,
    adsSpread: 0.055,
    recoilPitch: 0.04,
    recoilYaw: 0.02,
    moveSpeedMult: 0.97,
    pellets: 6,
    cost: 1400,
    color: '#f97316',
  },
  awm: {
    id: 'awm',
    name: 'AWM Apex',
    shortName: 'AWM',
    category: 'sniper',
    damage: 98,
    headshotMult: 2.35,
    fireRate: 0.85,
    magSize: 5,
    reloadTime: 2.2,
    range: 170,
    hipSpread: 0.08,
    adsSpread: 0.002,
    recoilPitch: 0.055,
    recoilYaw: 0.01,
    moveSpeedMult: 0.88,
    pellets: 1,
    cost: 1900,
    color: '#a855f7',
  },
  glock: {
    id: 'glock',
    name: 'G18 Tactical',
    shortName: 'G18',
    category: 'pistol',
    damage: 18,
    headshotMult: 1.85,
    fireRate: 6.2,
    magSize: 15,
    reloadTime: 1.15,
    range: 45,
    hipSpread: 0.042,
    adsSpread: 0.018,
    recoilPitch: 0.012,
    recoilYaw: 0.008,
    moveSpeedMult: 1.03,
    pellets: 1,
    cost: 0,
    color: '#94a3b8',
  },
  pan: {
    id: 'pan',
    name: 'Carbon Pan',
    shortName: 'PAN',
    category: 'melee',
    damage: 65,
    headshotMult: 1.5,
    fireRate: 1.5,
    magSize: 1,
    reloadTime: 0,
    range: 3.4,
    hipSpread: 0,
    adsSpread: 0,
    recoilPitch: 0,
    recoilYaw: 0,
    moveSpeedMult: 1.08,
    pellets: 1,
    cost: 0,
    color: '#eab308',
  },
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'aegis',
    name: 'Kira',
    role: 'Shield Vanguard',
    activeName: 'Aegis Dome',
    activeDesc: 'Restores 55 HP over 5s and deploys a hardlight aura.',
    passiveDesc: 'Gloo Walls gain +40% durability.',
    cooldown: 22,
    duration: 5,
    accent: '#22d3ee',
    suitColor: '#1e3a5f',
    trimColor: '#22d3ee',
  },
  {
    id: 'zephyr',
    name: 'Rico',
    role: 'Flank Sprinter',
    activeName: 'Sonic Dash',
    activeDesc: '+28% sprint speed and faster slide burst for 6s.',
    passiveDesc: 'Quick reload (+18% speed) on SMG and AR.',
    cooldown: 18,
    duration: 6,
    accent: '#f59e0b',
    suitColor: '#3f2c1d',
    trimColor: '#f59e0b',
  },
  {
    id: 'pulse',
    name: 'Nora',
    role: 'Recon Tactician',
    activeName: 'Radar Ping',
    activeDesc: 'Reveals enemies within 65m on minimap for 6s.',
    passiveDesc: '+15% headshot tracking bonus after ping.',
    cooldown: 20,
    duration: 6,
    accent: '#10b981',
    suitColor: '#163832',
    trimColor: '#34d399',
  },
];

export const PETS: PetDef[] = [
  {
    id: 'hound',
    name: 'Volt Hound',
    perk: '+25 EP on elimination',
    accent: '#38bdf8',
  },
  {
    id: 'falcon',
    name: 'Aero Falcon',
    perk: '+18% parachute glide speed',
    accent: '#f59e0b',
  },
  {
    id: 'aegisbot',
    name: 'Robo Shell',
    perk: '+1 spare Gloo Wall on drop',
    accent: '#10b981',
  },
];

export const OUTFITS: CosmeticOutfit[] = [
  {
    id: 'sunset_runner',
    name: 'Sunset Runner',
    primary: '#ea580c',
    secondary: '#1e293b',
    visor: '#fde047',
  },
  {
    id: 'cobalt_recon',
    name: 'Cobalt Recon',
    primary: '#0284c7',
    secondary: '#0f172a',
    visor: '#67e8f9',
  },
  {
    id: 'jade_striker',
    name: 'Jade Striker',
    primary: '#059669',
    secondary: '#18181b',
    visor: '#fbbf24',
  },
];

export const GUN_SKINS: GunSkinDef[] = [
  { id: 'factory', name: 'Slate Standard', body: '#334155', accent: '#94a3b8' },
  { id: 'amber_stripe', name: 'Amber Hazard', body: '#27272a', accent: '#f59e0b' },
  { id: 'reef_teal', name: 'Reef Alloy', body: '#0f2f3f', accent: '#2dd4bf' },
];

export const EMOTES: EmoteDef[] = [
  { id: 'wave', label: 'Wave', duration: 2.2 },
  { id: 'salute', label: 'Salute', duration: 2.0 },
  { id: 'victory', label: 'Booyah Hop', duration: 2.4 },
  { id: 'taunt', label: 'Ready Check', duration: 2.0 },
];

export const ISLAND_POIS: PoiDef[] = [
  { id: 'urban', name: 'Coral Plaza', biome: 'urban', x: 0, z: 0, radius: 34 },
  { id: 'coastal', name: 'Harbor Pier', biome: 'coastal', x: -64, z: 54, radius: 28 },
  { id: 'industrial', name: 'Shipyard Depot', biome: 'industrial', x: 64, z: 30, radius: 30 },
  { id: 'ridge', name: 'Peak Watchtower', biome: 'ridge', x: 8, z: -64, radius: 26 },
  { id: 'villa', name: 'Palm Villas', biome: 'urban', x: -58, z: -42, radius: 26 },
];

export const SAFE_ZONE_PHASES: SafeZonePhase[] = [
  { phase: 1, waitSeconds: 26, shrinkSeconds: 22, targetRadius: 82, dps: 2 },
  { phase: 2, waitSeconds: 20, shrinkSeconds: 20, targetRadius: 52, dps: 5 },
  { phase: 3, waitSeconds: 16, shrinkSeconds: 18, targetRadius: 28, dps: 10 },
  { phase: 4, waitSeconds: 12, shrinkSeconds: 16, targetRadius: 12, dps: 16 },
  { phase: 5, waitSeconds: 10, shrinkSeconds: 14, targetRadius: 2.5, dps: 24 },
];

export const RANK_TIERS = [
  { name: 'Bronze I', minRp: 0, color: '#d97706' },
  { name: 'Silver I', minRp: 1200, color: '#cbd5e1' },
  { name: 'Gold I', minRp: 1500, color: '#facc15' },
  { name: 'Platinum I', minRp: 1900, color: '#38bdf8' },
  { name: 'Diamond I', minRp: 2400, color: '#c084fc' },
  { name: 'Heroic', minRp: 3000, color: '#f43f5e' },
];
