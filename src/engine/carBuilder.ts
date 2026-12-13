import * as THREE from 'three';
import { CarCustomization, CarSpec, RimStyle } from '../types/game';
import { createPlateTexture, ProceduralTextureSet } from './textures';

export interface BuiltCar {
  root: THREE.Group;
  bodyRig: THREE.Group;
  hoodPivot: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  steeringWheelPivot: THREE.Group;
  cockpitAnchor: THREE.Object3D;
  hoodCamAnchor: THREE.Object3D;
  wheelKnuckles: [THREE.Group, THREE.Group]; // FL, FR
  wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, RL, RR
  rimGroups: THREE.Group[];
  headlightSpots: THREE.SpotLight[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  isScissorDoor: boolean;
  updateAppearance: (
    cust: CarCustomization,
    headlightsOn: boolean,
    braking: boolean,
    doorsFactor: number,
    hoodFactor: number,
    steerAngle: number
  ) => void;
  dispose: () => void;
}

function buildExtrudedProfile(
  points: Array<[number, number]>,
  width: number,
  bevelSize = 0.04
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevelSize * 2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
  });
  // Center along Z (which becomes car width X after rotation)
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  // Rotate so length is along Z (+Z forward) and height is along Y
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createRimMesh(
  style: RimStyle,
  radius: number,
  width: number,
  rimMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const innerR = radius * 0.64;

  // Outer lip ring
  const lipGeo = new THREE.TorusGeometry(innerR, 0.02, 10, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  group.add(lip);

  // Center hub
  const hubGeo = new THREE.CylinderGeometry(innerR * 0.25, innerR * 0.28, width * 0.55, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  group.add(hub);

  if (style === 'stock') {
    const discGeo = new THREE.CylinderGeometry(innerR * 0.94, innerR * 0.94, width * 0.3, 18);
    discGeo.rotateZ(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, darkMat);
    group.add(disc);
    for (let i = 0; i < 6; i++) {
      const spokeGeo = new THREE.BoxGeometry(width * 0.42, 0.038, innerR * 0.88);
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (i / 6) * Math.PI * 2;
      group.add(spoke);
    }
  } else if (style === 'sport5') {
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(width * 0.45, 0.044, innerR * 0.92);
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(0, Math.sin(angle) * innerR * 0.44, Math.cos(angle) * innerR * 0.44);
      spoke.rotation.x = -angle + Math.PI / 2;
      group.add(spoke);
    }
  } else if (style === 'mesh') {
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(width * 0.44, 0.022, innerR * 0.95);
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(0, Math.sin(angle) * innerR * 0.44, Math.cos(angle) * innerR * 0.44);
      spoke.rotation.x = -angle + Math.PI / 2 + (i % 2 === 0 ? 0.24 : -0.24);
      group.add(spoke);
    }
  } else {
    // deepDish
    const barrelGeo = new THREE.CylinderGeometry(innerR * 0.96, innerR * 0.96, width * 0.85, 22, 1, true);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, rimMat);
    group.add(barrel);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(width * 0.35, 0.05, innerR * 0.88);
      const spoke = new THREE.Mesh(spokeGeo, darkMat);
      spoke.position.set(0, Math.sin(angle) * innerR * 0.42, Math.cos(angle) * innerR * 0.42);
      spoke.rotation.x = -angle + Math.PI / 2;
      group.add(spoke);
    }
  }

  return group;
}

