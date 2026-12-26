import * as THREE from 'three';
import { BikeSpec, MapId } from './types';

export type VehicleKind = 'sedan' | 'coupe' | 'suv' | 'van' | 'truck' | 'bus';

export interface VehicleMeta {
  group: THREE.Group;
  kind: VehicleKind;
  width: number;
  length: number;
  height: number;
  wheels: THREE.Object3D[];
  brakeMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshStandardMaterial;
  rightBlinkerMat: THREE.MeshStandardMaterial;
  lane: number;
  targetLane: number;
  speedMs: number;
  baseSpeedMs: number;
  direction: 1 | -1;
  blinking: -1 | 0 | 1;
  blinkTimer: number;
  passedByPlayer: boolean;
  closeCallAwarded: boolean;
  disposePerInstance: () => void;
}

export interface CockpitRig {
  root: THREE.Group;
  barGroup: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  brakeLever: THREE.Mesh;
  screenMat: THREE.MeshBasicMaterial;
}

export interface FullBikeRig {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  riderGroup: THREE.Group;
  brakeLightMat: THREE.MeshStandardMaterial;
}

// ---------- SHARED PERFORMANCE CACHE (prevents shader stalls & GC spikes!) ----------
const SHARED_COLORS = [
  0xd8e0e8, // Silver
  0x26303d, // Dark Graphite
  0x9b1c26, // Racing Crimson
  0x1d4070, // Deep Metallic Blue
  0xf1f5f9, // Pearl White
  0x46584c, // Sage Grey
  0xb45309, // Burnt Amber
  0x141820, // Obsidian
  0x3b4d63, // Steel Blue
];

interface SharedAssets {
  carBodyMats: THREE.MeshStandardMaterial[];
  vanBodyMats: THREE.MeshStandardMaterial[];
  busBodyMats: THREE.MeshStandardMaterial[];
  glassMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  headlightDay: THREE.MeshBasicMaterial;
  headlightNight: THREE.MeshBasicMaterial;
  shadowPlaneGeo: THREE.PlaneGeometry;
  wheelGeoSmall: THREE.CylinderGeometry;
  wheelGeoMed: THREE.CylinderGeometry;
  wheelGeoLarge: THREE.CylinderGeometry;
  rimGeoSmall: THREE.CylinderGeometry;
  rimGeoMed: THREE.CylinderGeometry;
  rimGeoLarge: THREE.CylinderGeometry;
  // Sculpted extruded vehicle body geometries
  sedanBodyGeo: THREE.ExtrudeGeometry;
  coupeBodyGeo: THREE.ExtrudeGeometry;
  suvBodyGeo: THREE.ExtrudeGeometry;
  vanBodyGeo: THREE.ExtrudeGeometry;
  // Prop materials
  palmTrunkMat: THREE.MeshStandardMaterial;
  palmFrondMat: THREE.MeshStandardMaterial;
  mesaMatA: THREE.MeshStandardMaterial;
  mesaMatB: THREE.MeshStandardMaterial;
  mesaCapMat: THREE.MeshStandardMaterial;
  cactusMat: THREE.MeshStandardMaterial;
  pineTrunkMat: THREE.MeshStandardMaterial;
  pineMatA: THREE.MeshStandardMaterial;
  pineMatB: THREE.MeshStandardMaterial;
  snowMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  poleMat: THREE.MeshStandardMaterial;
  lampDayMat: THREE.MeshBasicMaterial;
  lampNightMat: THREE.MeshBasicMaterial;
}

let shared: SharedAssets | null = null;

