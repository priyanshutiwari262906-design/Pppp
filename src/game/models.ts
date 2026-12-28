import * as THREE from 'three';
import {
  GUN_SKINS,
  GunSkinId,
  OUTFITS,
  PetId,
  SkinId,
  WeaponId,
} from './types';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  parachute: THREE.Group;
  shieldAura: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
}

const _sharedCache: {
  unitBox?: THREE.BoxGeometry;
  headGeo?: THREE.BoxGeometry;
  limbGeo?: THREE.BoxGeometry;
  sphere?: THREE.SphereGeometry;
  cyl?: THREE.CylinderGeometry;
} = {};

function getBox() {
  if (!_sharedCache.unitBox) _sharedCache.unitBox = new THREE.BoxGeometry(1, 1, 1);
  return _sharedCache.unitBox;
}

/** Build a distinct composite weapon mesh (3–5 parts per gun silhouette). */
export function buildWeaponMesh(weaponId: WeaponId, skinId: GunSkinId = 'factory'): THREE.Group {
  const skin = GUN_SKINS.find((s) => s.id === skinId) ?? GUN_SKINS[0];
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: skin.body, roughness: 0.48, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: skin.accent, roughness: 0.3, metalness: 0.7 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.85, metalness: 0.1 });

  if (weaponId === 'pan') {
    const handle = new THREE.Mesh(getBox(), gripMat);
    handle.scale.set(0.06, 0.06, 0.34);
    handle.position.set(0, 0, -0.1);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.05, 12), accentMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0, -0.4);
    g.add(handle, head);
    return g;
  }

  const length = weaponId === 'awm' ? 1.15 : weaponId === 'm4a1' ? 0.82 : weaponId === 'm1887' ? 0.78 : weaponId === 'mp40' ? 0.58 : 0.36;
  const receiver = new THREE.Mesh(getBox(), bodyMat);
  receiver.scale.set(0.09, 0.13, length * 0.62);
  receiver.position.set(0, 0.02, -length * 0.25);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, length * 0.52, 8), accentMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, -length * 0.62);

  const grip = new THREE.Mesh(getBox(), gripMat);
  grip.scale.set(0.06, 0.16, 0.07);
  grip.position.set(0, -0.09, -0.06);
  grip.rotation.x = 0.22;

  const mag = new THREE.Mesh(getBox(), accentMat);
  mag.scale.set(0.055, weaponId === 'mp40' ? 0.22 : 0.16, 0.075);
  mag.position.set(0, -0.08, -length * 0.3);
  mag.rotation.x = -0.18;

  g.add(receiver, barrel, grip, mag);

  if (weaponId === 'awm') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.34, 10), gripMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.13, -0.26);
    g.add(scope);
  }
  if (weaponId === 'm4a1' || weaponId === 'm1887') {
    const stock = new THREE.Mesh(getBox(), gripMat);
    stock.scale.set(0.07, 0.11, 0.28);
    stock.position.set(0, 0, 0.12);
    g.add(stock);
  }
  return g;
}

