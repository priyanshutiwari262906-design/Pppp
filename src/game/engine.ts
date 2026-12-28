import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AppScreen,
  BotPolicy,
  BoxCollider,
  CHARACTERS,
  CLASH_HALF,
  DamageNumberUI,
  DirectionalCue,
  EMOTES,
  EmoteId,
  GameMode,
  HudSnapshot,
  KillFeedEntry,
  LootKind,
  MatchPhase,
  MatchStats,
  MinimapBlip,
  PlayerProfile,
  SafeZoneState,
  Stance,
  WEAPONS,
  WORLD_HALF,
  WeaponId,
  WeaponSlot,
} from './types';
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
import { SoundEngine } from './audio';
import { ProceduralTextures, createProceduralTextures } from './textures';
import {
  CharacterRig,
  buildAircraftMesh,
  buildCharacterRig,
  buildGlooPreviewMesh,
  buildGlooWallMesh,
  buildPetMesh,
  buildWeaponMesh,
} from './models';
import { BuiltWorld, buildGameWorld } from './world';

interface CombatActor {
  id: number;
  name: string;
  isPlayer: boolean;
  team: 'ally' | 'enemy';
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  ep: number;
  armor: number;
  helmet: number;
  alive: boolean;
  koTimer: number;
  stance: Stance;
  slideTimer: number;
  jumpBuffered: number;
  coyoteTimer: number;
  onGround: boolean;
  weaponSlots: (WeaponSlot | null)[];
  activeSlot: number;
  fireCooldown: number;
  lastShotTime: number;
  burstIndex: number;
  reloading: boolean;
  reloadTimer: number;
  glooCount: number;
  medkitCount: number;
  grenadeCount: number;
  healing: boolean;
  healTimer: number;
  skillCooldown: number;
  skillActiveTimer: number;
  hitFlash: number;
  walkPhase: number;
  squashY: number;
  // AI fields
  policy: BotPolicy;
  aiThinkTimer: number;
  aiGoalX: number;
  aiGoalZ: number;
  aiStrafeDir: number;
  aiGlooCooldown: number;
  rig: CharacterRig;
  visible: boolean;
  kills: number;
  damageDealt: number;
  headshots: number;
  lastThreatAngleWorld: number | null;
  timeSinceThreat: number;
}

interface LootItem {
  id: number;
  kind: LootKind;
  weaponId?: WeaponId;
  amount: number;
  x: number;
  y: number;
  z: number;
  label: string;
  mesh: THREE.Group;
  active: boolean;
}

interface GlooWallEntity {
  id: number;
  ownerIsPlayer: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  crackStage: 0 | 1 | 2 | 3;
  life: number;
  group: THREE.Group;
  wallMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  collider: BoxCollider;
  scaleY: number;
}

interface GrenadeEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  ownerId: number;
  mesh: THREE.Mesh;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const BOT_NAMES = [
  'Vex', 'Sora', 'Kaze', 'Nyx', 'Blaze', 'Jett', 'Riven', 'Zara', 'Echo', 'Nova',
  'Kairo', 'Mira', 'Talon', 'Pyro', 'Drift', 'Lynx', 'Valk', 'Ace', 'Drax', 'Faye',
  'Rook', 'Shiro', 'Viper', 'Onyx', 'Zed', 'Koda', 'Rhea', 'Titus', 'Cora', 'Juno',
  'Bolt', 'Flint', 'Sable', 'Iris', 'Wren', 'Jax', 'Cruz', 'Ember', 'Ares', 'Milo',
  'Hex', 'Sage', 'Rey', 'Tora', 'Dash', 'KiraX', 'Rune', 'Axel', 'Zane',
];