function createSideExtrude(points: [number, number][], width: number, bevel = 0.08): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 1,
  });
  // Center along Z then rotate so profile length runs along Z (front = -Z, rear = +Z)
  geo.translate(0, 0, -(width - bevel * 2) * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function getShared(): SharedAssets {
  if (shared) return shared;

  const carBodyMats = SHARED_COLORS.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.62, roughness: 0.24 })
  );
  const vanBodyMats = [
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.18, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.3, roughness: 0.42 }),
  ];
  const busBodyMats = [
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.35, roughness: 0.36 }),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.35, roughness: 0.36 }),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.35, roughness: 0.36 }),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.25, roughness: 0.38 }),
  ];

  // Aerodynamic side profiles (x = -front..+rear, y = height above axle base)
  const sedanBodyGeo = createSideExtrude(
    [
      [-2.12, 0.08],
      [-2.1, 0.52],
      [-1.18, 0.7],
      [-0.55, 1.24],
      [0.72, 1.24],
      [1.36, 0.74],
      [2.1, 0.64],
      [2.14, 0.08],
    ],
    1.86,
    0.09
  );

  const coupeBodyGeo = createSideExtrude(
    [
      [-2.08, 0.08],
      [-2.02, 0.46],
      [-1.08, 0.66],
      [-0.45, 1.1],
      [0.65, 1.08],
      [1.48, 0.66],
      [2.08, 0.58],
      [2.1, 0.08],
    ],
    1.94,
    0.09
  );

  const suvBodyGeo = createSideExtrude(
    [
      [-2.24, 0.1],
      [-2.22, 0.68],
      [-1.25, 0.86],
      [-0.68, 1.54],
      [1.82, 1.52],
      [2.18, 0.88],
      [2.22, 0.1],
    ],
    2.02,
    0.09
  );

  const vanBodyGeo = createSideExtrude(
    [
      [-2.42, 0.1],
      [-2.4, 0.78],
      [-1.78, 1.05],
      [-1.12, 1.88],
      [2.32, 1.88],
      [2.42, 0.95],
      [2.42, 0.1],
    ],
    2.06,
    0.08
  );

  const makeWheelGeo = (r: number, w: number) => {
    const g = new THREE.CylinderGeometry(r, r, w, 12);
    g.rotateZ(Math.PI / 2);
    return g;
  };

  shared = {
    carBodyMats,
    vanBodyMats,
    busBodyMats,
    glassMat: new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: 0.78, roughness: 0.1 }),
    trimMat: new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.78, metalness: 0.18 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.18, metalness: 0.92 }),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.92, metalness: 0.04 }),
    rimMat: new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.24, metalness: 0.88 }),
    headlightDay: new THREE.MeshBasicMaterial({ color: 0xfefce8 }),
    headlightNight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    shadowPlaneGeo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    wheelGeoSmall: makeWheelGeo(0.34, 0.26),
    wheelGeoMed: makeWheelGeo(0.4, 0.28),
    wheelGeoLarge: makeWheelGeo(0.48, 0.32),
    rimGeoSmall: makeWheelGeo(0.21, 0.28),
    rimGeoMed: makeWheelGeo(0.25, 0.3),
    rimGeoLarge: makeWheelGeo(0.28, 0.34),
    sedanBodyGeo,
    coupeBodyGeo,
    suvBodyGeo,
    vanBodyGeo,
    palmTrunkMat: new THREE.MeshStandardMaterial({ color: 0x6e4f38, roughness: 0.92 }),
    palmFrondMat: new THREE.MeshStandardMaterial({ color: 0x2a6e3f, roughness: 0.74 }),
    mesaMatA: new THREE.MeshStandardMaterial({ color: 0xa24a2e, roughness: 0.95 }),
    mesaMatB: new THREE.MeshStandardMaterial({ color: 0xbc613d, roughness: 0.95 }),
    mesaCapMat: new THREE.MeshStandardMaterial({ color: 0x77321d, roughness: 0.96 }),
    cactusMat: new THREE.MeshStandardMaterial({ color: 0x3b6e3f, roughness: 0.86 }),
    pineTrunkMat: new THREE.MeshStandardMaterial({ color: 0x4b3525, roughness: 0.95 }),
    pineMatA: new THREE.MeshStandardMaterial({ color: 0x1b3f2b, roughness: 0.88 }),
    pineMatB: new THREE.MeshStandardMaterial({ color: 0x254f36, roughness: 0.88 }),
    snowMat: new THREE.MeshStandardMaterial({ color: 0xeef5fa, roughness: 0.8 }),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x5c6873, roughness: 0.94 }),
    poleMat: new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.68, roughness: 0.4 }),
    lampDayMat: new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
    lampNightMat: new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  };

  return shared;
}

function randPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function buildCockpit(
  bike: BikeSpec,
  dashTexture: THREE.CanvasTexture,
  highQuality: boolean
): CockpitRig {
  const root = new THREE.Group();

  const paintMat = highQuality
    ? new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(bike.paintHex),
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    : new THREE.MeshStandardMaterial({
        color: new THREE.Color(bike.paintHex),
        metalness: 0.68,
        roughness: 0.22,
      });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.accentHex),
    metalness: 0.35,
    roughness: 0.45,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    metalness: 0.45,
    roughness: 0.38,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.frameHex),
    metalness: 0.78,
    roughness: 0.3,
  });

  const forkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.forkHex),
    metalness: 0.92,
    roughness: 0.18,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    metalness: 0.05,
    roughness: 0.88,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1c212a,
    metalness: 0.08,
    roughness: 0.7,
  });

  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.95,
    roughness: 0.08,
  });

  const screenMat = new THREE.MeshBasicMaterial({ map: dashTexture });

  // Sleek compact sculpted fuel tank crown (low profile so highway dominates the view!)
  const tankGeo = new THREE.SphereGeometry(0.24, 16, 12);
  tankGeo.scale(0.95, 0.5, 1.45);
  const tank = new THREE.Mesh(tankGeo, paintMat);
  tank.position.set(0, -0.25, -0.18);
  root.add(tank);

  // Subtle racing tank stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.45), accentMat);
  stripe.position.set(0, -0.135, -0.2);
  stripe.rotation.x = 0.08;
  root.add(stripe);

  // Flush fuel filler cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.012, 14), forkMat);
  cap.position.set(0, -0.125, -0.25);
  root.add(cap);

  // Aerodynamic nose fairing & double-bubble windscreen
  if (bike.dashStyle !== 'naked') {
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.34, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), paintMat);
    nose.rotation.x = Math.PI * 0.44;
    nose.position.set(0, -0.13, -0.58);
    root.add(nose);

    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.34), paintMat);
      cheek.position.set(side * 0.25, -0.14, -0.54);
      cheek.rotation.y = side * -0.22;
      cheek.rotation.z = side * -0.2;
      root.add(cheek);

      if (bike.hasWinglets) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.08), carbonMat);
        wing.position.set(side * 0.34, -0.12, -0.68);
        wing.rotation.z = side * -0.16;
        wing.rotation.y = side * 0.18;
        root.add(wing);
      }
    }

    // Subtle low-profile tinted windscreen with glossy sky sheen
    const screenGeo = new THREE.CylinderGeometry(0.23, 0.25, 0.28, 16, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
    screenGeo.rotateX(Math.PI * 0.28);
    const windscreenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bike.windscreenTint),
      metalness: 0.4,
      roughness: 0.08,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const windscreen = new THREE.Mesh(screenGeo, windscreenMat);
    windscreen.position.set(0, 0.025, -0.62);
    windscreen.renderOrder = 2;
    root.add(windscreen);
  }

  // Handlebar & triple clamp group (sleek proportions)
  const barGroup = new THREE.Group();
  barGroup.position.set(0, -0.09, -0.46);
  root.add(barGroup);

  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.068), frameMat);
  barGroup.add(clamp);

  const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.018, 6), forkMat);
  stemNut.position.set(0, 0.015, 0);
  barGroup.add(stemNut);

  for (const side of [-1, 1]) {
    const forkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 12), forkMat);
    forkCap.position.set(side * 0.125, -0.01, -0.01);
    forkCap.rotation.x = 0.26;
    barGroup.add(forkCap);
  }

  // Frameless compact TFT dash angled nicely toward rider
  const dashW = bike.dashStyle === 'compact' ? 0.185 : 0.225;
  const dashH = bike.dashStyle === 'compact' ? 0.092 : 0.112;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(dashW + 0.018, dashH + 0.018, 0.028), carbonMat);
  housing.position.set(0, 0.062, -0.1);
  housing.rotation.x = -0.38;
  barGroup.add(housing);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(dashW, dashH), screenMat);
  screen.position.set(0, 0.062, -0.085);
  screen.rotation.x = -0.38;
  barGroup.add(screen);

  // Sleek clip-ons / upright handlebars + compact mirrors
  const barSpread = bike.dashStyle === 'naked' ? 0.34 : 0.3;
  const barDrop = bike.dashStyle === 'naked' || bike.dashStyle === 'compact' ? 0.008 : -0.022;
  const sweep = bike.dashStyle === 'naked' ? 0.16 : 0.32;

  let brakeLeverMesh: THREE.Mesh | null = null;
  for (const side of [-1, 1]) {
    const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 10), frameMat);
    clip.rotation.z = Math.PI / 2;
    clip.rotation.y = side * sweep;
    clip.position.set(side * (barSpread * 0.62), barDrop, 0.045);
    barGroup.add(clip);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.125, 10), gripMat);
    grip.rotation.z = Math.PI / 2;
    grip.rotation.y = side * sweep;
    grip.position.set(side * (barSpread * 0.82), barDrop, 0.075);
    barGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.008, 0.014), forkMat);
    lever.position.set(side * (barSpread * 0.78), barDrop - 0.004, 0.022);
    lever.rotation.y = side * (sweep + 0.08);
    barGroup.add(lever);
    if (side === 1) brakeLeverMesh = lever;

    // Compact low-profile wing mirrors pushed wide so they never obscure traffic
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.13, 6), carbonMat);
    stalk.position.set(side * (barSpread * 1.08), 0.075, -0.06);
    stalk.rotation.z = side * -0.72;
    barGroup.add(stalk);

    const mHouse = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.052, 0.024), accentMat);
    mHouse.position.set(side * (barSpread * 1.25), 0.12, -0.06);
    mHouse.rotation.y = side * -0.22;
    barGroup.add(mHouse);

    const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.04), mirrorGlassMat);
    mGlass.position.set(side * (barSpread * 1.25), 0.12, -0.047);
    mGlass.rotation.y = side * -0.22;
    barGroup.add(mGlass);
  }

  // Smooth gloved rider hands tucked neatly around grips
  const buildHand = (side: -1 | 1): THREE.Group => {
    const hGroup = new THREE.Group();
    hGroup.position.set(side * (barSpread * 0.84), barDrop + 0.008, 0.095);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), gloveMat);
    palm.scale.set(1.15, 0.65, 1.05);
    palm.rotation.y = side * sweep;
    hGroup.add(palm);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.3, 10), gloveMat);
    forearm.position.set(side * 0.07, -0.04, 0.17);
    forearm.rotation.x = Math.PI * 0.42;
    forearm.rotation.z = side * -0.34;
    hGroup.add(forearm);

    return hGroup;
  };

  const leftHand = buildHand(-1);
  const rightHand = buildHand(1);
  barGroup.add(leftHand, rightHand);

  return {
    root,
    barGroup,
    leftHand,
    rightHand,
    brakeLever: brakeLeverMesh!,
    screenMat,
  };
}

