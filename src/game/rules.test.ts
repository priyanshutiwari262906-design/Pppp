import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGlooDamage,
  calculateDamage,
  computeGlooPlacement,
  computeRecoilKick,
  computeRpDelta,
  computeShotSpread,
  createInitialSafeZone,
  getClashRoundCash,
  getRankTier,
  getWeaponTier,
  groundHeightAt,
  isOutsideSafeZone,
  rayIntersectsBox,
  resolveCircleBoxes,
  stepSafeZone,
  validateActionRate,
} from './rules';

test('calculateDamage applies headshot multiplier and helmet mitigation', () => {
  const body = calculateDamage({
    weaponId: 'm4a1',
    distance: 10,
    headshot: false,
    targetArmor: 0,
    targetHelmet: 0,
  });
  const head = calculateDamage({
    weaponId: 'm4a1',
    distance: 10,
    headshot: true,
    targetArmor: 0,
    targetHelmet: 0,
  });
  assert.ok(head.hpDamage > body.hpDamage * 1.9);

  const armoredHead = calculateDamage({
    weaponId: 'm4a1',
    distance: 10,
    headshot: true,
    targetArmor: 0,
    targetHelmet: 100,
  });
  assert.ok(armoredHead.hpDamage < head.hpDamage);
  assert.ok(armoredHead.helmetDamage > 0);
});

test('calculateDamage respects headshotOnly custom room flag', () => {
  const body = calculateDamage({
    weaponId: 'mp40',
    distance: 8,
    headshot: false,
    targetArmor: 0,
    targetHelmet: 0,
    headshotOnly: true,
  });
  assert.equal(body.hpDamage, 0);
});

test('computeShotSpread and recoil respond to ADS, crouch, and attachments', () => {
  const hipStand = computeShotSpread({
    weaponId: 'm4a1',
    ads: false,
    stance: 'stand',
    moving: true,
    attachmentLevel: 0,
    burstIndex: 0,
  });
  const adsProne = computeShotSpread({
    weaponId: 'm4a1',
    ads: true,
    stance: 'prone',
    moving: false,
    attachmentLevel: 2,
    burstIndex: 0,
  });
  assert.ok(adsProne < hipStand * 0.25);

  const rawKick = computeRecoilKick('m4a1', 0, 0);
  const modKick = computeRecoilKick('m4a1', 0, 2);
  assert.ok(modKick.pitch < rawKick.pitch);
});

test('safe zone waits, shrinks toward target, and advances phases', () => {
  let zone = createInitialSafeZone('br', 0);
  const initRadius = zone.currentRadius;
  assert.equal(zone.shrinking, false);
  assert.equal(isOutsideSafeZone(initRadius + 10, 0, zone), true);
  assert.equal(isOutsideSafeZone(0, 0, zone), false);

  zone = stepSafeZone(zone, zone.timer + 0.1, 1, 0.5);
  assert.equal(zone.shrinking, true);

  zone = stepSafeZone(zone, 11, 1, 0.5);
  assert.ok(zone.currentRadius < initRadius);

  zone = stepSafeZone(zone, 20, 1, 0.5);
  assert.equal(zone.phase, 2);
  assert.equal(zone.shrinking, false);
});

test('anti-cheat rate validation rejects rapid-fire and speed hacks', () => {
  const badFire = validateActionRate({
    weaponId: 'awm',
    timeSinceLastShot: 0.1,
    moveDistance: 0.2,
    dt: 0.05,
    maxSpeed: 8,
  });
  assert.equal(badFire.fireValid, false);
  assert.equal(badFire.moveValid, true);

  const badMove = validateActionRate({
    weaponId: 'm4a1',
    timeSinceLastShot: 0.5,
    moveDistance: 12,
    dt: 0.05,
    maxSpeed: 8,
  });
  assert.equal(badMove.fireValid, true);
  assert.equal(badMove.moveValid, false);
  assert.ok(badMove.clampedDistance < 1.5);
});

test('rank tier and RP delta behave accurately', () => {
  assert.equal(getRankTier(1560).name, 'Gold I');
  assert.equal(getRankTier(3100).name, 'Heroic');
  const winRp = computeRpDelta({ mode: 'br', placement: 1, totalPlayers: 50, kills: 6, victory: true });
  const earlyLoss = computeRpDelta({ mode: 'br', placement: 48, totalPlayers: 50, kills: 0, victory: false });
  assert.ok(winRp > 60);
  assert.ok(earlyLoss < 0);
  assert.ok(getClashRoundCash(true, 2, 1) > getClashRoundCash(false, 0, 1));
  assert.ok(getWeaponTier('awm') > getWeaponTier('glock'));
});

test('terrain height keeps plaza flat and slopes cleanly to the coast', () => {
  assert.equal(groundHeightAt(0, 0, 'br'), 0);
  assert.equal(groundHeightAt(10, 10, 'br'), 0);
  assert.ok(groundHeightAt(8, -75, 'br') > 2);
  assert.ok(groundHeightAt(130, 0, 'br') < 0);
  assert.equal(groundHeightAt(20, -20, 'clash'), 0);
});

test('collision resolution pushes circle out of boxes and raycast hits accurately', () => {
  const box = { minX: 4, maxX: 8, minY: 0, maxY: 4, minZ: -2, maxZ: 2, tag: 'wall' as const };
  const res = resolveCircleBoxes(3.7, 0, 0, 0.5, 1.8, [box]);
  assert.equal(res.hit, true);
  assert.ok(res.x <= 3.501);

  const t = rayIntersectsBox(0, 1.2, 0, 1, 0, 0, box, 20);
  assert.ok(Math.abs(t - 4) < 0.001);
  assert.equal(rayIntersectsBox(0, 1.2, 5, 1, 0, 0, box, 20), -1);
});

test('computeGlooPlacement snaps ahead of aim or aligns to recent incoming fire', () => {
  const forward = computeGlooPlacement({
    playerX: 0,
    playerZ: 0,
    aimYaw: 0,
    mode: 'br',
    glooId: 1,
    smartBlock: false,
  });
  assert.equal(forward.smartThreatAligned, false);
  assert.ok(forward.z < -2.5);
  assert.equal(forward.collider.tag, 'gloo');

  const smart = computeGlooPlacement({
    playerX: 0,
    playerZ: 0,
    aimYaw: 0,
    mode: 'br',
    glooId: 2,
    smartBlock: true,
    lastThreatAngleWorld: Math.PI / 2,
    timeSinceThreat: 0.4,
  });
  assert.equal(smart.smartThreatAligned, true);
  assert.ok(smart.x < -2.5);
});

test('applyGlooDamage tracks fracture crack stages and destroys at zero HP', () => {
  const s0 = applyGlooDamage(260, 300, 40);
  assert.equal(s0.crackStage, 0);
  assert.equal(s0.destroyed, false);

  const s1 = applyGlooDamage(200, 300, 40);
  assert.equal(s1.crackStage, 1);

  const s2 = applyGlooDamage(100, 300, 20);
  assert.equal(s2.crackStage, 2);

  const s3 = applyGlooDamage(50, 300, 80);
  assert.equal(s3.hp, 0);
  assert.equal(s3.crackStage, 3);
  assert.equal(s3.destroyed, true);
});

