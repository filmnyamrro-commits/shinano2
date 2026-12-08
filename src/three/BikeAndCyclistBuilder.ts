import * as THREE from 'three';
import { CyclistCustomization, FootballClub, TireCompound, VisorStyle } from '../types/game';
import {
  createBrakeDiscTexture,
  createCarbonWeaveTexture,
  createContactShadowTexture,
  createJerseyTexture,
} from './textures';

export function getVisorAppearance(style: VisorStyle): {
  color: number;
  iridescence: number;
  metalness: number;
  opacity: number;
} {
  switch (style) {
    case 'gold':
      return { color: 0xf59e0b, iridescence: 0.9, metalness: 0.92, opacity: 1.0 };
    case 'cyan':
      return { color: 0x06b6d4, iridescence: 0.88, metalness: 0.9, opacity: 1.0 };
    case 'emerald':
      return { color: 0x10b981, iridescence: 0.86, metalness: 0.88, opacity: 1.0 };
    case 'ruby':
      return { color: 0xef4444, iridescence: 0.86, metalness: 0.9, opacity: 1.0 };
    case 'clear':
      return { color: 0xdbeafe, iridescence: 0.25, metalness: 0.25, opacity: 0.58 };
    default:
      return { color: 0x0b1528, iridescence: 0.65, metalness: 0.85, opacity: 1.0 };
  }
}

export function getTireCompoundColor(compound: TireCompound, fallbackHex: string): string {
  switch (compound) {
    case 'soft':
      return '#ef4444';
    case 'medium':
      return '#eab308';
    case 'hard':
      return '#f8fafc';
    case 'inter':
      return '#22c55e';
    case 'wet':
      return '#3b82f6';
    default:
      return fallbackHex;
  }
}

export interface BikeAndCyclistRig {
  root: THREE.Group; // Lean & pitch container
  bikeGroup: THREE.Group;
  frontSteerGroup: THREE.Group;
  frontWheelSpin: THREE.Group;
  rearWheelSpin: THREE.Group;
  crankGroup: THREE.Group;
  leftPedal: THREE.Group;
  rightPedal: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  boostGlowMesh: THREE.Mesh;
  materials: {
    frame: THREE.MeshPhysicalMaterial;
    rim: THREE.MeshStandardMaterial;
    helmet: THREE.MeshPhysicalMaterial;
    jersey: THREE.MeshStandardMaterial;
    shorts: THREE.MeshStandardMaterial;
    shoes: THREE.MeshStandardMaterial;
    gloves: THREE.MeshStandardMaterial;
  };
  updateCustomization: (custom: CyclistCustomization, club: FootballClub) => void;
  updateAnimation: (params: {
    dt: number;
    speedMps: number;
    steerAngle: number;
    leanAngle: number;
    isAccelerating: boolean;
    isBoosting: boolean;
    isBraking?: boolean;
    accelPitch?: number;
    verticalY?: number;
  }) => void;
  dispose: () => void;
}

const _ikPedalL = new THREE.Vector3();
const _ikPedalR = new THREE.Vector3();
const _dirTmp = new THREE.Vector3();
const _upTmp = new THREE.Vector3(0, 1, 0);

function createTubeBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radiusTop: number,
  material: THREE.Material,
  radialSegs = 12,
  radiusBot = radiusTop
): THREE.Mesh {
  _dirTmp.subVectors(b, a);
  const len = _dirTmp.length();
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, len, radialSegs);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(_dirTmp, 0.5);
  mesh.quaternion.setFromUnitVectors(_upTmp, _dirTmp.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createSculptedSaddleGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.13);
  shape.quadraticCurveTo(0.068, -0.11, 0.064, -0.03);
  shape.quadraticCurveTo(0.036, 0.05, 0.022, 0.13);
  shape.quadraticCurveTo(0, 0.145, -0.022, 0.13);
  shape.quadraticCurveTo(-0.036, 0.05, -0.064, -0.03);
  shape.quadraticCurveTo(-0.068, -0.11, 0, -0.13);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

function createCyclingShoeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.04, -0.09);
  shape.quadraticCurveTo(0.04, -0.095, 0.042, 0.0);
  shape.quadraticCurveTo(0.038, 0.095, 0, 0.11);
  shape.quadraticCurveTo(-0.038, 0.095, -0.042, 0.0);
  shape.quadraticCurveTo(-0.04, -0.095, -0.04, -0.09);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

