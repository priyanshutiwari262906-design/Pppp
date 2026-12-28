import {
  BoxCollider,
  CLASH_HALF,
  RANK_TIERS,
  SAFE_ZONE_PHASES,
  SafeZoneState,
  Stance,
  WEAPONS,
  WORLD_HALF,
  WeaponId,
} from './types';

/** Deterministic-feeling smooth rolling island height function (ground flush at y=0 in central plaza). */
export function groundHeightAt(x: number, z: number, mode: 'br' | 'clash' = 'br'): number {
  if (mode === 'clash') {
    return 0;
  }
  const r = Math.hypot(x, z);
  // Central urban plaza stays crisp and flat for fair gunfights
  if (r < 28) return 0;
  // Smooth coastal beach slope near island edges
  const coastStart = WORLD_HALF - 18;
  const coastDrop = r > coastStart ? -Math.min(4.2, ((r - coastStart) / 24) * 4.2) : 0;
  // Gentle hills toward northern Peak Watchtower (z < -35)
  const ridgeBlend = Math.max(0, Math.min(1, (-z - 32) / 48)) * Math.max(0, 1 - Math.abs(x - 8) / 56);
  const hill = ridgeBlend * 5.5;
  // Subtle natural roll outside plaza
  const blend = Math.max(0, Math.min(1, (r - 28) / 24));
  const wave = (Math.sin(x * 0.042) * Math.cos(z * 0.038) + Math.sin((x + z) * 0.025) * 0.5) * 0.85;
  // Keep Harbor Pier & Shipyard relatively flat
  const pierFlat = Math.hypot(x + 64, z - 54) < 28 ? 0.15 : 1;
  const yardFlat = Math.hypot(x - 64, z - 30) < 30 ? 0.15 : 1;
  const height = (wave * blend + hill) * Math.min(pierFlat, yardFlat) + coastDrop;
  return Math.max(-2.6, height);
}

/** Calculate weapon shot damage with headshot multiplier, range falloff, and vest/helmet mitigation. */
export function calculateDamage(params: {
  weaponId: WeaponId;
  distance: number;
  headshot: boolean;
  targetArmor: number; // 0..100
  targetHelmet: number; // 0..100
  headshotBonusMult?: number;
  headshotOnly?: boolean;
}): { hpDamage: number; armorDamage: number; helmetDamage: number; rawDamage: number } {
  const def = WEAPONS[params.weaponId];
  if (params.headshotOnly && !params.headshot) {
    return { hpDamage: 0, armorDamage: 0, helmetDamage: 0, rawDamage: 0 };
  }
  const distNorm = Math.max(0, Math.min(1, params.distance / def.range));
  const falloff = params.weaponId === 'awm' ? 1 - distNorm * 0.1 : 1 - distNorm * 0.42;
  let raw = def.damage * Math.max(0.4, falloff);
  if (params.headshot) {
    raw *= def.headshotMult * (params.headshotBonusMult ?? 1);
  }
  if (params.headshot) {
    const mitigation = params.targetHelmet > 0 ? Math.min(0.42, (params.targetHelmet / 100) * 0.42) : 0;
    const hpDamage = Math.round(raw * (1 - mitigation));
    const helmetDamage = Math.round(Math.min(params.targetHelmet, raw * 0.35));
    return { hpDamage, armorDamage: 0, helmetDamage, rawDamage: Math.round(raw) };
  }
  const mitigation = params.targetArmor > 0 ? Math.min(0.48, (params.targetArmor / 100) * 0.48) : 0;
  const hpDamage = Math.round(raw * (1 - mitigation));
  const armorDamage = Math.round(Math.min(params.targetArmor, raw * 0.45));
  return { hpDamage, armorDamage, helmetDamage: 0, rawDamage: Math.round(raw) };
}

