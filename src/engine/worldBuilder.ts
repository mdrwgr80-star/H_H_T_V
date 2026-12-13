import * as THREE from 'three';
import { createSignTexture, ProceduralTextureSet } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface FacilityZone {
  type: 'gas' | 'wash' | 'repair' | 'showroom';
  labelFa: string;
  x: number;
  z: number;
  radius: number;
}

export interface TrafficCar {
  group: THREE.Group;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  axis: 'x' | 'z';
  laneCoord: number;
  minLimit: number;
  maxLimit: number;
}

export interface RampSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}

export interface BuiltWorld {
  root: THREE.Group;
  colliders: ColliderBox[];
  facilities: FacilityZone[];
  ramps: RampSurface[];
  traffic: TrafficCar[];
  lampBulbMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  checkpointGroup: THREE.Group;
  checkpointRing: THREE.Mesh;
  parkingZoneMesh: THREE.Mesh;
  roadMat: THREE.MeshStandardMaterial;
  getZoneName: (x: number, z: number) => string;
  getSurfaceHeight: (x: number, z: number) => number;
  updateWorld: (dt: number, isNight: boolean, isRain: boolean) => void;
  dispose: () => void;
}

export function buildIranianWorld(
  textures: ProceduralTextureSet,
  maxAnisotropy: number
): BuiltWorld {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const facilities: FacilityZone[] = [];
  const ramps: RampSurface[] = [];
  const traffic: TrafficCar[] = [];

  // 1. Base Ground Biomes (Offset Y slightly to prevent any Z-fighting)
  const baseGroundGeo = track(new THREE.PlaneGeometry(1800, 1800));
  baseGroundGeo.rotateX(-Math.PI / 2);
  const cityGroundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f434a,
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const baseGround = new THREE.Mesh(baseGroundGeo, cityGroundMat);
  baseGround.receiveShadow = true;
  root.add(baseGround);

  // North Forest/Mountain Ground (z < -220)
  const forestGeo = track(new THREE.PlaneGeometry(1800, 680));
  forestGeo.rotateX(-Math.PI / 2);
  const forestMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.grassGround,
      roughness: 0.95,
    })
  );
  const forestGround = new THREE.Mesh(forestGeo, forestMat);
  forestGround.position.set(0, 0.01, -560);
  forestGround.receiveShadow = true;
  root.add(forestGround);

  // South Desert/Village Ground (z > 220)
  const desertGeo = track(new THREE.PlaneGeometry(1800, 680));
  desertGeo.rotateX(-Math.PI / 2);
  const desertMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.desertSand,
      roughness: 0.95,
    })
  );
  const desertGround = new THREE.Mesh(desertGeo, desertMat);
  desertGround.position.set(0, 0.01, 560);
  desertGround.receiveShadow = true;
  root.add(desertGround);

  // 2. Road Network (City Avenues + Grand Highway + Mountain & Desert Roads)
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.roadStripe,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const plainAsphaltMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.8,
      metalness: 0.08,
    })
  );

  const addRoadSegment = (
    cx: number,
    cz: number,
    width: number,
    length: number,
    rotateY = false,
    yOffset = 0.025
  ) => {
    const texClone = textures.roadStripe.clone();
    texClone.needsUpdate = true;
    texClone.repeat.set(1, Math.max(1, Math.round(length / 24)));
    track(texClone);
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: texClone,
        roughness: 0.76,
        metalness: 0.08,
      })
    );
    const geo = track(new THREE.PlaneGeometry(width, length));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, yOffset, cz);
    if (rotateY) mesh.rotation.y = Math.PI / 2;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // North-South Avenues (x = -140, 0, 140)
  [-140, 0, 140].forEach((rx) => {
    addRoadSegment(rx, 0, 18, 760, false, 0.024);
  });
  // East-West Avenues (z = -140, 0, 140) & Grand Highway (z = -200)
  [-140, 0, 140].forEach((rz) => {
    addRoadSegment(0, rz, 18, 760, true, 0.028);
  });
  // Multi-lane Highway (اتوبان همت/آزادگان)
  addRoadSegment(0, -205, 28, 1100, true, 0.032);
  // Desert extension road
  addRoadSegment(0, 420, 14, 340, false, 0.024);
  // Mountain forest road
  addRoadSegment(-140, -400, 14, 320, false, 0.024);

  // 3. Azadi Square Central Monument (میدان آزادی) at (0, 0)
  const plazaGeo = track(new THREE.CylinderGeometry(28, 28, 0.08, 36));
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      roughness: 0.85,
    })
  );
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, 0.04, 0);
  plaza.receiveShadow = true;
  root.add(plaza);

  // Monument Tower (Composite 5-part Azadi-inspired arch)
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.55,
      metalness: 0.05,
    })
  );
  const monumentGroup = new THREE.Group();
  [-5.5, 5.5].forEach((lx) => {
    const legGeo = track(new THREE.BoxGeometry(3.2, 16, 4.2));
    const leg = new THREE.Mesh(legGeo, stoneMat);
    leg.position.set(lx, 8, 0);
    leg.castShadow = true;
    monumentGroup.add(leg);
  });
  const archSpanGeo = track(new THREE.BoxGeometry(15, 4.5, 4.5));
  const archSpan = new THREE.Mesh(archSpanGeo, stoneMat);
  archSpan.position.set(0, 15.5, 0);
  archSpan.castShadow = true;
  monumentGroup.add(archSpan);
  const crownGeo = track(new THREE.CylinderGeometry(2.2, 3.6, 8, 8));
  const crown = new THREE.Mesh(crownGeo, stoneMat);
  crown.position.set(0, 21.5, 0);
  crown.castShadow = true;
  monumentGroup.add(crown);
  root.add(monumentGroup);
  colliders.push({ minX: -10, maxX: 10, minZ: -4, maxZ: 4, height: 25 });

  // 4. City Buildings & Sidewalk Blocks
  const buildingMatA = track(
    new THREE.MeshStandardMaterial({
      map: textures.buildingFacadeA,
      roughness: 0.72,
    })
  );
  const buildingMatB = track(
    new THREE.MeshStandardMaterial({
      map: textures.buildingFacadeB,
      roughness: 0.32,
      metalness: 0.45,
    })
  );
  const windowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    })
  );
  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.4,
    })
  );

  const addBuilding = (x: number, z: number, w: number, d: number, h: number, styleB = false) => {
    const geo = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, styleB ? buildingMatB : buildingMatA);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Rooftop trim
    const capGeo = track(new THREE.BoxGeometry(w + 0.6, 0.7, d + 0.6));
    const capMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, h + 0.35, z);
    root.add(cap);

    colliders.push({
      minX: x - w / 2 - 0.5,
      maxX: x + w / 2 + 0.5,
      minZ: z - d / 2 - 0.5,
      maxZ: z + d / 2 + 0.5,
      height: h,
    });
  };

  // Populate city blocks cleanly away from roads (-140, 0, 140)
  const blockCenters = [
    [-70, -70],
    [70, -70],
    [-70, 70],
    [70, 70],
    [-210, -70],
    [-210, 70],
    [210, -70],
    [210, 70],
  ];
  blockCenters.forEach(([bx, bz], bi) => {
    // Sidewalk block pad
    const padGeo = track(new THREE.BoxGeometry(96, 0.16, 96));
    const pad = new THREE.Mesh(padGeo, plazaMat);
    pad.position.set(bx, 0.08, bz);
    pad.receiveShadow = true;
    root.add(pad);

    // Skip heavy buildings on special facility blocks
    if (bx === -70 && bz === 70) return; // Gas station & plaza
    if (bx === 70 && bz === -70) return; // Repair & Car Wash
    if (bx === -70 && bz === -70) return; // Car Showroom
    if (bx === 70 && bz === 70) return; // Multi-story Parking Garage

    // Add 3-4 varied towers per block
    addBuilding(bx - 22, bz - 20, 26, 24, 18 + (bi % 3) * 8, bi % 2 === 0);
    addBuilding(bx + 22, bz - 18, 22, 26, 26 + (bi % 4) * 7, bi % 2 === 1);
    addBuilding(bx - 20, bz + 22, 24, 22, 14 + (bi % 3) * 6, bi % 3 === 0);
    addBuilding(bx + 22, bz + 22, 20, 20, 32 + (bi % 2) * 12, true);
  });

  // 5. Special Facilities (Gas Station, Car Wash/Repair, Showroom, Multi-story Parking)
  // A) Gas Station (پمپ بنزین) at (-82, 68)
  {
    const gx = -82;
    const gz = 68;
    const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.4 }));
    const canopyGeo = track(new THREE.BoxGeometry(24, 1.2, 14));
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(gx, 6.2, gz);
    canopy.castShadow = true;
    root.add(canopy);

    const signTex = track(createSignTexture('پمپ بنزین', 'سوخت‌گیری ۲۴ ساعته', '#064e3b', '#34d399', maxAnisotropy));
    const signMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 3.8)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    signMesh.position.set(gx, 6.4, gz + 7.1);
    root.add(signMesh);

    const pumpMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }));
    [-6, 6].forEach((px) => {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 6, 1.1)), pumpMat);
      col.position.set(gx + px, 3, gz);
      root.add(col);
      colliders.push({
        minX: gx + px - 0.8,
        maxX: gx + px + 0.8,
        minZ: gz - 0.8,
        maxZ: gz + 0.8,
        height: 6,
      });
    });

    // Glowing service pad
    const pad = new THREE.Mesh(
      track(new THREE.RingGeometry(4.2, 5.2, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }))
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(gx, 0.2, gz + 3.5);
    root.add(pad);

    facilities.push({ type: 'gas', labelFa: 'پمپ بنزین', x: gx, z: gz + 3.5, radius: 7.5 });
  }

  // B) Repair & Car Wash (کارواش و تعمیرگاه) at (78, -68)
  {
    const wx = 78;
    const wz = -68;
    const bayMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45 }));
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(26, 1.2, 16)), bayMat);
    roof.position.set(wx, 5.8, wz);
    root.add(roof);

    const signTex = track(createSignTexture('کارواش و تعمیرگاه', 'شستشو + تعمیر بدنه', '#0f172a', '#38bdf8', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18, 4.2)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    sign.position.set(wx, 6, wz + 8.1);
    root.add(sign);

    [-10, 10].forEach((px) => {
      const wall = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.4, 5.6, 14)),
        track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }))
      );
      wall.position.set(wx + px, 2.8, wz);
      root.add(wall);
      colliders.push({
        minX: wx + px - 0.9,
        maxX: wx + px + 0.9,
        minZ: wz - 7,
        maxZ: wz + 7,
        height: 5.6,
      });
    });

    const washRing = new THREE.Mesh(
      track(new THREE.RingGeometry(4.2, 5.2, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }))
    );
    washRing.rotation.x = -Math.PI / 2;
    washRing.position.set(wx - 4, 0.2, wz);
    root.add(washRing);

    const repairRing = new THREE.Mesh(
      track(new THREE.RingGeometry(4.2, 5.2, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }))
    );
    repairRing.rotation.x = -Math.PI / 2;
    repairRing.position.set(wx + 4.5, 0.2, wz);
    root.add(repairRing);

    facilities.push({ type: 'wash', labelFa: 'کارواش', x: wx - 4, z: wz, radius: 5.5 });
    facilities.push({ type: 'repair', labelFa: 'تعمیرگاه', x: wx + 4.5, z: wz, radius: 5.5 });
  }

  // C) Car Showroom (نمایشگاه خودرو) at (-70, -70)
  {
    const sx = -70;
    const sz = -70;
    addBuilding(sx, sz - 18, 38, 22, 11, true);
    const signTex = track(createSignTexture('نمایشگاه خودرو', 'خرید و فروش سوپراسپرت', '#18181b', '#f59e0b', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(22, 5)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    sign.position.set(sx, 8, sz - 6.8);
    root.add(sign);

    const showRing = new THREE.Mesh(
      track(new THREE.RingGeometry(4.5, 5.5, 32)),
      track(new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }))
    );
    showRing.rotation.x = -Math.PI / 2;
    showRing.position.set(sx, 0.2, sz + 12);
    root.add(showRing);

    facilities.push({ type: 'showroom', labelFa: 'نمایشگاه ماشین', x: sx, z: sz + 12, radius: 7 });
  }

  // D) Multi-Story Parking Garage (پارکینگ طبقاتی) at (70, 70)
  {
    const px = 70;
    const pz = 70;
    const concMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 }));
    // Second deck
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(44, 0.8, 36)), concMat);
    deck.position.set(px + 8, 4.6, pz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    root.add(deck);

    // Ramp leading up from z = pz + 18 to z = pz - 6 at x = px - 22
    const rampLen = 28;
    const rampAngle = Math.atan2(4.6, rampLen);
    const rampGeo = track(new THREE.BoxGeometry(10, 0.5, Math.hypot(rampLen, 4.6)));
    const rampMesh = new THREE.Mesh(rampGeo, plainAsphaltMat);
    rampMesh.position.set(px - 20, 2.3, pz + 4);
    rampMesh.rotation.x = rampAngle;
    rampMesh.receiveShadow = true;
    root.add(rampMesh);

    ramps.push({
      minX: px - 25,
      maxX: px - 15,
      minZ: pz - 10,
      maxZ: pz + 18,
      startZ: pz + 18,
      endZ: pz - 10,
      startY: 0,
      endY: 4.9,
    });
    // Upper flat parking deck surface
    ramps.push({
      minX: px - 14,
      maxX: px + 30,
      minZ: pz - 18,
      maxZ: pz + 18,
      startZ: pz + 18,
      endZ: pz - 18,
      startY: 5.0,
      endY: 5.0,
    });

    const signTex = track(createSignTexture('پارکینگ طبقاتی', 'طبقه ۱ و ۲ آزاد', '#1e293b', '#facc15', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 4)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    sign.position.set(px + 8, 7.5, pz + 18.2);
    root.add(sign);
  }

  // 6. Race Track & Drift Arena (پیست مسابقه و دریفت) at (300, -320)
  {
    const tx = 300;
    const tz = -320;
    const trackPad = new THREE.Mesh(
      track(new THREE.RingGeometry(45, 75, 48)),
      plainAsphaltMat
    );
    trackPad.rotation.x = -Math.PI / 2;
    trackPad.position.set(tx, 0.03, tz);
    trackPad.receiveShadow = true;
    root.add(trackPad);

    // Drift skidpad circle
    const skidPad = new THREE.Mesh(
      track(new THREE.CircleGeometry(42, 40)),
      track(new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.85 }))
    );
    skidPad.rotation.x = -Math.PI / 2;
    skidPad.position.set(tx, 0.025, tz);
    root.add(skidPad);

    const signTex = track(createSignTexture('پیست اتومبیل‌رانی', 'منطقه دریفت و سرعت', '#7f1d1d', '#fbbf24', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.PlaneGeometry(24, 6)),
      track(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    sign.position.set(tx, 7, tz + 76);
    root.add(sign);
  }

  // 7. Instanced Pine / Cypress Trees (Forest & City Boulevards)
  {
    const treeCount = 260;
    const trunkGeo = track(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7));
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;

    const crownGeo = track(new THREE.ConeGeometry(2.1, 7.5, 8));
    crownGeo.translate(0, 6.2, 0);
    const crownMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    crownInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      let x = 0;
      let z = 0;
      if (i < 48) {
        // City boulevard trees
        const side = i % 2 === 0 ? -12 : 12;
        x = side + ((i % 3) - 1) * 128;
        z = -180 + Math.floor(i / 6) * 45;
      } else {
        // Northern Alborz forest belt
        x = (Math.random() - 0.5) * 900;
        z = -250 - Math.random() * 480;
        if (Math.abs(x + 140) < 16) x += 28; // keep mountain road clear
        if (Math.hypot(x - 300, z + 320) < 88) z -= 110; // keep race track clear
      }
      const scale = 0.85 + Math.random() * 0.45;
      dummy.position.set(x, 0, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      crownInst.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.28 + Math.random() * 0.06, 0.45, 0.22 + Math.random() * 0.12);
      crownInst.setColorAt(i, tint);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    root.add(trunkInst);
    root.add(crownInst);
  }

  // 8. Natural Perimeter Mountains (Alborz Range & Desert Mesas — No Floating Box Walls!)
  {
    const mtnMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x6b7280,
        roughness: 0.94,
        flatShading: true,
      })
    );
    const snowCapMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.8,
        flatShading: true,
      })
    );

    const ringCount = 28;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      const dist = 620 + (i % 3) * 70;
      const mx = Math.cos(ang) * dist;
      const mz = Math.sin(ang) * dist;
      const h = mz < 0 ? 110 + (i % 4) * 35 : 55 + (i % 3) * 20;
      const r = 90 + (i % 5) * 20;

      const mGeo = track(new THREE.ConeGeometry(r, h, 7));
      const mtn = new THREE.Mesh(mGeo, mtnMat);
      mtn.position.set(mx, h / 2 - 2, mz);
      mtn.rotation.y = i * 0.7;
      root.add(mtn);

      if (mz < -100) {
        const capGeo = track(new THREE.ConeGeometry(r * 0.36, h * 0.36, 7));
        const cap = new THREE.Mesh(capGeo, snowCapMat);
        cap.position.set(mx, h * 0.82 - 2, mz);
        cap.rotation.y = i * 0.7;
        root.add(cap);
      }
    }
  }

  // 9. Adobe Village Houses in Desert (روستا) at (90, 390)
  {
    const adobeMat = track(new THREE.MeshStandardMaterial({ color: 0xc29b6e, roughness: 0.95 }));
    for (let i = 0; i < 6; i++) {
      const hx = 55 + (i % 3) * 28;
      const hz = 350 + Math.floor(i / 3) * 32;
      const house = new THREE.Mesh(track(new THREE.BoxGeometry(12, 5.5, 10)), adobeMat);
      house.position.set(hx, 2.75, hz);
      house.castShadow = true;
      root.add(house);
      colliders.push({ minX: hx - 6, maxX: hx + 6, minZ: hz - 5, maxZ: hz + 5, height: 5.5 });
    }
  }

  // 10. Streetlights along Main Avenues
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 }));
  for (let z = -180; z <= 180; z += 60) {
    [-12, 12].forEach((x) => {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.16, 6.5, 8)), poleMat);
      pole.position.set(x, 3.25, z);
      root.add(pole);
      const bulb = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.25, 0.4)), lampBulbMat);
      bulb.position.set(x + (x > 0 ? -0.6 : 0.6), 6.5, z);
      root.add(bulb);
    });
  }

  // 11. AI Traffic Cars (Iranian Taxi Yellow & White Sedans cruising lanes)
  const trafficConfigs: Array<{ axis: 'x' | 'z'; lane: number; min: number; max: number; dir: number; color: number }> = [
    { axis: 'z', lane: 4.5, min: -280, max: 280, dir: 1, color: 0xfacc15 }, // Tehran Yellow Taxi!
    { axis: 'z', lane: -4.5, min: -280, max: 280, dir: -1, color: 0xf8fafc },
    { axis: 'z', lane: 144.5, min: -250, max: 250, dir: 1, color: 0xfacc15 },
    { axis: 'z', lane: -135.5, min: -250, max: 250, dir: -1, color: 0x94a3b8 },
    { axis: 'x', lane: -200, min: -420, max: 420, dir: 1, color: 0x1d4ed8 },
    { axis: 'x', lane: -210, min: -420, max: 420, dir: -1, color: 0xfacc15 },
    { axis: 'x', lane: 4.5, min: -280, max: 280, dir: 1, color: 0xdc2626 },
    { axis: 'x', lane: -4.5, min: -280, max: 280, dir: -1, color: 0xf8fafc },
    { axis: 'x', lane: 144.5, min: -260, max: 260, dir: 1, color: 0x059669 },
    { axis: 'x', lane: -135.5, min: -260, max: 260, dir: -1, color: 0xfacc15 },
  ];

  const tTireMat = track(new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9 }));
  trafficConfigs.forEach((tc, idx) => {
    const g = new THREE.Group();
    const tPaint = track(new THREE.MeshStandardMaterial({ color: tc.color, roughness: 0.3, metalness: 0.4 }));
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(1.72, 0.72, 4.1)), tPaint);
    body.position.y = 0.56;
    body.castShadow = true;
    g.add(body);

    const cab = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.52, 2.0)), tPaint);
    cab.position.set(0, 1.12, -0.15);
    g.add(cab);

    const wGeo = track(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12));
    wGeo.rotateZ(Math.PI / 2);
    [
      [0.85, 1.25],
      [-0.85, 1.25],
      [0.85, -1.25],
      [-0.85, -1.25],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, tTireMat);
      w.position.set(wx, 0.3, wz);
      g.add(w);
    });

    const startPos = tc.min + ((idx * 97) % (tc.max - tc.min));
    const x = tc.axis === 'x' ? startPos : tc.lane;
    const z = tc.axis === 'z' ? startPos : tc.lane;
    g.position.set(x, 0, z);
    if (tc.axis === 'x') g.rotation.y = tc.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    else g.rotation.y = tc.dir > 0 ? 0 : Math.PI;
    root.add(g);

    traffic.push({
      group: g,
      x,
      z,
      dirX: tc.axis === 'x' ? tc.dir : 0,
      dirZ: tc.axis === 'z' ? tc.dir : 0,
      speed: 11 + (idx % 4) * 2.5,
      axis: tc.axis,
      laneCoord: tc.lane,
      minLimit: tc.min,
      maxLimit: tc.max,
    });
  });

  // 12. Dynamic Mode Checkpoint Ring & Parking Zone Visuals
  const checkpointGroup = new THREE.Group();
  const ringGeo = track(new THREE.TorusGeometry(3.8, 0.28, 12, 32));
  ringGeo.rotateX(Math.PI / 2);
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.88,
    })
  );
  const checkpointRing = new THREE.Mesh(ringGeo, ringMat);
  checkpointRing.position.y = 0.35;
  checkpointGroup.add(checkpointRing);

  const beamGeo = track(new THREE.CylinderGeometry(3.5, 3.5, 18, 24, 1, true));
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 9;
  checkpointGroup.add(beam);
  checkpointGroup.visible = false;
  root.add(checkpointGroup);

  // Parking mode target bay rectangle
  const parkGeo = track(new THREE.PlaneGeometry(3.2, 6.0));
  parkGeo.rotateX(-Math.PI / 2);
  const parkMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const parkingZoneMesh = new THREE.Mesh(parkGeo, parkMat);
  parkingZoneMesh.position.y = 0.06;
  parkingZoneMesh.visible = false;
  root.add(parkingZoneMesh);

  const getZoneName = (x: number, z: number): string => {
    if (Math.hypot(x, z) < 38) return 'میدان آزادی';
    if (Math.hypot(x - 300, z + 320) < 95) return 'پیست مسابقه و دریفت';
    if (z < -230) return 'جاده کوهستانی و جنگل البرز';
    if (z > 230) return 'کویر و روستای جنوبی';
    if (z < -180 && z > -230) return 'اتوبان بزرگ تهران';
    if (Math.hypot(x - 78, z + 68) < 25) return 'کارواش و تعمیرگاه';
    if (Math.hypot(x + 82, z - 68) < 25) return 'پمپ بنزین';
    if (Math.hypot(x - 70, z - 70) < 32) return 'پارکینگ طبقاتی';
    if (Math.hypot(x + 70, z + 70) < 28) return 'نمایشگاه خودرو';
    return 'خیابان‌های مرکزی شهر';
  };

  const getSurfaceHeight = (x: number, z: number): number => {
    for (const r of ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        if (r.startY === r.endY) return r.startY;
        const t = THREE.MathUtils.clamp((z - r.startZ) / (r.endZ - r.startZ), 0, 1);
        return THREE.MathUtils.lerp(r.startY, r.endY, t);
      }
    }
    return 0;
  };

  const updateWorld = (dt: number, isNight: boolean, isRain: boolean) => {
    lampBulbMat.emissiveIntensity = isNight ? 3.2 : 0.2;
    windowMat.emissiveIntensity = isNight ? 1.6 : 0.15;
    roadMat.roughness = isRain ? 0.28 : 0.78;
    plainAsphaltMat.roughness = isRain ? 0.28 : 0.8;

    if (checkpointGroup.visible) {
      checkpointRing.rotation.z += dt * 1.4;
    }

    for (const t of traffic) {
      t.x += t.dirX * t.speed * dt;
      t.z += t.dirZ * t.speed * dt;
      if (t.axis === 'x') {
        if (t.x > t.maxLimit) t.x = t.minLimit;
        if (t.x < t.minLimit) t.x = t.maxLimit;
      } else {
        if (t.z > t.maxLimit) t.z = t.minLimit;
        if (t.z < t.minLimit) t.z = t.maxLimit;
      }
      t.group.position.set(t.x, 0, t.z);
    }
  };

  return {
    root,
    colliders,
    facilities,
    ramps,
    traffic,
    lampBulbMat,
    windowMat,
    checkpointGroup,
    checkpointRing,
    parkingZoneMesh,
    roadMat,
    getZoneName,
    getSurfaceHeight,
    updateWorld,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