export function buildProceduralCar(
  spec: CarSpec,
  customization: CarCustomization,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltCar {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const halfL = L / 2;
  const halfW = W / 2;
  const wr = spec.wheelRadius;
  const ww = spec.wheelWidth;
  const baseClearance = spec.groundClearance;

  // Materials
  const baseColor = new THREE.Color(customization.paintColor || spec.defaultColor);
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: baseColor.clone(),
      metalness: spec.origin === 'foreign' ? 0.78 : 0.45,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.35,
    })
  );

  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.72,
      metalness: 0.15,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.94,
    })
  );

  const cabinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e222a,
      roughness: 0.85,
      metalness: 0.05,
    })
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.origin === 'foreign' ? 0x261c1a : 0x2a2e38,
      roughness: 0.82,
      metalness: 0.05,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      metalness: 0.05,
      roughness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.28,
      transmission: isSoftwareGl ? 0 : 0.45,
      ior: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14161a,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(customization.rimColor),
      roughness: 0.2,
      metalness: 0.88,
    })
  );

  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.origin === 'foreign' ? 0xef4444 : 0x64748b,
      roughness: 0.35,
      metalness: 0.4,
    })
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.8,
      roughness: 0.1,
      metalness: 0.2,
    })
  );

  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xdc2626,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    })
  );

  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xff1a1a,
      emissiveIntensity: 0.4,
      roughness: 0.15,
    })
  );

  // Contact shadow on ground
  const shadowGeo = track(new THREE.PlaneGeometry(W * 1.45, L * 1.18));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.018;
  root.add(contactShadow);

  // Underbody chassis plate
  const beltY = baseClearance + (spec.bodyStyle === 'supercar' ? 0.34 : 0.44);
  const roofY = H;
  const chassisGeo = track(new THREE.BoxGeometry(W * 0.88, 0.14, L * 0.92));
  const chassis = new THREE.Mesh(chassisGeo, trimMat);
  chassis.position.set(0, baseClearance + 0.09, 0);
  chassis.castShadow = true;
  bodyRig.add(chassis);

  // Sculpted lower body hull (along Z: -halfL is rear, +halfL is front)
  let lowerProfile: Array<[number, number]> = [];
  if (spec.bodyStyle === 'supercar') {
    lowerProfile = [
      [-halfL, baseClearance + 0.12],
      [-halfL + 0.1, beltY + 0.08],
      [halfL * 0.28, beltY + 0.04],
      [halfL - 0.12, baseClearance + 0.22],
      [halfL, baseClearance + 0.06],
      [halfL - 0.15, baseClearance + 0.04],
      [-halfL + 0.1, baseClearance + 0.05],
    ];
  } else if (spec.bodyStyle === 'pickup') {
    lowerProfile = [
      [-halfL, baseClearance + 0.1],
      [-halfL, beltY + 0.08],
      [halfL * 0.35, beltY + 0.06],
      [halfL - 0.06, beltY - 0.06],
      [halfL, baseClearance + 0.12],
      [-halfL + 0.05, baseClearance + 0.06],
    ];
  } else {
    lowerProfile = [
      [-halfL, baseClearance + 0.1],
      [-halfL + 0.05, beltY + 0.05],
      [halfL * 0.36, beltY + 0.02],
      [halfL - 0.06, beltY - 0.09],
      [halfL, baseClearance + 0.12],
      [-halfL + 0.06, baseClearance + 0.05],
    ];
  }

  const lowerHullGeo = track(buildExtrudedProfile(lowerProfile, W * 0.98, 0.045));
  const lowerHull = new THREE.Mesh(lowerHullGeo, paintMat);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyRig.add(lowerHull);

  // Upper Cabin Greenhouse (with hollow feel via roof pillars & glass panels)
  const cabRearZ =
    spec.bodyStyle === 'hatchback' || spec.bodyStyle === 'crossover'
      ? -halfL * 0.84
      : spec.bodyStyle === 'pickup'
        ? -halfL * 0.08
        : spec.bodyStyle === 'supercar'
          ? -halfL * 0.45
          : -halfL * 0.62;
  const cabFrontZ =
    spec.bodyStyle === 'supercar' ? halfL * 0.38 : halfL * 0.34;
  const cabTopRearZ =
    spec.bodyStyle === 'hatchback' || spec.bodyStyle === 'crossover'
      ? -halfL * 0.68
      : spec.bodyStyle === 'pickup'
        ? -halfL * 0.05
        : -halfL * 0.42;
  const cabTopFrontZ = spec.bodyStyle === 'supercar' ? halfL * 0.12 : halfL * 0.12;

  const cabW = W * (spec.bodyStyle === 'supercar' ? 0.78 : 0.84);
  const pillarThick = 0.065;

  // Roof cap
  const roofLen = cabTopFrontZ - cabTopRearZ;
  const roofGeo = track(new THREE.BoxGeometry(cabW, 0.065, roofLen));
  const roofMesh = new THREE.Mesh(
    roofGeo,
    spec.id === 'quick' ? trimMat : paintMat
  );
  roofMesh.position.set(0, roofY - 0.032, (cabTopFrontZ + cabTopRearZ) / 2);
  roofMesh.castShadow = true;
  bodyRig.add(roofMesh);

  // Roof rack if applicable
  if (spec.hasRoofRack) {
    [-cabW * 0.4, cabW * 0.4].forEach((rx) => {
      const railGeo = track(new THREE.BoxGeometry(0.04, 0.045, roofLen * 0.82));
      const rail = new THREE.Mesh(railGeo, trimMat);
      rail.position.set(rx, roofY + 0.02, (cabTopFrontZ + cabTopRearZ) / 2);
      bodyRig.add(rail);
    });
  }

  // A-pillars & C-pillars
  const pillarH = roofY - beltY;
  const aAngle = Math.atan2(cabFrontZ - cabTopFrontZ, pillarH);
  const cAngle = Math.atan2(cabTopRearZ - cabRearZ, pillarH);
  const aLen = Math.hypot(cabFrontZ - cabTopFrontZ, pillarH);
  const cLen = Math.hypot(cabTopRearZ - cabRearZ, pillarH);

  [-1, 1].forEach((side) => {
    const px = side * (cabW / 2 - pillarThick / 2);
    const aGeo = track(new THREE.BoxGeometry(pillarThick, aLen, pillarThick));
    const aPillar = new THREE.Mesh(aGeo, trimMat);
    aPillar.position.set(px, beltY + pillarH / 2, (cabFrontZ + cabTopFrontZ) / 2);
    aPillar.rotation.x = aAngle;
    bodyRig.add(aPillar);

    const cGeo = track(new THREE.BoxGeometry(pillarThick * 1.4, cLen, pillarThick * 1.4));
    const cPillar = new THREE.Mesh(cGeo, paintMat);
    cPillar.position.set(px, beltY + pillarH / 2, (cabRearZ + cabTopRearZ) / 2);
    cPillar.rotation.x = -cAngle;
    bodyRig.add(cPillar);
  });

  // Front windshield glass
  const wsGeo = track(new THREE.PlaneGeometry(cabW - 0.06, aLen * 0.96));
  const ws = new THREE.Mesh(wsGeo, glassMat);
  ws.position.set(0, beltY + pillarH / 2, (cabFrontZ + cabTopFrontZ) / 2);
  ws.rotation.x = -Math.PI / 2 + aAngle;
  ws.renderOrder = 4;
  bodyRig.add(ws);

  // Rear window glass
  const rwGeo = track(new THREE.PlaneGeometry(cabW - 0.08, cLen * 0.92));
  const rw = new THREE.Mesh(rwGeo, glassMat);
  rw.position.set(0, beltY + pillarH / 2, (cabRearZ + cabTopRearZ) / 2);
  rw.rotation.x = Math.PI / 2 - cAngle;
  rw.renderOrder = 4;
  bodyRig.add(rw);

  // Pickup cargo bed walls (for Paykan Pickup & Nissan Zamyad)
  if (spec.isTruckBed) {
    const bedLen = halfL * 0.85;
    const bedCenterZ = -halfL + bedLen / 2 + 0.06;
    const bedFloorGeo = track(new THREE.BoxGeometry(W * 0.88, 0.06, bedLen));
    const bedFloor = new THREE.Mesh(bedFloorGeo, trimMat);
    bedFloor.position.set(0, beltY + 0.02, bedCenterZ);
    bodyRig.add(bedFloor);

    // Side bed rails
    [-W * 0.45, W * 0.45].forEach((bx) => {
      const sideWallGeo = track(new THREE.BoxGeometry(0.06, 0.28, bedLen));
      const sideWall = new THREE.Mesh(sideWallGeo, paintMat);
      sideWall.position.set(bx, beltY + 0.16, bedCenterZ);
      bodyRig.add(sideWall);
    });
    // Tailgate
    const tailGeo = track(new THREE.BoxGeometry(W * 0.92, 0.28, 0.06));
    const tail = new THREE.Mesh(tailGeo, paintMat);
    tail.position.set(0, beltY + 0.16, -halfL + 0.05);
    bodyRig.add(tail);

    // Classic Iranian pickup tubular frame arch behind cab
    const archMat = spec.id === 'zamyad' ? chromeMat : trimMat;
    const postGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 8));
    [-W * 0.4, W * 0.4].forEach((px) => {
      const post = new THREE.Mesh(postGeo, archMat);
      post.position.set(px, beltY + 0.34, cabRearZ - 0.06);
      bodyRig.add(post);
    });
    const topBarGeo = track(new THREE.CylinderGeometry(0.025, 0.025, W * 0.82, 8));
    topBarGeo.rotateZ(Math.PI / 2);
    const topBar = new THREE.Mesh(topBarGeo, archMat);
    topBar.position.set(0, beltY + 0.62, cabRearZ - 0.06);
    bodyRig.add(topBar);
  }

  // Rear Spoiler if sporty/supercar
  if (spec.hasSpoiler) {
    const wingY = spec.bodyStyle === 'supercar' ? beltY + 0.28 : beltY + 0.16;
    const wingZ = -halfL + 0.2;
    const wingGeo = track(new THREE.BoxGeometry(W * 0.88, 0.04, 0.22));
    const wing = new THREE.Mesh(wingGeo, trimMat);
    wing.position.set(0, wingY, wingZ);
    wing.castShadow = true;
    bodyRig.add(wing);

    [-W * 0.24, W * 0.24].forEach((sx) => {
      const strutGeo = track(new THREE.BoxGeometry(0.04, wingY - beltY, 0.1));
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(sx, beltY + (wingY - beltY) / 2, wingZ);
      bodyRig.add(strut);
    });
  }

  // ================= ARTICULATED HOOD & ENGINE BAY =================
  const hoodLen = halfL - cabFrontZ - 0.05;
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, beltY + 0.02, cabFrontZ + 0.04);
  bodyRig.add(hoodPivot);

  const hoodPanelGeo = track(new THREE.BoxGeometry(W * 0.84, 0.045, Math.max(0.4, hoodLen)));
  const hoodPanel = new THREE.Mesh(hoodPanelGeo, paintMat);
  hoodPanel.position.set(0, -0.02, hoodLen / 2);
  hoodPanel.rotation.x = 0.07;
  hoodPanel.castShadow = true;
  hoodPivot.add(hoodPanel);

  // Detailed engine under the hood (visible when hood opens!)
  const engineBlockGeo = track(new THREE.BoxGeometry(0.55, 0.26, Math.max(0.35, hoodLen * 0.62)));
  const engineBlock = new THREE.Mesh(engineBlockGeo, chromeMat);
  engineBlock.position.set(0, beltY - 0.1, cabFrontZ + hoodLen * 0.45);
  bodyRig.add(engineBlock);
  const valveCoverGeo = track(new THREE.BoxGeometry(0.36, 0.07, Math.max(0.28, hoodLen * 0.48)));
  const valveCover = new THREE.Mesh(
    valveCoverGeo,
    spec.origin === 'foreign' ? caliperMat : trimMat
  );
  valveCover.position.set(0, beltY + 0.04, cabFrontZ + hoodLen * 0.45);
  bodyRig.add(valveCover);

  // ================= ARTICULATED DOORS (SCISSOR ON LAMBO!) =================
  const isScissorDoor = spec.id === 'aventador' || spec.id === 'huracan';
  const doorLen = cabFrontZ - cabRearZ * 0.38;
  const doorH = beltY - baseClearance - 0.1;

  const createDoor = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (W * 0.49), baseClearance + 0.12 + doorH / 2, cabFrontZ - 0.04);

    const panelGeo = track(new THREE.BoxGeometry(0.055, doorH, doorLen));
    const panel = new THREE.Mesh(panelGeo, paintMat);
    panel.position.set(0, 0, -doorLen / 2);
    panel.castShadow = true;
    pivot.add(panel);

    // Door window frame & glass
    const winGeo = track(new THREE.PlaneGeometry(doorLen * 0.78, pillarH * 0.85));
    winGeo.rotateY(Math.PI / 2);
    const win = new THREE.Mesh(winGeo, glassMat);
    win.position.set(-side * 0.04, doorH / 2 + pillarH * 0.42, -doorLen * 0.45);
    win.renderOrder = 4;
    pivot.add(win);

    // Side mirror
    const mirrorGeo = track(new THREE.BoxGeometry(0.16, 0.09, 0.1));
    const mirror = new THREE.Mesh(mirrorGeo, paintMat);
    mirror.position.set(side * 0.09, doorH / 2 + 0.05, -0.14);
    pivot.add(mirror);

    // Door handle
    const handleGeo = track(new THREE.BoxGeometry(0.03, 0.03, 0.14));
    const handle = new THREE.Mesh(handleGeo, trimMat);
    handle.position.set(side * 0.03, doorH * 0.22, -doorLen * 0.78);
    pivot.add(handle);

    return pivot;
  };

  const leftDoorPivot = createDoor(-1);
  const rightDoorPivot = createDoor(1);
  bodyRig.add(leftDoorPivot);
  bodyRig.add(rightDoorPivot);

  // ================= DETAILED INTERIOR CABIN & STEERING WHEEL =================
  const dashZ = cabFrontZ - 0.24;
  const dashGeo = track(new THREE.BoxGeometry(cabW * 0.94, 0.26, 0.38));
  const dash = new THREE.Mesh(dashGeo, cabinMat);
  dash.position.set(0, beltY - 0.06, dashZ);
  bodyRig.add(dash);

  // Instrument cluster with illuminated canvas dial
  const dialGeo = track(new THREE.PlaneGeometry(0.46, 0.16));
  const dialMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.dashboardDial,
    })
  );
  const dialMesh = new THREE.Mesh(dialGeo, dialMat);
  dialMesh.position.set(cabW * 0.2, beltY + 0.02, dashZ - 0.195);
  dialMesh.rotation.y = Math.PI;
  bodyRig.add(dialMesh);

  // Steering wheel pivot (positioned on left driver side in +X/+Z space: wait, looking forward +Z, left is +X!)
  const driverX = cabW * 0.24;
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(driverX, beltY + 0.04, dashZ - 0.34);
  steeringWheelPivot.rotation.x = -0.35;
  bodyRig.add(steeringWheelPivot);

  const wheelRimGeo = track(new THREE.TorusGeometry(0.165, 0.022, 8, 22));
  const wheelRim = new THREE.Mesh(wheelRimGeo, trimMat);
  steeringWheelPivot.add(wheelRim);
  const wheelBarGeo = track(new THREE.BoxGeometry(0.3, 0.035, 0.02));
  const wheelBar = new THREE.Mesh(wheelBarGeo, chromeMat);
  steeringWheelPivot.add(wheelBar);
  const wheelVertGeo = track(new THREE.BoxGeometry(0.04, 0.16, 0.02));
  const wheelVert = new THREE.Mesh(wheelVertGeo, trimMat);
  wheelVert.position.y = -0.07;
  steeringWheelPivot.add(wheelVert);

  // Two Front Seats
  [-cabW * 0.24, cabW * 0.24].forEach((sx) => {
    const seatBaseGeo = track(new THREE.BoxGeometry(0.44, 0.12, 0.46));
    const seatBase = new THREE.Mesh(seatBaseGeo, seatMat);
    seatBase.position.set(sx, baseClearance + 0.22, dashZ - 0.62);
    bodyRig.add(seatBase);

    const seatBackGeo = track(new THREE.BoxGeometry(0.42, 0.56, 0.11));
    const seatBack = new THREE.Mesh(seatBackGeo, seatMat);
    seatBack.position.set(sx, baseClearance + 0.52, dashZ - 0.84);
    seatBack.rotation.x = -0.18;
    bodyRig.add(seatBack);
  });

  // Camera anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(driverX, beltY + 0.24, dashZ - 0.66);
  bodyRig.add(cockpitAnchor);

  const hoodCamAnchor = new THREE.Object3D();
  hoodCamAnchor.position.set(0, beltY + 0.28, cabFrontZ + 0.15);
  bodyRig.add(hoodCamAnchor);

  // ================= FRONT GRILLE, BUMPERS, LIGHTS & LICENSE PLATES =================
  // Front & rear bumpers
  const fBumpGeo = track(new THREE.BoxGeometry(W * 0.99, 0.2, 0.16));
  const fBump = new THREE.Mesh(fBumpGeo, spec.id === 'pride131' ? trimMat : paintMat);
  fBump.position.set(0, baseClearance + 0.16, halfL - 0.04);
  bodyRig.add(fBump);

  const rBump = new THREE.Mesh(fBumpGeo, spec.id === 'pride131' ? trimMat : paintMat);
  rBump.position.set(0, baseClearance + 0.16, -halfL + 0.04);
  bodyRig.add(rBump);

  // Front grille
  const grilleGeo = track(new THREE.BoxGeometry(W * 0.48, 0.14, 0.05));
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, baseClearance + 0.28, halfL - 0.01);
  bodyRig.add(grille);

  // Headlights
  const hlGeo = track(new THREE.BoxGeometry(W * 0.22, 0.11, 0.06));
  const headlightSpots: THREE.SpotLight[] = [];
  [-W * 0.34, W * 0.34].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, baseClearance + 0.3, halfL - 0.01);
    bodyRig.add(hl);

    if (!isSoftwareGl) {
      const spot = new THREE.SpotLight(0xfffbeb, 0, 38, Math.PI / 5, 0.45, 1.4);
      spot.position.set(hx, baseClearance + 0.34, halfL);
      const target = new THREE.Object3D();
      target.position.set(hx * 0.8, 0.1, halfL + 16);
      bodyRig.add(target);
      spot.target = target;
      bodyRig.add(spot);
      headlightSpots.push(spot);
    }
  });

  // Taillights & Brake lights
  const tlGeo = track(new THREE.BoxGeometry(W * 0.24, 0.1, 0.06));
  [-W * 0.33, W * 0.33].forEach((tx) => {
    const tl = new THREE.Mesh(tlGeo, taillightMat);
    tl.position.set(tx, baseClearance + 0.34, -halfL + 0.01);
    bodyRig.add(tl);

    const blGeo = track(new THREE.BoxGeometry(W * 0.18, 0.05, 0.065));
    const bl = new THREE.Mesh(blGeo, brakeLightMat);
    bl.position.set(tx, baseClearance + 0.39, -halfL + 0.01);
    bodyRig.add(bl);
  });

  // Dual Exhaust pipes
  [-W * 0.25, W * 0.25].forEach((ex) => {
    const exGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.14, 10));
    exGeo.rotateX(Math.PI / 2);
    const exhaust = new THREE.Mesh(exGeo, chromeMat);
    exhaust.position.set(ex, baseClearance + 0.08, -halfL - 0.02);
    bodyRig.add(exhaust);
  });

  // Iranian License Plates (Front & Rear)
  const plateTex = track(createPlateTexture(spec.plateCode, maxAnisotropy));
  const plateMat = track(new THREE.MeshBasicMaterial({ map: plateTex }));
  const plateGeo = track(new THREE.PlaneGeometry(0.46, 0.115));

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, baseClearance + 0.17, halfL + 0.045);
  bodyRig.add(frontPlate);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, baseClearance + 0.24, -halfL - 0.005);
  rearPlate.rotation.y = Math.PI;
  bodyRig.add(rearPlate);

  // ================= 4 INDEPENDENT WHEEL ASSEMBLIES =================
  const frontZ = spec.wheelBase * 0.5;
  const rearZ = -spec.wheelBase * 0.5;
  const wheelX = W * 0.48;

  const tireGeo = track(new THREE.CylinderGeometry(wr, wr, ww, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const rotorGeo = track(new THREE.CylinderGeometry(wr * 0.54, wr * 0.54, ww * 0.24, 18));
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = track(new THREE.BoxGeometry(ww * 0.34, wr * 0.35, wr * 0.28));

  const wheelKnuckles: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const rimGroups: THREE.Group[] = [];

  const wheelCoords: Array<{ x: number; z: number; isFront: boolean; side: number; idx: number }> = [
    { x: wheelX, z: frontZ, isFront: true, side: 1, idx: 0 }, // FL
    { x: -wheelX, z: frontZ, isFront: true, side: -1, idx: 1 }, // FR
    { x: wheelX, z: rearZ, isFront: false, side: 1, idx: 2 }, // RL
    { x: -wheelX, z: rearZ, isFront: false, side: -1, idx: 3 }, // RR
  ];

  let activeRimStyle: RimStyle = customization.rimStyle;

  const rebuildRims = (style: RimStyle) => {
    rimGroups.forEach((rg, idx) => {
      rg.clear();
      const mesh = createRimMesh(style, wr, ww, rimMat, trimMat);
      if (wheelCoords[idx].side < 0) mesh.rotation.y = Math.PI;
      rg.add(mesh);
    });
  };

  wheelCoords.forEach((wc) => {
    const mount = new THREE.Group();
    mount.position.set(wc.x, wr, wc.z);
    root.add(mount);

    let spinParent = mount;
    if (wc.isFront) {
      const knuckle = wheelKnuckles[wc.idx];
      mount.add(knuckle);
      spinParent = knuckle;
    }

    // Brake caliper stays non-spinning inside knuckle/mount
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(-wc.side * ww * 0.08, 0, -wr * 0.36);
    spinParent.add(caliper);

    const spinGroup = wheelSpinGroups[wc.idx];
    spinParent.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const rotor = new THREE.Mesh(rotorGeo, chromeMat);
    spinGroup.add(rotor);

    const rimHolder = new THREE.Group();
    rimHolder.position.x = wc.side * (ww * 0.14);
    spinGroup.add(rimHolder);
    rimGroups.push(rimHolder);
  });

  rebuildRims(activeRimStyle);

  const dustTint = new THREE.Color(0x9a8468);
  const workingColor = new THREE.Color();

  const updateAppearance = (
    cust: CarCustomization,
    headlightsOn: boolean,
    braking: boolean,
    doorsFactor: number,
    hoodFactor: number,
    steerAngle: number
  ) => {
    // Paint + dirt blend
    workingColor.set(cust.paintColor || spec.defaultColor);
    if (cust.dirtLevel > 0.01) {
      workingColor.lerp(dustTint, cust.dirtLevel * 0.42);
    }
    paintMat.color.copy(workingColor);
    paintMat.roughness = 0.18 + cust.dirtLevel * 0.65;
    paintMat.clearcoat = Math.max(0.1, 1.0 - cust.dirtLevel * 0.85);

    rimMat.color.set(cust.rimColor);
    if (cust.rimStyle !== activeRimStyle) {
      activeRimStyle = cust.rimStyle;
      rebuildRims(activeRimStyle);
    }

    // Headlights & brake lights
    headlightMat.emissiveIntensity = headlightsOn ? 2.6 : 0.35;
    headlightSpots.forEach((s) => {
      s.intensity = headlightsOn ? 18 : 0;
    });
    taillightMat.emissiveIntensity = headlightsOn ? 1.8 : 0.45;
    brakeLightMat.emissiveIntensity = braking ? 3.5 : headlightsOn ? 0.9 : 0.25;

    // Articulated Doors & Hood
    if (isScissorDoor) {
      leftDoorPivot.rotation.x = doorsFactor * 0.95;
      leftDoorPivot.rotation.z = doorsFactor * 0.22;
      rightDoorPivot.rotation.x = doorsFactor * 0.95;
      rightDoorPivot.rotation.z = -doorsFactor * 0.22;
    } else {
      leftDoorPivot.rotation.y = -doorsFactor * 1.05;
      rightDoorPivot.rotation.y = doorsFactor * 1.05;
    }
    hoodPivot.rotation.x = -hoodFactor * 0.85;

    // Animated steering wheel & front wheel knuckles
    steeringWheelPivot.rotation.z = -steerAngle * 2.8;
    wheelKnuckles[0].rotation.y = steerAngle;
    wheelKnuckles[1].rotation.y = steerAngle;
  };

  return {
    root,
    bodyRig,
    hoodPivot,
    leftDoorPivot,
    rightDoorPivot,
    steeringWheelPivot,
    cockpitAnchor,
    hoodCamAnchor,
    wheelKnuckles,
    wheelSpinGroups,
    rimGroups,
    headlightSpots,
    headlightMat,
    taillightMat,
    brakeLightMat,
    paintMat,
    rimMat,
    isScissorDoor,
    updateAppearance,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