/** Calculate spread angle given ADS, stance, attachment level, and consecutive recoil index. */
export function computeShotSpread(params: {
  weaponId: WeaponId;
  ads: boolean;
  stance: Stance;
  moving: boolean;
  attachmentLevel: 0 | 1 | 2;
  burstIndex: number;
}): number {
  const def = WEAPONS[params.weaponId];
  let spread = params.ads ? def.adsSpread : def.hipSpread;
  if (params.stance === 'crouch') spread *= 0.8;
  else if (params.stance === 'prone') spread *= 0.62;
  else if (params.stance === 'slide') spread *= 1.15;
  if (params.moving) spread *= 1.25;
  spread *= 1 - params.attachmentLevel * 0.18;
  spread += Math.min(params.burstIndex, 10) * 0.0028;
  return Math.max(0.001, spread);
}

/** Calculate deterministic recoil kick for a shot (pitch up, alternating yaw drift). */
export function computeRecoilKick(
  weaponId: WeaponId,
  burstIndex: number,
  attachmentLevel: 0 | 1 | 2
): { pitch: number; yaw: number } {
  const def = WEAPONS[weaponId];
  const control = 1 - attachmentLevel * 0.16;
  const swaySign = burstIndex % 4 < 2 ? 1 : -1;
  return {
    pitch: def.recoilPitch * control * (1 + Math.min(burstIndex, 8) * 0.04),
    yaw: def.recoilYaw * control * swaySign * (0.55 + ((burstIndex * 37) % 10) * 0.05),
  };
}

/** Initialize safe zone state for Battle Royale or Clash Squad. */
export function createInitialSafeZone(mode: 'br' | 'clash', seedAngle = 0.7): SafeZoneState {
  if (mode === 'clash') {
    return {
      phase: 1,
      centerX: 0,
      centerZ: 0,
      currentRadius: CLASH_HALF * 1.15,
      startX: 0,
      startZ: 0,
      startRadius: CLASH_HALF * 1.15,
      targetX: 0,
      targetZ: 0,
      targetRadius: 10,
      timer: 45,
      shrinking: false,
      dps: 6,
      outsideWarning: false,
    };
  }
  const first = SAFE_ZONE_PHASES[0];
  const offsetDist = 18;
  const targetX = Math.cos(seedAngle) * offsetDist;
  const targetZ = Math.sin(seedAngle) * offsetDist;
  return {
    phase: first.phase,
    centerX: 0,
    centerZ: 0,
    currentRadius: WORLD_HALF * 1.08,
    startX: 0,
    startZ: 0,
    startRadius: WORLD_HALF * 1.08,
    targetX,
    targetZ,
    targetRadius: first.targetRadius,
    timer: first.waitSeconds,
    shrinking: false,
    dps: first.dps,
    outsideWarning: false,
  };
}

/** Step shrinking safe zone state forward by dt seconds. */
export function stepSafeZone(
  zone: SafeZoneState,
  dt: number,
  speedMult = 1,
  nextSeedAngle = 1.9
): SafeZoneState {
  const phaseCfg = SAFE_ZONE_PHASES[Math.min(zone.phase - 1, SAFE_ZONE_PHASES.length - 1)];
  let timer = zone.timer - dt * speedMult;
  if (!zone.shrinking) {
    if (timer <= 0) {
      return {
        ...zone,
        shrinking: true,
        timer: phaseCfg.shrinkSeconds,
        startX: zone.centerX,
        startZ: zone.centerZ,
        startRadius: zone.currentRadius,
        dps: phaseCfg.dps,
      };
    }
    return { ...zone, timer };
  }
  // Shrinking toward target
  const progress = Math.max(0, Math.min(1, 1 - timer / phaseCfg.shrinkSeconds));
  const centerX = zone.startX + (zone.targetX - zone.startX) * progress;
  const centerZ = zone.startZ + (zone.targetZ - zone.startZ) * progress;
  const currentRadius = zone.startRadius + (zone.targetRadius - zone.startRadius) * progress;
  if (timer <= 0) {
    const nextIdx = Math.min(zone.phase, SAFE_ZONE_PHASES.length - 1);
    const nextCfg = SAFE_ZONE_PHASES[nextIdx];
    const maxShift = Math.max(0, currentRadius - nextCfg.targetRadius) * 0.45;
    const targetX = zone.targetX + Math.cos(nextSeedAngle) * maxShift;
    const targetZ = zone.targetZ + Math.sin(nextSeedAngle) * maxShift;
    return {
      phase: Math.min(SAFE_ZONE_PHASES.length, zone.phase + 1),
      centerX: zone.targetX,
      centerZ: zone.targetZ,
      currentRadius: zone.targetRadius,
      startX: zone.targetX,
      startZ: zone.targetZ,
      startRadius: zone.targetRadius,
      targetX,
      targetZ,
      targetRadius: nextCfg.targetRadius,
      timer: nextCfg.waitSeconds,
      shrinking: false,
      dps: nextCfg.dps,
      outsideWarning: zone.outsideWarning,
    };
  }
  return { ...zone, centerX, centerZ, currentRadius, timer };
}

