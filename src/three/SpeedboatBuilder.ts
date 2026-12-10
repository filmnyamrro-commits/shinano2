import * as THREE from 'three';
import { CyclistCustomization, FootballClub } from '../types/game';
import {
  BikeAndCyclistRig,
  getTireCompoundColor,
  getVisorAppearance,
} from './BikeAndCyclistBuilder';
import {
  createCarbonWeaveTexture,
  createContactShadowTexture,
  createJerseyTexture,
} from './textures';

function createHullProfileGeo(length: number, width: number, height: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const hl = length * 0.5;
  shape.moveTo(0, hl + 0.35);
  shape.quadraticCurveTo(hw * 0.88, hl * 0.52, hw, -hl * 0.25);
  shape.lineTo(hw * 0.92, -hl);
  shape.lineTo(-hw * 0.92, -hl);
  shape.lineTo(-hw, -hl * 0.25);
  shape.quadraticCurveTo(-hw * 0.88, hl * 0.52, 0, hl + 0.35);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createPropeller(chromeMat: THREE.Material, hubMat: THREE.Material): THREE.Group {
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.14, 12), hubMat);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);

  const bladeGeo = new THREE.BoxGeometry(0.022, 0.14, 0.068);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 3) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, chromeMat);
    blade.position.set(0, 0.09, 0);
    blade.rotation.y = 0.42;
    arm.add(blade);
    prop.add(arm);
  }
  return prop;
}