export function buildFullBikeModel(bike: BikeSpec, shadowTex: THREE.CanvasTexture): FullBikeRig {
  const root = new THREE.Group();

  const paintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.paintHex),
    metalness: 0.72,
    roughness: 0.2,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.accentHex),
    metalness: 0.3,
    roughness: 0.48,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.frameHex),
    metalness: 0.78,
    roughness: 0.3,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.forkHex),
    metalness: 0.9,
    roughness: 0.2,
  });

  const tireMat = getShared().tireMat;
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.9 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.8,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
  });

  const makeWheel = (width: number, radius: number): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - width * 0.3, width * 0.36, 10, 22), tireMat);
    tire.rotation.y = Math.PI / 2;
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 0.5, 14), darkMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);

    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(width * 0.14, radius * 1.16, 0.026), metalMat);
      sp.rotation.x = (i * Math.PI) / 5;
      wg.add(sp);
    }

    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.014, 16), metalMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = width * 0.36;
    wg.add(rotor);

    return wg;
  };

  const rearWheel = makeWheel(0.22, 0.34);
  rearWheel.position.set(0, 0.34, 0.72);
  root.add(rearWheel);

  const frontWheel = makeWheel(0.16, 0.33);
  frontWheel.position.set(0, 0.33, -0.74);
  root.add(frontWheel);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.62), frameMat);
    arm.position.set(side * 0.14, 0.36, 0.42);
    root.add(arm);

    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.76, 10), metalMat);
    fork.position.set(side * 0.125, 0.64, -0.58);
    fork.rotation.x = 0.42;
    root.add(fork);
  }

  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.52), getShared().trimMat);
  engine.position.set(0, 0.48, 0);
  root.add(engine);

  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.78), frameMat);
  beam.position.set(0, 0.74, -0.05);
  beam.rotation.x = 0.16;
  root.add(beam);

  const tankGeo = new THREE.SphereGeometry(0.27, 16, 12);
  tankGeo.scale(0.84, 0.66, 1.5);
  const tank = new THREE.Mesh(tankGeo, paintMat);
  tank.position.set(0, 0.96, -0.14);
  root.add(tank);

  const fairingH = bike.dashStyle === 'naked' ? 0.22 : 0.44;
  for (const side of [-1, 1]) {
    const fair = new THREE.Mesh(new THREE.BoxGeometry(0.072, fairingH, 0.64), paintMat);
    fair.position.set(side * 0.205, 0.68, -0.36);
    fair.rotation.x = -0.14;
    root.add(fair);

    if (bike.hasWinglets) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.018, 0.12), darkMat);
      wing.position.set(side * 0.3, 0.76, -0.62);
      wing.rotation.z = side * -0.18;
      root.add(wing);
    }
  }

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.42), paintMat);
  nose.position.set(0, 0.92, -0.62);
  nose.rotation.x = 0.36;
  root.add(nose);

  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.06), headlightMat);
  hl.position.set(0, 0.87, -0.82);
  root.add(hl);

  if (bike.dashStyle !== 'naked') {
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.24, 0.025),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(bike.windscreenTint), roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.48 })
    );
    screen.position.set(0, 1.11, -0.58);
    screen.rotation.x = -0.78;
    root.add(screen);
  }

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 8), metalMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.02, -0.44);
  root.add(bar);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.46), seatMat);
  seat.position.set(0, 0.82, 0.34);
  root.add(seat);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.46), paintMat);
  tail.position.set(0, 0.93, 0.72);
  tail.rotation.x = 0.28;
  root.add(tail);

  const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.05), brakeLightMat);
  bl.position.set(0, 0.96, 0.95);
  root.add(bl);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.062, 0.56, 10), metalMat);
  pipe.rotation.x = Math.PI * 0.42;
  pipe.position.set(0.24, 0.42, 0.55);
  root.add(pipe);

  // Rider silhouette for chase camera
  const riderGroup = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.62 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(bike.paintHex), roughness: 0.18, metalness: 0.55 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.08, metalness: 0.88 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.24), suitMat);
  torso.position.set(0, 1.16, 0.18);
  torso.rotation.x = -0.52;
  riderGroup.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), helmetMat);
  helmet.scale.set(0.95, 1.0, 1.15);
  helmet.position.set(0, 1.46, -0.04);
  riderGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.35), visorMat);
  visor.position.set(0, 1.46, -0.07);
  riderGroup.add(visor);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.4, 0.16), suitMat);
    leg.position.set(side * 0.2, 0.74, 0.18);
    leg.rotation.x = 0.5;
    riderGroup.add(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), suitMat);
    arm.position.set(side * 0.25, 1.12, -0.16);
    arm.rotation.x = 1.1;
    arm.rotation.z = side * -0.18;
    riderGroup.add(arm);
  }
  riderGroup.visible = false;
  root.add(riderGroup);

  const shadowPlane = new THREE.Mesh(
    getShared().shadowPlaneGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.68, depthWrite: false })
  );
  shadowPlane.scale.set(1.25, 1, 2.7);
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  return { root, frontWheel, rearWheel, riderGroup, brakeLightMat };
}