const GLOO_MAX_COOLDOWN = 0.28;
const MAX_GLOO_CAPACITY = 8;
const MAX_PARTICLES = 180;
const MAX_TRACERS = 28;

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onMatchEnd: (stats: MatchStats) => void;
}

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private profile: PlayerProfile;
  private sound = new SoundEngine();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private resizeObs: ResizeObserver;

  private world: BuiltWorld | null = null;
  private actors: CombatActor[] = [];
  private player: CombatActor | null = null;
  private petMesh: THREE.Group | null = null;
  private aircraft: THREE.Group;
  private glooPreview: THREE.Group;

  private loots: LootItem[] = [];
  private glooWalls: GlooWallEntity[] = [];
  private grenades: GrenadeEntity[] = [];
  private nextGlooId = 1;
  private nextDmgId = 1;
  private nextFeedId = 1;
  private nextCueId = 1;

  // Zero-GC Particle InstancedMesh pool
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  // Tracer pool
  private tracers: Tracer[] = [];
  private tracerCursor = 0;

  // State machine
  private screen: AppScreen = 'title';
  private mode: GameMode = 'br';
  private phase: MatchPhase = 'aircraft';
  private zone: SafeZoneState = createInitialSafeZone('br');
  private survivalSeconds = 0;
  private aircraftProgress = 0;
  private aircraftStart = new THREE.Vector3(-125, 44, -80);
  private aircraftEnd = new THREE.Vector3(125, 44, 80);

  // Camera & input
  private camYaw = 0;
  private camPitch = 0.22;
  private targetCamYaw = 0;
  private targetCamPitch = 0.22;
  private currentFov = 64;
  private trauma = 0;
  private hitstop = 0;
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Virtual touch controls input
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFiring = false;
  private glooPreviewActive = false;
  private glooSmartBlock = true;
  private glooCooldown = 0;
  private glooBlockedDamage = 0;
  private radialOpen = false;

  // Juice / feedback queues
  private hpGhost = 200;
  private hitMarker: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private killFeed: KillFeedEntry[] = [];
  private cues: DirectionalCue[] = [];
  private damageNumbers: (DamageNumberUI & { wx: number; wy: number; wz: number; life: number })[] = [];
  private radarActiveTimer = 0;
  private recentGunfire: { x: number; z: number; life: number }[] = [];
  private emoteTimer = 0;
  private emoteId: EmoteId | null = null;
  private antiCheatFlags = 0;

  // Clash Squad state
  private clashRound = 1;
  private clashAllyWins = 0;
  private clashEnemyWins = 0;
  private clashCash = 1200;
  private buyTimer = 0;
  private roundEndTimer = 0;
  private roundBanner = '';

  // Loop timing
  private lastTime = 0;
  private hudAccum = 0;
  private fpsSamples = 60;
  private lobbyAngle = 0;
  private lastTotalPlayers = 50;
  private footstepAccum = 0;
  private nearbyLootLabel = '';

  // Bound event listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onBlurBound: () => void;
  private onPointerLockChangeBound: () => void;
  private onContextMenuBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, profile: PlayerProfile, callbacks: EngineCallbacks) {
    this.container = container;
    this.profile = { ...profile, customRoom: { ...profile.customRoom } };
    this.callbacks = callbacks;
    this.sound.setMuted(profile.muted);

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#78c6f7');
    this.scene.fog = new THREE.Fog('#9fd7fa', 70, 260);

    // Studio environment reflection via RoomEnvironment (runs on every device)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.25, 420);

    // Vibrant warm/cool 3-point outdoor daylight rig
    const hemi = new THREE.HemisphereLight('#c4ecff', '#6b8e55', 0.9);
    hemi.position.set(0, 120, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d4', 1.65);
    sun.position.set(68, 96, 52);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 240;
      const d = 75;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#7dd3fc', 0.45);
    rim.position.set(-60, 40, -70);
    this.scene.add(rim);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Particle pool (InstancedMesh)
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale: 0, color: new THREE.Color(1, 1, 1),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.scene.add(this.particleMesh);

    // Tracer pool
    const tGeo = new THREE.BoxGeometry(0.055, 0.055, 1);
    const tMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
    for (let i = 0; i < MAX_TRACERS; i++) {
      const m = new THREE.Mesh(tGeo, tMat);
      m.visible = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0, maxLife: 0.09 });
    }

    // Aircraft & Gloo Preview
    this.aircraft = buildAircraftMesh();
    this.aircraft.visible = false;
    this.scene.add(this.aircraft);

    this.glooPreview = buildGlooPreviewMesh();
    this.scene.add(this.glooPreview);

    // Build initial lobby world showcasing Coral Plaza
    this.buildLobbyScene();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // ResizeObserver
    this.resizeObs = new ResizeObserver(() => this.handleResize());
    this.resizeObs.observe(container);

    // Events
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onMouseDownBound = (e) => this.handleMouseDown(e);
    this.onMouseUpBound = (e) => this.handleMouseUp(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onBlurBound = () => this.clearInputs();
    this.onPointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };
    this.onContextMenuBound = (e) => e.preventDefault();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);

    document.body.dataset.state = 'title';
    this.lastTime = performance.now();
    this.updateLobby(0.016);
    this.renderer.render(this.scene, this.camera);
    this.pushHud();
    this.scheduleNextFrame();
  }

  private handleResize() {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearInputs() {
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.isDraggingLook = false;
    this.touchFiring = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  }

  private clearDynamicEntities() {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world = null;
    }
    for (const a of this.actors) {
      this.scene.remove(a.rig.root);
    }
    this.actors = [];
    this.player = null;
    if (this.petMesh) {
      this.scene.remove(this.petMesh);
      this.petMesh = null;
    }
    for (const l of this.loots) this.scene.remove(l.mesh);
    this.loots = [];
    for (const g of this.glooWalls) this.scene.remove(g.group);
    this.glooWalls = [];
    for (const gr of this.grenades) this.scene.remove(gr.mesh);
    this.grenades = [];
    this.damageNumbers = [];
    this.killFeed = [];
    this.cues = [];
    this.recentGunfire = [];
  }

  private buildLobbyScene() {
    this.clearDynamicEntities();
    this.screen = 'title';
    document.body.dataset.state = 'title';
    this.world = buildGameWorld('br', this.textures);
    this.scene.add(this.world.group);
    this.world.zoneWall.visible = false;
    this.world.nextZoneRing.visible = false;
    this.aircraft.visible = true;
    this.glooPreview.visible = false;

    const charDef = CHARACTERS.find((c) => c.id === this.profile.characterId) ?? CHARACTERS[0];
    const rig = buildCharacterRig({
      outfitId: this.profile.outfitId,
      accentColor: charDef.accent,
      shadowTex: this.textures.shadowDisc,
      weaponId: 'm4a1',
      gunSkinId: this.profile.gunSkinId,
    });
    rig.root.position.set(0, 0, 10.5);
    rig.root.rotation.y = 0.28;
    this.scene.add(rig.root);

    this.player = this.makeActor(0, this.profile.callsign, true, 'ally', 0, 0, 10.5, rig);
    this.actors.push(this.player);

    this.petMesh = buildPetMesh(this.profile.petId);
    this.petMesh.position.set(1.25, 0, 11.1);
    this.scene.add(this.petMesh);

    this.pushHud();
  }

  public updateProfile(next: PlayerProfile) {
    this.profile = { ...next, customRoom: { ...next.customRoom } };
    this.sound.setMuted(next.muted);
    if (this.screen === 'title') {
      this.buildLobbyScene();
    }
  }

  public triggerEmote(id: EmoteId) {
    this.sound.unlock();
    this.emoteId = id;
    const def = EMOTES.find((e) => e.id === id);
    this.emoteTimer = def?.duration ?? 2;
    this.sound.playPickup();
    this.pushHud();
  }

  public setMode(mode: GameMode) {
    this.mode = mode;
    this.pushHud();
  }

  public setMuted(m: boolean) {
    this.profile.muted = m;
    this.sound.setMuted(m);
  }

  public toggleSmartBlock() {
    this.glooSmartBlock = !this.glooSmartBlock;
    this.sound.unlock();
    this.sound.playPickup();
    this.pushHud();
  }

  public setRadialOpen(open: boolean) {
    this.radialOpen = open;
    this.pushHud();
  }

  public startMatch(mode: GameMode = this.mode) {
    this.sound.unlock();
    this.clearDynamicEntities();
    this.clearInputs();
    (document.activeElement as HTMLElement | null)?.blur?.();

    this.mode = mode;
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.survivalSeconds = 0;
    this.antiCheatFlags = 0;
    this.glooBlockedDamage = 0;
    this.glooCooldown = 0;
    this.glooPreviewActive = false;
    this.radialOpen = false;
    this.hpGhost = 200;
    this.hitMarker = 'none';
    this.radarActiveTimer = 0;
    this.roundBanner = '';

    this.world = buildGameWorld(mode, this.textures);
    this.scene.add(this.world.group);
    this.zone = createInitialSafeZone(mode, Math.random() * Math.PI * 2);
    this.syncZoneVisuals();

    const charDef = CHARACTERS.find((c) => c.id === this.profile.characterId) ?? CHARACTERS[0];
    const startGloo = mode === 'br'
      ? Math.max(0, this.profile.customRoom.startGloo + (this.profile.petId === 'aegisbot' ? 1 : 0))
      : 2;

    if (mode === 'br') {
      const botCount = Math.max(10, Math.min(49, this.profile.customRoom.botCount));
      this.lastTotalPlayers = botCount + 1;
      this.phase = 'aircraft';
      this.aircraftProgress = 0.08;
      const angle = Math.random() * Math.PI * 2;
      this.aircraftStart.set(Math.cos(angle) * -125, 42, Math.sin(angle) * -125);
      this.aircraftEnd.set(Math.cos(angle) * 125, 42, Math.sin(angle) * 125);
      this.aircraft.visible = true;
      this.aircraft.position.copy(this.aircraftStart);
      this.aircraft.lookAt(this.aircraftEnd);
      this.aircraft.rotateY(Math.PI);

      // Player starts aboard aircraft
      const pRig = buildCharacterRig({
        outfitId: this.profile.outfitId,
        accentColor: charDef.accent,
        shadowTex: this.textures.shadowDisc,
        weaponId: 'glock',
        gunSkinId: this.profile.gunSkinId,
      });
      this.scene.add(pRig.root);
      this.player = this.makeActor(0, this.profile.callsign, true, 'ally', 0, 42, 0, pRig);
      this.player.glooCount = startGloo;
      this.player.medkitCount = 2;
      this.player.grenadeCount = 2;
      this.player.armor = 35;
      this.player.weaponSlots = [
        { id: 'm4a1', ammo: 30, reserve: 90, attachmentLevel: 0 },
        { id: 'glock', ammo: 15, reserve: 45, attachmentLevel: 0 },
        { id: 'pan', ammo: 1, reserve: 0, attachmentLevel: 0 },
      ];
      this.player.activeSlot = 0;
      this.refreshActorWeaponMesh(this.player);
      this.actors.push(this.player);

      this.petMesh = buildPetMesh(this.profile.petId);
      this.scene.add(this.petMesh);

      // Spawn 49 AI bots distributed around POIs with distinct policies
      const policies: BotPolicy[] = ['rusher', 'kiter', 'zone_runner', 'scavenger'];
      for (let i = 0; i < botCount; i++) {
        const spot = this.world.lootSpots[i % this.world.lootSpots.length] ?? { x: 20, z: 20 };
        const jitterA = Math.random() * Math.PI * 2;
        const jitterR = 4 + Math.random() * 14;
        const bx = THREE.MathUtils.clamp(spot.x + Math.cos(jitterA) * jitterR, -WORLD_HALF + 14, WORLD_HALF - 14);
        const bz = THREE.MathUtils.clamp(spot.z + Math.sin(jitterA) * jitterR, -WORLD_HALF + 14, WORLD_HALF - 14);
        const bRig = buildCharacterRig({
          outfitId: 'cobalt_recon',
          accentColor: '#f87171',
          isEnemy: true,
          shadowTex: this.textures.shadowDisc,
          weaponId: i % 3 === 0 ? 'mp40' : i % 5 === 0 ? 'm1887' : 'm4a1',
        });
        bRig.root.position.set(bx, groundHeightAt(bx, bz, 'br'), bz);
        this.scene.add(bRig.root);
        const bot = this.makeActor(
          i + 1,
          BOT_NAMES[i % BOT_NAMES.length],
          false,
          'enemy',
          bx,
          groundHeightAt(bx, bz, 'br'),
          bz,
          bRig
        );
        bot.policy = policies[i % policies.length];
        bot.glooCount = 2;
        const wId: WeaponId = i % 3 === 0 ? 'mp40' : i % 5 === 0 ? 'm1887' : 'm4a1';
        bot.weaponSlots = [{ id: wId, ammo: WEAPONS[wId].magSize, reserve: 120, attachmentLevel: 0 }, null, null];
        bot.activeSlot = 0;
        bot.armor = i % 2 === 0 ? 40 : 20;
        this.actors.push(bot);
      }

      this.spawnBrLoot();
      this.camYaw = 0;
      this.targetCamYaw = 0;
    } else {
      // === 4v4 Clash Squad ===
      this.lastTotalPlayers = 8;
      this.clashRound = 1;
      this.clashAllyWins = 0;
      this.clashEnemyWins = 0;
      this.clashCash = 1200;
      this.aircraft.visible = false;
      this.setupClashRound();
    }

    this.pushHud();
  }

  private setupClashRound() {
    if (!this.world) return;
    // Clear existing actors & gloo walls for clean round
    for (const a of this.actors) this.scene.remove(a.rig.root);
    this.actors = [];
    for (const g of this.glooWalls) this.scene.remove(g.group);
    this.glooWalls = [];
    this.world.colliders = this.world.colliders.filter((c) => c.tag !== 'gloo');

    const charDef = CHARACTERS.find((c) => c.id === this.profile.characterId) ?? CHARACTERS[0];
    const spawns = this.world.spawnPoints;
    const pSpawn = spawns[0] ?? { x: -4, z: 30 };

    const pRig = buildCharacterRig({
      outfitId: this.profile.outfitId,
      accentColor: charDef.accent,
      shadowTex: this.textures.shadowDisc,
      weaponId: 'glock',
      gunSkinId: this.profile.gunSkinId,
    });
    this.scene.add(pRig.root);
    this.player = this.makeActor(0, this.profile.callsign, true, 'ally', pSpawn.x, 0, pSpawn.z, pRig);
    this.player.yaw = 0;
    this.player.glooCount = 2;
    this.player.medkitCount = 1;
    this.player.grenadeCount = 1;
    this.player.weaponSlots = [
      { id: 'glock', ammo: 15, reserve: 60, attachmentLevel: 0 },
      { id: 'pan', ammo: 1, reserve: 0, attachmentLevel: 0 },
      null,
    ];
    this.player.activeSlot = 0;
    this.refreshActorWeaponMesh(this.player);
    this.actors.push(this.player);

    if (this.petMesh) this.scene.remove(this.petMesh);
    this.petMesh = buildPetMesh(this.profile.petId);
    this.scene.add(this.petMesh);

    // 3 AI Allies + 4 AI Enemies
    for (let i = 1; i < 8; i++) {
      const isEnemy = i >= 4;
      const sp = spawns[i] ?? { x: (i - 3) * 4, z: isEnemy ? -30 : 30 };
      const wId: WeaponId = this.clashRound >= 3 ? (i % 2 === 0 ? 'm4a1' : 'mp40') : i % 2 === 0 ? 'mp40' : 'glock';
      const rig = buildCharacterRig({
        outfitId: isEnemy ? 'sunset_runner' : 'cobalt_recon',
        accentColor: isEnemy ? '#f87171' : '#38bdf8',
        isEnemy,
        shadowTex: this.textures.shadowDisc,
        weaponId: wId,
      });
      rig.root.position.set(sp.x, 0, sp.z);
      this.scene.add(rig.root);
      const bot = this.makeActor(i, isEnemy ? BOT_NAMES[i] : `Ally ${BOT_NAMES[i + 4]}`, false, isEnemy ? 'enemy' : 'ally', sp.x, 0, sp.z, rig);
      bot.yaw = isEnemy ? Math.PI : 0;
      bot.glooCount = 2;
      bot.armor = this.clashRound >= 2 ? 50 : 20;
      bot.weaponSlots = [{ id: wId, ammo: WEAPONS[wId].magSize, reserve: 120, attachmentLevel: 0 }, null, null];
      bot.policy = i % 2 === 0 ? 'rusher' : 'kiter';
      this.actors.push(bot);
    }

    this.camYaw = 0;
    this.targetCamYaw = 0;
    this.zone = createInitialSafeZone('clash');
    this.phase = 'buy';
    this.buyTimer = 7;
    this.roundBanner = `Round ${this.clashRound}`;
    this.syncZoneVisuals();
  }

  public buyClashItem(item: WeaponId | 'gloo' | 'armor' | 'medkit' | 'grenade') {
    if (!this.player || this.mode !== 'clash' || this.phase !== 'buy') return;
    this.sound.unlock();
    if (item === 'gloo') {
      if (this.clashCash < 300 || this.player.glooCount >= MAX_GLOO_CAPACITY) return;
      this.clashCash -= 300;
      this.player.glooCount = Math.min(MAX_GLOO_CAPACITY, this.player.glooCount + 2);
      this.sound.playPickup();
    } else if (item === 'armor') {
      if (this.clashCash < 400) return;
      this.clashCash -= 400;
      this.player.armor = 100;
      this.player.helmet = 100;
      this.sound.playPickup();
    } else if (item === 'medkit') {
      if (this.clashCash < 250) return;
      this.clashCash -= 250;
      this.player.medkitCount += 1;
      this.sound.playPickup();
    } else if (item === 'grenade') {
      if (this.clashCash < 300) return;
      this.clashCash -= 300;
      this.player.grenadeCount += 1;
      this.sound.playPickup();
    } else {
      const def = WEAPONS[item];
      if (this.clashCash < def.cost) return;
      this.clashCash -= def.cost;
      this.player.weaponSlots[0] = { id: item, ammo: def.magSize, reserve: def.magSize * 4, attachmentLevel: 1 };
      this.player.activeSlot = 0;
      this.refreshActorWeaponMesh(this.player);
      this.sound.playPickup();
    }
    this.pushHud();
  }

  public skipBuyPhase() {
    if (this.phase === 'buy') {
      this.phase = 'combat';
      this.roundBanner = 'FIGHT!';
      this.pushHud();
    }
  }

  private spawnBrLoot() {
    if (!this.world) return;
    const kinds: { kind: LootKind; weaponId?: WeaponId; color: string; label: string; amount: number }[] = [
      { kind: 'gloo', color: '#38bdf8', label: 'Gloo Wall x2', amount: 2 },
      { kind: 'weapon', weaponId: 'm4a1', color: '#38bdf8', label: 'M4A1', amount: 1 },
      { kind: 'weapon', weaponId: 'mp40', color: '#f59e0b', label: 'MP40', amount: 1 },
      { kind: 'weapon', weaponId: 'm1887', color: '#f97316', label: 'M1887', amount: 1 },
      { kind: 'weapon', weaponId: 'awm', color: '#c084fc', label: 'AWM Apex', amount: 1 },
      { kind: 'medkit', color: '#22c55e', label: 'Medkit', amount: 1 },
      { kind: 'armor', color: '#64748b', label: 'Vest Lv.2', amount: 65 },
      { kind: 'grenade', color: '#ef4444', label: 'Frag Grenade', amount: 1 },
      { kind: 'attachment', color: '#facc15', label: 'Pro Grip + Mag', amount: 1 },
    ];
    let id = 1;
    for (let i = 0; i < this.world.lootSpots.length; i++) {
      const spot = this.world.lootSpots[i];
      const spec = kinds[i % kinds.length];
      const y = groundHeightAt(spot.x, spot.z, 'br');
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.36, 0.65),
        new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.25, roughness: 0.35 })
      );
      base.position.y = 0.28;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 16),
        new THREE.MeshBasicMaterial({ color: spec.color, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.05;
      g.add(base, halo);
      g.position.set(spot.x, y, spot.z);
      this.scene.add(g);
      this.loots.push({
        id: id++,
        kind: spec.kind,
        weaponId: spec.weaponId,
        amount: spec.amount,
        x: spot.x,
        y,
        z: spot.z,
        label: spec.label,
        mesh: g,
        active: true,
      });
    }
  }

  private makeActor(
    id: number,
    name: string,
    isPlayer: boolean,
    team: 'ally' | 'enemy',
    x: number,
    y: number,
    z: number,
    rig: CharacterRig
  ): CombatActor {
    return {
      id,
      name,
      isPlayer,
      team,
      x,
      y,
      z,
      vy: 0,
      yaw: 0,
      hp: 200,
      maxHp: 200,
      ep: 40,
      armor: 0,
      helmet: 35,
      alive: true,
      koTimer: 0,
      stance: 'stand',
      slideTimer: 0,
      jumpBuffered: 0,
      coyoteTimer: 0,
      onGround: true,
      weaponSlots: [
        { id: 'glock', ammo: 15, reserve: 45, attachmentLevel: 0 },
        null,
        null,
      ],
      activeSlot: 0,
      fireCooldown: 0,
      lastShotTime: -10,
      burstIndex: 0,
      reloading: false,
      reloadTimer: 0,
      glooCount: 2,
      medkitCount: 1,
      grenadeCount: 1,
      healing: false,
      healTimer: 0,
      skillCooldown: 0,
      skillActiveTimer: 0,
      hitFlash: 0,
      walkPhase: 0,
      squashY: 1,
      policy: 'rusher',
      aiThinkTimer: Math.random() * 0.6,
      aiGoalX: x,
      aiGoalZ: z,
      aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
      aiGlooCooldown: 0,
      rig,
      visible: true,
      kills: 0,
      damageDealt: 0,
      headshots: 0,
      lastThreatAngleWorld: null,
      timeSinceThreat: 99,
    };
  }

  private refreshActorWeaponMesh(actor: CombatActor) {
    const slot = actor.weaponSlots[actor.activeSlot];
    const wId = slot?.id ?? 'pan';
    const mount = actor.rig.weaponMount;
    while (mount.children.length > 0) mount.remove(mount.children[0]);
    mount.add(buildWeaponMesh(wId, actor.isPlayer ? this.profile.gunSkinId : 'factory'));
  }

  public ejectFromAircraft() {
    if (this.screen !== 'playing' || this.phase !== 'aircraft' || !this.player) return;
    this.sound.unlock();
    this.phase = 'parachute';
    this.player.y = Math.max(30, this.aircraft.position.y - 10);
    this.player.x = this.aircraft.position.x;
    this.player.z = this.aircraft.position.z;
    this.player.onGround = false;
    this.player.rig.root.visible = true;
    this.player.rig.parachute.visible = true;
    this.aircraft.visible = false;
    this.sound.playPickup();
    this.pushHud();
  }

  public togglePause() {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      document.body.dataset.state = 'paused';
      this.clearInputs();
      document.exitPointerLock?.();
      this.pushHud();
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      document.body.dataset.state = 'playing';
      (document.activeElement as HTMLElement | null)?.blur?.();
      this.pushHud();
    }
  }

  public returnToLobby() {
    document.exitPointerLock?.();
    this.clearInputs();
    this.buildLobbyScene();
  }

  // === Responsive Touch Control API ===
  public setTouchMove(dx: number, dy: number) {
    this.touchMoveX = THREE.MathUtils.clamp(dx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(dy, -1, 1);
  }

  public addLookDelta(dx: number, dy: number) {
    const sens = this.isAds() ? 0.0026 : 0.0048;
    this.targetCamYaw -= dx * sens;
    this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + dy * sens, -0.58, 0.72);
  }

  public setTouchFire(firing: boolean) {
    this.sound.unlock();
    this.touchFiring = firing;
  }

  public toggleAds() {
    this.rightMouseDown = !this.rightMouseDown;
    this.pushHud();
  }

  public triggerJump() {
    if (this.phase === 'aircraft') {
      this.ejectFromAircraft();
      return;
    }
    if (!this.player || !this.player.alive) return;
    this.player.jumpBuffered = 0.14;
    if (this.player.stance !== 'stand') this.player.stance = 'stand';
  }

  public toggleCrouch() {
    if (!this.player || !this.player.alive) return;
    // Sprint-slide burst when moving fast!
    const moving = this.isPlayerMoving();
    if (this.keys.has('ShiftLeft') || moving) {
      if (this.player.stance === 'stand' && this.player.onGround && this.player.slideTimer <= 0) {
        this.player.stance = 'slide';
        this.player.slideTimer = 0.55;
        this.sound.playFootstep(0, 0.12);
        this.pushHud();
        return;
      }
    }
    this.player.stance = this.player.stance === 'crouch' ? 'stand' : 'crouch';
    this.pushHud();
  }

  public toggleProne() {
    if (!this.player || !this.player.alive) return;
    this.player.stance = this.player.stance === 'prone' ? 'stand' : 'prone';
    this.pushHud();
  }

  public selectSlot(idx: number) {
    if (!this.player || !this.player.weaponSlots[idx]) return;
    if (this.player.activeSlot === idx) return;
    this.player.activeSlot = idx;
    this.player.reloading = false;
    this.player.reloadTimer = 0;
    this.player.burstIndex = 0;
    this.refreshActorWeaponMesh(this.player);
    this.sound.playPickup();
    this.pushHud();
  }

  public triggerReload() {
    if (!this.player || !this.player.alive || this.player.reloading) return;
    const slot = this.player.weaponSlots[this.player.activeSlot];
    if (!slot || slot.id === 'pan') return;
    const def = WEAPONS[slot.id];
    if (slot.ammo >= def.magSize || slot.reserve <= 0) return;
    this.player.reloading = true;
    const reloadMult = this.profile.characterId === 'zephyr' && (def.category === 'smg' || def.category === 'ar') ? 0.82 : 1;
    this.player.reloadTimer = def.reloadTime * reloadMult;
    this.pushHud();
  }

  public startGlooPreview() {
    if (this.screen !== 'playing' || !this.player || !this.player.alive || this.phase !== 'combat') return;
    if (this.player.glooCount <= 0 || this.glooCooldown > 0) return;
    this.sound.unlock();
    this.glooPreviewActive = true;
    this.pushHud();
  }

  public releaseGlooDeploy() {
    if (this.glooPreviewActive) {
      this.glooPreviewActive = false;
      this.glooPreview.visible = false;
      this.deployGlooWall();
    }
  }

  public cancelGlooPreview() {
    this.glooPreviewActive = false;
    this.glooPreview.visible = false;
    this.pushHud();
  }

  public deployGlooWall(actor: CombatActor | null = this.player): boolean {
    if (!actor || !actor.alive || actor.glooCount <= 0) return false;
    if (actor.isPlayer && (this.phase !== 'combat' || this.glooCooldown > 0)) return false;
    if (!this.world) return false;
    this.sound.unlock();

    const placement = computeGlooPlacement({
      playerX: actor.x,
      playerZ: actor.z,
      aimYaw: actor.isPlayer ? this.camYaw : actor.yaw,
      mode: this.mode,
      glooId: this.nextGlooId++,
      distance: 3.1,
      smartBlock: actor.isPlayer ? this.glooSmartBlock : true,
      lastThreatAngleWorld: actor.lastThreatAngleWorld,
      timeSinceThreat: actor.timeSinceThreat,
    });

    const { group, wallMat, rimMat } = buildGlooWallMesh(this.textures.glooHex);
    group.position.set(placement.x, placement.y, placement.z);
    group.rotation.y = placement.yaw;
    group.scale.y = 0.08; // snappy spring-up animation!
    this.scene.add(group);

    const durabilityMult = actor.isPlayer && this.profile.characterId === 'aegis' ? 1.4 : 1.0;
    const maxHp = Math.round(320 * durabilityMult);
    const entity: GlooWallEntity = {
      id: placement.collider.glooId!,
      ownerIsPlayer: actor.isPlayer,
      x: placement.x,
      y: placement.y,
      z: placement.z,
      yaw: placement.yaw,
      hp: maxHp,
      maxHp,
      crackStage: 0,
      life: 32,
      group,
      wallMat,
      rimMat,
      collider: placement.collider,
      scaleY: 0.08,
    };
    this.glooWalls.push(entity);
    this.world.colliders.push(placement.collider);
    actor.glooCount -= 1;

    if (actor.isPlayer) {
      this.glooCooldown = GLOO_MAX_COOLDOWN;
      this.trauma = Math.min(1, this.trauma + 0.12);
      this.sound.playGlooDeploy();
    }
    this.spawnParticles(placement.x, placement.y + 1.0, placement.z, 12, '#7dd3fc', 4.5);
    this.pushHud();
    return true;
  }

  public useMedkit() {
    if (!this.player || !this.player.alive || this.phase !== 'combat') return;
    if (this.player.medkitCount <= 0 || this.player.hp >= this.player.maxHp || this.player.healing) return;
    this.sound.unlock();
    this.player.healing = true;
    this.player.healTimer = 2.0;
    this.radialOpen = false;
    this.pushHud();
  }

  public throwGrenade() {
    if (!this.player || !this.player.alive || this.phase !== 'combat' || this.player.grenadeCount <= 0) return;
    this.sound.unlock();
    this.player.grenadeCount -= 1;
    this.radialOpen = false;
    const dirX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const dirY = Math.sin(-this.camPitch) + 0.42;
    const dirZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#166534', emissive: '#ef4444', emissiveIntensity: 0.35, roughness: 0.4 })
    );
    mesh.position.set(this.player.x, this.player.y + 1.5, this.player.z);
    this.scene.add(mesh);
    this.grenades.push({
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dirX * 19,
      vy: Math.max(4, dirY * 14),
      vz: dirZ * 19,
      fuse: 2.1,
      ownerId: this.player.id,
      mesh,
    });
    this.sound.playPickup();
    this.pushHud();
  }

  public activateSkill() {
    if (!this.player || !this.player.alive || this.phase !== 'combat') return;
    if (this.player.skillCooldown > 0) return;
    this.sound.unlock();
    const def = CHARACTERS.find((c) => c.id === this.profile.characterId) ?? CHARACTERS[0];
    this.player.skillCooldown = def.cooldown;
    this.player.skillActiveTimer = def.duration;

    if (def.id === 'aegis') {
      this.player.rig.shieldAura.visible = true;
      this.sound.playSkill('shield');
    } else if (def.id === 'zephyr') {
      this.sound.playSkill('speed');
    } else {
      this.radarActiveTimer = def.duration;
      this.sound.playSkill('radar');
    }
    this.spawnParticles(this.player.x, this.player.y + 1.0, this.player.z, 14, def.accent, 5);
    this.pushHud();
  }

  private isAds(): boolean {
    return this.rightMouseDown && this.phase === 'combat';
  }

  private isPlayerMoving(): boolean {
    return (
      this.keys.has('KeyW') || this.keys.has('KeyS') || this.keys.has('KeyA') || this.keys.has('KeyD') ||
      this.keys.has('ArrowUp') || this.keys.has('ArrowDown') || this.keys.has('ArrowLeft') || this.keys.has('ArrowRight') ||
      Math.hypot(this.touchMoveX, this.touchMoveY) > 0.15
    );
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startMatch(this.mode);
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
      return;
    }
    if (this.screen !== 'playing') return;

    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if (e.code === 'KeyF' && this.phase === 'aircraft') {
      this.ejectFromAircraft();
    } else if (e.code === 'KeyG') {
      this.deployGlooWall();
    } else if (e.code === 'KeyC') {
      this.toggleCrouch();
    } else if (e.code === 'KeyZ') {
      this.toggleProne();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyQ') {
      this.activateSkill();
    } else if (e.code === 'KeyH') {
      this.useMedkit();
    } else if (e.code === 'KeyE') {
      this.throwGrenade();
    } else if (e.code === 'KeyB' && this.phase === 'buy') {
      this.skipBuyPhase();
    } else if (e.code === 'Digit1') {
      this.selectSlot(0);
    } else if (e.code === 'Digit2') {
      this.selectSlot(1);
    } else if (e.code === 'Digit3') {
      this.selectSlot(2);
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent) {
    if (this.screen !== 'playing') return;
    this.sound.unlock();
    if (e.button === 2) {
      this.rightMouseDown = true;
      return;
    }
    if (e.button === 0) {
      this.mouseDown = true;
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private handleMouseUp(e: MouseEvent) {
    if (e.button === 2) this.rightMouseDown = false;
    if (e.button === 0) {
      this.mouseDown = false;
      this.isDraggingLook = false;
    }
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.screen !== 'playing') return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX, e.movementY);
    } else if (this.isDraggingLook) {
      this.addLookDelta(e.clientX - this.lastPointerX, e.clientY - this.lastPointerY);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.fpsSamples = this.fpsSamples * 0.9 + (1 / Math.max(0.008, rawDt)) * 0.1;

    if (this.screen === 'title') {
      this.updateLobby(dt);
    } else if (this.screen === 'playing') {
      if (this.hitstop > 0) {
        this.hitstop -= dt;
      } else {
        this.updateGame(dt);
      }
      this.updateParticles(dt);
      this.updateTracers(dt);
      this.updateJuice(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.085) {
      this.hudAccum = 0;
      this.pushHud();
    }

    this.scheduleNextFrame();
  }

  private updateLobby(dt: number) {
    this.lobbyAngle += dt * 0.28;
    // Gently fly aircraft across the Coral Plaza sky
    const t = (this.lobbyAngle * 0.25) % 1;
    this.aircraft.position.set(THREE.MathUtils.lerp(-95, 95, t), 34, -36 + Math.sin(this.lobbyAngle) * 10);
    this.aircraft.rotation.set(0, -Math.PI / 2, Math.sin(this.lobbyAngle) * 0.06);
    this.aircraft.traverse((o) => {
      if (o.name === 'prop') o.rotation.z += dt * 28;
    });

    if (this.player) {
      this.player.rig.root.rotation.y = 0.25 + Math.sin(this.lobbyAngle * 0.8) * 0.2;
      if (this.emoteTimer > 0) {
        this.emoteTimer -= dt;
        const p = Math.sin(this.emoteTimer * 10);
        if (this.emoteId === 'victory') {
          this.player.rig.root.position.y = Math.abs(p) * 0.42;
          this.player.rig.leftArm.rotation.x = -2.4;
          this.player.rig.rightArm.rotation.x = -2.4;
        } else if (this.emoteId === 'wave') {
          this.player.rig.leftArm.rotation.z = -2.2 + p * 0.4;
        } else if (this.emoteId === 'salute') {
          this.player.rig.leftArm.rotation.x = -1.6;
        } else {
          this.player.rig.body.rotation.y = p * 0.35;
        }
      } else {
        this.player.rig.root.position.y = 0;
        this.player.rig.body.rotation.y = 0;
        this.player.rig.leftArm.rotation.set(0.1, 0, -0.15);
        this.player.rig.rightArm.rotation.set(-0.45, 0, 0.1);
        this.player.rig.body.position.y = 0.86 + Math.sin(this.lobbyAngle * 3.5) * 0.02;
      }
    }
    if (this.petMesh) {
      const baseY = this.profile.petId === 'falcon' ? 1.65 : 0;
      this.petMesh.position.y = baseY + Math.sin(this.lobbyAngle * 4) * (this.profile.petId === 'falcon' ? 0.2 : 0.04);
      this.petMesh.traverse((o) => {
        if (o.name === 'wingL') o.rotation.z = Math.sin(this.lobbyAngle * 18) * 0.45;
        if (o.name === 'wingR') o.rotation.z = -Math.sin(this.lobbyAngle * 18) * 0.45;
      });
    }

    // Frame player hero on right-of-center so title/lobby controls sit in calm left negative space
    this.camera.position.set(
      Math.sin(this.lobbyAngle * 0.22) * 1.4 - 1.6,
      2.65,
      16.2
    );
    this.camera.lookAt(-0.8, 1.55, 10.2);
  }

  private updateGame(dt: number) {
    if (!this.player || !this.world) return;
    this.survivalSeconds += dt;
    if (this.glooCooldown > 0) this.glooCooldown = Math.max(0, this.glooCooldown - dt);
    if (this.radarActiveTimer > 0) this.radarActiveTimer = Math.max(0, this.radarActiveTimer - dt);

    // Smooth camera angles
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.targetCamYaw, 20, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 20, dt);

    // Phase handling
    if (this.phase === 'aircraft') {
      this.aircraftProgress += dt * 0.055;
      if (this.aircraftProgress >= 0.92) {
        this.ejectFromAircraft();
        return;
      }
      this.aircraft.position.lerpVectors(this.aircraftStart, this.aircraftEnd, this.aircraftProgress);
      this.aircraft.traverse((o) => {
        if (o.name === 'prop') o.rotation.z += dt * 32;
      });
      this.player.x = this.aircraft.position.x;
      this.player.y = this.aircraft.position.y;
      this.player.z = this.aircraft.position.z;
      this.player.rig.root.visible = false;

      // Overhead tactical aircraft follow camera framing the plane above the island
      _v1.set(this.player.x + 24, this.player.y + 18, this.player.z + 32);
      this.camera.position.lerp(_v1, 1 - Math.exp(-5 * dt));
      this.camera.lookAt(this.player.x, this.player.y - 14, this.player.z);
      this.updateBots(dt);
      return;
    }

    if (this.phase === 'buy') {
      this.buyTimer -= dt;
      if (this.buyTimer <= 0) {
        this.phase = 'combat';
        this.roundBanner = 'FIGHT!';
      }
      this.updatePlayerMovement(dt);
      this.updateThirdPersonCamera(dt);
      this.syncActorRig(this.player, dt);
      for (const a of this.actors) {
        if (!a.isPlayer) this.syncActorRig(a, dt);
      }
      return;
    }

    if (this.phase === 'round_end') {
      this.roundEndTimer -= dt;
      this.updateThirdPersonCamera(dt);
      if (this.roundEndTimer <= 0) {
        if (this.clashAllyWins >= 4 || this.clashEnemyWins >= 4) {
          this.finishMatch(this.clashAllyWins >= 4);
        } else {
          this.clashRound++;
          this.setupClashRound();
        }
      }
      return;
    }

    // Active Parachute or Combat phase
    if (this.player.alive) {
      this.updatePlayerMovement(dt);
      if (this.phase === 'combat') {
        this.updatePlayerCombat(dt);
        this.updateAutoLoot(dt);
      }
    }

    this.updateBots(dt);
    this.updateGlooWalls(dt);
    this.updateGrenades(dt);
    this.updateSafeZone(dt);
    this.updatePetFollow(dt);
    this.updateGlooPreviewMesh();
    this.updateThirdPersonCamera(dt);

    // Check BR victory condition
    if (this.mode === 'br') {
      const aliveCount = this.actors.filter((a) => a.alive).length;
      if (this.player.alive && aliveCount <= 1) {
        this.finishMatch(true);
      }
    } else if (this.mode === 'clash' && this.phase === 'combat') {
      const alliesAlive = this.actors.filter((a) => a.alive && a.team === 'ally').length;
      const enemiesAlive = this.actors.filter((a) => a.alive && a.team === 'enemy').length;
      if (enemiesAlive === 0 || alliesAlive === 0) {
        const won = enemiesAlive === 0;
        if (won) this.clashAllyWins++;
        else this.clashEnemyWins++;
        this.clashCash += getClashRoundCash(won, this.player.kills, this.clashRound);
        this.roundBanner = won ? 'ROUND VICTORY' : 'ROUND LOST';
        this.sound.playVictory(won);
        this.phase = 'round_end';
        this.roundEndTimer = 2.6;
      }
    }
  }

  private updatePlayerMovement(dt: number) {
    const p = this.player!;
    p.timeSinceThreat += dt;
    p.yaw = this.camYaw;

    // Input vector in local camera space
    let ix = this.touchMoveX;
    let iy = this.touchMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy -= 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const moveX = fwdX * iy + rightX * ix;
    const moveZ = fwdZ * iy + rightZ * ix;

    if (this.phase === 'parachute') {
      const glideBonus = this.profile.petId === 'falcon' ? 1.18 : 1.0;
      const glideSpeed = 16 * glideBonus;
      p.x = THREE.MathUtils.clamp(p.x + moveX * glideSpeed * dt, -WORLD_HALF + 8, WORLD_HALF - 8);
      p.z = THREE.MathUtils.clamp(p.z + moveZ * glideSpeed * dt, -WORLD_HALF + 8, WORLD_HALF - 8);
      const diveFast = iy > 0.5 ? 1.45 : 1.0;
      p.y -= 7.8 * diveFast * dt;
      const gy = groundHeightAt(p.x, p.z, 'br');
      if (p.y <= gy) {
        p.y = gy;
        p.onGround = true;
        p.rig.parachute.visible = false;
        this.phase = 'combat';
        p.squashY = 0.72;
        this.sound.playFootstep(0, 0.16);
        this.spawnParticles(p.x, gy + 0.15, p.z, 10, '#e5e7eb', 3.5);
      }
      this.syncActorRig(p, dt);
      return;
    }

    // Slide burst timer
    if (p.stance === 'slide') {
      p.slideTimer -= dt;
      if (p.slideTimer <= 0) p.stance = 'crouch';
    }

    const activeWeapon = p.weaponSlots[p.activeSlot];
    const wMoveMult = activeWeapon ? WEAPONS[activeWeapon.id].moveSpeedMult : 1;
    const skillMult = p.skillActiveTimer > 0 && this.profile.characterId === 'zephyr' ? 1.28 : 1.0;
    const sprinting = (this.keys.has('ShiftLeft') || iy > 0.8) && !this.isAds() && p.stance === 'stand';
    let speed = 6.9 * wMoveMult * skillMult;
    if (sprinting) speed *= 1.24;
    else if (p.stance === 'crouch') speed *= 0.65;
    else if (p.stance === 'prone') speed *= 0.42;
    else if (p.stance === 'slide') speed *= 1.45;
    if (this.isAds()) speed *= 0.68;

    const prevX = p.x;
    const prevZ = p.z;
    const slideDirX = p.stance === 'slide' ? fwdX : moveX;
    const slideDirZ = p.stance === 'slide' ? fwdZ : moveZ;
    let nextX = p.x + slideDirX * speed * dt;
    let nextZ = p.z + slideDirZ * speed * dt;

    // Anti-cheat movement sanity check
    const moveDist = Math.hypot(nextX - prevX, nextZ - prevZ);
    const check = validateActionRate({
      weaponId: activeWeapon?.id ?? 'm4a1',
      timeSinceLastShot: 1,
      moveDistance: moveDist,
      dt,
      maxSpeed: 13.5,
    });
    if (!check.moveValid && moveDist > 0.001) {
      this.antiCheatFlags++;
      const s = check.clampedDistance / moveDist;
      nextX = prevX + (nextX - prevX) * s;
      nextZ = prevZ + (nextZ - prevZ) * s;
    }

    const bound = (this.mode === 'clash' ? CLASH_HALF : WORLD_HALF) - 3;
    nextX = THREE.MathUtils.clamp(nextX, -bound, bound);
    nextZ = THREE.MathUtils.clamp(nextZ, -bound, bound);

    const h = p.stance === 'prone' ? 0.6 : p.stance === 'crouch' || p.stance === 'slide' ? 1.2 : 1.75;
    const resolved = this.world ? resolveCircleBoxes(nextX, p.y, nextZ, 0.48, h, this.world.colliders) : { x: nextX, z: nextZ, hit: false };
    p.x = resolved.x;
    p.z = resolved.z;

    // Jump + gravity + coyote time + input buffering
    const gy = groundHeightAt(p.x, p.z, this.mode);
    if (p.onGround) p.coyoteTimer = 0.1;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.jumpBuffered > 0) p.jumpBuffered = Math.max(0, p.jumpBuffered - dt);

    if (p.jumpBuffered > 0 && p.coyoteTimer > 0) {
      p.vy = 8.4;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBuffered = 0;
      p.squashY = 1.18;
      this.sound.playFootstep(0, 0.1);
    }

    p.vy -= 22 * dt;
    p.y += p.vy * dt;
    if (p.y <= gy) {
      if (!p.onGround && p.vy < -5) p.squashY = 0.8;
      p.y = gy;
      p.vy = 0;
      p.onGround = true;
    }

    // Walk cycle & footstep audio
    const actualMove = Math.hypot(p.x - prevX, p.z - prevZ);
    if (actualMove > 0.005 && p.onGround) {
      p.walkPhase += actualMove * 2.4;
      this.footstepAccum += actualMove;
      if (this.footstepAccum > 2.3) {
        this.footstepAccum = 0;
        this.sound.playFootstep(0, 0.045);
      }
    }

    // EP passive conversion to HP slowly
    if (p.ep > 0 && p.hp < p.maxHp) {
      const conv = Math.min(p.ep, dt * 1.4, p.maxHp - p.hp);
      p.ep -= conv;
      p.hp += conv;
    }

    // Kira Aegis Dome active heal
    if (p.skillActiveTimer > 0) {
      p.skillActiveTimer = Math.max(0, p.skillActiveTimer - dt);
      if (this.profile.characterId === 'aegis') {
        p.hp = Math.min(p.maxHp, p.hp + 11 * dt);
      }
      if (p.skillActiveTimer <= 0) p.rig.shieldAura.visible = false;
    }
    if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);

    // Medkit channel
    if (p.healing) {
      p.healTimer -= dt;
      if (p.healTimer <= 0) {
        p.healing = false;
        p.medkitCount = Math.max(0, p.medkitCount - 1);
        p.hp = Math.min(p.maxHp, p.hp + 85);
        this.sound.playHeal();
        this.spawnParticles(p.x, p.y + 1.0, p.z, 12, '#4ade80', 3.5);
      }
    }

    this.syncActorRig(p, dt);
  }

  private updatePlayerCombat(dt: number) {
    const p = this.player!;
    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.reloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloading = false;
        const slot = p.weaponSlots[p.activeSlot];
        if (slot) {
          const def = WEAPONS[slot.id];
          const need = def.magSize - slot.ammo;
          const take = Math.min(need, slot.reserve);
          slot.ammo += take;
          slot.reserve -= take;
        }
      }
      return;
    }

    const firing = this.mouseDown || this.touchFiring;
    if (!firing) {
      p.burstIndex = Math.max(0, p.burstIndex - dt * 12);
      return;
    }
    if (p.fireCooldown > 0) return;

    const slot = p.weaponSlots[p.activeSlot];
    if (!slot) return;
    const def = WEAPONS[slot.id];
    if (slot.id !== 'pan' && slot.ammo <= 0) {
      this.triggerReload();
      return;
    }

    // Anti-cheat fire rate validation
    const rate = validateActionRate({
      weaponId: slot.id,
      timeSinceLastShot: this.survivalSeconds - p.lastShotTime,
      moveDistance: 0,
      dt,
      maxSpeed: 13.5,
    });
    if (!rate.fireValid) {
      this.antiCheatFlags++;
      return;
    }

    p.lastShotTime = this.survivalSeconds;
    p.fireCooldown = 1 / def.fireRate;
    if (slot.id !== 'pan') slot.ammo--;
    p.healing = false; // firing interrupts heal

    // Muzzle world origin + camera forward ray
    const dir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const spread = computeShotSpread({
      weaponId: slot.id,
      ads: this.isAds(),
      stance: p.stance,
      moving: this.isPlayerMoving(),
      attachmentLevel: slot.attachmentLevel,
      burstIndex: Math.floor(p.burstIndex),
    });

    const originX = p.x + 0.35 * Math.cos(this.camYaw);
    const originY = p.y + (p.stance === 'prone' ? 0.55 : p.stance === 'crouch' ? 1.15 : 1.48);
    const originZ = p.z - 0.35 * Math.sin(this.camYaw);

    this.sound.playShot(def.category, 0.24, 0);
    this.trauma = Math.min(1, this.trauma + (slot.id === 'awm' ? 0.36 : slot.id === 'm1887' ? 0.28 : 0.08));

    // Apply recoil kick
    const kick = computeRecoilKick(slot.id, Math.floor(p.burstIndex), slot.attachmentLevel);
    this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch - kick.pitch, -0.58, 0.72);
    this.targetCamYaw += kick.yaw;
    p.burstIndex = Math.min(14, p.burstIndex + 1);

    for (let pel = 0; pel < def.pellets; pel++) {
      const sdx = dir.x + (Math.random() - 0.5) * spread * 2;
      const sdy = dir.y + (Math.random() - 0.5) * spread * 2;
      const sdz = dir.z + (Math.random() - 0.5) * spread * 2;
      const norm = Math.hypot(sdx, sdy, sdz) || 1;
      this.fireHitscan(p, slot.id, originX, originY, originZ, sdx / norm, sdy / norm, sdz / norm);
    }

    if (slot.id !== 'pan' && slot.ammo === 0) {
      this.triggerReload();
    }
  }

  private fireHitscan(
    shooter: CombatActor,
    weaponId: WeaponId,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number
  ) {
    const def = WEAPONS[weaponId];
    let bestDist = def.range;
    let hitGloo: GlooWallEntity | null = null;
    let hitWorld = false;

    if (this.world) {
      for (const b of this.world.colliders) {
        const t = rayIntersectsBox(ox, oy, oz, dx, dy, dz, b, bestDist);
        if (t >= 0 && t < bestDist) {
          bestDist = t;
          hitWorld = true;
          hitGloo = b.tag === 'gloo' ? this.glooWalls.find((g) => g.id === b.glooId) ?? null : null;
        }
      }
    }

    let hitActor: CombatActor | null = null;
    let isHeadshot = false;
    for (const target of this.actors) {
      if (!target.alive || target.id === shooter.id || target.team === shooter.team) continue;
      // Sphere-cylinder approx for smooth generous third-person mobile feel
      const tx = target.x - ox;
      const tz = target.z - oz;
      const tProj = tx * dx + tz * dz;
      if (tProj < 0 || tProj > bestDist) continue;
      const px = ox + dx * tProj;
      const py = oy + dy * tProj;
      const pz = oz + dz * tProj;
      const radial = Math.hypot(px - target.x, pz - target.z);
      const topY = target.y + (target.stance === 'prone' ? 0.72 : target.stance === 'crouch' ? 1.38 : 1.92);
      if (radial < 0.72 && py >= target.y - 0.1 && py <= topY) {
        bestDist = tProj;
        hitActor = target;
        hitGloo = null;
        hitWorld = false;
        isHeadshot = py >= topY - 0.48;
      }
    }

    const endX = ox + dx * bestDist;
    const endY = oy + dy * bestDist;
    const endZ = oz + dz * bestDist;

    if (weaponId !== 'pan') {
      this.spawnTracer(ox, oy, oz, endX, endY, endZ);
    }

    if (hitGloo) {
      const dmg = def.damage * (weaponId === 'm1887' ? 1.4 : 1);
      const res = applyGlooDamage(hitGloo.hp, hitGloo.maxHp, dmg);
      hitGloo.hp = res.hp;
      hitGloo.crackStage = res.crackStage;
      if (hitGloo.ownerIsPlayer && !shooter.isPlayer) {
        this.glooBlockedDamage += Math.round(dmg);
      }
      // Update visual crack feedback on gloo wall
      if (hitGloo.crackStage === 1) {
        hitGloo.wallMat.emissiveIntensity = 0.48;
        hitGloo.rimMat.color.set('#bae6fd');
      } else if (hitGloo.crackStage === 2) {
        hitGloo.wallMat.emissiveIntensity = 0.78;
        hitGloo.wallMat.color.set('#93c5fd');
        hitGloo.rimMat.color.set('#facc15');
      }
      this.spawnParticles(endX, endY, endZ, 6, '#bae6fd', 4.5);
      const pan = this.computePan(endX, endZ);
      this.sound.playGlooBlock(pan);
      if (shooter.isPlayer) {
        this.spawnDamageNumber(endX, endY + 0.3, endZ, Math.round(dmg), false, true);
      }
      if (res.destroyed) {
        this.destroyGlooWall(hitGloo);
      }
      return;
    }

    if (hitActor) {
      const bonus = shooter.isPlayer && this.radarActiveTimer > 0 && this.profile.characterId === 'pulse' ? 1.15 : 1;
      const dmgRes = calculateDamage({
        weaponId,
        distance: bestDist,
        headshot: isHeadshot,
        targetArmor: hitActor.armor,
        targetHelmet: hitActor.helmet,
        headshotBonusMult: bonus,
        headshotOnly: this.mode === 'br' && this.profile.customRoom.headshotOnly,
      });
      hitActor.armor = Math.max(0, hitActor.armor - dmgRes.armorDamage);
      hitActor.helmet = Math.max(0, hitActor.helmet - dmgRes.helmetDamage);
      hitActor.hp -= dmgRes.hpDamage;
      hitActor.hitFlash = 0.08;
      // Record incoming threat direction for Smart-Block gloo wall alignment!
      hitActor.lastThreatAngleWorld = Math.atan2(hitActor.x - shooter.x, hitActor.z - shooter.z);
      hitActor.timeSinceThreat = 0;

      shooter.damageDealt += dmgRes.hpDamage;
      if (isHeadshot) shooter.headshots++;

      this.spawnParticles(endX, endY, endZ, isHeadshot ? 12 : 6, isHeadshot ? '#facc15' : '#f87171', 5.2);

      if (hitActor.isPlayer) {
        const ang = this.computeRelativeAngle(shooter.x, shooter.z);
        this.cues.push({ id: this.nextCueId++, angle: ang, kind: 'damage', alpha: 1 });
        this.trauma = Math.min(1, this.trauma + 0.24);
      }

      if (shooter.isPlayer && dmgRes.hpDamage > 0) {
        this.spawnDamageNumber(endX, endY + 0.35, endZ, dmgRes.hpDamage, isHeadshot, false);
        const killed = hitActor.hp <= 0;
        this.hitMarker = killed ? 'kill' : isHeadshot ? 'head' : 'body';
        this.hitMarkerTimer = killed ? 0.32 : 0.16;
        this.sound.playHitMarker(isHeadshot, killed);
        if (killed) this.hitstop = 0.04;
      }

      if (hitActor.hp <= 0) {
        this.eliminateActor(hitActor, shooter, def.shortName, isHeadshot);
      }
      return;
    }

    if (hitWorld) {
      this.spawnParticles(endX, endY, endZ, 4, '#e2e8f0', 3.0);
    }
  }

  private eliminateActor(victim: CombatActor, killer: CombatActor | null, weaponName: string, headshot: boolean) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.koTimer = 0.55;
    if (killer && killer.id !== victim.id) {
      killer.kills++;
      if (killer.isPlayer && this.profile.petId === 'hound') {
        killer.ep = Math.min(100, killer.ep + 25);
      }
      this.killFeed.unshift({
        id: this.nextFeedId++,
        killer: killer.name,
        victim: victim.name,
        weapon: weaponName,
        headshot,
        isPlayer: killer.isPlayer || victim.isPlayer,
      });
      if (this.killFeed.length > 4) this.killFeed.pop();
    }

    this.spawnParticles(victim.x, victim.y + 1.1, victim.z, 18, '#f97316', 5.5);

    if (victim.isPlayer && this.mode === 'br') {
      window.setTimeout(() => {
        if (!this.disposed && this.screen === 'playing' && this.player && !this.player.alive) {
          this.finishMatch(false);
        }
      }, 650);
    }
  }

  private updateBots(dt: number) {
    for (const bot of this.actors) {
      if (bot.isPlayer || !bot.alive) {
        if (!bot.alive && bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.rig.root.rotation.x = THREE.MathUtils.lerp(bot.rig.root.rotation.x, Math.PI / 2, dt * 8);
          if (bot.koTimer <= 0) bot.rig.root.visible = false;
        }
        continue;
      }

      bot.timeSinceThreat += dt;
      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      if (bot.aiGlooCooldown > 0) bot.aiGlooCooldown -= dt;

      // Bots outside safe zone run inside
      const outside = isOutsideSafeZone(bot.x, bot.z, this.zone);
      let target: CombatActor | null = null;
      let targetDist = 62;
      for (const other of this.actors) {
        if (!other.alive || other.id === bot.id || other.team === bot.team) continue;
        // Player protected while inside aircraft/early parachute
        if (other.isPlayer && this.phase !== 'combat') continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < targetDist) {
          targetDist = d;
          target = other;
        }
      }

      // Defensive AI Gloo Wall deployment when wounded!
      if (bot.hp < 110 && bot.glooCount > 0 && bot.aiGlooCooldown <= 0 && target && targetDist < 34) {
        this.deployGlooWall(bot);
        bot.aiGlooCooldown = 7;
      }

      bot.aiThinkTimer -= dt;
      if (bot.aiThinkTimer <= 0) {
        bot.aiThinkTimer = 0.65 + Math.random() * 0.8;
        bot.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
        if (outside || bot.policy === 'zone_runner') {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.max(6, this.zone.targetRadius * 0.7);
          bot.aiGoalX = this.zone.centerX + Math.cos(ang) * r;
          bot.aiGoalZ = this.zone.centerZ + Math.sin(ang) * r;
        } else {
          const half = (this.mode === 'clash' ? CLASH_HALF : WORLD_HALF) - 10;
          bot.aiGoalX = THREE.MathUtils.clamp(bot.x + (Math.random() - 0.5) * 32, -half, half);
          bot.aiGoalZ = THREE.MathUtils.clamp(bot.z + (Math.random() - 0.5) * 32, -half, half);
        }
      }

      let moveX = 0;
      let moveZ = 0;
      const moveSpeed = (this.profile.customRoom.difficulty === 'pro' ? 6.0 : this.profile.customRoom.difficulty === 'casual' ? 4.4 : 5.2);

      if (target && !outside) {
        const toX = target.x - bot.x;
        const toZ = target.z - bot.z;
        bot.yaw = Math.atan2(-toX, -toZ);
        const dirX = toX / Math.max(0.1, targetDist);
        const dirZ = toZ / Math.max(0.1, targetDist);
        if (bot.policy === 'rusher' && targetDist > 12) {
          moveX = dirX;
          moveZ = dirZ;
        } else if (bot.policy === 'kiter' && targetDist < 22) {
          moveX = -dirX + dirZ * bot.aiStrafeDir * 0.6;
          moveZ = -dirZ - dirX * bot.aiStrafeDir * 0.6;
        } else {
          moveX = dirZ * bot.aiStrafeDir;
          moveZ = -dirX * bot.aiStrafeDir;
        }

        // Fire at target
        if (bot.fireCooldown <= 0 && targetDist < 48) {
          const wId = bot.weaponSlots[0]?.id ?? 'm4a1';
          const diffRate = this.profile.customRoom.difficulty === 'pro' ? 0.5 : this.profile.customRoom.difficulty === 'casual' ? 1.1 : 0.78;
          bot.fireCooldown = Math.max(0.16, (1 / WEAPONS[wId].fireRate) * diffRate * 3.1);
          const aimSpread = this.profile.customRoom.difficulty === 'pro' ? 0.08 : this.profile.customRoom.difficulty === 'casual' ? 0.2 : 0.13;
          const dx = dirX + (Math.random() - 0.5) * aimSpread;
          const dy = ((target.y + 1.2) - (bot.y + 1.4)) / Math.max(1, targetDist) + (Math.random() - 0.5) * 0.08;
          const dz = dirZ + (Math.random() - 0.5) * aimSpread;
          const norm = Math.hypot(dx, dy, dz) || 1;

          // Record gunfire cue for player minimap & directional indicator
          if (this.player && targetDist < 65) {
            const pDist = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
            if (pDist < 72) {
              this.recentGunfire.push({ x: bot.x, z: bot.z, life: 1.4 });
              this.cues.push({ id: this.nextCueId++, angle: this.computeRelativeAngle(bot.x, bot.z), kind: 'gunfire', alpha: 0.9 });
              this.sound.playShot(WEAPONS[wId].category, Math.max(0.03, 0.14 * (1 - pDist / 72)), this.computePan(bot.x, bot.z));
            }
          }
          this.fireHitscan(bot, wId, bot.x, bot.y + 1.42, bot.z, dx / norm, dy / norm, dz / norm);
        }
      } else {
        const gdx = bot.aiGoalX - bot.x;
        const gdz = bot.aiGoalZ - bot.z;
        const gd = Math.hypot(gdx, gdz);
        if (gd > 1.5) {
          moveX = gdx / gd;
          moveZ = gdz / gd;
          bot.yaw = Math.atan2(-moveX, -moveZ);
        }
      }

      const mLen = Math.hypot(moveX, moveZ) || 1;
      const nx = bot.x + (moveX / mLen) * moveSpeed * dt * (moveX || moveZ ? 1 : 0);
      const nz = bot.z + (moveZ / mLen) * moveSpeed * dt * (moveX || moveZ ? 1 : 0);
      const res = this.world ? resolveCircleBoxes(nx, bot.y, nz, 0.46, 1.75, this.world.colliders) : { x: nx, z: nz, hit: false };
      bot.x = res.x;
      bot.z = res.z;
      bot.y = groundHeightAt(bot.x, bot.z, this.mode);
      bot.walkPhase += Math.hypot(moveX, moveZ) * moveSpeed * dt * 1.9;
      this.syncActorRig(bot, dt);
    }
  }

  private updateAutoLoot(dt: number) {
    const p = this.player!;
    let nearestLabel = '';
    for (const item of this.loots) {
      if (!item.active) continue;
      item.mesh.rotation.y += dt * 1.8;
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      if (d < 4.5 && !nearestLabel) nearestLabel = item.label;
      if (d > 2.2) continue;

      let picked = false;
      if (item.kind === 'gloo' && p.glooCount < MAX_GLOO_CAPACITY) {
        p.glooCount = Math.min(MAX_GLOO_CAPACITY, p.glooCount + item.amount);
        picked = true;
      } else if (item.kind === 'medkit' && p.medkitCount < 6) {
        p.medkitCount += item.amount;
        picked = true;
      } else if (item.kind === 'grenade' && p.grenadeCount < 5) {
        p.grenadeCount += item.amount;
        picked = true;
      } else if (item.kind === 'armor' && p.armor < 100) {
        p.armor = Math.min(100, p.armor + item.amount);
        p.helmet = Math.min(100, p.helmet + 35);
        picked = true;
      } else if (item.kind === 'attachment') {
        const slot = p.weaponSlots[p.activeSlot];
        if (slot && slot.id !== 'pan' && slot.attachmentLevel < 2) {
          slot.attachmentLevel = (slot.attachmentLevel + 1) as 0 | 1 | 2;
          picked = true;
        }
      } else if (item.kind === 'weapon' && item.weaponId) {
        const cur0 = p.weaponSlots[0];
        if (!cur0 || getWeaponTier(item.weaponId) > getWeaponTier(cur0.id)) {
          const def = WEAPONS[item.weaponId];
          p.weaponSlots[1] = cur0;
          p.weaponSlots[0] = { id: item.weaponId, ammo: def.magSize, reserve: def.magSize * 3, attachmentLevel: 0 };
          p.activeSlot = 0;
          this.refreshActorWeaponMesh(p);
          picked = true;
        } else if (cur0 && cur0.id === item.weaponId) {
          cur0.reserve += WEAPONS[item.weaponId].magSize * 2;
          picked = true;
        }
      }
      if (picked) {
        item.active = false;
        item.mesh.visible = false;
        this.sound.playPickup();
      }
    }
    this.nearbyLootLabel = nearestLabel;
  }

  private updateGlooWalls(dt: number) {
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const g = this.glooWalls[i];
      g.life -= dt;
      if (g.scaleY < 1) {
        g.scaleY = Math.min(1, g.scaleY + dt * 9.5);
        g.group.scale.y = g.scaleY;
      }
      if (g.life <= 0) {
        this.destroyGlooWall(g);
      }
    }
  }

  private destroyGlooWall(g: GlooWallEntity) {
    const idx = this.glooWalls.indexOf(g);
    if (idx !== -1) this.glooWalls.splice(idx, 1);
    if (this.world) {
      const cIdx = this.world.colliders.indexOf(g.collider);
      if (cIdx !== -1) this.world.colliders.splice(cIdx, 1);
    }
    this.scene.remove(g.group);
    g.wallMat.dispose();
    g.rimMat.dispose();
    this.spawnParticles(g.x, g.y + 1.2, g.z, 18, '#7dd3fc', 6);
    this.sound.playGlooShatter();
  }

  private updateGlooPreviewMesh() {
    if (!this.glooPreviewActive || !this.player || this.phase !== 'combat' || this.player.glooCount <= 0) {
      this.glooPreview.visible = false;
      return;
    }
    const placement = computeGlooPlacement({
      playerX: this.player.x,
      playerZ: this.player.z,
      aimYaw: this.camYaw,
      mode: this.mode,
      glooId: -1,
      distance: 3.1,
      smartBlock: this.glooSmartBlock,
      lastThreatAngleWorld: this.player.lastThreatAngleWorld,
      timeSinceThreat: this.player.timeSinceThreat,
    });
    this.glooPreview.visible = true;
    this.glooPreview.position.set(placement.x, placement.y, placement.z);
    this.glooPreview.rotation.y = placement.yaw;
  }

  private updateGrenades(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const gr = this.grenades[i];
      gr.fuse -= dt;
      gr.vy -= 18 * dt;
      gr.x += gr.vx * dt;
      gr.y += gr.vy * dt;
      gr.z += gr.vz * dt;
      const gy = groundHeightAt(gr.x, gr.z, this.mode);
      if (gr.y <= gy + 0.18) {
        gr.y = gy + 0.18;
        gr.vy *= -0.35;
        gr.vx *= 0.6;
        gr.vz *= 0.6;
      }
      gr.mesh.position.set(gr.x, gr.y, gr.z);
      if (gr.fuse <= 0) {
        this.scene.remove(gr.mesh);
        this.grenades.splice(i, 1);
        this.spawnParticles(gr.x, gr.y + 0.4, gr.z, 26, '#f97316', 9.5);
        this.sound.playExplosion(this.computePan(gr.x, gr.z), 0.36);
        this.trauma = Math.min(1, this.trauma + 0.45);
        const owner = this.actors.find((a) => a.id === gr.ownerId) ?? null;
        for (const a of this.actors) {
          if (!a.alive) continue;
          const d = Math.hypot(a.x - gr.x, a.z - gr.z);
          if (d < 8.5) {
            const dmg = Math.round((1 - d / 8.5) * 145);
            a.hp -= dmg;
            if (owner?.isPlayer) this.spawnDamageNumber(a.x, a.y + 1.5, a.z, dmg, false, false);
            if (a.hp <= 0) this.eliminateActor(a, owner, 'FRAG', false);
          }
        }
        for (const gw of [...this.glooWalls]) {
          const d = Math.hypot(gw.x - gr.x, gw.z - gr.z);
          if (d < 7.5) {
            const res = applyGlooDamage(gw.hp, gw.maxHp, 260);
            gw.hp = res.hp;
            if (res.destroyed) this.destroyGlooWall(gw);
          }
        }
      }
    }
  }

  private updateSafeZone(dt: number) {
    this.zone = stepSafeZone(this.zone, dt, this.mode === 'br' ? this.profile.customRoom.zoneSpeed : 1, 1.3 + this.zone.phase * 1.7);
    this.syncZoneVisuals();

    for (const a of this.actors) {
      if (!a.alive) continue;
      if (isOutsideSafeZone(a.x, a.z, this.zone)) {
        a.hp -= this.zone.dps * dt;
        if (a.isPlayer) this.zone.outsideWarning = true;
        if (a.hp <= 0) this.eliminateActor(a, null, 'ZONE', false);
      } else if (a.isPlayer) {
        this.zone.outsideWarning = false;
      }
    }
  }

  private syncZoneVisuals() {
    if (!this.world) return;
    this.world.zoneWall.visible = true;
    this.world.zoneWall.position.x = this.zone.centerX;
    this.world.zoneWall.position.z = this.zone.centerZ;
    this.world.zoneWall.scale.set(this.zone.currentRadius, 1, this.zone.currentRadius);

    this.world.nextZoneRing.visible = true;
    this.world.nextZoneRing.position.x = this.zone.targetX;
    this.world.nextZoneRing.position.z = this.zone.targetZ;
    this.world.nextZoneRing.scale.set(this.zone.targetRadius, this.zone.targetRadius, 1);
  }

  private syncActorRig(a: CombatActor, dt: number) {
    a.rig.root.position.set(a.x, a.y, a.z);
    a.rig.root.rotation.y = a.yaw;

    // Squash-and-stretch recovery
    a.squashY = THREE.MathUtils.damp(a.squashY, 1, 12, dt);
    const sxz = 1 / Math.sqrt(Math.max(0.5, a.squashY));
    a.rig.root.scale.set(sxz, a.squashY, sxz);

    // Stance poses
    if (a.stance === 'prone') {
      a.rig.body.position.y = 0.34;
      a.rig.body.rotation.x = -1.25;
    } else if (a.stance === 'slide') {
      a.rig.body.position.y = 0.56;
      a.rig.body.rotation.x = -0.55;
    } else if (a.stance === 'crouch') {
      a.rig.body.position.y = 0.62;
      a.rig.body.rotation.x = 0.14;
    } else {
      a.rig.body.position.y = 0.86 + Math.abs(Math.sin(a.walkPhase)) * 0.04;
      a.rig.body.rotation.x = 0;
    }

    const legSwing = Math.sin(a.walkPhase) * 0.55;
    a.rig.leftLeg.rotation.x = legSwing;
    a.rig.rightLeg.rotation.x = -legSwing;
    a.rig.rightArm.rotation.x = -1.15;
    a.rig.leftArm.rotation.x = -0.95;

    if (a.hitFlash > 0) {
      a.hitFlash -= dt;
      for (const m of a.rig.hitMaterials) m.emissive.set('#ffffff').multiplyScalar(0.65);
    } else {
      for (const m of a.rig.hitMaterials) m.emissive.set('#000000');
    }
  }

  private updatePetFollow(dt: number) {
    if (!this.petMesh || !this.player) return;
    const tx = this.player.x + Math.cos(this.camYaw) * 1.15;
    const tz = this.player.z - Math.sin(this.camYaw) * 1.15;
    const ty = (this.phase === 'parachute' ? this.player.y + 0.5 : groundHeightAt(tx, tz, this.mode)) + (this.profile.petId === 'falcon' ? 1.8 : 0.05);
    this.petMesh.position.x = THREE.MathUtils.damp(this.petMesh.position.x, tx, 6, dt);
    this.petMesh.position.z = THREE.MathUtils.damp(this.petMesh.position.z, tz, 6, dt);
    this.petMesh.position.y = THREE.MathUtils.damp(this.petMesh.position.y, ty, 6, dt);
    this.petMesh.rotation.y = this.camYaw;
  }

  private updateThirdPersonCamera(dt: number) {
    if (!this.player) return;
    const ads = this.isAds();
    const targetFov = ads ? 42 : this.player.stance === 'slide' ? 72 : 64;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    const dist = ads ? 2.45 : this.phase === 'parachute' ? 7.2 : 5.4;
    const shoulderOffset = ads ? 0.68 : 0.88;
    const focusY = this.player.y + (this.player.stance === 'prone' ? 0.72 : this.player.stance === 'crouch' ? 1.28 : 1.62);

    const cosP = Math.cos(this.camPitch);
    const sinP = Math.sin(this.camPitch);
    const backX = Math.sin(this.camYaw) * cosP;
    const backZ = Math.cos(this.camYaw) * cosP;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const anchorX = this.player.x + rightX * shoulderOffset;
    const anchorZ = this.player.z + rightZ * shoulderOffset;

    let actualDist = dist;
    if (this.world && this.phase === 'combat') {
      for (const b of this.world.colliders) {
        const t = rayIntersectsBox(anchorX, focusY, anchorZ, backX, sinP, backZ, b, dist);
        if (t >= 0.4 && t < actualDist) actualDist = t - 0.3;
      }
    }

    const shake = this.trauma * this.trauma * 0.28;
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake;

    const camX = anchorX + backX * actualDist + shakeX;
    const camY = Math.max(groundHeightAt(anchorX + backX * actualDist, anchorZ + backZ * actualDist, this.mode) + 0.55, focusY + sinP * actualDist + 0.35 + shakeY);
    const camZ = anchorZ + backZ * actualDist;

    this.camera.position.set(camX, camY, camZ);
    const lookDist = 28;
    this.camera.lookAt(
      anchorX - backX * lookDist,
      focusY - sinP * lookDist,
      anchorZ - backZ * lookDist
    );
  }

  private spawnParticles(x: number, y: number, z: number, count: number, colorHex: string, speed: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.7);
      p.vx = Math.cos(a) * s;
      p.vy = 1.5 + Math.random() * speed * 0.8;
      p.vz = Math.sin(a) * s;
      p.life = 0.25 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.8;
      p.color.set(colorHex);
    }
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const sc = (p.life / p.maxLife) * p.scale;
      _v1.set(p.x, p.y, p.z);
      _scale.set(sc, sc, sc);
      _quat.identity();
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnTracer(ox: number, oy: number, oz: number, ex: number, ey: number, ez: number) {
    const tr = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    _v1.set(ox, oy, oz);
    _v2.set(ex, ey, ez);
    const len = _v1.distanceTo(_v2);
    tr.mesh.position.copy(_v1).lerp(_v2, 0.5);
    tr.mesh.scale.set(1, 1, Math.min(len, 22));
    tr.mesh.lookAt(_v2);
    tr.mesh.visible = true;
    tr.life = tr.maxLife;
  }

  private updateTracers(dt: number) {
    for (const tr of this.tracers) {
      if (tr.life > 0) {
        tr.life -= dt;
        if (tr.life <= 0) tr.mesh.visible = false;
      }
    }
  }

  private spawnDamageNumber(wx: number, wy: number, wz: number, amount: number, headshot: boolean, shield: boolean) {
    this.damageNumbers.push({
      id: this.nextDmgId++,
      wx, wy, wz,
      x: -100, y: -100,
      amount, headshot, shield,
      alpha: 1,
      life: 0.72,
    });
    if (this.damageNumbers.length > 10) this.damageNumbers.shift();
  }

  private updateJuice(dt: number) {
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    if (this.player) {
      this.hpGhost = THREE.MathUtils.damp(this.hpGhost, this.player.hp, 3.6, dt);
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    for (let i = this.cues.length - 1; i >= 0; i--) {
      this.cues[i].alpha -= dt * 0.9;
      if (this.cues[i].alpha <= 0) this.cues.splice(i, 1);
    }
    for (let i = this.recentGunfire.length - 1; i >= 0; i--) {
      this.recentGunfire[i].life -= dt;
      if (this.recentGunfire[i].life <= 0) this.recentGunfire.splice(i, 1);
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dn = this.damageNumbers[i];
      dn.life -= dt;
      dn.wy += dt * 1.45;
      dn.alpha = Math.max(0, dn.life / 0.72);
      _v1.set(dn.wx, dn.wy, dn.wz).project(this.camera);
      if (_v1.z >= -1 && _v1.z <= 1) {
        dn.x = (_v1.x * 0.5 + 0.5) * w;
        dn.y = (-_v1.y * 0.5 + 0.5) * h;
      } else {
        dn.x = -200;
      }
      if (dn.life <= 0) this.damageNumbers.splice(i, 1);
    }
  }

  private computeRelativeAngle(tx: number, tz: number): number {
    if (!this.player) return 0;
    const dx = tx - this.player.x;
    const dz = tz - this.player.z;
    const worldAng = Math.atan2(-dx, -dz);
    return worldAng - this.camYaw;
  }

  private computePan(tx: number, tz: number): number {
    return Math.sin(this.computeRelativeAngle(tx, tz));
  }

  private finishMatch(victory: boolean) {
    if (this.screen === 'gameover') return;
    this.screen = 'gameover';
    document.body.dataset.state = 'gameover';
    this.clearInputs();
    document.exitPointerLock?.();
    this.sound.playVictory(victory);

    const p = this.player!;
    const alive = this.actors.filter((a) => a.alive).length;
    const placement = victory ? 1 : Math.max(2, alive + 1);
    const rpDelta = computeRpDelta({
      mode: this.mode,
      placement,
      totalPlayers: this.lastTotalPlayers,
      kills: p.kills,
      victory,
    });
    const newRp = Math.max(0, this.profile.rp + rpDelta);
    const tier = getRankTier(newRp);

    this.callbacks.onMatchEnd({
      victory,
      mode: this.mode,
      placement,
      totalPlayers: this.lastTotalPlayers,
      kills: p.kills,
      headshots: p.headshots,
      damage: p.damageDealt,
      survivalSeconds: Math.round(this.survivalSeconds),
      rpDelta,
      newRp,
      tierName: tier.name,
      clashScore: `${this.clashAllyWins} - ${this.clashEnemyWins}`,
      antiCheatFlags: this.antiCheatFlags,
    });
    this.pushHud();
  }

  private pushHud() {
    const p = this.player;
    const charDef = CHARACTERS.find((c) => c.id === this.profile.characterId) ?? CHARACTERS[0];
    const blips: MinimapBlip[] = [];
    if (p && this.screen === 'playing') {
      for (const gf of this.recentGunfire) {
        blips.push({ x: gf.x, z: gf.z, kind: 'gunfire' });
      }
      for (const a of this.actors) {
        if (!a.alive || a.isPlayer) continue;
        if (a.team === 'ally') {
          blips.push({ x: a.x, z: a.z, kind: 'ally' });
        } else if (this.radarActiveTimer > 0 && Math.hypot(a.x - p.x, a.z - p.z) < 68) {
          blips.push({ x: a.x, z: a.z, kind: 'radar' });
        }
      }
    }

    const activeSlot = p?.weaponSlots[p.activeSlot];
    const reloadDef = activeSlot ? WEAPONS[activeSlot.id] : null;
    const reloadProg = p && p.reloading && reloadDef && reloadDef.reloadTime > 0 ? 1 - p.reloadTimer / reloadDef.reloadTime : 0;
    const emoteDef = this.emoteId ? EMOTES.find((e) => e.id === this.emoteId) : null;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      mode: this.mode,
      phase: this.phase,
      hp: Math.round(p?.hp ?? 200),
      maxHp: p?.maxHp ?? 200,
      hpGhost: Math.round(this.hpGhost),
      ep: Math.round(p?.ep ?? 0),
      maxEp: 100,
      armor: Math.round(p?.armor ?? 0),
      maxArmor: 100,
      helmet: Math.round(p?.helmet ?? 0),
      alive: this.actors.filter((a) => a.alive).length,
      totalPlayers: this.lastTotalPlayers,
      kills: p?.kills ?? 0,
      damage: p?.damageDealt ?? 0,
      stance: p?.stance ?? 'stand',
      ads: this.isAds(),
      sprinting: this.keys.has('ShiftLeft') && this.isPlayerMoving(),
      altitude: Math.max(0, Math.round((p?.y ?? 0) - groundHeightAt(p?.x ?? 0, p?.z ?? 0, this.mode))),
      aircraftProgress: this.aircraftProgress,
      canJump: this.phase === 'aircraft',
      zone: { ...this.zone },
      slots: p ? [...p.weaponSlots] : [null, null, null],
      activeSlot: p?.activeSlot ?? 0,
      reloading: p?.reloading ?? false,
      reloadProgress: reloadProg,
      glooCount: p?.glooCount ?? 0,
      maxGloo: MAX_GLOO_CAPACITY,
      glooCooldown: this.glooCooldown,
      glooMaxCooldown: GLOO_MAX_COOLDOWN,
      glooSmartBlock: this.glooSmartBlock,
      glooPreviewActive: this.glooPreviewActive,
      glooBlockedDamage: this.glooBlockedDamage,
      medkitCount: p?.medkitCount ?? 0,
      grenadeCount: p?.grenadeCount ?? 0,
      healing: p?.healing ?? false,
      healProgress: p && p.healing ? 1 - p.healTimer / 2.0 : 0,
      skillCooldown: p?.skillCooldown ?? 0,
      skillMaxCooldown: charDef.cooldown,
      skillActiveTimer: p?.skillActiveTimer ?? 0,
      characterId: this.profile.characterId,
      petId: this.profile.petId,
      hitMarker: this.hitMarker,
      radialOpen: this.radialOpen,
      killFeed: [...this.killFeed],
      cues: [...this.cues],
      playerX: p?.x ?? 0,
      playerZ: p?.z ?? 0,
      playerYaw: this.camYaw,
      minimapBlips: blips,
      clashRound: this.clashRound,
      clashAllyWins: this.clashAllyWins,
      clashEnemyWins: this.clashEnemyWins,
      clashCash: this.clashCash,
      buyTimer: Math.max(0, Math.ceil(this.buyTimer)),
      roundBanner: this.roundBanner,
      nearbyLootLabel: this.nearbyLootLabel,
      fps: Math.round(this.fpsSamples),
      pointerLocked: this.pointerLocked,
      damageNumbers: this.damageNumbers.map((d) => ({
        id: d.id, x: d.x, y: d.y, amount: d.amount, headshot: d.headshot, shield: d.shield, alpha: d.alpha,
      })),
      emoteLabel: this.emoteTimer > 0 && emoteDef ? emoteDef.label : '',
      worldSize: this.mode === 'clash' ? CLASH_HALF : WORLD_HALF,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObs.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
