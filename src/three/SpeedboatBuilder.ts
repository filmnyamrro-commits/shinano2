import * as THREE from 'three';
import { CyclistCustomization, FootballClub } from '../types/game';
import { BikeAndCyclistRig, getVisorAppearance } from './BikeAndCyclistBuilder';
import {
  createCarbonWeaveTexture,
  createContactShadowTexture,
  createF1DashTexture,
  createJerseyTexture,
} from './textures';

function createHullDeckProfile(): THREE.ExtrudeGeometry {
  // Side-elevation silhouette of an offshore racing powerboat (+X -> +Z forward after rotateY)
  const shape = new THREE.Shape();
  shape.moveTo(-1.68, 0.14); // Transom stern bottom
  shape.lineTo(0.85, 0.12); // Flat planing keel pad
  shape.lineTo(1.88, 0.24); // Bow deadrise sweep
  shape.lineTo(2.42, 0.44); // Razor bow nose tip
  shape.quadraticCurveTo(2.36, 0.52, 1.95, 0.56); // Sleek foredeck nose bevel
  shape.lineTo(0.55, 0.62); // Foredeck rise to cockpit cowl
  shape.lineTo(0.05, 0.64); // Cockpit opening rim
  shape.lineTo(-0.46, 0.72); // Aero headrest fairing crest
  shape.quadraticCurveTo(-1.05, 0.69, -1.66, 0.52); // Rear twin-engine sunpad cowling
  shape.lineTo(-1.72, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.98,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.translate(0, 0, -0.49);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function createBowFairingGeometry(): THREE.ExtrudeGeometry {
  // Narrow tapered nose cone extending forward into a sharp V-prow
  const shape = new THREE.Shape();
  shape.moveTo(0.45, 0.15);
  shape.lineTo(2.58, 0.45);
  shape.lineTo(2.25, 0.53);
  shape.lineTo(0.45, 0.63);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.22);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function createSponsonGeometry(): THREE.ExtrudeGeometry {
  // Side catamaran sponson / chine pod along port & starboard flanks
  const shape = new THREE.Shape();
  shape.moveTo(-1.62, 0.13);
  shape.lineTo(1.22, 0.14);
  shape.quadraticCurveTo(1.52, 0.26, 1.24, 0.36);
  shape.lineTo(-1.58, 0.39);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.12);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function buildSpeedboat(
  custom: CyclistCustomization,
  club: FootballClub,
  raceNumber = '01',
  maxAnisotropy = 4
): BikeAndCyclistRig {
  const root = new THREE.Group();
  const boatGroup = new THREE.Group();
  root.add(boatGroup);

  const primaryHex = custom.useClubColors ? club.primaryColor : custom.jerseyPrimary;
  const secondaryHex = custom.useClubColors ? club.secondaryColor : custom.jerseySecondary;
  const accentHex = custom.useClubColors ? club.accentColor : custom.jerseyAccent;
  let currentRaceNumber = (custom.raceNumber || raceNumber).slice(0, 3);

  const shadowTex = createContactShadowTexture();
  let liveryTex = createJerseyTexture({
    primary: primaryHex,
    secondary: secondaryHex,
    accent: accentHex,
    pattern: custom.useClubColors ? club.pattern : custom.jerseyPattern,
    clubCode: club.shortCode,
    raceNumber: currentRaceNumber,
    maxAnisotropy,
  });
  const carbonTex = createCarbonWeaveTexture();
  const dashTex = createF1DashTexture();

  // Soft water shadow & whitewater wake contact plane underneath the hull
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 5.2), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, 0.15);
  root.add(contactShadow);

  // Materials
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    metalness: 0.35,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const hullBottomMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.35,
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.25,
    metalness: 0.22,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    map: carbonTex,
    roughness: 0.4,
    metalness: 0.32,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.rimColor || accentHex),
    metalness: 0.85,
    roughness: 0.18,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(custom.helmetColor || '#ffffff'),
    metalness: 0.22,
    roughness: 0.16,
    clearcoat: 0.9,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.55,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.shortsColor || '#0f172a'),
    roughness: 0.7,
  });
  const shoesMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.shoesColor || '#f8fafc'),
    roughness: 0.5,
  });
  const glovesMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.glovesColor || accentHex),
    roughness: 0.5,
  });

  const visorApp = getVisorAppearance(custom.visorStyle);
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: visorApp.color,
    metalness: visorApp.metalness * 0.55,
    roughness: 0.08,
    clearcoat: 1.0,
    iridescence: visorApp.iridescence * 0.4,
    transparent: visorApp.opacity < 1,
    opacity: visorApp.opacity,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    metalness: 0.25,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });

  // 1. Main Sculpted Racing Hull + Tapered Bow Prow
  const mainHull = new THREE.Mesh(createHullDeckProfile(), frameMat);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  boatGroup.add(mainHull);

  const bowProw = new THREE.Mesh(createBowFairingGeometry(), frameMat);
  bowProw.castShadow = true;
  boatGroup.add(bowProw);

  // Lower dark V-keel & chine rails
  const keelMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 3.65), hullBottomMat);
  keelMesh.position.set(0, 0.11, 0.2);
  boatGroup.add(keelMesh);

  // Side catamaran sponsons (port & starboard)
  const leftSponson = new THREE.Mesh(createSponsonGeometry(), liveryMat);
  leftSponson.position.set(-0.56, 0, 0);
  leftSponson.castShadow = true;
  boatGroup.add(leftSponson);

  const rightSponson = new THREE.Mesh(createSponsonGeometry(), liveryMat);
  rightSponson.position.set(0.56, 0, 0);
  rightSponson.castShadow = true;
  boatGroup.add(rightSponson);

  // Rub-rail metallic accents along sponsons
  [-0.7, 0.7].forEach((xSide) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 2.72), rimMat);
    rail.position.set(xSide, 0.28, -0.15);
    boatGroup.add(rail);
  });

  // Top racing deck livery hood + rear engine hatch stripe
  const foreDeckPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 1.52), liveryMat);
  foreDeckPanel.position.set(0, 0.62, 1.05);
  foreDeckPanel.rotation.x = 0.05;
  boatGroup.add(foreDeckPanel);

  const engineHatch = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 1.05), liveryMat);
  engineHatch.position.set(0, 0.66, -1.04);
  engineHatch.rotation.x = -0.11;
  boatGroup.add(engineHatch);

  // Twin rear stabilizer fins on the cowling
  [-0.38, 0.38].forEach((xSide) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.72), rimMat);
    fin.position.set(xSide, 0.73, -1.28);
    fin.rotation.z = xSide < 0 ? 0.16 : -0.16;
    boatGroup.add(fin);
  });

  // 2. Wraparound Aero Canopy / Windshield & Cockpit Tub
  const cockpitTub = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.85), carbonMat);
  cockpitTub.position.set(0, 0.56, -0.14);
  boatGroup.add(cockpitTub);

  const windshield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.48, 0.44, 24, 1, true, -Math.PI * 0.46, Math.PI * 0.92),
    canopyMat
  );
  windshield.position.set(0, 0.75, 0.18);
  windshield.rotation.x = 0.42;
  boatGroup.add(windshield);

  const canopyArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.032, 10, 24, Math.PI),
    carbonMat
  );
  canopyArch.position.set(0, 0.67, 0.06);
  canopyArch.rotation.x = 0.35;
  boatGroup.add(canopyArch);

  // Digital marine helm dash + steering wheel
  const dashPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.06),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  dashPanel.position.set(0, 0.71, 0.22);
  dashPanel.rotation.x = -0.35;
  boatGroup.add(dashPanel);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.69, 0.14);
  steeringWheel.rotation.x = -0.3;
  const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 10, 24), rimMat);
  const helmHub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 12), carbonMat);
  helmHub.rotation.x = Math.PI / 2;
  const helmSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.018), carbonMat);
  steeringWheel.add(helmRim, helmHub, helmSpoke);
  boatGroup.add(steeringWheel);

  // 3. Cockpit Pilot (Head, Visor, Shoulders, Hands on Wheel)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.64, -0.18);
  boatGroup.add(torsoGroup);

  const pilotShoulders = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.24), jerseyMat);
  pilotShoulders.position.set(0, 0.08, 0);
  torsoGroup.add(pilotShoulders);

  [-0.2, 0.2].forEach((xSide) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.32, 10), jerseyMat);
    arm.position.set(xSide * 0.75, 0.05, 0.15);
    arm.rotation.x = Math.PI / 2.4;
    arm.rotation.z = xSide < 0 ? -0.25 : 0.25;
    torsoGroup.add(arm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), glovesMat);
    glove.position.set(xSide * 0.48, 0.04, 0.28);
    torsoGroup.add(glove);
  });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.31, -0.02);
  torsoGroup.add(headGroup);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), helmetMat);
  helmetShell.scale.set(0.94, 0.96, 1.12);
  helmetShell.castShadow = true;
  headGroup.add(helmetShell);

  const visorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 18, 12, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.28, Math.PI * 0.35),
    visorMat
  );
  visorMesh.rotation.y = Math.PI / 2;
  visorMesh.position.set(0, 0.01, 0.035);
  headGroup.add(visorMesh);

  // 4. Twin Rear Outboard Racing Motors + Spinning Props + Boost Water Jets
  const outboardPivot = new THREE.Group();
  outboardPivot.position.set(0, 0.42, -1.72);
  boatGroup.add(outboardPivot);

  const propSpinLeft = new THREE.Group();
  const propSpinRight = new THREE.Group();
  const boostJetCones: THREE.Mesh[] = [];
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  [-0.26, 0.26].forEach((xOff, idx) => {
    const motorPod = new THREE.Group();
    motorPod.position.set(xOff, 0, 0);

    const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.36), frameMat);
    cowling.position.set(0, 0.12, -0.08);
    cowling.castShadow = true;
    motorPod.add(cowling);

    const cowlStripe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.08, 0.37), rimMat);
    cowlStripe.position.set(0, 0.2, -0.08);
    motorPod.add(cowlStripe);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.16), hullBottomMat);
    leg.position.set(0, -0.18, -0.06);
    motorPod.add(leg);

    const torpedo = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.24, 12), rimMat);
    torpedo.rotation.x = Math.PI / 2;
    torpedo.position.set(0, -0.34, -0.08);
    motorPod.add(torpedo);

    const propSpin = idx === 0 ? propSpinLeft : propSpinRight;
    propSpin.position.set(0, -0.34, -0.22);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.025), rimMat);
      blade.rotation.z = (b * Math.PI * 2) / 3;
      blade.rotation.y = 0.45;
      blade.position.y = Math.cos(blade.rotation.z) * 0.05;
      blade.position.x = -Math.sin(blade.rotation.z) * 0.05;
      propSpin.add(blade);
    }
    motorPod.add(propSpin);

    // Hydro-boost rooster-tail cone
    const jetCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.5, 14), boostGlowMat);
    jetCone.rotation.x = -Math.PI / 2 + 0.18;
    jetCone.position.set(0, -0.1, -0.95);
    motorPod.add(jetCone);
    boostJetCones.push(jetCone);

    outboardPivot.add(motorPod);
  });

  // Whitewater bow & stern wake foam skirt
  const wakeSkirtMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const wakeSkirt = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.18, 24), wakeSkirtMat);
  wakeSkirt.rotation.x = -Math.PI / 2;
  wakeSkirt.scale.set(0.85, 2.25, 1);
  wakeSkirt.position.set(0, 0.03, -0.25);
  boatGroup.add(wakeSkirt);

  const dummyGroup = () => new THREE.Group();
  const boostGlowMesh = boostJetCones[0];

  const pilotScale = THREE.MathUtils.clamp(custom.riderScale || 1, 0.9, 1.15);
  headGroup.scale.setScalar(0.95 + (pilotScale - 1) * 0.5);

  let propAngle = 0;
  let hullTime = 0;

  return {
    root,
    bikeGroup: boatGroup,
    frontSteerGroup: outboardPivot,
    frontWheelSpin: propSpinLeft,
    rearWheelSpin: propSpinRight,
    crankGroup: dummyGroup(),
    leftPedal: dummyGroup(),
    rightPedal: dummyGroup(),
    torsoGroup,
    headGroup,
    leftThigh: dummyGroup(),
    leftShin: dummyGroup(),
    leftFoot: dummyGroup(),
    rightThigh: dummyGroup(),
    rightShin: dummyGroup(),
    rightFoot: dummyGroup(),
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
    updateCustomization(nextCustom: CyclistCustomization, nextClub: FootballClub) {
      const nextPrimary = nextCustom.useClubColors ? nextClub.primaryColor : nextCustom.jerseyPrimary;
      const nextSecondary = nextCustom.useClubColors ? nextClub.secondaryColor : nextCustom.jerseySecondary;
      const nextAccent = nextCustom.useClubColors ? nextClub.accentColor : nextCustom.jerseyAccent;

      frameMat.color.set(nextPrimary);
      rimMat.color.set(nextCustom.rimColor || nextAccent);
      helmetMat.color.set(nextCustom.helmetColor || '#ffffff');
      glovesMat.color.set(nextCustom.glovesColor || nextAccent);

      const nextVisor = getVisorAppearance(nextCustom.visorStyle);
      visorMat.color.setHex(nextVisor.color);
      visorMat.iridescence = nextVisor.iridescence * 0.4;
      visorMat.metalness = nextVisor.metalness * 0.55;
      visorMat.transparent = nextVisor.opacity < 1;
      visorMat.opacity = nextVisor.opacity;
      visorMat.needsUpdate = true;

      const dScale = 0.95 + (THREE.MathUtils.clamp(nextCustom.riderScale || 1, 0.9, 1.15) - 1) * 0.5;
      headGroup.scale.setScalar(dScale);

      currentRaceNumber = (nextCustom.raceNumber || raceNumber).slice(0, 3);
      const nextTex = createJerseyTexture({
        primary: nextPrimary,
        secondary: nextSecondary,
        accent: nextAccent,
        pattern: nextCustom.useClubColors ? nextClub.pattern : nextCustom.jerseyPattern,
        clubCode: nextClub.shortCode,
        raceNumber: currentRaceNumber,
        maxAnisotropy,
      });
      liveryTex.dispose();
      liveryTex = nextTex;
      liveryMat.map = liveryTex;
      liveryMat.needsUpdate = true;
      jerseyMat.map = liveryTex;
      jerseyMat.needsUpdate = true;
    },
    updateAnimation({
      dt,
      speedMps,
      steerAngle,
      leanAngle,
      isBoosting,
      accelPitch = 0,
      verticalY = 0,
    }) {
      hullTime += dt;
      contactShadow.position.y = 0.02 - verticalY;
      shadowMat.opacity = THREE.MathUtils.clamp(0.55 - verticalY * 0.14, 0.12, 0.55);

      // Twin propellers spin furiously proportional to throttle/speed
      const propOmega = 8 + speedMps * 1.45;
      propAngle += propOmega * dt;
      propSpinLeft.rotation.z = propAngle;
      propSpinRight.rotation.z = -propAngle;

      // Steer outboard motors & helm wheel together
      const steerYaw = steerAngle * 0.42;
      outboardPivot.rotation.y = THREE.MathUtils.damp(outboardPivot.rotation.y, -steerYaw, 12, dt);
      steeringWheel.rotation.z = THREE.MathUtils.damp(steeringWheel.rotation.z, -steerYaw * 0.95, 14, dt);

      // Hydro-planing wave chop + bow trim lift at high speed
      const speedNorm = THREE.MathUtils.clamp(speedMps / 111.12, 0, 1);
      const chopBob =
        verticalY <= 0.08
          ? Math.sin(hullTime * (5 + speedNorm * 14)) * (0.015 + speedNorm * 0.028)
          : 0;
      const planingLift = speedNorm * 0.065;
      boatGroup.position.y = chopBob + planingLift;

      // Inward banking roll + nose-up planing pitch
      const rollTarget = -leanAngle * 0.24;
      const pitchTarget = -speedNorm * 0.055 + accelPitch * 0.45;
      boatGroup.rotation.z = THREE.MathUtils.damp(boatGroup.rotation.z, rollTarget, 9, dt);
      boatGroup.rotation.x = THREE.MathUtils.damp(boatGroup.rotation.x, pitchTarget, 9, dt);

      // Pilot helmet looks slightly into corner
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, steerAngle * 0.3, 10, dt);

      // Wake skirt visibility scales with water speed
      wakeSkirtMat.opacity =
        verticalY > 0.25 ? 0 : THREE.MathUtils.clamp(0.08 + speedNorm * 0.52 + (isBoosting ? 0.25 : 0), 0, 0.85);
      wakeSkirt.scale.set(0.8 + speedNorm * 0.4, 2.0 + speedNorm * 1.15, 1);

      // Hydro-boost rooster-tail plasma glow
      const targetGlow = isBoosting ? 0.55 : speedNorm > 0.65 ? 0.16 : 0;
      boostGlowMat.opacity = THREE.MathUtils.damp(boostGlowMat.opacity, targetGlow, 10, dt);
    },
    dispose() {
      shadowTex.dispose();
      liveryTex.dispose();
      carbonTex.dispose();
      dashTex.dispose();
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