export function buildTrafficVehicle(
  kind: VehicleKind,
  isNight: boolean,
  shadowTex: THREE.CanvasTexture,
  castShadow: boolean
): VehicleMeta {
  const s = getShared();
  const group = new THREE.Group();

  // Per-vehicle dynamic light materials only (3 lightweight mats disposed on despawn)
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x881313,
    emissive: 0xef4444,
    emissiveIntensity: isNight ? 2.2 : 0.75,
    roughness: 0.2,
  });
  const leftBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const rightBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });

  const dims: Record<VehicleKind, { w: number; l: number; h: number; wheelY: number; lightY: number }> = {
    sedan: { w: 1.88, l: 4.35, h: 1.52, wheelY: 0.34, lightY: 0.68 },
    coupe: { w: 1.96, l: 4.25, h: 1.38, wheelY: 0.34, lightY: 0.62 },
    suv: { w: 2.04, l: 4.55, h: 1.82, wheelY: 0.4, lightY: 0.82 },
    van: { w: 2.08, l: 4.95, h: 2.15, wheelY: 0.4, lightY: 0.85 },
    truck: { w: 2.38, l: 7.4, h: 3.1, wheelY: 0.48, lightY: 0.86 },
    bus: { w: 2.52, l: 9.8, h: 3.05, wheelY: 0.48, lightY: 0.9 },
  };
  const d = dims[kind];
  const baseOffsetY = d.wheelY * 0.72;

  if (kind === 'sedan' || kind === 'coupe' || kind === 'suv' || kind === 'van') {
    const bodyGeo =
      kind === 'sedan' ? s.sedanBodyGeo :
      kind === 'coupe' ? s.coupeBodyGeo :
      kind === 'suv' ? s.suvBodyGeo :
      s.vanBodyGeo;
    const bodyMat = kind === 'van' ? randPick(s.vanBodyMats) : randPick(s.carBodyMats);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = baseOffsetY;
    body.castShadow = castShadow;
    body.receiveShadow = true;
    group.add(body);

    // Sleek dark greenhouse window band
    const winH = kind === 'van' ? 0.56 : kind === 'suv' ? 0.48 : 0.36;
    const winL = kind === 'van' ? 2.55 : kind === 'suv' ? 2.48 : 1.72;
    const winY = kind === 'van' ? 1.56 : kind === 'suv' ? 1.44 : kind === 'coupe' ? 1.12 : 1.24;
    const winZ = kind === 'van' ? -0.45 : kind === 'suv' ? 0.25 : 0.08;
    const windows = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.04, winH, winL), s.glassMat);
    windows.position.set(0, winY, winZ);
    group.add(windows);

    // Rear spoiler on sports coupes!
    if (kind === 'coupe') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.88, 0.06, 0.26), s.trimMat);
      wing.position.set(0, 1.04, 1.88);
      group.add(wing);
    }

    // Roof rails on SUVs
    if (kind === 'suv') {
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.3), s.chromeMat);
        rail.position.set(side * 0.72, 1.9, 0.38);
        group.add(rail);
      }
    }

    // Front chrome grille bar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.48, 0.14, 0.06), s.chromeMat);
    grille.position.set(0, baseOffsetY + 0.26, -d.l * 0.5 + 0.02);
    group.add(grille);
  } else if (kind === 'truck') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(d.w, 2.55, 5.15), randPick(s.vanBodyMats));
    cargo.position.set(0, baseOffsetY + 1.42, 1.05);
    cargo.castShadow = castShadow;
    group.add(cargo);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.9, 1.68, 2.05), randPick(s.carBodyMats));
    cab.position.set(0, baseOffsetY + 0.96, -2.55);
    cab.castShadow = castShadow;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.84, 0.68, 0.08), s.glassMat);
    windshield.position.set(0, baseOffsetY + 1.24, -3.57);
    group.add(windshield);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(d.w, 2.58, d.l), randPick(s.busBodyMats));
    body.position.set(0, baseOffsetY + 1.38, 0);
    body.castShadow = castShadow;
    group.add(body);

    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.05, 0.96, d.l - 0.5), s.glassMat);
    winStrip.position.set(0, baseOffsetY + 1.8, 0);
    group.add(winStrip);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 3.2), s.trimMat);
    ac.position.set(0, baseOffsetY + 2.75, 0);
    group.add(ac);
  }

  // Shared grounded wheels + alloy rims
  const wheels: THREE.Object3D[] = [];
  const wGeo = kind === 'truck' || kind === 'bus' ? s.wheelGeoLarge : kind === 'suv' || kind === 'van' ? s.wheelGeoMed : s.wheelGeoSmall;
  const rGeo = kind === 'truck' || kind === 'bus' ? s.rimGeoLarge : kind === 'suv' || kind === 'van' ? s.rimGeoMed : s.rimGeoSmall;
  const wheelZ = kind === 'bus' ? [-3.3, 3.0] : kind === 'truck' ? [-2.6, 1.3, 2.55] : [-d.l * 0.31, d.l * 0.31];

  for (const wz of wheelZ) {
    for (const side of [-1, 1]) {
      const tire = new THREE.Mesh(wGeo, s.tireMat);
      tire.position.set(side * (d.w * 0.5 - 0.06), d.wheelY, wz);
      group.add(tire);
      wheels.push(tire);

      const rim = new THREE.Mesh(rGeo, s.rimMat);
      rim.position.set(side * (d.w * 0.5 - 0.055), d.wheelY, wz);
      group.add(rim);
    }
  }

  // Headlights (-Z is vehicle front)
  const hMat = isNight ? s.headlightNight : s.headlightDay;
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.06), hMat);
    hl.position.set(side * (d.w * 0.34), d.lightY, -d.l * 0.5 - 0.01);
    group.add(hl);
  }

  // Wide sleek LED tail-light bar + left/right lenses (+Z faces player)
  const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.84, 0.12, 0.06), brakeMat);
  rearStrip.position.set(0, d.lightY + 0.04, d.l * 0.5 + 0.01);
  group.add(rearStrip);

  // Amber turn signals
  for (const zSign of [-1, 1]) {
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.08), leftBlinkerMat);
    lb.position.set(-d.w * 0.44, d.lightY, zSign * (d.l * 0.5 + 0.015));
    group.add(lb);

    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.08), rightBlinkerMat);
    rb.position.set(d.w * 0.44, d.lightY, zSign * (d.l * 0.5 + 0.015));
    group.add(rb);
  }

  // Ground contact shadow (shared geo, zero GPU shadow cost!)
  const shadow = new THREE.Mesh(
    s.shadowPlaneGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: isNight ? 0.62 : 0.72, depthWrite: false })
  );
  shadow.scale.set(d.w + 0.75, 1, d.l + 0.95);
  shadow.position.y = 0.025;
  group.add(shadow);

  return {
    group,
    kind,
    width: d.w,
    length: d.l,
    height: d.h,
    wheels,
    brakeMat,
    leftBlinkerMat,
    rightBlinkerMat,
    lane: 0,
    targetLane: 0,
    speedMs: 20,
    baseSpeedMs: 20,
    direction: 1,
    blinking: 0,
    blinkTimer: 0,
    passedByPlayer: false,
    closeCallAwarded: false,
    disposePerInstance: () => {
      brakeMat.dispose();
      leftBlinkerMat.dispose();
      rightBlinkerMat.dispose();
      (shadow.material as THREE.Material).dispose();
    },
  };
}