function createWheel(
  radius: number,
  tireTube: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  tireStripeMat: THREE.Material,
  spokeMat: THREE.Material,
  caliperMat: THREE.Material,
  discMat: THREE.Material,
  isTimeTrialRear = false
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire (outer rubber)
  const tireGeo = new THREE.TorusGeometry(radius - tireTube * 0.65, tireTube, 20, 56);
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  // Subtle tire sidewall stripe
  [-tireTube * 0.62, tireTube * 0.62].forEach((xOff) => {
    const stripeGeo = new THREE.RingGeometry(
      radius - tireTube * 1.12,
      radius - tireTube * 0.85,
      48
    );
    stripeGeo.rotateY(xOff > 0 ? Math.PI / 2 : -Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, tireStripeMat);
    stripe.position.x = xOff;
    wheel.add(stripe);
  });

  // Deep-section aero carbon/alloy rim
  const rimGeo = new THREE.TorusGeometry(radius - tireTube * 1.5, tireTube * 0.68, 16, 56);
  rimGeo.rotateY(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // Hub & flanges
  const hubGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.096, 20);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, spokeMat);
  wheel.add(hub);

  // Cross-drilled hydraulic disc rotor + centerlock spider
  const discGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.005, 32);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = -0.036;
  wheel.add(disc);

  const spiderGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.008, 16);
  spiderGeo.rotateZ(Math.PI / 2);
  const spider = new THREE.Mesh(spiderGeo, caliperMat);
  spider.position.x = -0.037;
  wheel.add(spider);

  if (isTimeTrialRear) {
    const coverGeo = new THREE.CylinderGeometry(
      radius - tireTube * 1.4,
      radius - tireTube * 1.4,
      0.022,
      48
    );
    coverGeo.rotateZ(Math.PI / 2);
    const cover = new THREE.Mesh(coverGeo, rimMat);
    wheel.add(cover);
  } else {
    const spokeLen = (radius - tireTube * 1.5) * 2;
    const spokeGeo = new THREE.CylinderGeometry(0.0021, 0.0021, spokeLen, 5);
    for (let i = 0; i < 14; i++) {
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      spoke.rotation.x = (i / 14) * Math.PI;
      wheel.add(spoke);
    }
  }

  return wheel;
}

