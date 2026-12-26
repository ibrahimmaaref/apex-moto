import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MotoAudioEngine } from './audio';
import { getBikeById, getMapById } from './data';
import { GamepadManager } from './gamepad';
import {
  buildCockpit,
  buildFullBikeModel,
  buildLampPost,
  buildRoadsideLandmark,
  buildTrafficVehicle,
  CockpitRig,
  FullBikeRig,
  VehicleKind,
  VehicleMeta,
} from './models';
import {
  createBuildingFacadeTexture,
  createCockpitDashTexture,
  createContactShadowTexture,
  createGantrySignTexture,
  createGroundTexture,
  createHeadlightBeamTexture,
  createOceanTexture,
  createRoadTextures,
  createShowroomFloorTexture,
  createSkyTexture,
  drawCockpitDash,
} from './textures';
import {
  ActiveRunConfig,
  BikeSpec,
  CameraMode,
  GraphicsSettings,
  HudSnapshot,
  MapId,
  MapSpec,
  RunResult,
  TrafficDensity,
  TrafficDirection,
} from './types';

export interface ControlInput {
  left: boolean;
  right: boolean;
  accel: boolean;
  brake: boolean;
  wheelie: boolean;
  steerAnalog: number; // -1..1 for touch drag / tilt / gamepad stick
  throttleAnalog: number; // 0..1 for gamepad R2 / RT
  brakeAnalog: number; // 0..1 for gamepad L2 / LT
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (result: RunResult) => void;
  onGamepadChange?: (name: string | null) => void;
  onGamepadAction?: (action: 'pause' | 'camera' | 'confirm' | 'back') => void;
}

const LANE_CENTERS = [-5.1, -1.7, 1.7, 5.1];
const ROAD_HALF_BOUND = 6.35;
const SEG_LENGTH = 340;
const PROP_SPAN = 310;
const POST_STEP = 6.2;