export function isOutsideSafeZone(x: number, z: number, zone: SafeZoneState): boolean {
  return Math.hypot(x - zone.centerX, z - zone.centerZ) > zone.currentRadius;
}

/** Anti-cheat movement & fire-rate validator (server-authoritative guard simulation). */
export function validateActionRate(params: {
  weaponId: WeaponId;
  timeSinceLastShot: number;
  moveDistance: number;
  dt: number;
  maxSpeed: number;
}): { fireValid: boolean; moveValid: boolean; clampedDistance: number } {
  const minInterval = 1 / (WEAPONS[params.weaponId].fireRate * 1.15);
  const fireValid = params.timeSinceLastShot >= minInterval - 0.004;
  const maxAllowedDist = params.maxSpeed * Math.max(params.dt, 0.016) * 1.35 + 0.15;
  const moveValid = params.moveDistance <= maxAllowedDist;
  return {
    fireValid,
    moveValid,
    clampedDistance: Math.min(params.moveDistance, maxAllowedDist),
  };
}

/** Compute ranked tier name and color from RP. */
export function getRankTier(rp: number): { name: string; color: string; nextRp: number } {
  let current = RANK_TIERS[0];
  let nextRp = RANK_TIERS[1].minRp;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (rp >= RANK_TIERS[i].minRp) {
      current = RANK_TIERS[i];
      nextRp = RANK_TIERS[i + 1]?.minRp ?? RANK_TIERS[i].minRp + 500;
    }
  }
  return { name: current.name, color: current.color, nextRp };
}

/** Compute end-of-match RP change for Battle Royale or Clash Squad. */
export function computeRpDelta(params: {
  mode: 'br' | 'clash';
  placement: number;
  totalPlayers: number;
  kills: number;
  victory: boolean;
}): number {
  if (params.mode === 'clash') {
    return (params.victory ? 28 : -10) + params.kills * 4;
  }
  const placementFrac = 1 - (params.placement - 1) / Math.max(1, params.totalPlayers - 1);
  const base = Math.round(placementFrac * 52 - 18);
  const winBonus = params.victory ? 22 : 0;
  return base + winBonus + params.kills * 6;
}

/** Push a circular character footprint out of axis-aligned box colliders. */
export function resolveCircleBoxes(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  boxes: BoxCollider[]
): { x: number; z: number; hit: boolean } {
  let cx = x;
  let cz = z;
  let hit = false;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (y + height <= b.minY + 0.1 || y >= b.maxY - 0.1) continue;
    const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
    const dx = cx - closestX;
    const dz = cz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hit = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      } else {
        // Inside box: push out nearest face
        const left = cx - b.minX;
        const right = b.maxX - cx;
        const back = cz - b.minZ;
        const front = b.maxZ - cz;
        const m = Math.min(left, right, back, front);
        if (m === left) cx = b.minX - radius;
        else if (m === right) cx = b.maxX + radius;
        else if (m === back) cz = b.minZ - radius;
        else cz = b.maxZ + radius;
      }
    }
  }
  return { x: cx, z: cz, hit };
}