export function buildRoadsideLandmark(
  mapId: MapId,
  side: -1 | 1,
  buildingTextures: THREE.CanvasTexture[],
  isNight: boolean
): THREE.Group {
  const s = getShared();
  const g = new THREE.Group();

  if (mapId === 'coastal') {
    if (side === -1 && Math.random() < 0.75) {
      const trunkH = 5.4 + Math.random() * 3.2;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, trunkH, 6), s.palmTrunkMat);
      trunk.position.y = trunkH * 0.5;
      trunk.rotation.z = (Math.random() - 0.5) * 0.2;
      g.add(trunk);

      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.7, 4), s.palmFrondMat);
        const ang = (i / 5) * Math.PI * 2;
        frond.position.set(Math.cos(ang) * 1.05, trunkH - 0.1, Math.sin(ang) * 1.05);
        frond.rotation.z = -Math.PI * 0.42;
        frond.rotation.y = -ang;
        g.add(frond);
      }
    } else if (side === -1) {
      const h = 4 + Math.random() * 9;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(4.5, 0), s.rockMat);
      rock.scale.set(1.2, h / 6, 1.3);
      rock.position.y = h * 0.3;
      g.add(rock);
    } else {
      const trunkH = 6.0 + Math.random() * 2.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.28, trunkH, 6), s.palmTrunkMat);
      trunk.position.y = trunkH * 0.5;
      trunk.rotation.z = -0.15;
      g.add(trunk);
      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.4, 4), s.palmFrondMat);
        const ang = (i / 5) * Math.PI * 2;
        frond.position.set(Math.cos(ang) * 0.95, trunkH, Math.sin(ang) * 0.95);
        frond.rotation.z = -Math.PI * 0.4;
        frond.rotation.y = -ang;
        g.add(frond);
      }
    }
  } else if (mapId === 'canyon') {
    if (Math.random() < 0.62) {
      const h = 8 + Math.random() * 18;
      const w = 5.5 + Math.random() * 8.5;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.65, h, 6), Math.random() > 0.5 ? s.mesaMatA : s.mesaMatB);
      base.position.y = h * 0.5;
      g.add(base);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.42, h * 0.16, 6), s.mesaCapMat);
      cap.position.y = h + h * 0.06;
      g.add(cap);
    } else {
      const stemH = 3.2 + Math.random() * 1.6;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, stemH, 6), s.cactusMat);
      stem.position.y = stemH * 0.5;
      g.add(stem);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 1.2, 6), s.cactusMat);
      arm.position.set(0.42, stemH * 0.6, 0);
      arm.rotation.z = -0.3;
      g.add(arm);
    }
  } else if (mapId === 'alpine') {
    if (Math.random() < 0.85) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 5), s.pineTrunkMat);
      trunk.position.y = 1.2;
      g.add(trunk);
      const pMat = Math.random() > 0.5 ? s.pineMatA : s.pineMatB;
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - i * 0.5, 3.4 - i * 0.35, 6), pMat);
        cone.position.y = 3.0 + i * 1.85;
        g.add(cone);
      }
      const snow = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.15, 6), s.snowMat);
      snow.position.y = 8.1;
      g.add(snow);
    } else {
      const h = 10 + Math.random() * 14;
      const rock = new THREE.Mesh(new THREE.ConeGeometry(7.5, h, 5), s.rockMat);
      rock.position.y = h * 0.5;
      g.add(rock);
    }
  } else {
    const w = 10 + Math.random() * 10;
    const h = 24 + Math.random() * 44;
    const depth = 10 + Math.random() * 10;
    const tex = buildingTextures[Math.floor(Math.random() * buildingTextures.length)];
    const bMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: isNight ? tex : null,
      emissive: isNight ? 0xffffff : 0x000000,
      emissiveIntensity: isNight ? 0.72 : 0,
      roughness: 0.42,
      metalness: 0.4,
    });
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), bMat);
    bldg.position.y = h * 0.5;
    g.add(bldg);

    if (Math.random() < 0.55) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.25, 0.36, depth + 0.25),
        new THREE.MeshBasicMaterial({ color: Math.random() > 0.5 ? 0x38bdf8 : 0xf59e0b })
      );
      trim.position.y = h - 0.6;
      g.add(trim);
    }
  }

  return g;
}

export function buildLampPost(isNight: boolean): THREE.Group {
  const s = getShared();
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 7.6, 6), s.poleMat);
  pole.position.y = 3.8;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.09, 0.11), s.poleMat);
  arm.position.set(1.2, 7.55, 0);
  g.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.26), isNight ? s.lampNightMat : s.lampDayMat);
  head.position.set(2.25, 7.45, 0);
  g.add(head);

  return g;
}