export class MotoEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private highwayScene: THREE.Scene;
  private showroomScene: THREE.Scene;
  private envTexture: THREE.Texture;
  private audio = new MotoAudioEngine();
  private gamepad = new GamepadManager();
  private lastGamepadName: string | null = null;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  // Highway scene objects
  private hwSun!: THREE.DirectionalLight;
  private hwHemi!: THREE.HemisphereLight;
  private hwRim!: THREE.DirectionalLight;
  private roadMesh!: THREE.Mesh;
  private roadMat!: THREE.MeshStandardMaterial;
  private roadTexSet: { mapTex: THREE.CanvasTexture; roughTex: THREE.CanvasTexture } | null = null;
  private groundLeft!: THREE.Mesh;
  private groundRight!: THREE.Mesh;
  private groundTex: THREE.CanvasTexture | null = null;
  private oceanMesh!: THREE.Mesh;
  private oceanTex: THREE.CanvasTexture | null = null;
  private skyTex: THREE.CanvasTexture | null = null;
  private guardrailGroup = new THREE.Group();
  private guardrailPosts: THREE.InstancedMesh[] = [];
  private propGroup = new THREE.Group();
  private lampGroup = new THREE.Group();
  private gantryGroup = new THREE.Group();
  private gantryTex: THREE.CanvasTexture | null = null;
  private buildingTextures: THREE.CanvasTexture[] = [];
  private shadowTex: THREE.CanvasTexture;
  private headlightBeamTex: THREE.CanvasTexture;
  private headlightBeam!: THREE.Mesh;
  private sunDisk!: THREE.Mesh;

  // Speed streaks
  private speedLines!: THREE.Points;
  private speedLinePositions!: Float32Array;

  // Traffic pool
  private trafficGroup = new THREE.Group();
  private vehicles: VehicleMeta[] = [];

  // Player rigs
  private playerRoot = new THREE.Group();
  private cockpitRig: CockpitRig | null = null;
  private chaseBikeRig: FullBikeRig | null = null;
  private dashBundle: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture };
  private dashAccum = 0;

  // Showroom scene objects
  private showroomTurntable = new THREE.Group();
  private showroomBikeRig: FullBikeRig | null = null;
  private showroomDragActive = false;
  private showroomLastX = 0;
  private showroomAngle = 0.65;
  private showroomAutoSpin = true;

  // State
  private mode: 'preview' | 'playing' | 'paused' | 'result' | 'showroom' = 'preview';
  private settings: GraphicsSettings;
  private currentMap: MapSpec = getMapById('coastal');
  private currentBike: BikeSpec = getBikeById('r150');
  private trafficMode: TrafficDirection = 'one-way';
  private density: TrafficDensity = 'medium';
  private activeRun: ActiveRunConfig | null = null;

  // Simulation physics
  private playerX = 1.7;
  private playerVelX = 0;
  private speedMs = 24;
  private maxSpeedReachedKmh = 0;
  private rpmRatio = 0.28;
  private gear = 1;
  private leanAngle = 0;
  private pitchAngle = 0;
  private distanceM = 0;
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private overtakes = 0;
  private closeCalls = 0;
  private oncomingTimeSec = 0;
  private highSpeedSec = 0;
  private elapsedSec = 0;
  private crashed = false;
  private crashTimer = 0;
  private shakeAmp = 0;
  private lastCallout: HudSnapshot['lastCallout'] = null;
  private calloutId = 0;
  private calloutExpire = 0;
  private roadScroll = 0;
  private wheelieBlend = 0;
  private spawnCooldown = 0;

  // Inputs
  public input: ControlInput = {
    left: false,
    right: false,
    accel: false,
    brake: false,
    wheelie: false,
    steerAnalog: 0,
    throttleAnalog: 0,
    brakeAnalog: 0,
  };

  // Loop & FPS pacing
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = 0;
  private lastTickTime = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private measuredFps = 60;
  private hudAccum = 0;

  constructor(container: HTMLElement, initialSettings: GraphicsSettings, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    // Software WebGL detection per hardware capability
    this.isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      460
    );

    // Build shared scenes + studio environment map
    this.highwayScene = new THREE.Scene();
    this.showroomScene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.highwayScene.environment = this.envTexture;
    this.showroomScene.environment = this.envTexture;

    this.shadowTex = createContactShadowTexture();
    this.headlightBeamTex = createHeadlightBeamTexture();
    this.dashBundle = createCockpitDashTexture();

    this.setupHighwayScene();
    this.setupShowroomScene();
    this.applyGraphicsSettings(this.settings);
    this.loadEnvironment('coastal', 'one-way');
    this.setPlayerBike(this.currentBike.id);
    this.seedInitialTraffic();
    this.attachEvents();

    const now = performance.now();
    this.lastFrameTime = now;
    this.lastTickTime = now;
    this.tick();
  }

  private setupHighwayScene(): void {
    // 3-point outdoor lighting rig
    this.hwHemi = new THREE.HemisphereLight(0xa8d4ff, 0x4a5547, 1.0);
    this.highwayScene.add(this.hwHemi);

    this.hwSun = new THREE.DirectionalLight(0xfff5d6, 2.3);
    this.hwSun.position.set(55, 78, -60);
    this.hwSun.castShadow = !this.isSoftwareGl;
    this.hwSun.shadow.mapSize.set(1024, 1024);
    this.hwSun.shadow.camera.near = 10;
    this.hwSun.shadow.camera.far = 200;
    const d = 28;
    this.hwSun.shadow.camera.left = -d;
    this.hwSun.shadow.camera.right = d;
    this.hwSun.shadow.camera.top = d;
    this.hwSun.shadow.camera.bottom = -d;
    this.hwSun.shadow.bias = -0.0005;
    this.hwSun.shadow.normalBias = 0.03;
    this.highwayScene.add(this.hwSun);

    this.hwRim = new THREE.DirectionalLight(0xe2f1ff, 0.7);
    this.hwRim.position.set(-20, 14, 24);
    this.highwayScene.add(this.hwRim);

    // Distant horizon sun disk
    this.sunDisk = new THREE.Mesh(
      new THREE.CircleGeometry(14, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff5d6, fog: false })
    );
    this.sunDisk.position.set(55, 65, -240);
    this.highwayScene.add(this.sunDisk);

    // Road plane (17.5m wide including shoulders, 340m deep)
    const roadGeo = new THREE.PlaneGeometry(17.5, SEG_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    this.roadMesh.position.set(0, 0, -SEG_LENGTH * 0.5 + 32);
    this.roadMesh.receiveShadow = true;
    this.highwayScene.add(this.roadMesh);

    // Left & right natural terrain extending past horizon
    const gGeo = new THREE.PlaneGeometry(180, SEG_LENGTH);
    gGeo.rotateX(-Math.PI / 2);
    const gMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.02 });
    this.groundLeft = new THREE.Mesh(gGeo, gMat);
    this.groundLeft.position.set(-98.5, -0.08, -SEG_LENGTH * 0.5 + 32);
    this.groundLeft.receiveShadow = true;
    this.highwayScene.add(this.groundLeft);

    this.groundRight = new THREE.Mesh(gGeo, gMat);
    this.groundRight.position.set(98.5, -0.08, -SEG_LENGTH * 0.5 + 32);
    this.groundRight.receiveShadow = true;
    this.highwayScene.add(this.groundRight);

    // Coastal shimmering ocean on right side (shown only on coastal map)
    this.oceanTex = createOceanTexture(this.maxAnisotropy);
    const oceanGeo = new THREE.PlaneGeometry(150, SEG_LENGTH);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMesh = new THREE.Mesh(
      oceanGeo,
      new THREE.MeshPhysicalMaterial({
        map: this.oceanTex,
        roughness: 0.22,
        metalness: 0.15,
        clearcoat: 0.85,
      })
    );
    this.oceanMesh.position.set(94, -0.04, -SEG_LENGTH * 0.5 + 32);
    this.highwayScene.add(this.oceanMesh);

    // Guardrails along both sides
    this.buildGuardrails();
    this.highwayScene.add(this.guardrailGroup);
    this.highwayScene.add(this.lampGroup);
    this.highwayScene.add(this.propGroup);
    this.highwayScene.add(this.gantryGroup);
    this.highwayScene.add(this.trafficGroup);

    // Player group holds cockpit + chase bike + night headlight beam
    this.highwayScene.add(this.playerRoot);
    const beamGeo = new THREE.PlaneGeometry(7.2, 26).rotateX(-Math.PI / 2);
    this.headlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        map: this.headlightBeamTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.headlightBeam.position.set(0, 0.05, -13.5);
    this.headlightBeam.visible = false;
    this.playerRoot.add(this.headlightBeam);

    // Speed wind streaks particle system
    const count = 80;
    this.speedLinePositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.speedLinePositions[i * 3] = (Math.random() - 0.5) * 18;
      this.speedLinePositions[i * 3 + 1] = 0.6 + Math.random() * 6.5;
      this.speedLinePositions[i * 3 + 2] = -Math.random() * 60;
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.speedLinePositions, 3));
    const lineMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.12,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.speedLines = new THREE.Points(lineGeo, lineMat);
    this.highwayScene.add(this.speedLines);
  }

  private buildGuardrails(): void {
    const railMat = new THREE.MeshStandardMaterial({ color: 0xaab4c0, metalness: 0.72, roughness: 0.38 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.6, roughness: 0.5 });

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, SEG_LENGTH), railMat);
      rail.position.set(side * 7.85, 0.72, -SEG_LENGTH * 0.5 + 32);
      this.guardrailGroup.add(rail);

      const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, SEG_LENGTH), railMat);
      lowerRail.position.set(side * 7.85, 0.36, -SEG_LENGTH * 0.5 + 32);
      this.guardrailGroup.add(lowerRail);

      // Instanced vertical posts wrapped via single .position.z move (zero matrix uploads!)
      const postCount = 54;
      const postGeo = new THREE.BoxGeometry(0.14, 0.92, 0.14);
      const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < postCount; i++) {
        dummy.position.set(side * 7.98, 0.46, 26 - i * POST_STEP);
        dummy.updateMatrix();
        posts.setMatrixAt(i, dummy.matrix);
      }
      posts.frustumCulled = false;
      posts.computeBoundingSphere();
      this.guardrailPosts.push(posts);
      this.guardrailGroup.add(posts);
    }
  }

  private setupShowroomScene(): void {
    this.showroomScene.background = new THREE.Color(0x0b0f16);
    this.showroomScene.fog = new THREE.Fog(0x0b0f16, 8, 22);

    const floorTex = createShowroomFloorTexture(this.maxAnisotropy);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.32, metalness: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.showroomScene.add(floor);

    // Circular illuminated showroom turntable plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.32, 0.18, 48),
      new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.28, metalness: 0.58 })
    );
    plinth.position.y = 0.09;
    plinth.receiveShadow = true;
    this.showroomTurntable.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.16, 0.022, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.175;
    this.showroomTurntable.add(ring);

    this.showroomScene.add(this.showroomTurntable);

    // Studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
    this.showroomScene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff6e5, 2.6);
    key.position.set(4.5, 6.5, 5);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
    const d = 4.2;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    this.showroomScene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 1.5);
    rim.position.set(-4, 4, -5);
    this.showroomScene.add(rim);

    // Overhead studio light strip geometry
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (const zOff of [-2.4, 2.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.06, 0.24), stripMat);
      strip.position.set(0, 4.4, zOff);
      this.showroomScene.add(strip);
    }
  }

  public loadEnvironment(mapId: MapId, trafficMode: TrafficDirection): void {
    const map = getMapById(mapId);
    this.currentMap = map;
    this.trafficMode = trafficMode;

    // Sky & fog
    this.skyTex?.dispose();
    this.skyTex = createSkyTexture(map);
    this.highwayScene.background = this.skyTex;
    this.highwayScene.fog = new THREE.Fog(map.fogColor, map.fogNear, this.getEffectiveFogFar(map));

    // Lighting
    this.hwHemi.color.set(map.hemiSky);
    this.hwHemi.groundColor.set(map.hemiGround);
    this.hwHemi.intensity = map.hemiIntensity;
    this.hwSun.color.set(map.sunColor);
    this.hwSun.intensity = map.sunIntensity;
    this.hwSun.position.set(...map.sunPos);
    this.hwRim.color.set(map.rimColor);
    this.hwRim.intensity = map.rimIntensity;

    // Sun disk position
    (this.sunDisk.material as THREE.MeshBasicMaterial).color.set(map.isNight ? 0xc7dcff : map.sunColor);
    this.sunDisk.position.set(map.sunPos[0] * 1.4, Math.max(20, map.sunPos[1] * 0.9), -240);
    this.sunDisk.visible = map.id !== 'alpine';

    // Road textures (no expensive bumpMap — crisp albedo + roughness sheen!)
    if (this.roadTexSet) {
      this.roadTexSet.mapTex.dispose();
      this.roadTexSet.roughTex.dispose();
    }
    this.roadTexSet = createRoadTextures(map, trafficMode, this.maxAnisotropy);
    this.roadMat.map = this.roadTexSet.mapTex;
    this.roadMat.roughnessMap = this.roadTexSet.roughTex;
    this.roadMat.roughness = 1.0;
    this.roadMat.metalness = map.isNight ? 0.32 : 0.08;
    this.roadMat.needsUpdate = true;

    // Project bike headlight glow cone on Night map
    this.headlightBeam.visible = map.isNight;

    // Ground terrain
    this.groundTex?.dispose();
    this.groundTex = createGroundTexture(map, this.maxAnisotropy);
    const gMat = this.groundLeft.material as THREE.MeshStandardMaterial;
    gMat.map = this.groundTex;
    gMat.needsUpdate = true;
    this.oceanMesh.visible = map.id === 'coastal';

    // Rebuild building facade textures for metro
    this.buildingTextures.forEach((t) => t.dispose());
    this.buildingTextures = [];
    if (map.id === 'metro') {
      for (let i = 0; i < 4; i++) {
        this.buildingTextures.push(createBuildingFacadeTexture(i, map.isNight, this.maxAnisotropy));
      }
    }

    // Clear and rebuild roadside props, lamps, gantry
    this.clearGroup(this.propGroup);
    this.clearGroup(this.lampGroup);
    this.clearGroup(this.gantryGroup);

    const propCount = this.settings.preset === 'low' ? 12 : this.settings.preset === 'medium' ? 18 : this.settings.preset === 'high' ? 24 : 30;
    for (let i = 0; i < propCount; i++) {
      for (const side of [-1, 1] as (-1 | 1)[]) {
        // Keep coastal ocean side slightly sparser so ocean gleams cleanly
        if (map.id === 'coastal' && side === 1 && i % 2 === 0) continue;
        const prop = buildRoadsideLandmark(map.id, side, this.buildingTextures, map.isNight);
        const offset = map.id === 'metro' ? 17 + Math.random() * 14 : 11.5 + Math.random() * 18;
        prop.position.set(side * offset, 0, 20 - (i / propCount) * PROP_SPAN - Math.random() * 5);
        prop.rotation.y = Math.random() * Math.PI * 2;
        this.propGroup.add(prop);
      }
    }

    // Highway streetlamps
    const lampCount = map.isNight ? 12 : 8;
    for (let i = 0; i < lampCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lamp = buildLampPost(map.isNight);
      lamp.position.set(side * 8.4, 0, 22 - i * (PROP_SPAN / lampCount));
      lamp.rotation.y = side === -1 ? 0 : Math.PI;
      this.lampGroup.add(lamp);
    }

    // Overhead highway gantry sign
    this.gantryTex?.dispose();
    this.gantryTex = createGantrySignTexture(map.gantryLabel, trafficMode === 'two-way' ? 'TWO-WAY TRAFFIC' : 'ONE-WAY EXPRESS', this.maxAnisotropy);
    const gantry = this.buildGantry(this.gantryTex);
    gantry.position.set(0, 0, -110);
    this.gantryGroup.add(gantry);

    // Refresh traffic lighting intensity for night/day
    this.clearTraffic();
    this.seedInitialTraffic();
  }

  private buildGantry(signTex: THREE.CanvasTexture): THREE.Group {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.72, roughness: 0.36 });
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 7.6, 10), steel);
      col.position.set(side * 8.9, 3.8, 0);
      g.add(col);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.45, 0.45), steel);
    beam.position.set(0, 7.2, 0);
    g.add(beam);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 2.2),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(0, 7.15, 0.28);
    g.add(sign);
    return g;
  }

  private getEffectiveFogFar(map: MapSpec): number {
    if (this.settings.preset === 'low') return Math.min(map.fogFar, 165);
    if (this.settings.preset === 'medium') return Math.min(map.fogFar, 215);
    return map.fogFar;
  }

  public setPlayerBike(bikeId: string): void {
    const bike = getBikeById(bikeId);
    this.currentBike = bike;
    this.audio.setProfile(bike.engineProfile);

    // Rebuild cockpit rig (uses clearcoat only on High/Ultra for fast laptops & phones)
    if (this.cockpitRig) {
      this.playerRoot.remove(this.cockpitRig.root);
    }
    const useHighQual = this.settings.preset === 'high' || this.settings.preset === 'ultra';
    this.cockpitRig = buildCockpit(bike, this.dashBundle.texture, useHighQual);
    this.cockpitRig.root.scale.setScalar(0.84);
    this.playerRoot.add(this.cockpitRig.root);

    // Rebuild chase bike rig
    if (this.chaseBikeRig) {
      this.playerRoot.remove(this.chaseBikeRig.root);
    }
    this.chaseBikeRig = buildFullBikeModel(bike, this.shadowTex);
    this.chaseBikeRig.riderGroup.visible = true;
    this.chaseBikeRig.root.position.set(0, 0, 0.2);
    this.playerRoot.add(this.chaseBikeRig.root);

    // Rebuild showroom bike rig
    if (this.showroomBikeRig) {
      this.showroomTurntable.remove(this.showroomBikeRig.root);
    }
    this.showroomBikeRig = buildFullBikeModel(bike, this.shadowTex);
    this.showroomBikeRig.riderGroup.visible = false;
    this.showroomBikeRig.root.position.set(0, 0.18, 0);
    this.showroomTurntable.add(this.showroomBikeRig.root);

    this.updateCameraRigVisibility();
  }

  private updateCameraRigVisibility(): void {
    const camMode = this.settings.cameraMode;
    if (this.cockpitRig) {
      this.cockpitRig.root.visible = camMode === 'cockpit';
    }
    if (this.chaseBikeRig) {
      this.chaseBikeRig.root.visible = camMode === 'chase';
    }
  }

  public applyGraphicsSettings(next: GraphicsSettings): void {
    this.settings = { ...next };
    this.audio.setSettings(next.soundEnabled, next.soundVolume);

    // Pixel ratio scaling tuned so laptops & phones stay buttery smooth
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (next.resolutionScale > 0) {
      dpr = Math.max(0.5, Math.min(1.8, dpr * next.resolutionScale));
    } else {
      if (next.preset === 'low') dpr = 0.72;
      else if (next.preset === 'medium') dpr = Math.min(dpr, 0.95);
      else if (next.preset === 'high') dpr = Math.min(dpr, 1.25);
      else dpr = Math.min(dpr, 1.5);
    }
    if (this.isSoftwareGl) dpr = 1;
    this.renderer.setPixelRatio(dpr);

    // Dynamic shadows off on Low/Medium (contact shadows keep every vehicle grounded!)
    const allowShadows =
      !this.isSoftwareGl &&
      (next.preset === 'high' || next.preset === 'ultra') &&
      next.trafficShadows;
    this.renderer.shadowMap.enabled = allowShadows;
    this.hwSun.castShadow = allowShadows;
    const shadowRes = next.preset === 'ultra' ? 1024 : 512;
    if (this.hwSun.shadow.mapSize.width !== shadowRes) {
      this.hwSun.shadow.mapSize.set(shadowRes, shadowRes);
      this.hwSun.shadow.map?.dispose();
      this.hwSun.shadow.map = null;
    }

    // Fog distance
    if (this.highwayScene.fog instanceof THREE.Fog) {
      this.highwayScene.fog.far = this.getEffectiveFogFar(this.currentMap);
    }

    this.updateCameraRigVisibility();
  }

  public setCameraMode(mode: CameraMode): void {
    this.settings.cameraMode = mode;
    this.updateCameraRigVisibility();
  }

  public enterShowroom(bikeId: string): void {
    this.mode = 'showroom';
    this.setPlayerBike(bikeId);
    this.showroomAutoSpin = true;
    this.audio.update(false, 0, 0, 0);
  }

  public enterPreview(): void {
    this.mode = 'preview';
    this.activeRun = null;
    this.crashed = false;
    this.playerX = 1.7;
    this.speedMs = 28;
    this.audio.update(false, 0, 0, 0);
    this.updateCameraRigVisibility();
  }

  public startRun(config: ActiveRunConfig): void {
    this.audio.unlock();
    this.activeRun = config;
    this.density = config.density;
    this.loadEnvironment(config.mapId, config.trafficMode);
    this.setPlayerBike(config.bikeId);

    this.mode = 'playing';
    this.playerX = config.trafficMode === 'two-way' ? 1.7 : 1.7;
    this.playerVelX = 0;
    this.speedMs = 14; // Rolling highway launch (~50 km/h)
    this.maxSpeedReachedKmh = 50;
    this.rpmRatio = 0.35;
    this.gear = 1;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.distanceM = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.overtakes = 0;
    this.closeCalls = 0;
    this.oncomingTimeSec = 0;
    this.highSpeedSec = 0;
    this.elapsedSec = 0;
    this.crashed = false;
    this.crashTimer = 0;
    this.shakeAmp = 0;
    this.lastCallout = null;
    this.wheelieBlend = 0;
    this.spawnCooldown = 0.4;

    this.clearTraffic();
    this.seedInitialTraffic();
    this.emitHudSnapshot();
  }

  public pause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.audio.update(false, 0, 0, 0);
    }
  }

  public resume(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.lastTickTime = performance.now();
    }
  }

  public triggerHorn(): void {
    this.audio.unlock();
    this.audio.playHorn();
    // Nearby same-direction cars occasionally nudge away from horn!
    for (const v of this.vehicles) {
      if (v.direction === 1 && v.group.position.z < -8 && v.group.position.z > -46) {
        if (Math.abs(v.group.position.x - this.playerX) < 2.2) {
          this.tryTriggerLaneChange(v);
        }
      }
    }
  }

  public playUnlockSound(): void {
    this.audio.unlock();
    this.audio.playUnlock();
  }

  private clearTraffic(): void {
    for (const v of this.vehicles) {
      this.trafficGroup.remove(v.group);
      v.disposePerInstance();
    }
    this.vehicles = [];
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private seedInitialTraffic(): void {
    const targetCount = this.getDesiredTrafficCount();
    for (let i = 0; i < Math.min(8, targetCount); i++) {
      this.spawnVehicle(-42 - i * 28);
    }
  }

  private getDesiredTrafficCount(): number {
    const base = this.density === 'low' ? 6 : this.density === 'medium' ? 10 : 14;
    if (this.settings.preset === 'low') return Math.max(5, base - 3);
    if (this.settings.preset === 'medium') return Math.max(6, base - 1);
    return base;
  }

  private spawnVehicle(forcedZ?: number): void {
    // Pick lane carefully so we don't block all 4 lanes at the same Z band
    const z = forcedZ ?? -235 - Math.random() * 60;
    const lane = Math.floor(Math.random() * 4);
    const direction: 1 | -1 = this.trafficMode === 'two-way' && lane < 2 ? -1 : 1;

    // Prevent spawning inside another car
    for (const other of this.vehicles) {
      if (other.lane === lane && Math.abs(other.group.position.z - z) < 24) return;
    }

    // Ensure at least 1 open lane in this Z window
    const occupiedLanes = new Set<number>();
    for (const other of this.vehicles) {
      if (Math.abs(other.group.position.z - z) < 16) occupiedLanes.add(other.lane);
    }
    if (occupiedLanes.size >= 3) return;

    const r = Math.random();
    let kind: VehicleKind = 'sedan';
    if (r < 0.28) kind = 'sedan';
    else if (r < 0.48) kind = 'coupe';
    else if (r < 0.68) kind = 'suv';
    else if (r < 0.82) kind = 'van';
    else if (r < 0.93) kind = 'truck';
    else kind = 'bus';

    const meta = buildTrafficVehicle(
      kind,
      this.currentMap.isNight,
      this.shadowTex,
      !this.isSoftwareGl && this.settings.preset !== 'low' && this.settings.trafficShadows
    );

    const baseKmh =
      kind === 'bus' ? 66 + Math.random() * 14 :
      kind === 'truck' ? 68 + Math.random() * 16 :
      kind === 'van' ? 76 + Math.random() * 18 :
      kind === 'suv' ? 84 + Math.random() * 20 :
      kind === 'coupe' ? 96 + Math.random() * 24 :
      82 + Math.random() * 20;

    meta.lane = lane;
    meta.targetLane = lane;
    meta.direction = direction;
    meta.baseSpeedMs = baseKmh / 3.6;
    meta.speedMs = meta.baseSpeedMs;
    meta.group.position.set(LANE_CENTERS[lane], 0, z);
    if (direction === -1) {
      meta.group.rotation.y = Math.PI;
    }

    this.trafficGroup.add(meta.group);
    this.vehicles.push(meta);
  }

  private tryTriggerLaneChange(v: VehicleMeta): void {
    if (v.lane !== v.targetLane || v.blinking !== 0 || v.direction === -1) return;
    const minLane = this.trafficMode === 'two-way' ? 2 : 0;
    const maxLane = 3;
    const candidates: number[] = [];
    if (v.lane - 1 >= minLane) candidates.push(v.lane - 1);
    if (v.lane + 1 <= maxLane) candidates.push(v.lane + 1);
    if (candidates.length === 0) return;

    const target = candidates[Math.floor(Math.random() * candidates.length)];
    // Check space in target lane
    for (const o of this.vehicles) {
      if (o === v) continue;
      if ((o.lane === target || o.targetLane === target) && Math.abs(o.group.position.z - v.group.position.z) < 22) {
        return;
      }
    }

    v.targetLane = target;
    v.blinking = target > v.lane ? 1 : -1;
    v.blinkTimer = 0.85; // blink amber indicator before sliding over
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('webglcontextlost', this.handleContextLost, false);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'showroom') return;
    this.showroomDragActive = true;
    this.showroomAutoSpin = false;
    this.showroomLastX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.showroomDragActive || this.mode !== 'showroom') return;
    const dx = e.clientX - this.showroomLastX;
    this.showroomLastX = e.clientX;
    this.showroomAngle += dx * 0.011;
  };

  private handlePointerUp = (): void => {
    this.showroomDragActive = false;
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    // Target FPS cap enforcement on real GPUs
    if (!this.isSoftwareGl && this.settings.fpsCap > 0) {
      const minInterval = 1000 / this.settings.fpsCap;
      if (now - this.lastFrameTime < minInterval - 1.5) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;
    this.lastFrameTime = now;

    // Live FPS measurement
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.45) {
      this.measuredFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (this.mode === 'showroom') {
      const gp = this.gamepad.poll();
      if (gp.connected) {
        if (Math.abs(gp.steer) > 0.08) {
          this.showroomAutoSpin = false;
          this.showroomAngle += gp.steer * dt * 2.4;
        }
        if (gp.backPressed) this.callbacks.onGamepadAction?.('back');
        if (gp.confirmPressed) this.callbacks.onGamepadAction?.('confirm');
      }
      this.updateShowroom(dt);
      this.renderer.render(this.showroomScene, this.camera);
    } else {
      this.updateHighway(dt);
      this.renderer.render(this.highwayScene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateShowroom(dt: number): void {
    if (this.showroomAutoSpin) {
      this.showroomAngle += dt * 0.38;
    }
    this.showroomTurntable.rotation.y = this.showroomAngle;

    // Pull camera back on portrait phones so the full motorcycle fits nicely
    const portrait = this.camera.aspect < 0.85;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, portrait ? 46 : 38, 6, dt);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, portrait ? 1.82 : 1.65, portrait ? 7.4 : 5.8);
    this.camera.lookAt(0, 0.72, 0);
  }

  private updateHighway(dt: number): void {
    const bike = this.currentBike;
    const isPlaying = this.mode === 'playing';
    const isPreview = this.mode === 'preview';

    // Poll connected gamepad (PS4 DualShock 4, PS5, Xbox, Switch Pro, generic DirectInput)
    const gp = this.gamepad.poll();
    const gpName = gp.connected ? gp.name : null;
    if (gpName !== this.lastGamepadName) {
      this.lastGamepadName = gpName;
      this.callbacks.onGamepadChange?.(gpName);
    }
    if (gp.connected) {
      if (gp.pausePressed) this.callbacks.onGamepadAction?.('pause');
      if (gp.cameraPressed && this.mode === 'playing') this.callbacks.onGamepadAction?.('camera');
      if (gp.hornPressed && this.mode === 'playing') this.triggerHorn();
      if (gp.confirmPressed && this.mode !== 'playing') this.callbacks.onGamepadAction?.('confirm');
      if (gp.backPressed && this.mode !== 'playing') this.callbacks.onGamepadAction?.('back');
    }

    // Determine effective controls
    let steerInput = 0;
    let throttle = 0;
    let brakePowerInput = 0;
    let braking = false;
    let wantWheelie = false;

    if (isPreview) {
      // Smooth autopilot cruising down Coastal Highway on title screen
      throttle = 0.55;
      const targetX = Math.sin(performance.now() * 0.00035) * 1.6 + 1.7;
      steerInput = THREE.MathUtils.clamp((targetX - this.playerX) * 0.7, -0.5, 0.5);
    } else if (isPlaying && !this.crashed) {
      steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (Math.abs(this.input.steerAnalog) > 0.05) {
        steerInput = this.input.steerAnalog;
      }
      if (gp.connected && Math.abs(gp.steer) > 0.02) {
        steerInput = gp.steer;
      }
      throttle = Math.max(
        this.input.accel || this.settings.autoAccel ? 1 : 0,
        this.input.throttleAnalog,
        gp.connected ? gp.throttle : 0
      );
      brakePowerInput = Math.max(
        this.input.brake ? 1 : 0,
        this.input.brakeAnalog,
        gp.connected ? gp.brake : 0
      );
      braking = brakePowerInput > 0.08;
      wantWheelie = (this.input.wheelie || (gp.connected && gp.wheelie)) && throttle > 0.25 && !braking && this.speedMs > 18;
    }

    // Physics integration
    const topSpeedMs = bike.topSpeedKmh / 3.6;
    const accelMs2 = 4.2 + (bike.accelRate / 100) * 17.5;
    const brakeMs2 = 16 + (bike.brakePower / 100) * 24;

    if (this.mode !== 'paused') {
      if (this.crashed) {
        this.speedMs = Math.max(0, this.speedMs - 26 * dt);
        this.crashTimer -= dt;
        this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.8);
        if (this.crashTimer <= 0 && this.mode === 'playing') {
          this.finishRun(false, 'You crashed into highway traffic.');
          return;
        }
      } else {
        if (braking) {
          this.speedMs = Math.max(isPreview ? 22 : 10, this.speedMs - brakeMs2 * Math.max(0.25, brakePowerInput) * dt);
        } else if (throttle > 0) {
          // Realistic power curve tapering smoothly near bike's true top speed
          const ratio = Math.min(1, this.speedMs / topSpeedMs);
          const powerFactor = Math.max(0.14, 1 - Math.pow(ratio, 2.2));
          this.speedMs = Math.min(topSpeedMs, this.speedMs + accelMs2 * powerFactor * throttle * dt);
        } else {
          // Natural engine braking & aerodynamic drag
          const drag = 1.6 + (this.speedMs / topSpeedMs) * 5.2;
          this.speedMs = Math.max(isPreview ? 20 : 12, this.speedMs - drag * dt);
        }

        // Steering dynamics scaled by bike handling and user sensitivity
        const lateralSpeed = (4.2 + (bike.handling / 100) * 4.8) * this.settings.steeringSensitivity;
        const speedAgility = THREE.MathUtils.clamp(0.75 + (this.speedMs / 65) * 0.45, 0.75, 1.25);
        const targetVelX = steerInput * lateralSpeed * speedAgility;
        this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVelX, 12, dt);
        this.playerX += this.playerVelX * dt;

        // Clamp within highway guardrails with gentle scrape bounce
        if (this.playerX < -ROAD_HALF_BOUND) {
          this.playerX = -ROAD_HALF_BOUND;
          this.playerVelX = Math.max(0, this.playerVelX);
        } else if (this.playerX > ROAD_HALF_BOUND) {
          this.playerX = ROAD_HALF_BOUND;
          this.playerVelX = Math.min(0, this.playerVelX);
        }

        // Lean & pitch kinematics
        const targetLean = -this.playerVelX * 0.052;
        this.leanAngle = THREE.MathUtils.damp(this.leanAngle, targetLean, 9.5, dt);

        this.wheelieBlend = THREE.MathUtils.damp(this.wheelieBlend, wantWheelie ? 1 : 0, 5.5, dt);
        const targetPitch = braking ? -0.055 : throttle > 0 ? 0.025 + this.wheelieBlend * 0.17 : 0;
        this.pitchAngle = THREE.MathUtils.damp(this.pitchAngle, targetPitch, 7.5, dt);
      }

      const speedKmh = this.speedMs * 3.6;
      if (isPlaying && speedKmh > this.maxSpeedReachedKmh) {
        this.maxSpeedReachedKmh = speedKmh;
      }

      // Automatic gearbox calculation with crisp RPM drop on shifts
      const prevGear = this.gear;
      const spdNorm = Math.min(1, speedKmh / Math.max(1, bike.topSpeedKmh));
      const newGear = Math.max(1, Math.min(bike.gears, Math.floor(spdNorm * bike.gears * 0.999) + 1));
      if (newGear > prevGear && isPlaying && !this.crashed) {
        this.audio.playShiftPop();
        this.gamepad.rumble(0.14, 0.06, 55);
      }
      this.gear = newGear;
      const gearMin = ((this.gear - 1) / bike.gears) * bike.topSpeedKmh;
      const gearMax = (this.gear / bike.gears) * bike.topSpeedKmh;
      const targetRpm = 0.28 + ((speedKmh - gearMin) / Math.max(1, gearMax - gearMin)) * 0.72;
      this.rpmRatio = THREE.MathUtils.damp(this.rpmRatio, Math.min(1, Math.max(0.2, targetRpm)), 11, dt);

      // Update world scrolling (positive offset.y moves texture from horizon -Z toward camera +Z)
      const dz = this.speedMs * dt;
      this.roadScroll += dz;
      if (this.roadTexSet) {
        const uvOffset = (this.roadScroll / SEG_LENGTH) * 18;
        this.roadTexSet.mapTex.offset.y = uvOffset;
        this.roadTexSet.roughTex.offset.y = uvOffset;
      }
      if (this.groundTex) {
        this.groundTex.offset.y = (this.roadScroll / SEG_LENGTH) * 22;
      }
      if (this.oceanTex && this.oceanMesh.visible) {
        this.oceanTex.offset.y = (this.roadScroll / SEG_LENGTH) * 18;
      }

      // Wrap guardrail post instanced meshes seamlessly via .position.z (zero CPU matrix loop!)
      const postMod = this.roadScroll % POST_STEP;
      for (const mesh of this.guardrailPosts) {
        mesh.position.z = postMod;
      }

      // Scroll roadside props, lamps, gantries
      const wrapGroup = (g: THREE.Group, span: number, recycleTo: number) => {
        for (const child of g.children) {
          child.position.z += dz;
          if (child.position.z > 32) {
            child.position.z -= span;
            if (recycleTo !== 0) child.position.z = recycleTo - Math.random() * 12;
          }
        }
      };
      wrapGroup(this.propGroup, PROP_SPAN, 0);
      wrapGroup(this.lampGroup, PROP_SPAN, 0);
      wrapGroup(this.gantryGroup, 360, -240);

      // Scroll wind streaks
      const lineMat = this.speedLines.material as THREE.PointsMaterial;
      const fxOpacity = this.settings.speedEffects && speedKmh > 140 ? Math.min(0.65, (speedKmh - 140) / 210) : 0;
      lineMat.opacity = fxOpacity;
      if (fxOpacity > 0.01) {
        const pos = this.speedLinePositions;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i + 2] += dz * 1.45;
          if (pos[i + 2] > 6) {
            pos[i] = this.playerX + (Math.random() - 0.5) * 16;
            pos[i + 1] = 0.5 + Math.random() * 5.8;
            pos[i + 2] = -40 - Math.random() * 35;
          }
        }
        (this.speedLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Update traffic vehicles & collisions
      this.updateTraffic(dt, dz, speedKmh, isPlaying);

      // Score, mission timers, and audio
      if (isPlaying && !this.crashed) {
        this.distanceM += dz;
        this.elapsedSec += dt;

        // Distance + high speed scoring
        if (speedKmh >= 100) {
          this.score += (speedKmh - 85) * 0.42 * this.combo * dt;
          this.highSpeedSec += dt;
        } else {
          this.score += speedKmh * 0.08 * dt;
        }

        // Oncoming lane bonus tracking
        if (this.trafficMode === 'two-way' && this.playerX < 0 && speedKmh >= 100) {
          this.oncomingTimeSec += dt;
          this.score += 120 * dt * this.combo;
        }

        // Combo decay
        if (this.comboTimer > 0) {
          this.comboTimer = Math.max(0, this.comboTimer - dt * 0.28);
          if (this.comboTimer === 0) this.combo = 1;
        }

        // Mission win/loss check
        if (this.activeRun?.mode === 'mission' && this.activeRun.mission) {
          const m = this.activeRun.mission;
          if (this.getMissionProgress(m) >= 1) {
            this.finishRun(true, 'Mission objective completed.');
            return;
          }
          if (this.elapsedSec >= m.timeLimitSec) {
            this.finishRun(false, 'Time expired before reaching the target.');
            return;
          }
        }
      }

      // Update engine audio
      this.audio.update(isPlaying, this.rpmRatio, speedKmh, throttle);
    }

    // Update player 3D rig transform (bike sits cleanly low in frame so road dominates!)
    this.playerRoot.position.set(this.playerX, 0, 0);
    if (this.cockpitRig) {
      this.cockpitRig.root.position.set(0, 1.03 + this.wheelieBlend * 0.1, -0.02);
      this.cockpitRig.root.rotation.z = this.leanAngle;
      this.cockpitRig.root.rotation.x = this.pitchAngle;
      this.cockpitRig.barGroup.rotation.y = -this.playerVelX * 0.016;
      this.cockpitRig.brakeLever.rotation.y = 0.32 + (braking ? 0.16 : 0);
    }
    if (this.chaseBikeRig) {
      this.chaseBikeRig.root.rotation.z = this.leanAngle * 1.1;
      this.chaseBikeRig.root.rotation.x = this.pitchAngle * 1.2;
      const wheelSpin = this.speedMs * dt * 2.8;
      this.chaseBikeRig.frontWheel.rotation.x -= wheelSpin;
      this.chaseBikeRig.rearWheel.rotation.x -= wheelSpin;
      this.chaseBikeRig.brakeLightMat.emissiveIntensity = braking ? 3.2 : 1.0;
    }

    // Update camera pose & speed-responsive FOV (auto-widen on narrow portrait phones!)
    const speedKmh = this.speedMs * 3.6;
    const isPortrait = this.camera.aspect < 0.85;
    const baseFov =
      this.settings.cameraMode === 'chase'
        ? isPortrait ? 68 : 60
        : isPortrait ? 78 : 68;
    const fovBoost = this.settings.speedEffects ? Math.min(16, (speedKmh / 380) * 16) : 0;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, baseFov + fovBoost, 6, dt);
    this.camera.updateProjectionMatrix();

    const shakeX = (Math.random() - 0.5) * this.shakeAmp;
    const shakeY = (Math.random() - 0.5) * this.shakeAmp;
    const vib = isPlaying && speedKmh > 150 ? ((speedKmh - 150) / 260) * 0.006 : 0;

    if (this.settings.cameraMode === 'cockpit') {
      // Positioned cleanly above & behind the compact cockpit so the road ahead is wide open!
      this.camera.position.set(
        this.playerX + shakeX + (Math.random() - 0.5) * vib,
        1.32 + this.wheelieBlend * 0.13 + shakeY + (Math.random() - 0.5) * vib,
        0.26
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.pitchAngle * 0.55 - 0.065, 0, this.leanAngle * 0.48);
    } else if (this.settings.cameraMode === 'nose') {
      this.camera.position.set(this.playerX + shakeX, 1.08 + shakeY, -0.55);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(-0.045 + this.pitchAngle * 0.35, 0, this.leanAngle * 0.55);
    } else {
      // Third-person chase cam pulled back cleanly so bike has room to breathe
      this.camera.position.set(
        this.playerX * 0.9 + shakeX,
        isPortrait ? 2.85 + shakeY : 2.55 + shakeY,
        isPortrait ? 6.5 : 5.5
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(-0.18, 0, this.leanAngle * 0.16);
    }

    // Refresh live canvas dashboard texture at ~12 Hz (huge win on low-end GPUs!)
    this.dashAccum += dt;
    if (this.dashAccum >= 0.083 && this.settings.cameraMode === 'cockpit') {
      this.dashAccum = 0;
      drawCockpitDash(
        this.dashBundle.ctx,
        speedKmh,
        this.rpmRatio,
        this.gear,
        this.distanceM / 1000,
        bike.paintHex,
        this.currentMap.isNight,
        braking,
        steerInput
      );
      this.dashBundle.texture.needsUpdate = true;
    }

    // Emit React HUD snapshot at ~20 Hz (keeps React fast!)
    this.hudAccum += dt;
    if (isPlaying && this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private updateTraffic(dt: number, playerDz: number, playerSpeedKmh: number, isPlaying: boolean): void {
    // Spawn cadence
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0 && this.vehicles.length < this.getDesiredTrafficCount()) {
      this.spawnVehicle();
      this.spawnCooldown = this.density === 'high' ? 0.35 : this.density === 'medium' ? 0.58 : 0.95;
    }

    const blinkPulse = Math.floor(performance.now() / 220) % 2 === 0;

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      // Prevent same-lane pileups with car ahead
      let targetSpeed = v.baseSpeedMs;
      let brakingAhead = false;
      for (const other of this.vehicles) {
        if (other === v || other.lane !== v.lane || other.direction !== v.direction) continue;
        const aheadDist = v.direction === 1
          ? v.group.position.z - other.group.position.z
          : other.group.position.z - v.group.position.z;
        const minGap = (v.length + other.length) * 0.5 + 8.5;
        if (aheadDist > 0 && aheadDist < minGap) {
          targetSpeed = Math.min(targetSpeed, other.speedMs * 0.94);
          brakingAhead = true;
        }
      }
      v.speedMs = THREE.MathUtils.damp(v.speedMs, targetSpeed, 4, dt);

      // Move vehicle relative to scrolling player road
      const relativeZ = v.direction === 1 ? playerDz - v.speedMs * dt : playerDz + v.speedMs * dt;
      v.group.position.z += relativeZ;

      // Occasional intelligent lane change for dynamic highway feel
      if (v.direction === 1 && v.blinking === 0 && v.group.position.z < -45 && v.group.position.z > -165 && Math.random() < dt * 0.08) {
        this.tryTriggerLaneChange(v);
      }

      // Handle turn-signal blink & smooth lane slide
      if (v.blinking !== 0) {
        v.leftBlinkerMat.emissiveIntensity = v.blinking === -1 && blinkPulse ? 3.2 : 0;
        v.rightBlinkerMat.emissiveIntensity = v.blinking === 1 && blinkPulse ? 3.2 : 0;

        if (v.blinkTimer > 0) {
          v.blinkTimer -= dt;
        } else {
          const targetX = LANE_CENTERS[v.targetLane];
          v.group.position.x = THREE.MathUtils.damp(v.group.position.x, targetX, 3.8, dt);
          if (Math.abs(v.group.position.x - targetX) < 0.08) {
            v.group.position.x = targetX;
            v.lane = v.targetLane;
            v.blinking = 0;
            v.leftBlinkerMat.emissiveIntensity = 0;
            v.rightBlinkerMat.emissiveIntensity = 0;
          }
        }
      }

      // Brake light flare when slowing behind another vehicle
      v.brakeMat.emissiveIntensity = brakingAhead ? 3.0 : this.currentMap.isNight ? 2.2 : 0.75;

      // Spin wheels around their true world X axle (since wheel cylinder geo is pre-rotated Z=90°)
      const spin = v.speedMs * dt * 2.2;
      for (const w of v.wheels) {
        w.rotation.x -= spin;
      }

      // Collision & Near-Miss detection
      if (isPlaying && !this.crashed) {
        const dx = Math.abs(v.group.position.x - this.playerX);
        const dz = Math.abs(v.group.position.z);
        const halfW = v.width * 0.5 + 0.34;
        const halfL = v.length * 0.5 + 0.75;

        if (dx < halfW && dz < halfL) {
          this.handleCrash();
          return;
        }

        // Overtake & Close-call reward when passing behind player
        if (!v.passedByPlayer && v.group.position.z > halfL * 0.6) {
          v.passedByPlayer = true;
          const minMissionSpd = this.activeRun?.mission?.minSpeedKmh ?? 85;
          if (playerSpeedKmh >= minMissionSpd) {
            this.overtakes++;
          }
          if (!v.closeCallAwarded && dx < halfW + 1.15 && playerSpeedKmh >= 100) {
            v.closeCallAwarded = true;
            this.closeCalls++;
            this.combo = Math.min(5, this.combo + 1);
            this.comboTimer = 1.0;
            const isOncoming = v.direction === -1;
            const pts = Math.round((isOncoming ? 420 : 240) * this.combo);
            this.score += pts;
            this.audio.playNearMiss(isOncoming ? 1.3 : 1.0);
            this.gamepad.rumble(isOncoming ? 0.55 : 0.38, isOncoming ? 0.25 : 0.12, 120);
            this.lastCallout = {
              id: ++this.calloutId,
              label: isOncoming ? 'Oncoming Pass' : 'Close Call',
              points: pts,
              tone: isOncoming ? 'cyan' : 'amber',
            };
            this.calloutExpire = performance.now() + 1300;
          }
        }
      }

      // Despawn behind camera & free per-instance light materials
      if (v.group.position.z > 28) {
        this.trafficGroup.remove(v.group);
        v.disposePerInstance();
        this.vehicles.splice(i, 1);
      }
    }
  }

  private handleCrash(): void {
    this.crashed = true;
    this.crashTimer = 1.25;
    this.shakeAmp = 0.28;
    this.audio.playCrash();
    this.gamepad.rumble(0.95, 1.0, 420);
    this.lastCallout = {
      id: ++this.calloutId,
      label: 'Impact',
      points: 0,
      tone: 'red',
    };
    this.calloutExpire = performance.now() + 1400;
    this.emitHudSnapshot();
  }

  private getMissionProgress(m: NonNullable<ActiveRunConfig['mission']>): number {
    switch (m.objectiveType) {
      case 'distance_time':
        return Math.min(1, (this.distanceM / 1000) / m.targetValue);
      case 'overtakes_time':
        return Math.min(1, this.overtakes / m.targetValue);
      case 'score_time':
        return Math.min(1, this.score / m.targetValue);
      case 'speed_sustain':
        return Math.min(1, this.highSpeedSec / m.targetValue);
    }
  }

  private getMissionObjectiveText(m?: NonNullable<ActiveRunConfig['mission']>): string {
    if (!m) return 'Free Road · Endless';
    switch (m.objectiveType) {
      case 'distance_time':
        return `${(this.distanceM / 1000).toFixed(2)} / ${m.targetValue.toFixed(1)} km`;
      case 'overtakes_time':
        return `${this.overtakes} / ${m.targetValue} passes (${m.minSpeedKmh ?? 85}+ km/h)`;
      case 'score_time':
        return `${Math.round(this.score).toLocaleString()} / ${m.targetValue.toLocaleString()} pts`;
      case 'speed_sustain':
        return `${this.highSpeedSec.toFixed(1)} / ${m.targetValue} s (${m.minSpeedKmh}+ km/h)`;
    }
  }

  private emitHudSnapshot(): void {
    const m = this.activeRun?.mission;
    const callout = this.lastCallout && performance.now() < this.calloutExpire ? this.lastCallout : null;
    this.callbacks.onHudUpdate({
      speedKmh: Math.round(this.speedMs * 3.6),
      topSpeedKmh: this.currentBike.topSpeedKmh,
      rpmRatio: this.rpmRatio,
      gear: this.gear,
      distanceKm: this.distanceM / 1000,
      score: Math.round(this.score),
      combo: this.combo,
      comboTimer: this.comboTimer,
      overtakes: this.overtakes,
      closeCalls: this.closeCalls,
      oncomingTimeSec: this.oncomingTimeSec,
      highSpeedSec: this.highSpeedSec,
      timeRemainingSec: m ? Math.max(0, m.timeLimitSec - this.elapsedSec) : 0,
      elapsedSec: this.elapsedSec,
      progressRatio: m ? this.getMissionProgress(m) : 0,
      objectiveText: this.getMissionObjectiveText(m),
      fps: this.measuredFps,
      lastCallout: callout,
      cameraMode: this.settings.cameraMode,
      isWheelie: this.wheelieBlend > 0.25,
      isBraking: this.input.brake,
      isCrash: this.crashed,
    });
  }

  private finishRun(victory: boolean, reason: string): void {
    this.mode = 'result';
    this.audio.update(false, 0, 0, 0);
    if (victory) this.audio.playSuccess();

    const m = this.activeRun?.mission;
    const distKm = this.distanceM / 1000;
    const baseCash = victory && m ? m.rewardCash : Math.round(distKm * 220 + this.closeCalls * 75 + this.score * 0.04);
    const unlockedBike = victory && m?.unlockBikeId ? getBikeById(m.unlockBikeId) : undefined;

    this.callbacks.onRunComplete({
      mode: this.activeRun?.mode ?? 'freeroad',
      victory,
      reason,
      mapName: this.currentMap.name,
      bikeName: this.currentBike.name,
      score: Math.round(this.score),
      distanceKm: distKm,
      timeSec: this.elapsedSec,
      maxSpeedKmh: Math.round(this.maxSpeedReachedKmh),
      closeCalls: this.closeCalls,
      overtakes: this.overtakes,
      cashEarned: Math.max(100, baseCash),
      unlockedBike,
      mission: m,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.audio.dispose();
    this.skyTex?.dispose();
    this.groundTex?.dispose();
    this.oceanTex?.dispose();
    this.gantryTex?.dispose();
    this.shadowTex.dispose();
    this.headlightBeamTex.dispose();
    this.dashBundle.texture.dispose();
    this.envTexture.dispose();
    this.buildingTextures.forEach((t) => t.dispose());
    this.roadTexSet?.mapTex.dispose();
    this.roadTexSet?.roughTex.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