export function buildSpeedboat(
  initialCustom: CyclistCustomization,
  initialClub: FootballClub,
  raceNumber: string,
  maxAnisotropy = 4
): BikeAndCyclistRig {
  const root = new THREE.Group();
  const boatGroup = new THREE.Group();
  root.add(boatGroup);

  // Ground / Water Contact Shadow
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 4.4), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.015, 0.05);
  boatGroup.add(contactShadow);

  const primaryHex = initialCustom.useClubColors ? initialClub.primaryColor : initialCustom.bikeColor;
  const secondaryHex = initialCustom.useClubColors
    ? initialClub.secondaryColor
    : initialCustom.jerseySecondary;
  const accentHex = initialCustom.useClubColors
    ? initialClub.accentColor
    : initialCustom.jerseyAccent;
  let currentRaceNumber = (initialCustom.raceNumber || raceNumber).slice(0, 3);

  const carbonTex = createCarbonWeaveTexture(maxAnisotropy);
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x161b24,
    normalMap: carbonTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.36,
    metalness: 0.25,
    clearcoat: 0.55,
  });

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });

  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: secondaryHex,
    roughness: 0.24,
    metalness: 0.15,
    clearcoat: 0.85,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.25,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: initialCustom.rimColor || '#1e2430',
    roughness: 0.28,
    metalness: 0.72,
  });

  const stripeColor = getTireCompoundColor(initialCustom.tireCompound, accentHex);
  const hydroStripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    emissive: stripeColor,
    emissiveIntensity: 0.28,
    roughness: 0.3,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });

  let liveryTex = createJerseyTexture({
    primary: primaryHex,
    secondary: secondaryHex,
    accent: accentHex,
    pattern: initialCustom.useClubColors ? initialClub.pattern : initialCustom.jerseyPattern,
    clubCode: initialClub.shortCode,
    raceNumber: currentRaceNumber,
    maxAnisotropy,
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.36,
    metalness: 0.1,
  });

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.helmetColor,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.95,
  });

  const visorInit = getVisorAppearance(initialCustom.visorStyle);
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: visorInit.color,
    roughness: 0.08,
    metalness: visorInit.metalness * 0.55,
    iridescence: visorInit.iridescence * 0.45,
    transparent: visorInit.opacity < 1,
    opacity: visorInit.opacity,
    clearcoat: 1.0,
  });

  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1628,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.84,
    clearcoat: 1.0,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: initialCustom.shortsColor,
    roughness: 0.72,
  });
  const shoesMat = new THREE.MeshStandardMaterial({
    color: initialCustom.shoesColor,
    roughness: 0.58,
  });
  const glovesMat = new THREE.MeshStandardMaterial({
    color: initialCustom.glovesColor,
    roughness: 0.55,
  });

  // 1. Main Sculpted Catamaran Hull & Pointed Bow (+Z forward)
  const mainHull = new THREE.Mesh(createHullProfileGeo(3.25, 1.48, 0.3), hullMat);
  mainHull.position.set(0, 0.12, 0.08);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  boatGroup.add(mainHull);

  // Upper Deck Livery Cowling & Race Number Plate
  const upperDeck = new THREE.Mesh(createHullProfileGeo(2.6, 1.08, 0.16), liveryMat);
  upperDeck.position.set(0, 0.41, 0.14);
  upperDeck.castShadow = true;
  boatGroup.add(upperDeck);

  // Bow Splitter Nose Tip
  const bowTip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 10), accentMat);
  bowTip.rotation.x = Math.PI / 2;
  bowTip.scale.set(1.25, 1.0, 0.45);
  bowTip.position.set(0, 0.25, 2.02);
  bowTip.castShadow = true;
  boatGroup.add(bowTip);

  // 2. Dual Catamaran Sponsons + Wave-Piercing Hydro Stripes
  [-0.64, 0.64].forEach((sx) => {
    const sponson = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 3.1), secondaryMat);
    sponson.position.set(sx, 0.19, -0.02);
    sponson.castShadow = true;
    boatGroup.add(sponson);

    const sponsonNose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 8), secondaryMat);
    sponsonNose.rotation.x = Math.PI / 2;
    sponsonNose.position.set(sx, 0.19, 1.86);
    sponsonNose.castShadow = true;
    boatGroup.add(sponsonNose);

    const hullStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 2.95), hydroStripeMat);
    hullStripe.position.set(sx + (sx > 0 ? 0.16 : -0.16), 0.26, 0.05);
    boatGroup.add(hullStripe);

    const sideStabilizer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.88), carbonMat);
    sideStabilizer.position.set(sx + (sx > 0 ? 0.14 : -0.14), 0.34, -0.45);
    sideStabilizer.rotation.z = sx > 0 ? -0.18 : 0.18;
    boatGroup.add(sideStabilizer);
  });

  // 3. Aero Rear Deck Wing & Intake Scoop (-Z)
  const wingPylonL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.26), carbonMat);
  wingPylonL.position.set(-0.46, 0.68, -1.24);
  boatGroup.add(wingPylonL);

  const wingPylonR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.26), carbonMat);
  wingPylonR.position.set(0.46, 0.68, -1.24);
  boatGroup.add(wingPylonR);

  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.32), secondaryMat);
  rearWing.position.set(0, 0.88, -1.28);
  rearWing.rotation.x = 0.12;
  rearWing.castShadow = true;
  boatGroup.add(rearWing);

  [-0.72, 0.72].forEach((ex) => {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.42), accentMat);
    endplate.position.set(ex, 0.85, -1.28);
    endplate.castShadow = true;
    boatGroup.add(endplate);
  });

  const airIntake = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.62), hullMat);
  airIntake.position.set(0, 0.65, -0.68);
  airIntake.castShadow = true;
  boatGroup.add(airIntake);

  // 4. Open Fighter Cockpit, Windscreen, Pilot & Helm
  const cockpitTub = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.78), carbonMat);
  cockpitTub.position.set(0, 0.56, 0.06);
  boatGroup.add(cockpitTub);

  const windscreen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 0.24, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
    canopyGlassMat
  );
  windscreen.position.set(0, 0.69, 0.28);
  windscreen.rotation.x = 0.45;
  boatGroup.add(windscreen);

  const pilotShoulders = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.095, 0.2, 8, 14),
    liveryMat
  );
  pilotShoulders.rotation.z = Math.PI / 2;
  pilotShoulders.position.set(0, 0.63, -0.02);
  boatGroup.add(pilotShoulders);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.02);
  const initScale = 0.95 + (THREE.MathUtils.clamp(initialCustom.riderScale || 1, 0.9, 1.15) - 1) * 0.5;
  headGroup.scale.setScalar(initScale);
  boatGroup.add(headGroup);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 18), helmetMat);
  helmet.scale.set(0.95, 0.96, 1.12);
  helmet.castShadow = true;
  headGroup.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.134, 0.134, 0.06, 22, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
    visorMat
  );
  visor.position.set(0, 0.014, 0.018);
  headGroup.add(visor);

  const helmGroup = new THREE.Group();
  helmGroup.position.set(0, 0.66, 0.24);
  helmGroup.rotation.x = -0.35;
  boatGroup.add(helmGroup);

  const helmWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), glovesMat);
  helmGroup.add(helmWheel);

  // 5. Twin Rear Outboard / Turbine Drives, Rudder Assembly & Spinning Propellers
  const frontSteerGroup = new THREE.Group();
  frontSteerGroup.position.set(0, 0.26, -1.62);
  boatGroup.add(frontSteerGroup);

  const propLeftSpin = createPropeller(chromeMat, trimMat);
  propLeftSpin.position.set(-0.34, -0.1, -0.2);
  frontSteerGroup.add(propLeftSpin);

  const propRightSpin = createPropeller(chromeMat, trimMat);
  propRightSpin.position.set(0.34, -0.1, -0.2);
  frontSteerGroup.add(propRightSpin);

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  [-0.34, 0.34].forEach((px) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.44), hullMat);
    pod.position.set(px, 0.16, 0);
    pod.castShadow = true;
    frontSteerGroup.add(pod);

    const lowerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.26), trimMat);
    lowerUnit.position.set(px, -0.06, -0.02);
    frontSteerGroup.add(lowerUnit);

    const rudderBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.18), chromeMat);
    rudderBlade.position.set(px, -0.14, -0.12);
    frontSteerGroup.add(rudderBlade);

    const exhaustRing = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 14), chromeMat);
    exhaustRing.rotation.x = Math.PI / 2;
    exhaustRing.position.set(px, 0.14, -0.22);
    frontSteerGroup.add(exhaustRing);
  });

  const sternBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.05), tailLightMat);
  sternBeacon.position.set(0, 0.52, -1.52);
  boatGroup.add(sternBeacon);

  // 6. Hydro-Jet Boost Wake Glow Cones
  const boostGlowGeo = new THREE.ConeGeometry(0.56, 1.55, 18, 1, true);
  boostGlowGeo.rotateX(-Math.PI / 2);
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const boostGlowMesh = new THREE.Mesh(boostGlowGeo, boostGlowMat);
  boostGlowMesh.position.set(0, 0.28, -2.28);
  boatGroup.add(boostGlowMesh);

  const emptyGroup = new THREE.Group();
  let propAngle = 0;

  return {
    root,
    bikeGroup: boatGroup,
    frontSteerGroup,
    frontWheelSpin: propLeftSpin,
    rearWheelSpin: propRightSpin,
    crankGroup: emptyGroup,
    leftPedal: emptyGroup,
    rightPedal: emptyGroup,
    torsoGroup: emptyGroup,
    headGroup,
    leftThigh: emptyGroup,
    leftShin: emptyGroup,
    leftFoot: emptyGroup,
    rightThigh: emptyGroup,
    rightShin: emptyGroup,
    rightFoot: emptyGroup,
    boostGlowMesh,
    materials: {
      frame: hullMat,
      rim: trimMat,
      helmet: helmetMat,
      jersey: liveryMat,
      shorts: shortsMat,
      shoes: shoesMat,
      gloves: glovesMat,
    },
    updateCustomization(custom: CyclistCustomization, club: FootballClub) {
      const nextPrimary = custom.useClubColors ? club.primaryColor : custom.bikeColor;
      const nextSecondary = custom.useClubColors ? club.secondaryColor : custom.jerseySecondary;
      const nextAccent = custom.useClubColors ? club.accentColor : custom.jerseyAccent;

      hullMat.color.set(nextPrimary);
      secondaryMat.color.set(nextSecondary);
      accentMat.color.set(nextAccent);
      accentMat.emissive.set(nextAccent);
      helmetMat.color.set(custom.helmetColor);
      trimMat.color.set(custom.rimColor || '#1e2430');
      shortsMat.color.set(custom.shortsColor);
      shoesMat.color.set(custom.shoesColor);
      glovesMat.color.set(custom.glovesColor);

      const stripeHex = getTireCompoundColor(custom.tireCompound, nextAccent);
      hydroStripeMat.color.set(stripeHex);
      hydroStripeMat.emissive.set(stripeHex);

      const nextVisor = getVisorAppearance(custom.visorStyle);
      visorMat.color.setHex(nextVisor.color);
      visorMat.iridescence = nextVisor.iridescence * 0.45;
      visorMat.metalness = nextVisor.metalness * 0.55;
      visorMat.transparent = nextVisor.opacity < 1;
      visorMat.opacity = nextVisor.opacity;
      visorMat.needsUpdate = true;

      const dScale = 0.95 + (THREE.MathUtils.clamp(custom.riderScale || 1, 0.9, 1.15) - 1) * 0.5;
      headGroup.scale.setScalar(dScale);
      pilotShoulders.scale.setScalar(dScale);

      currentRaceNumber = (custom.raceNumber || raceNumber).slice(0, 3);
      const nextTex = createJerseyTexture({
        primary: nextPrimary,
        secondary: nextSecondary,
        accent: nextAccent,
        pattern: custom.useClubColors ? club.pattern : custom.jerseyPattern,
        clubCode: club.shortCode,
        raceNumber: currentRaceNumber,
        maxAnisotropy,
      });
      liveryTex.dispose();
      liveryTex = nextTex;
      liveryMat.map = liveryTex;
      liveryMat.needsUpdate = true;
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
      contactShadow.position.y = 0.015 - verticalY;
      shadowMat.opacity = THREE.MathUtils.clamp(0.52 - verticalY * 0.12, 0.12, 0.52);

      // Counter-rotating twin marine propellers
      const propSpeed = Math.max(8, speedMps * 1.45 + (isAccelerating ? 12 : 0) + (isBoosting ? 24 : 0));
      propAngle += propSpeed * dt;
      propLeftSpin.rotation.z = propAngle;
      propRightSpin.rotation.z = -propAngle;

      // Steer twin rear outboards & cockpit helm wheel
      const rudderYaw = -steerAngle * 0.45;
      frontSteerGroup.rotation.y = THREE.MathUtils.damp(frontSteerGroup.rotation.y, rudderYaw, 14, dt);
      helmGroup.rotation.z = THREE.MathUtils.damp(helmGroup.rotation.z, -steerAngle * 0.65, 14, dt);

      // Planing hull pitch-up on throttle + hydroplane banking into turns
      const planingPitch =
        (isAccelerating ? -0.045 : 0) + (isBoosting ? -0.035 : 0) - accelPitch * 0.45;
      boatGroup.rotation.x = THREE.MathUtils.damp(boatGroup.rotation.x, planingPitch, 10, dt);
      boatGroup.rotation.z = THREE.MathUtils.damp(boatGroup.rotation.z, -leanAngle * 0.14, 10, dt);

      tailLightMat.emissiveIntensity = THREE.MathUtils.damp(
        tailLightMat.emissiveIntensity,
        isBraking ? 2.4 : isBoosting ? 2.0 : 1.1,
        14,
        dt
      );

      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, steerAngle * 0.35, 10, dt);
      boostGlowMat.opacity = THREE.MathUtils.damp(boostGlowMat.opacity, isBoosting ? 0.34 : 0, 10, dt);
    },
    dispose() {
      shadowTex.dispose();
      liveryTex.dispose();
      carbonTex.dispose();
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