/** Build a 10+ part stylized PBR/cel-shaded tactical character rig pivoted at feet (y=0). */
export function buildCharacterRig(params: {
  outfitId: SkinId;
  accentColor: string;
  isEnemy?: boolean;
  shadowTex: THREE.CanvasTexture;
  weaponId?: WeaponId;
  gunSkinId?: GunSkinId;
}): CharacterRig {
  const outfit = OUTFITS.find((o) => o.id === params.outfitId) ?? OUTFITS[0];
  const primaryCol = params.isEnemy ? '#dc2626' : outfit.primary;
  const secondaryCol = params.isEnemy ? '#1e293b' : outfit.secondary;
  const visorCol = params.isEnemy ? '#fef08a' : outfit.visor;

  const suitMat = new THREE.MeshStandardMaterial({ color: primaryCol, roughness: 0.58, metalness: 0.12 });
  const armorMat = new THREE.MeshStandardMaterial({ color: secondaryCol, roughness: 0.42, metalness: 0.38 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.72, metalness: 0.02 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorCol,
    emissive: visorCol,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.8,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: params.isEnemy ? '#f87171' : params.accentColor,
    roughness: 0.3,
    metalness: 0.5,
  });
  const hitMaterials = [suitMat, armorMat, skinMat, trimMat];

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.86;
  root.add(body);

  // Torso jacket + tactical vest + backpack
  const torso = new THREE.Mesh(getBox(), suitMat);
  torso.scale.set(0.56, 0.62, 0.32);
  torso.position.y = 0.28;
  torso.castShadow = true;

  const vest = new THREE.Mesh(getBox(), armorMat);
  vest.scale.set(0.6, 0.42, 0.36);
  vest.position.y = 0.26;

  const shoulderL = new THREE.Mesh(getBox(), trimMat);
  shoulderL.scale.set(0.2, 0.12, 0.28);
  shoulderL.position.set(-0.34, 0.54, 0);

  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.34;

  const backpack = new THREE.Mesh(getBox(), armorMat);
  backpack.scale.set(0.4, 0.44, 0.2);
  backpack.position.set(0, 0.3, 0.24);

  const belt = new THREE.Mesh(getBox(), trimMat);
  belt.scale.set(0.58, 0.08, 0.35);
  belt.position.y = 0.02;

  body.add(torso, vest, shoulderL, shoulderR, backpack, belt);

  // Head + helmet + glowing tactical visor
  const head = new THREE.Group();
  head.position.set(0, 0.66, 0);
  const skull = new THREE.Mesh(getBox(), skinMat);
  skull.scale.set(0.36, 0.36, 0.36);
  skull.position.y = 0.18;
  skull.castShadow = true;

  const helmet = new THREE.Mesh(getBox(), armorMat);
  helmet.scale.set(0.41, 0.22, 0.42);
  helmet.position.set(0, 0.31, 0.01);

  const visor = new THREE.Mesh(getBox(), visorMat);
  visor.scale.set(0.34, 0.09, 0.08);
  visor.position.set(0, 0.21, -0.18);

  const band = new THREE.Mesh(getBox(), trimMat);
  band.scale.set(0.42, 0.05, 0.43);
  band.position.set(0, 0.28, 0.01);

  head.add(skull, helmet, visor, band);
  body.add(head);

  // Articulated arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.48, 0);
  const lUpper = new THREE.Mesh(getBox(), suitMat);
  lUpper.scale.set(0.18, 0.5, 0.18);
  lUpper.position.y = -0.22;
  const lGlove = new THREE.Mesh(getBox(), armorMat);
  lGlove.scale.set(0.19, 0.15, 0.19);
  lGlove.position.y = -0.45;
  leftArm.add(lUpper, lGlove);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.48, 0);
  const rUpper = lUpper.clone();
  const rGlove = lGlove.clone();
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.04, -0.34, -0.22);
  weaponMount.add(buildWeaponMesh(params.weaponId ?? 'm4a1', params.gunSkinId ?? 'factory'));
  rightArm.add(rUpper, rGlove, weaponMount);

  body.add(leftArm, rightArm);

  // Articulated legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0.84, 0);
  const lLegMesh = new THREE.Mesh(getBox(), armorMat);
  lLegMesh.scale.set(0.22, 0.68, 0.24);
  lLegMesh.position.y = -0.34;
  lLegMesh.castShadow = true;
  const lBoot = new THREE.Mesh(getBox(), suitMat);
  lBoot.scale.set(0.24, 0.18, 0.34);
  lBoot.position.set(0, -0.75, -0.04);
  leftLeg.add(lLegMesh, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0.84, 0);
  const rLegMesh = lLegMesh.clone();
  const rBoot = lBoot.clone();
  rightLeg.add(rLegMesh, rBoot);

  root.add(leftLeg, rightLeg);

  // Parachute canopy (hidden until airborne)
  const parachute = new THREE.Group();
  parachute.position.set(0, 3.2, 0);
  parachute.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: params.isEnemy ? '#ef4444' : '#f59e0b',
    roughness: 0.6,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const canopyTrim = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const canopyGeo = new THREE.CylinderGeometry(2.3, 2.5, 0.9, 10, 1, true, 0, Math.PI);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.scale.set(0.75, 2.6, 1.0);
  const stripe = new THREE.Mesh(getBox(), canopyTrim);
  stripe.scale.set(3.4, 0.18, 0.9);
  stripe.position.y = 0.8;
  const cordMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
  const cordPts = [
    new THREE.Vector3(-1.5, 0.2, 0), new THREE.Vector3(-0.25, -2.0, 0),
    new THREE.Vector3(1.5, 0.2, 0), new THREE.Vector3(0.25, -2.0, 0),
  ];
  const cords = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cordPts), cordMat);
  parachute.add(canopy, stripe, cords);
  root.add(parachute);

  // Active shield aura dome (visible during Kira Aegis Dome)
  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      wireframe: false,
      side: THREE.DoubleSide,
    })
  );
  shieldAura.position.y = 1.0;
  shieldAura.visible = false;
  root.add(shieldAura);

  // Soft contact shadow disc grounded at y=0.02
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 16),
    new THREE.MeshBasicMaterial({
      map: params.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMount,
    parachute,
    shieldAura,
    hitMaterials,
    shadowDisc,
  };
}