/** Exact ray vs AABB slab test for hitscan bullets & camera collision pull-in. */
export function rayIntersectsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: BoxCollider,
  maxDist: number
): number {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-6) {
    if (ox < box.minX || ox > box.maxX) return -1;
  } else {
    const invD = 1 / dx;
    let t1 = (box.minX - ox) * invD;
    let t2 = (box.maxX - ox) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < box.minY || oy > box.maxY) return -1;
  } else {
    const invD = 1 / dy;
    let t1 = (box.minY - oy) * invD;
    let t2 = (box.maxY - oy) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < box.minZ || oz > box.maxZ) return -1;
  } else {
    const invD = 1 / dz;
    let t1 = (box.minZ - oz) * invD;
    let t2 = (box.maxZ - oz) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : -1;
}

/** Auto-pickup weapon priority so stronger primary guns are kept cleanly. */
export function getWeaponTier(id: WeaponId): number {
  switch (id) {
    case 'awm':
      return 5;
    case 'm4a1':
      return 4;
    case 'm1887':
      return 3;
    case 'mp40':
      return 3;
    case 'glock':
      return 1;
    case 'pan':
      return 0;
  }
}

export function getClashRoundCash(won: boolean, kills: number, round: number): number {
  const base = won ? 1900 : 1200 + Math.min(round, 4) * 150;
  return base + kills * 300;
}

export interface GlooPlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  thickness: number;
  collider: BoxCollider;
  smartThreatAligned: boolean;
}

/**
 * Compute instant grounded Gloo Wall placement perpendicular to player aim
 * (or aligned toward the most recent incoming fire angle when smartBlock is enabled).
 */
export function computeGlooPlacement(params: {
  playerX: number;
  playerZ: number;
  aimYaw: number;
  mode: 'br' | 'clash';
  glooId: number;
  distance?: number;
  smartBlock?: boolean;
  lastThreatAngleWorld?: number | null;
  timeSinceThreat?: number;
}): GlooPlacement {
  const useThreat =
    Boolean(params.smartBlock) &&
    params.lastThreatAngleWorld !== null &&
    params.lastThreatAngleWorld !== undefined &&
    (params.timeSinceThreat ?? 99) <= 2.4;

  const yaw = useThreat ? (params.lastThreatAngleWorld as number) : params.aimYaw;
  const dist = params.distance ?? 3.1;
  const dirX = -Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  const x = params.playerX + dirX * dist;
  const z = params.playerZ + dirZ * dist;
  const y = groundHeightAt(x, z, params.mode);
  const width = 4.2;
  const height = 2.6;
  const thickness = 0.65;

  // Axis-aligned bounding footprint covering rotated wall cleanly
  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  const halfX = (width * 0.5) * cos + (thickness * 0.5) * sin;
  const halfZ = (width * 0.5) * sin + (thickness * 0.5) * cos;

  return {
    x,
    y,
    z,
    yaw,
    width,
    height,
    thickness,
    smartThreatAligned: useThreat,
    collider: {
      minX: x - halfX,
      maxX: x + halfX,
      minY: y - 0.1,
      maxY: y + height,
      minZ: z - halfZ,
      maxZ: z + halfZ,
      tag: 'gloo',
      glooId: params.glooId,
    },
  };
}

/** Apply incoming bullet or grenade damage to a Gloo Wall, returning new HP and crack stage (0..3). */
export function applyGlooDamage(
  currentHp: number,
  maxHp: number,
  incomingDamage: number
): { hp: number; crackStage: 0 | 1 | 2 | 3; destroyed: boolean } {
  const hp = Math.max(0, currentHp - Math.max(0, incomingDamage));
  if (hp <= 0) return { hp: 0, crackStage: 3, destroyed: true };
  const ratio = hp / Math.max(1, maxHp);
  const crackStage: 0 | 1 | 2 | 3 = ratio > 0.72 ? 0 : ratio > 0.42 ? 1 : 2;
  return { hp, crackStage, destroyed: false };
}

