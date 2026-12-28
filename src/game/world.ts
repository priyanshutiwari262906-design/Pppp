import * as THREE from 'three';
import { BoxCollider, CLASH_HALF, ISLAND_POIS, WORLD_HALF } from './types';
import { groundHeightAt } from './rules';
import { ProceduralTextures } from './textures';

export interface BuiltWorld {
  group: THREE.Group;
  colliders: BoxCollider[];
  zoneWall: THREE.Mesh;
  nextZoneRing: THREE.Mesh;
  water: THREE.Mesh;
  spawnPoints: { x: number; z: number }[];
  lootSpots: { x: number; z: number }[];
}

export function buildGameWorld(mode: 'br' | 'clash', textures: ProceduralTextures): BuiltWorld {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const spawnPoints: { x: number; z: number }[] = [];
  const lootSpots: { x: number; z: number }[] = [];

  const half = mode === 'clash' ? CLASH_HALF : WORLD_HALF;

  // Materials calibrated for vibrant stylized PBR/cel-shaded mobile look
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grass,
    bumpMap: textures.bumpNoise,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.02,
  });
  const sandMat = new THREE.MeshStandardMaterial({ color: '#e6c98e', roughness: 0.92, metalness: 0 });
  const stuccoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stucco,
    roughness: 0.8,
    metalness: 0.04,
  });
  const stuccoWarmMat = new THREE.MeshStandardMaterial({
    color: '#ffd7b5',
    map: textures.stucco,
    roughness: 0.78,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#c85a32', roughness: 0.65, metalness: 0.08 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82, metalness: 0.08 });
  const trimDarkMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.52, metalness: 0.35 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#0f2f4a',
    emissive: '#38bdf8',
    emissiveIntensity: 0.14,
    roughness: 0.18,
    metalness: 0.75,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.road,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const containerRed = new THREE.MeshStandardMaterial({ color: 0xef4444, map: textures.corrugated, roughness: 0.45, metalness: 0.55 });
  const containerBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, map: textures.corrugated, roughness: 0.45, metalness: 0.55 });
  const containerAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, map: textures.corrugated, roughness: 0.45, metalness: 0.55 });
  const crateMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.82, metalness: 0.05 });

  // Ocean plane extending seamlessly to horizon fog
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(760, 760),
    new THREE.MeshStandardMaterial({
      color: '#0ea5c6',
      roughness: 0.18,
      metalness: 0.42,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = mode === 'clash' ? -2.2 : -1.55;
  group.add(water);

  // Sculpted island terrain mesh
  const segs = mode === 'clash' ? 16 : 44;
  const terrainSize = mode === 'clash' ? half * 2 + 12 : half * 2 + 54;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z, mode));
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, groundMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  const addBoxCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: BoxCollider['tag']) => {
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y,
      maxY: y + h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      tag,
    });
  };

  const addBuilding = (x: number, z: number, w: number, d: number, h: number, warm = false, roofPeak = true) => {
    const y = groundHeightAt(x, z, mode);
    const bGroup = new THREE.Group();
    bGroup.position.set(x, y, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), warm ? stuccoWarmMat : stuccoMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.5, d + 0.35), concreteMat);
    plinth.position.y = 0.25;
    bGroup.add(plinth);

    // Roof overhang with coral terracotta or concrete parapet
    if (roofPeak) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.2, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.position.y = h + 1.05;
      roof.castShadow = true;
      bGroup.add(roof);
    } else {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.55, d + 0.4), trimDarkMat);
      parapet.position.y = h + 0.25;
      bGroup.add(parapet);
    }

    // Recessed window accents on front & back
    const winW = Math.min(2.0, w * 0.24);
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.3, 0.16), windowMat);
      win.position.set(w * 0.24 * s, h * 0.62, d / 2 + 0.04);
      bGroup.add(win);
      const winBack = win.clone();
      winBack.position.z = -d / 2 - 0.04;
      bGroup.add(winBack);
    }

    // Door frame jamb
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 0.18), trimDarkMat);
    door.position.set(0, 1.1, d / 2 + 0.05);
    bGroup.add(door);

    group.add(bGroup);
    addBoxCollider(x, y, z, w, h + 1, d, 'building');
  };

  const addContainer = (x: number, z: number, len: number, width: number, height: number, rotY: number, mat: THREE.Material) => {
    const y = groundHeightAt(x, z, mode);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, height, width), mat);
    mesh.position.set(x, y + height / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const w = len * cos + width * sin;
    const d = len * sin + width * cos;
    addBoxCollider(x, y, z, w, height, d, 'container');
  };

  const addCrate = (x: number, z: number, size = 1.45) => {
    const y = groundHeightAt(x, z, mode);
    const c = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), crateMat);
    c.position.set(x, y + size / 2, z);
    c.castShadow = true;
    c.receiveShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(size + 0.06, 0.16, size + 0.06), trimDarkMat);
    band.position.y = 0;
    c.add(band);
    group.add(c);
    addBoxCollider(x, y, z, size, size, size, 'crate');
  };

  const addWall = (x: number, z: number, w: number, d: number, h = 1.8) => {
    const y = groundHeightAt(x, z, mode);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.2, d + 0.16), trimDarkMat);
    cap.position.y = h / 2;
    mesh.add(cap);
    group.add(mesh);
    addBoxCollider(x, y, z, w, h, d, 'wall');
  };

  if (mode === 'clash') {
    // Tight symmetrical 4v4 Clash Squad tactical arena
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), concreteMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    group.add(floor);

    const centerRoad = new THREE.Mesh(new THREE.PlaneGeometry(12, half * 2), roadMat);
    centerRoad.rotation.x = -Math.PI / 2;
    centerRoad.position.y = 0.04;
    group.add(centerRoad);

    // Symmetrical cover lanes
    addContainer(-12, 0, 10, 3.4, 3.0, 0, containerBlue);
    addContainer(12, 0, 10, 3.4, 3.0, 0, containerRed);
    addContainer(0, 0, 7.5, 3.0, 2.8, Math.PI / 2, containerAmber);
    addWall(-22, -12, 8, 1.4, 2.2);
    addWall(22, 12, 8, 1.4, 2.2);
    addWall(-22, 12, 8, 1.4, 2.2);
    addWall(22, -12, 8, 1.4, 2.2);
    addCrate(-6, -15, 1.6);
    addCrate(6, 15, 1.6);
    addCrate(6, -15, 1.6);
    addCrate(-6, 15, 1.6);
    addBuilding(-32, -2, 10, 12, 6, false, false);
    addBuilding(32, 2, 10, 12, 6, true, false);

    // Perimeter low barriers
    addWall(0, -half + 1, half * 2, 1.6, 3.2);
    addWall(0, half - 1, half * 2, 1.6, 3.2);
    addWall(-half + 1, 0, 1.6, half * 2, 3.2);
    addWall(half - 1, 0, 1.6, half * 2, 3.2);

    spawnPoints.push(
      { x: -6, z: 30 }, { x: -2, z: 32 }, { x: 2, z: 32 }, { x: 6, z: 30 },
      { x: -6, z: -30 }, { x: -2, z: -32 }, { x: 2, z: -32 }, { x: 6, z: -30 }
    );
  } else {
    // === Full 50-Player Battle Royale Island ===

    // Roads connecting POIs
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 150), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.06, -4);
    roadNS.receiveShadow = true;
    group.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(148, 8.5), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(4, 0.07, 14);
    roadEW.receiveShadow = true;
    group.add(roadEW);

    // Sandy beach ring along coast
    const beach = new THREE.Mesh(new THREE.RingGeometry(half - 14, half + 16, 48), sandMat);
    beach.rotation.x = -Math.PI / 2;
    beach.position.y = -0.35;
    group.add(beach);

    // 1. Coral Plaza (Urban center)
    addBuilding(-14, -14, 11, 8, 6.2, false, true);
    addBuilding(15, -13, 10, 9, 7.6, true, true);
    addBuilding(-16, 26, 9, 10, 5.8, true, true);
    addBuilding(18, 28, 12, 8, 6.6, false, false);
    addWall(-6, 4, 6, 1.0, 1.5);
    addWall(6, 4, 6, 1.0, 1.5);
    addCrate(-7, -3, 1.5);
    addCrate(7, -3, 1.5);
    addCrate(0, 22, 1.6);

    // Central Coral Plaza Fountain monument (iconic spawn sightline landmark)
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.7, 16), concreteMat);
    fountainBase.position.set(0, 0.35, -2);
    const fountainSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 3.8, 10), trimDarkMat);
    fountainSpire.position.set(0, 2.1, -2);
    const fountainGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.6 })
    );
    fountainGem.position.set(0, 4.8, -2);
    group.add(fountainBase, fountainSpire, fountainGem);
    addBoxCollider(0, 0, -2, 6.4, 2.0, 6.4, 'prop');

    // 2. Harbor Pier & Lighthouse (Coastal southwest)
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 30), crateMat);
    pier.position.set(-72, -0.4, 72);
    group.add(pier);
    const lhX = -68;
    const lhZ = 44;
    const lhY = groundHeightAt(lhX, lhZ, mode);
    const lhGroup = new THREE.Group();
    lhGroup.position.set(lhX, lhY, lhZ);
    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 3.1, 16, 14), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }));
    lhTower.position.y = 8;
    lhTower.castShadow = true;
    const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.86, 4.6, 14), new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 }));
    lhBand.position.y = 8.4;
    const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.6, 12), trimDarkMat);
    lhCap.position.y = 18.2;
    const lhBeacon = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.1, 12), new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.4 }));
    lhBeacon.position.y = 16.4;
    lhGroup.add(lhTower, lhBand, lhCap, lhBeacon);
    group.add(lhGroup);
    addBoxCollider(lhX, lhY, lhZ, 5.4, 16, 5.4, 'building');
    addBuilding(-50, 56, 10, 8, 5.5, true, true);
    addCrate(-62, 60, 1.6);
    addCrate(-56, 46, 1.5);

    // 3. Shipyard Depot (Industrial east)
    addContainer(54, 24, 11, 3.4, 3.2, 0.08, containerRed);
    addContainer(68, 22, 11, 3.4, 3.2, -0.05, containerBlue);
    addContainer(60, 38, 12, 3.4, 3.2, Math.PI / 2, containerAmber);
    addContainer(76, 36, 11, 3.4, 3.2, 0, containerRed);
    addContainer(52, 44, 9, 3.2, 3.2, 0.2, containerBlue);
    addBuilding(74, 12, 14, 10, 7.5, false, false);
    // Tall gantry crane silhouette landmark
    const craneX = 64;
    const craneZ = 28;
    const craneY = groundHeightAt(craneX, craneZ, mode);
    const craneMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42, metalness: 0.55 });
    const craneGroup = new THREE.Group();
    craneGroup.position.set(craneX, craneY, craneZ);
    const cLeg1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18, 1.1), craneMat);
    cLeg1.position.set(-5, 9, 0);
    const cLeg2 = cLeg1.clone();
    cLeg2.position.x = 5;
    const cBoom = new THREE.Mesh(new THREE.BoxGeometry(24, 1.3, 1.6), craneMat);
    cBoom.position.set(2, 18, 0);
    craneGroup.add(cLeg1, cLeg2, cBoom);
    group.add(craneGroup);
    addCrate(60, 30, 1.5);
    addCrate(68, 32, 1.5);

    // 4. Peak Watchtower (Northern ridge landmark)
    const wtX = 8;
    const wtZ = -66;
    const wtY = groundHeightAt(wtX, wtZ, mode);
    const wtGroup = new THREE.Group();
    wtGroup.position.set(wtX, wtY, wtZ);
    const wtBase = new THREE.Mesh(new THREE.BoxGeometry(6.5, 11, 6.5), stuccoMat);
    wtBase.position.y = 5.5;
    wtBase.castShadow = true;
    const wtDeck = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.2, 9.2), trimDarkMat);
    wtDeck.position.y = 11.4;
    const wtTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 5.6), stuccoWarmMat);
    wtTop.position.y = 13.8;
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.8, 4), roofMat);
    wtRoof.rotation.y = Math.PI / 4;
    wtRoof.position.y = 17.0;
    wtGroup.add(wtBase, wtDeck, wtTop, wtRoof);
    group.add(wtGroup);
    addBoxCollider(wtX, wtY, wtZ, 6.6, 12, 6.6, 'building');
    addWall(-6, -58, 7, 1.2, 1.8);
    addWall(20, -56, 7, 1.2, 1.8);

    // 5. Palm Villas (Northwest urban cluster)
    addBuilding(-62, -38, 10, 8, 5.6, true, true);
    addBuilding(-48, -50, 9, 9, 6.4, false, true);
    addBuilding(-70, -54, 11, 7, 5.2, true, true);
    addCrate(-56, -42, 1.5);
    addWall(-50, -34, 6, 1.0, 1.4);

    // Populate instanced palm/pine trees and rocks (low draw calls for 60 FPS mobile target)
    const treeCount = 68;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 5.2, 6);
    trunkGeo.translate(0, 2.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#7c5335', roughness: 0.9 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

    const canopyGeo = new THREE.ConeGeometry(2.7, 4.6, 7);
    canopyGeo.translate(0, 5.8, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#2f855a', roughness: 0.78 });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

    const rockCount = 34;
    const rockGeo = new THREE.DodecahedronGeometry(1.7, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.92, metalness: 0.05 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);

    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();
    let placedTrees = 0;
    for (let i = 0; i < 200 && placedTrees < treeCount; i++) {
      const a = i * 2.39996;
      const rad = 28 + Math.sqrt((i + 1) / 200) * (half - 34);
      const tx = Math.cos(a) * rad;
      const tz = Math.sin(a) * rad;
      if (Math.abs(tx) < 8 || Math.abs(tz - 14) < 8) continue;
      if (colliders.some((c) => tx > c.minX - 3.2 && tx < c.maxX + 3.2 && tz > c.minZ - 3.2 && tz < c.maxZ + 3.2)) continue;
      const ty = groundHeightAt(tx, tz, mode);
      const sc = 0.8 + (i % 5) * 0.12;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(placedTrees, dummy.matrix);
      canopies.setMatrixAt(placedTrees, dummy.matrix);
      colorTmp.setHSL(0.34 + ((i % 7) - 3) * 0.015, 0.45, 0.36 + (i % 4) * 0.04);
      canopies.setColorAt(placedTrees, colorTmp);
      placedTrees++;
    }
    trunks.count = placedTrees;
    canopies.count = placedTrees;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    group.add(trunks, canopies);

    let placedRocks = 0;
    for (let i = 0; i < 120 && placedRocks < rockCount; i++) {
      const a = i * 1.9 + 0.4;
      const rad = 26 + ((i * 19) % 72);
      const rx = Math.cos(a) * rad;
      const rz = Math.sin(a) * rad;
      if (Math.abs(rx) < 8 || Math.abs(rz - 14) < 8) continue;
      if (colliders.some((c) => rx > c.minX - 3 && rx < c.maxX + 3 && rz > c.minZ - 3 && rz < c.maxZ + 3)) continue;
      const ry = groundHeightAt(rx, rz, mode);
      const sc = 0.75 + (i % 4) * 0.25;
      dummy.position.set(rx, ry + sc * 0.65, rz);
      dummy.rotation.set(0.2 * i, a, 0.1 * i);
      dummy.scale.set(sc * 1.15, sc * 0.85, sc);
      dummy.updateMatrix();
      rocks.setMatrixAt(placedRocks, dummy.matrix);
      addBoxCollider(rx, ry, rz, sc * 2.1, sc * 1.8, sc * 2.1, 'rock');
      placedRocks++;
    }
    rocks.count = placedRocks;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    group.add(rocks);

    // Loot spots distributed richly around POIs
    for (const poi of ISLAND_POIS) {
      for (let j = 0; j < 10; j++) {
        const ang = (j / 10) * Math.PI * 2 + 0.2;
        const dist = 8 + (j % 3) * 7.5;
        const lx = poi.x + Math.cos(ang) * dist;
        const lz = poi.z + Math.sin(ang) * dist;
        if (!colliders.some((c) => lx > c.minX - 1.2 && lx < c.maxX + 1.2 && lz > c.minZ - 1.2 && lz < c.maxZ + 1.2)) {
          lootSpots.push({ x: lx, z: lz });
        }
      }
    }
  }

  // Shrinking Safe Zone blue electromagnetic cylinder wall
  const zoneWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 56, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  zoneWall.position.y = 22;
  group.add(zoneWall);

  // Next safe zone white target ring on ground
  const nextZoneRing = new THREE.Mesh(
    new THREE.RingGeometry(0.985, 1.0, 56),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  nextZoneRing.rotation.x = -Math.PI / 2;
  nextZoneRing.position.y = 0.25;
  group.add(nextZoneRing);

  return { group, colliders, zoneWall, nextZoneRing, water, spawnPoints, lootSpots };
}