/** Build a distinct composite Pet companion (Volt Hound, Aero Falcon, or Robo Shell). */
export function buildPetMesh(petId: PetId): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.5 });

  if (petId === 'falcon') {
    const accent = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.4 });
    const body = new THREE.Mesh(getBox(), darkMat);
    body.scale.set(0.28, 0.18, 0.5);
    const wingL = new THREE.Mesh(getBox(), accent);
    wingL.scale.set(0.55, 0.05, 0.26);
    wingL.position.set(-0.38, 0.04, 0);
    wingL.name = 'wingL';
    const wingR = wingL.clone();
    wingR.position.x = 0.38;
    wingR.name = 'wingR';
    const visor = new THREE.Mesh(getBox(), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    visor.scale.set(0.2, 0.08, 0.08);
    visor.position.set(0, 0.03, -0.25);
    g.add(body, wingL, wingR, visor);
    g.position.y = 1.65;
    return g;
  }

  if (petId === 'aegisbot') {
    const shell = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.32, metalness: 0.45 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), shell);
    dome.position.y = 0.24;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.14, 12), darkMat);
    base.position.y = 0.2;
    const eye = new THREE.Mesh(getBox(), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    eye.scale.set(0.2, 0.08, 0.1);
    eye.position.set(0, 0.24, -0.3);
    g.add(dome, base, eye);
    return g;
  }

  // Volt Hound default
  const houndMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35, metalness: 0.4 });
  const torso = new THREE.Mesh(getBox(), darkMat);
  torso.scale.set(0.28, 0.22, 0.52);
  torso.position.y = 0.34;
  const head = new THREE.Mesh(getBox(), houndMat);
  head.scale.set(0.26, 0.24, 0.28);
  head.position.set(0, 0.44, -0.3);
  const earL = new THREE.Mesh(getBox(), darkMat);
  earL.scale.set(0.06, 0.14, 0.08);
  earL.position.set(-0.09, 0.6, -0.26);
  const earR = earL.clone();
  earR.position.x = 0.09;
  const visor = new THREE.Mesh(getBox(), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  visor.scale.set(0.2, 0.06, 0.04);
  visor.position.set(0, 0.45, -0.44);
  for (const [lx, lz] of [[-0.1, -0.18], [0.1, -0.18], [-0.1, 0.18], [0.1, 0.18]]) {
    const leg = new THREE.Mesh(getBox(), houndMat);
    leg.scale.set(0.08, 0.24, 0.08);
    leg.position.set(lx, 0.12, lz);
    g.add(leg);
  }
  g.add(torso, head, earL, earR, visor);
  return g;
}

/** Build the cargo drop aircraft with 4 spinning propeller nacelles. */
export function buildAircraftMesh(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4, metalness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.4 });

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 16), hullMat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.0, 4.0, 6), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -9.6;

  const wing = new THREE.Mesh(new THREE.BoxGeometry(22, 0.55, 3.6), hullMat);
  wing.position.set(0, 1.5, -0.8);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.65, 14), stripeMat);
  stripe.position.set(0, 0.2, 0.2);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.6, 3.2), stripeMat);
  tailFin.position.set(0, 3.0, 6.8);

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.4, 2.0), hullMat);
  tailWing.position.set(0, 1.4, 6.8);

  for (const x of [-7.5, -4.2, 4.2, 7.5]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 8), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(x, 0.9, -1.8);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.12), stripeMat);
    prop.position.set(x, 0.9, -3.0);
    prop.name = 'prop';
    g.add(pod, prop);
  }

  g.add(fuselage, nose, wing, stripe, tailFin, tailWing);
  return g;
}

/** Build a curved crystalline Gloo Wall barrier with metallic base anchors & crack overlays. */
export function buildGlooWallMesh(glooTex: THREE.CanvasTexture): {
  group: THREE.Group;
  wallMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: glooTex,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.35,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#38bdf8',
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.65,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6, metalness: 0.6 });

  // Segmented slightly curved shield wall (3 panels for iconic curved tactical cover)
  const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.55, 0.46), wallMat);
  centerPanel.position.set(0, 1.27, 0);
  centerPanel.castShadow = true;

  const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.42, 0.44), wallMat);
  leftPanel.position.set(-1.55, 1.21, 0.26);
  leftPanel.rotation.y = 0.42;
  leftPanel.castShadow = true;

  const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.42, 0.44), wallMat);
  rightPanel.position.set(1.55, 1.21, 0.26);
  rightPanel.rotation.y = -0.42;
  rightPanel.castShadow = true;

  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.54), rimMat);
  topTrim.position.set(0, 2.56, 0);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.22, 0.66), baseMat);
  plinth.position.set(0, 0.11, 0.1);

  group.add(centerPanel, leftPanel, rightPanel, topTrim, plinth);
  return { group, wallMat, rimMat };
}

/** Build a holographic preview silhouette for hold-to-aim Gloo Wall placement. */
export function buildGlooPreviewMesh(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });
  const center = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.55, 0.44), mat);
  center.position.set(0, 1.27, 0);
  const left = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.42, 0.42), mat);
  left.position.set(-1.55, 1.21, 0.26);
  left.rotation.y = 0.42;
  const right = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.42, 0.42), mat);
  right.position.set(1.55, 1.21, 0.26);
  right.rotation.y = -0.42;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.55, 0.52), wireMat);
  frame.position.set(0, 1.27, 0.1);
  const groundArc = new THREE.Mesh(
    new THREE.RingGeometry(1.85, 2.25, 20, 1, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false })
  );
  groundArc.rotation.x = -Math.PI / 2;
  groundArc.position.y = 0.08;
  g.add(center, left, right, frame, groundArc);
  g.visible = false;
  return g;
}