export function buildBikeAndCyclist(
  initialCustom: CyclistCustomization,
  initialClub: FootballClub,
  raceNumber = '10',
  maxAnisotropy = 8
): BikeAndCyclistRig {
  const root = new THREE.Group();
  const bikeGroup = new THREE.Group();
  root.add(bikeGroup);

  // Ground contact shadow plane under tires
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.9, 2.05);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.012, 0.02);
  root.add(contactShadow);

  const carbonTex = createCarbonWeaveTexture(maxAnisotropy);
  const brakeDiscTex = createBrakeDiscTexture(maxAnisotropy);

  // Clean Stylized Arcade Materials
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.bikeColor,
    metalness: 0.2,
    roughness: 0.34,
    clearcoat: 0.38,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.72,
  });

  const carbonDarkMat = new THREE.MeshStandardMaterial({
    color: 0x222938,
    map: carbonTex,
    metalness: 0.15,
    roughness: 0.55,
    envMapIntensity: 0.65,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: initialCustom.rimColor || (initialCustom.frameStyle === 'classic-track' ? '#d4dce6' : '#263042'),
    metalness: 0.48,
    roughness: 0.32,
    envMapIntensity: 0.75,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x222630,
    metalness: 0.05,
    roughness: 0.65,
  });

  const tireStripeMat = new THREE.MeshStandardMaterial({
    color: getTireCompoundColor(initialCustom.tireCompound, '#a17c55'),
    metalness: 0.08,
    roughness: 0.55,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4dde8,
    metalness: 0.55,
    roughness: 0.28,
    envMapIntensity: 0.8,
  });

  const discMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    map: brakeDiscTex,
    metalness: 0.48,
    roughness: 0.38,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: initialCustom.skinTone || '#d9a07c',
    metalness: 0.02,
    roughness: 0.68,
  });

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.helmetColor,
    metalness: 0.16,
    roughness: 0.3,
    clearcoat: 0.4,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.75,
  });

  const initVisor = getVisorAppearance(initialCustom.visorStyle);
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: initVisor.color,
    metalness: initVisor.metalness * 0.55,
    roughness: 0.18,
    clearcoat: 0.45,
    iridescence: initVisor.iridescence * 0.4,
    iridescenceIOR: 1.3,
    envMapIntensity: 0.8,
    transparent: initVisor.opacity < 1,
    opacity: initVisor.opacity,
  });

  const jerseyColors = initialCustom.useClubColors
    ? {
        primary: initialClub.primaryColor,
        secondary: initialClub.secondaryColor,
        accent: initialClub.accentColor,
        pattern: initialClub.pattern,
      }
    : {
        primary: initialCustom.jerseyPrimary,
        secondary: initialCustom.jerseySecondary,
        accent: initialCustom.jerseyAccent,
        pattern: initialCustom.jerseyPattern,
      };

  let currentRaceNumber = initialCustom.raceNumber || raceNumber;
  let jerseyTex = createJerseyTexture({
    ...jerseyColors,
    clubCode: initialClub.shortCode,
    raceNumber: currentRaceNumber,
    maxAnisotropy,
  });

  const jerseyMat = new THREE.MeshPhysicalMaterial({
    map: jerseyTex,
    metalness: 0.04,
    roughness: 0.7,
  });

  const shortsMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.shortsColor,
    metalness: 0.04,
    roughness: 0.74,
  });

  const shoesMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.shoesColor,
    metalness: 0.12,
    roughness: 0.42,
    clearcoat: 0.25,
  });

  const glovesMat = new THREE.MeshStandardMaterial({
    color: initialCustom.glovesColor,
    metalness: 0.04,
    roughness: 0.72,
  });

  // Frame key coordinates (local +Z forward)
  const rearHub = new THREE.Vector3(0, 0.34, -0.56);
  const frontHub = new THREE.Vector3(0, 0.34, 0.58);
  const bb = new THREE.Vector3(0, 0.285, -0.11);
  const seatCluster = new THREE.Vector3(0, 0.75, -0.25);
  const saddleTop = new THREE.Vector3(0, 0.88, -0.27);
  const headTop = new THREE.Vector3(0, 0.76, 0.36);
  const headBottom = new THREE.Vector3(0, 0.59, 0.42);

  const frameTubesGroup = new THREE.Group();
  bikeGroup.add(frameTubesGroup);

  const frontSteerGroup = new THREE.Group();
  frontSteerGroup.position.copy(headTop);
  bikeGroup.add(frontSteerGroup);

  const frontWheelSpin = new THREE.Group();
  const rearWheelSpin = new THREE.Group();
  rearWheelSpin.position.copy(rearHub);
  bikeGroup.add(rearWheelSpin);

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
    roughness: 0.22,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.6,
    roughness: 0.18,
  });

  const sockMat = new THREE.MeshStandardMaterial({
    color: initialCustom.socksColor || '#f8fafc',
    metalness: 0.02,
    roughness: 0.86,
  });

  // Boost aerodynamic slipstream wake ring
  const boostGlowGeo = new THREE.ConeGeometry(0.32, 0.95, 18, 1, true);
  boostGlowGeo.rotateX(-Math.PI / 2);
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const boostGlowMesh = new THREE.Mesh(boostGlowGeo, boostGlowMat);
  boostGlowMesh.position.set(0, 0.52, -0.82);
  bikeGroup.add(boostGlowMesh);

  const rebuildFrameAndWheels = (style: CyclistCustomization['frameStyle']) => {
    while (frameTubesGroup.children.length > 0) {
      frameTubesGroup.remove(frameTubesGroup.children[0]);
    }
    while (frontSteerGroup.children.length > 0) {
      frontSteerGroup.remove(frontSteerGroup.children[0]);
    }
    while (frontWheelSpin.children.length > 0) {
      frontWheelSpin.remove(frontWheelSpin.children[0]);
    }
    while (rearWheelSpin.children.length > 0) {
      rearWheelSpin.remove(rearWheelSpin.children[0]);
    }

    const tubeScale =
      style === 'aero-road'
        ? 1.18
        : style === 'time-trial'
          ? 1.32
          : style === 'mountain-trail'
            ? 1.25
            : 0.85;
    const tireWidth = style === 'mountain-trail' ? 0.044 : 0.026;
    const isTT = style === 'time-trial';

    // Keep user-picked rimColor if set, otherwise frame default
    if (!initialCustom.rimColor) {
      rimMat.color.setHex(style === 'classic-track' ? 0xd8e0ea : 0x1b2029);
    }

    // Tapered Hydroformed Main Frame Triangle
    const topTubeStart =
      style === 'mountain-trail' ? new THREE.Vector3(0, 0.67, -0.22) : seatCluster;
    frameTubesGroup.add(createTubeBetween(bb, seatCluster, 0.025 * tubeScale, frameMat, 14, 0.021 * tubeScale));
    frameTubesGroup.add(createTubeBetween(bb, headBottom, 0.032 * tubeScale, frameMat, 14, 0.025 * tubeScale));
    frameTubesGroup.add(createTubeBetween(topTubeStart, headTop, 0.024 * tubeScale, frameMat, 14, 0.019 * tubeScale));
    frameTubesGroup.add(createTubeBetween(headBottom, headTop, 0.027 * tubeScale, frameMat, 14));

    // Bottom bracket shell & rear dropouts
    const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.085, 14), carbonDarkMat);
    bbShell.rotation.z = Math.PI / 2;
    bbShell.position.copy(bb);
    frameTubesGroup.add(bbShell);

    // Rear stays + disc caliper
    [-0.052, 0.052].forEach((xOff) => {
      const hubSide = new THREE.Vector3(xOff, rearHub.y, rearHub.z);
      const bbSide = new THREE.Vector3(xOff * 0.45, bb.y, bb.z);
      const seatSide = new THREE.Vector3(
        xOff * 0.35,
        topTubeStart.y - 0.03,
        topTubeStart.z + 0.01
      );
      frameTubesGroup.add(createTubeBetween(bbSide, hubSide, 0.013 * tubeScale, frameMat));
      frameTubesGroup.add(createTubeBetween(seatSide, hubSide, 0.012 * tubeScale, frameMat));
    });

    const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.052), carbonDarkMat);
    rearCaliper.position.set(-0.042, rearHub.y + 0.075, rearHub.z + 0.035);
    frameTubesGroup.add(rearCaliper);

    const derailleurCage = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.078, 0.032), carbonDarkMat);
    derailleurCage.position.set(0.048, rearHub.y - 0.048, rearHub.z - 0.012);
    derailleurCage.rotation.x = 0.25;
    frameTubesGroup.add(derailleurCage);

    // Seatpost, Saddle Rails, Sculpted Saddle & Red Rear Taillight
    frameTubesGroup.add(createTubeBetween(seatCluster, saddleTop, 0.016, carbonDarkMat));
    [-0.024, 0.024].forEach((rx) => {
      frameTubesGroup.add(
        createTubeBetween(
          new THREE.Vector3(rx, saddleTop.y - 0.022, saddleTop.z - 0.05),
          new THREE.Vector3(rx, saddleTop.y - 0.008, saddleTop.z + 0.06),
          0.004,
          chromeMat,
          6
        )
      );
    });

    const saddle = new THREE.Mesh(createSculptedSaddleGeometry(), carbonDarkMat);
    saddle.position.copy(saddleTop);
    saddle.castShadow = true;
    frameTubesGroup.add(saddle);

    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.018), tailLightMat);
    tailLight.position.set(0, saddleTop.y - 0.035, saddleTop.z - 0.035);
    frameTubesGroup.add(tailLight);

    // Water bottle cage + bidon on down tube
    const bottleGeo = new THREE.CylinderGeometry(0.036, 0.034, 0.16, 14);
    const bottle = new THREE.Mesh(bottleGeo, helmetMat);
    bottle.position.set(0, 0.48, 0.08);
    bottle.rotation.x = Math.PI * 0.28;
    frameTubesGroup.add(bottle);

    const capGeo = new THREE.CylinderGeometry(0.022, 0.034, 0.032, 12);
    const cap = new THREE.Mesh(capGeo, carbonDarkMat);
    cap.position.set(0, 0.54, 0.15);
    cap.rotation.x = Math.PI * 0.28;
    frameTubesGroup.add(cap);

    // Front Fork & Handlebars (inside frontSteerGroup, relative to headTop)
    const localHeadBot = headBottom.clone().sub(headTop);
    const localFrontHub = frontHub.clone().sub(headTop);

    [-0.052, 0.052].forEach((xOff) => {
      const forkTop = new THREE.Vector3(xOff * 0.65, localHeadBot.y, localHeadBot.z);
      const forkTip = new THREE.Vector3(xOff, localFrontHub.y, localFrontHub.z);
      frontSteerGroup.add(
        createTubeBetween(forkTop, forkTip, style === 'mountain-trail' ? 0.019 : 0.015, frameMat, 12, 0.012)
      );
    });

    const frontCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.052), carbonDarkMat);
    frontCaliper.position.set(-0.042, localFrontHub.y + 0.068, localFrontHub.z - 0.042);
    frontSteerGroup.add(frontCaliper);

    // Stem + GPS Bike Computer + Handlebar + Front Headlight
    const stemTop = new THREE.Vector3(0, 0.055, 0.075);
    frontSteerGroup.add(createTubeBetween(new THREE.Vector3(0, 0.02, 0), stemTop, 0.017, carbonDarkMat));

    const gpsMount = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.056), carbonDarkMat);
    gpsMount.position.set(0, stemTop.y + 0.016, stemTop.z + 0.035);
    gpsMount.rotation.x = -0.18;
    frontSteerGroup.add(gpsMount);

    const headLightHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.055, 10),
      carbonDarkMat
    );
    headLightHousing.rotation.x = Math.PI / 2;
    headLightHousing.position.set(0, stemTop.y - 0.015, stemTop.z + 0.032);
    frontSteerGroup.add(headLightHousing);

    const headLightLens = new THREE.Mesh(new THREE.CircleGeometry(0.015, 10), headLightMat);
    headLightLens.position.set(0, stemTop.y - 0.015, stemTop.z + 0.061);
    frontSteerGroup.add(headLightLens);

    if (style === 'mountain-trail') {
      const barCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.29, stemTop.y + 0.015, stemTop.z - 0.015),
        new THREE.Vector3(-0.14, stemTop.y + 0.01, stemTop.z),
        new THREE.Vector3(0, stemTop.y + 0.005, stemTop.z + 0.005),
        new THREE.Vector3(0.14, stemTop.y + 0.01, stemTop.z),
        new THREE.Vector3(0.29, stemTop.y + 0.015, stemTop.z - 0.015),
      ]);
      const barMesh = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 18, 0.015, 8, false), carbonDarkMat);
      barMesh.castShadow = true;
      frontSteerGroup.add(barMesh);
    } else if (style === 'time-trial') {
      frontSteerGroup.add(
        createTubeBetween(
          new THREE.Vector3(-0.21, stemTop.y, stemTop.z),
          new THREE.Vector3(0.21, stemTop.y, stemTop.z),
          0.016,
          carbonDarkMat
        )
      );
      [-0.07, 0.07].forEach((xOff) => {
        const ttCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(xOff, stemTop.y + 0.02, stemTop.z),
          new THREE.Vector3(xOff, stemTop.y + 0.035, stemTop.z + 0.11),
          new THREE.Vector3(xOff, stemTop.y + 0.065, stemTop.z + 0.2),
        ]);
        frontSteerGroup.add(
          new THREE.Mesh(new THREE.TubeGeometry(ttCurve, 12, 0.011, 8, false), carbonDarkMat)
        );
      });
    } else {
      // Realistic curved road drop bars via TubeGeometry
      frontSteerGroup.add(
        createTubeBetween(
          new THREE.Vector3(-0.21, stemTop.y, stemTop.z),
          new THREE.Vector3(0.21, stemTop.y, stemTop.z),
          0.014,
          carbonDarkMat
        )
      );
      [-0.21, 0.21].forEach((xOff) => {
        const dropCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(xOff, stemTop.y, stemTop.z),
          new THREE.Vector3(xOff, stemTop.y + 0.01, stemTop.z + 0.068),
          new THREE.Vector3(xOff, stemTop.y - 0.055, stemTop.z + 0.088),
          new THREE.Vector3(xOff, stemTop.y - 0.105, stemTop.z + 0.035),
        ]);
        const dropMesh = new THREE.Mesh(
          new THREE.TubeGeometry(dropCurve, 16, 0.013, 8, false),
          tireMat
        );
        dropMesh.castShadow = true;
        frontSteerGroup.add(dropMesh);

        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.045, 0.055), tireMat);
        hood.position.set(xOff, stemTop.y + 0.024, stemTop.z + 0.045);
        frontSteerGroup.add(hood);
      });
    }

    // Front Wheel
    frontWheelSpin.position.copy(localFrontHub);
    frontWheelSpin.add(
      createWheel(0.34, tireWidth, rimMat, tireMat, tireStripeMat, chromeMat, carbonDarkMat, discMat, false)
    );
    frontSteerGroup.add(frontWheelSpin);

    // Rear Wheel + Detailed Cassette Gear Cluster
    rearWheelSpin.add(
      createWheel(0.34, tireWidth, rimMat, tireMat, tireStripeMat, chromeMat, carbonDarkMat, discMat, isTT)
    );
    const cassetteGeo = new THREE.CylinderGeometry(0.036, 0.058, 0.028, 18);
    cassetteGeo.rotateZ(Math.PI / 2);
    const cassette = new THREE.Mesh(cassetteGeo, chromeMat);
    cassette.position.x = 0.034;
    rearWheelSpin.add(cassette);
  };

  rebuildFrameAndWheels(initialCustom.frameStyle);

  // Crankset + Chainring + Pedals
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bikeGroup.add(crankGroup);

  const chainringGeo = new THREE.CylinderGeometry(0.106, 0.106, 0.009, 28);
  chainringGeo.rotateZ(Math.PI / 2);
  const chainring = new THREE.Mesh(chainringGeo, carbonDarkMat);
  chainring.position.x = 0.038;
  crankGroup.add(chainring);

  const innerRingGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.011, 22);
  innerRingGeo.rotateZ(Math.PI / 2);
  const innerRing = new THREE.Mesh(innerRingGeo, chromeMat);
  innerRing.position.x = 0.032;
  crankGroup.add(innerRing);

  bikeGroup.add(
    createTubeBetween(
      new THREE.Vector3(0.038, bb.y + 0.095, bb.z),
      new THREE.Vector3(0.038, rearHub.y + 0.038, rearHub.z),
      0.004,
      chromeMat,
      6
    )
  );
  bikeGroup.add(
    createTubeBetween(
      new THREE.Vector3(0.038, bb.y - 0.095, bb.z),
      new THREE.Vector3(0.038, rearHub.y - 0.038, rearHub.z),
      0.004,
      chromeMat,
      6
    )
  );

  const crankLen = 0.17;
  const crankArmGeo = new THREE.BoxGeometry(0.016, crankLen, 0.028);

  const leftCrankArm = new THREE.Mesh(crankArmGeo, carbonDarkMat);
  leftCrankArm.position.set(-0.07, -crankLen / 2, 0);
  crankGroup.add(leftCrankArm);

  const rightCrankArm = new THREE.Mesh(crankArmGeo, carbonDarkMat);
  rightCrankArm.position.set(0.07, crankLen / 2, 0);
  crankGroup.add(rightCrankArm);

  const pedalGeo = new THREE.BoxGeometry(0.085, 0.018, 0.065);
  const leftPedal = new THREE.Group();
  leftPedal.position.set(-0.12, -crankLen, 0);
  leftPedal.add(new THREE.Mesh(pedalGeo, carbonDarkMat));
  crankGroup.add(leftPedal);

  const rightPedal = new THREE.Group();
  rightPedal.position.set(0.12, crankLen, 0);
  rightPedal.add(new THREE.Mesh(pedalGeo, carbonDarkMat));
  crankGroup.add(rightPedal);

  // ---------------- CYCLIST CHARACTER ----------------
  const cyclistGroup = new THREE.Group();
  const initRScale = THREE.MathUtils.clamp(initialCustom.riderScale || 1, 0.9, 1.15);
  cyclistGroup.scale.set(initRScale, 0.96 + (initRScale - 1) * 0.45, initRScale);
  bikeGroup.add(cyclistGroup);

  const pelvisPos = new THREE.Vector3(0, 0.92, -0.25);
  const pelvisGeo = new THREE.CapsuleGeometry(0.115, 0.08, 6, 12);
  pelvisGeo.rotateZ(Math.PI / 2);
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.copy(pelvisPos);
  pelvis.castShadow = true;
  cyclistGroup.add(pelvis);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.94, -0.23);
  torsoGroup.rotation.x = 0.72;
  cyclistGroup.add(torsoGroup);

  const torsoGeo = new THREE.CylinderGeometry(0.145, 0.115, 0.48, 24);
  torsoGeo.rotateY(Math.PI);
  const torsoMesh = new THREE.Mesh(torsoGeo, jerseyMat);
  torsoMesh.position.set(0, 0.24, 0);
  torsoMesh.scale.set(1.12, 1, 0.78);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  const shouldersGeo = new THREE.CapsuleGeometry(0.085, 0.24, 8, 14);
  shouldersGeo.rotateZ(Math.PI / 2);
  const shoulders = new THREE.Mesh(shouldersGeo, jerseyMat);
  shoulders.position.set(0, 0.45, 0);
  shoulders.castShadow = true;
  torsoGroup.add(shoulders);

  [-1, 1].forEach((side) => {
    const upperArm = createTubeBetween(
      new THREE.Vector3(side * 0.16, 0.45, 0),
      new THREE.Vector3(side * 0.19, 0.34, 0.28),
      0.044,
      jerseyMat,
      12
    );
    torsoGroup.add(upperArm);

    const foreArm = createTubeBetween(
      new THREE.Vector3(side * 0.19, 0.34, 0.28),
      new THREE.Vector3(side * 0.2, 0.2, 0.47),
      0.036,
      skinMat,
      12
    );
    torsoGroup.add(foreArm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), glovesMat);
    glove.position.set(side * 0.2, 0.2, 0.48);
    glove.scale.set(0.9, 0.85, 1.25);
    torsoGroup.add(glove);
  });

  // Neck & Head + Aerodynamic Helmet
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0.04);
  headGroup.rotation.x = -0.58;
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 12), skinMat);
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 20), skinMat);
  head.position.set(0, 0.11, 0.02);
  head.scale.set(0.92, 1.05, 1.02);
  head.castShadow = true;
  headGroup.add(head);

  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmetShell.position.set(0, 0.125, 0.01);
  helmetShell.scale.set(0.96, 0.95, 1.28);
  helmetShell.castShadow = true;
  headGroup.add(helmetShell);

  const helmetTail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 16), helmetMat);
  helmetTail.rotation.x = -Math.PI * 0.54;
  helmetTail.position.set(0, 0.14, -0.11);
  helmetTail.scale.set(1.0, 1.0, 0.65);
  headGroup.add(helmetTail);

  [-0.045, 0, 0.045].forEach((vx) => {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.12), carbonDarkMat);
    vent.position.set(vx, 0.21, -0.02);
    vent.rotation.x = -0.25;
    headGroup.add(vent);
  });

  // Curved wraparound cycling sunglasses visor
  const visorGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.044, 24, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.118, 0.02);
  headGroup.add(visor);

  // Articulated Legs (Analytical 2-bone IK from hip to pedal)
  const thighLen = 0.42;
  const shinLen = 0.41;
  const shoeGeo = createCyclingShoeGeometry();

  const makeLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.105, 0.9, -0.23);

    const thighMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, thighLen - 0.1, 6, 12),
      shortsMat
    );
    thighMesh.position.set(0, -thighLen / 2, 0);
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const shin = new THREE.Group();
    shin.position.set(0, -thighLen, 0);
    const shinMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.044, shinLen - 0.1, 6, 10),
      skinMat
    );
    shinMesh.position.set(0, -shinLen / 2, 0);
    shinMesh.castShadow = true;
    shin.add(shinMesh);

    const sockMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.039, 0.13, 10), sockMat);
    sockMesh.position.set(0, -shinLen + 0.065, 0);
    sockMesh.castShadow = true;
    shin.add(sockMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -shinLen, 0);
    const shoeMesh = new THREE.Mesh(shoeGeo, shoesMat);
    shoeMesh.position.set(0, -0.025, 0.048);
    shoeMesh.castShadow = true;
    foot.add(shoeMesh);

    const cleatSole = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.01, 0.15), carbonDarkMat);
    cleatSole.position.set(0, -0.05, 0.042);
    foot.add(cleatSole);

    shin.add(foot);
    thigh.add(shin);
    cyclistGroup.add(thigh);
    return { thigh, shin, foot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  let crankAngle = 0;
  let wheelAngle = 0;

  const solveLegIK = (
    hipPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    thigh: THREE.Group,
    shin: THREE.Group,
    foot: THREE.Group
  ) => {
    const dy = targetPos.y - hipPos.y;
    const dz = targetPos.z - hipPos.z;
    const dist = Math.min(Math.hypot(dy, dz), thighLen + shinLen - 0.015);

    const baseAngle = Math.atan2(dz, -dy);
    const cosA = THREE.MathUtils.clamp(
      (thighLen * thighLen + dist * dist - shinLen * shinLen) / (2 * thighLen * dist),
      -1,
      1
    );
    const angleA = Math.acos(cosA);

    const cosB = THREE.MathUtils.clamp(
      (thighLen * thighLen + shinLen * shinLen - dist * dist) / (2 * thighLen * shinLen),
      -1,
      1
    );
    const interiorKnee = Math.acos(cosB);

    const thighRotX = -(baseAngle + angleA);
    const shinRotX = Math.PI - interiorKnee;

    thigh.rotation.x = thighRotX;
    shin.rotation.x = shinRotX;
    foot.rotation.x = -(thighRotX + shinRotX);
  };

  const initPedalL = new THREE.Vector3(-0.12, bb.y - crankLen, bb.z);
  const initPedalR = new THREE.Vector3(0.12, bb.y + crankLen, bb.z);
  solveLegIK(leftLeg.thigh.position, initPedalL, leftLeg.thigh, leftLeg.shin, leftLeg.foot);
  solveLegIK(rightLeg.thigh.position, initPedalR, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

  let currentFrameStyle = initialCustom.frameStyle;

  return {
    root,
    bikeGroup,
    frontSteerGroup,
    frontWheelSpin,
    rearWheelSpin,
    crankGroup,
    leftPedal,
    rightPedal,
    torsoGroup,
    headGroup,
    leftThigh: leftLeg.thigh,
    leftShin: leftLeg.shin,
    leftFoot: leftLeg.foot,
    rightThigh: rightLeg.thigh,
    rightShin: rightLeg.shin,
    rightFoot: rightLeg.foot,
    boostGlowMesh,
    materials: {
      frame: frameMat,
      rim: rimMat,
      helmet: helmetMat,
      jersey: jerseyMat,
      shorts: shortsMat,
      shoes: shoesMat,
      gloves: glovesMat,
    },
    updateCustomization(custom: CyclistCustomization, club: FootballClub) {
      frameMat.color.set(custom.bikeColor);
      helmetMat.color.set(custom.helmetColor);
      shortsMat.color.set(custom.shortsColor);
      shoesMat.color.set(custom.shoesColor);
      glovesMat.color.set(custom.glovesColor);
      sockMat.color.set(custom.socksColor || '#f8fafc');
      skinMat.color.set(custom.skinTone || '#d9a07c');
      rimMat.color.set(custom.rimColor || '#1e2430');
      tireStripeMat.color.set(getTireCompoundColor(custom.tireCompound, '#a17c55'));

      const visorAppearance = getVisorAppearance(custom.visorStyle);
      visorMat.color.setHex(visorAppearance.color);
      visorMat.iridescence = visorAppearance.iridescence * 0.4;
      visorMat.metalness = visorAppearance.metalness * 0.55;
      visorMat.transparent = visorAppearance.opacity < 1;
      visorMat.opacity = visorAppearance.opacity;
      visorMat.needsUpdate = true;

      const rScale = THREE.MathUtils.clamp(custom.riderScale || 1, 0.9, 1.15);
      cyclistGroup.scale.set(rScale, 0.96 + (rScale - 1) * 0.45, rScale);

      if (custom.frameStyle !== currentFrameStyle) {
        currentFrameStyle = custom.frameStyle;
        rebuildFrameAndWheels(custom.frameStyle);
        rimMat.color.set(custom.rimColor || (custom.frameStyle === 'classic-track' ? '#d8e0ea' : '#1b2029'));
      }

      currentRaceNumber = (custom.raceNumber || raceNumber).slice(0, 3);

      const jc = custom.useClubColors
        ? {
            primary: club.primaryColor,
            secondary: club.secondaryColor,
            accent: club.accentColor,
            pattern: club.pattern,
          }
        : {
            primary: custom.jerseyPrimary,
            secondary: custom.jerseySecondary,
            accent: custom.jerseyAccent,
            pattern: custom.jerseyPattern,
          };

      const nextTex = createJerseyTexture({
        ...jc,
        clubCode: club.shortCode,
        raceNumber: currentRaceNumber,
        maxAnisotropy,
      });
      jerseyTex.dispose();
      jerseyTex = nextTex;
      jerseyMat.map = jerseyTex;
      jerseyMat.needsUpdate = true;
    },
    updateAnimation({
      dt,
      speedMps,
      steerAngle,
      leanAngle,
      isAccelerating,
      isBoosting,
      isBraking = false,
      accelPitch = 0,
      verticalY = 0,
    }) {
      contactShadow.position.y = 0.012 - verticalY;
      shadowMat.opacity = THREE.MathUtils.clamp(0.58 - verticalY * 0.14, 0.12, 0.58);

      const wheelOmega = speedMps / 0.34;
      wheelAngle += wheelOmega * dt;
      frontWheelSpin.rotation.x = wheelAngle;
      rearWheelSpin.rotation.x = wheelAngle;

      const cadenceRate = isBoosting
        ? 11.5
        : isAccelerating
          ? 7.8
          : speedMps > 0.5
            ? 2.2
            : 0;
      if (speedMps > 0.25 && cadenceRate > 0) {
        crankAngle += cadenceRate * dt;
      }
      crankGroup.rotation.x = crankAngle;
      leftPedal.rotation.x = -crankAngle;
      rightPedal.rotation.x = -crankAngle;

      const sinC = Math.sin(crankAngle);
      const cosC = Math.cos(crankAngle);

      _ikPedalL.set(-0.12, bb.y + -crankLen * cosC + 0.04, bb.z + -crankLen * sinC);
      _ikPedalR.set(0.12, bb.y + crankLen * cosC + 0.04, bb.z + crankLen * sinC);

      solveLegIK(leftLeg.thigh.position, _ikPedalL, leftLeg.thigh, leftLeg.shin, leftLeg.foot);
      solveLegIK(rightLeg.thigh.position, _ikPedalR, rightLeg.thigh, rightLeg.shin, rightLeg.foot);

      frontSteerGroup.rotation.y = THREE.MathUtils.damp(
        frontSteerGroup.rotation.y,
        steerAngle * 0.65,
        12,
        dt
      );

      bikeGroup.rotation.z = THREE.MathUtils.damp(bikeGroup.rotation.z, leanAngle, 10, dt);
      bikeGroup.rotation.x = THREE.MathUtils.damp(bikeGroup.rotation.x, accelPitch, 10, dt);

      const targetTorsoLean = isBoosting ? 0.94 : isBraking ? 0.6 : isAccelerating ? 0.78 : 0.68;
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, targetTorsoLean, 8, dt);
      torsoGroup.rotation.z = isAccelerating ? Math.sin(crankAngle) * (isBoosting ? 0.065 : 0.042) : 0;
      cyclistGroup.position.y = THREE.MathUtils.damp(
        cyclistGroup.position.y,
        isBoosting ? 0.045 + Math.abs(Math.sin(crankAngle)) * 0.02 : 0,
        10,
        dt
      );
      headGroup.rotation.x = THREE.MathUtils.damp(
        headGroup.rotation.x,
        -(targetTorsoLean - 0.14),
        8,
        dt
      );
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, steerAngle * 0.28, 8, dt);

      // Taillight intensifies under braking
      tailLightMat.emissiveIntensity = THREE.MathUtils.damp(
        tailLightMat.emissiveIntensity,
        isBraking ? 3.2 : 1.4,
        12,
        dt
      );

      const targetGlow = isBoosting ? 0.18 + Math.sin(crankAngle * 2) * 0.04 : 0;
      boostGlowMat.opacity = THREE.MathUtils.damp(boostGlowMat.opacity, targetGlow, 10, dt);
    },
    dispose() {
      shadowTex.dispose();
      jerseyTex.dispose();
      carbonTex.dispose();
      brakeDiscTex.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
