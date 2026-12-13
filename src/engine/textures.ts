import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  roadStripe: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  buildingFacadeA: THREE.CanvasTexture;
  buildingFacadeB: THREE.CanvasTexture;
  desertSand: THREE.CanvasTexture;
  grassGround: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  showroomFloor: THREE.CanvasTexture;
  dashboardDial: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createPlateTexture(plateText: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // White plate background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);

  // Outer black border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);

  // Iranian blue left strip
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(8, 8, 64, 112);

  // Iran flag colors at top of strip
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(14, 14, 52, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(14, 24, 52, 10);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 34, 52, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('I.R.', 40, 78);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('IRAN', 40, 104);

  // Divider line for city code
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(390, 8);
  ctx.lineTo(390, 120);
  ctx.stroke();

  // "ایران" header in right box
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px Vazirmatn, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ایران', 448, 36);

  const parts = plateText.split('|').map((s) => s.trim());
  const mainPart = parts[0] || plateText;
  const codePart = parts[1] || '۱۱';

  ctx.font = 'bold 54px Vazirmatn, monospace';
  ctx.fillText(mainPart, 232, 82);

  ctx.font = 'bold 52px Vazirmatn, monospace';
  ctx.fillText(codePart, 448, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSignTexture(
  titleFa: string,
  subtitleFa: string,
  bgHex: string,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Vazirmatn, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(titleFa, 256, 86);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 30px Vazirmatn, sans-serif';
  ctx.fillText(subtitleFa, 256, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Asphalt Road Texture
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const actx = asphaltCanvas.getContext('2d')!;
  actx.fillStyle = '#252830';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 28);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(x, y, 2, 2);
  }
  const asphalt = finalizeTexture(asphaltCanvas, 1, 1, maxAnisotropy);

  // 2. Road with Center Dashed Lines & Curbs
  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = 512;
  stripeCanvas.height = 512;
  const sctx = stripeCanvas.getContext('2d')!;
  sctx.drawImage(asphaltCanvas, 0, 0);
  // White side lines
  sctx.fillStyle = '#e2e8f0';
  sctx.fillRect(16, 0, 12, 512);
  sctx.fillRect(484, 0, 12, 512);
  // Amber center double-dashed line
  sctx.fillStyle = '#f59e0b';
  for (let y = 16; y < 512; y += 128) {
    sctx.fillRect(244, y, 10, 72);
    sctx.fillRect(258, y, 10, 72);
  }
  const roadStripe = finalizeTexture(stripeCanvas, 1, 1, maxAnisotropy);

  // 3. Sidewalk Tile Texture
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 256;
  sideCanvas.height = 256;
  const sdctx = sideCanvas.getContext('2d')!;
  sdctx.fillStyle = '#64748b';
  sdctx.fillRect(0, 0, 256, 256);
  sdctx.strokeStyle = '#475569';
  sdctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) {
    sdctx.beginPath();
    sdctx.moveTo(x, 0);
    sdctx.lineTo(x, 256);
    sdctx.stroke();
    sdctx.beginPath();
    sdctx.moveTo(0, x);
    sdctx.lineTo(256, x);
    sdctx.stroke();
  }
  const sidewalk = finalizeTexture(sideCanvas, 1, 1, maxAnisotropy);

  // 4. Tehran Apartment Facade A (Warm Travertine Stone + Lit Windows)
  const b1Canvas = document.createElement('canvas');
  b1Canvas.width = 512;
  b1Canvas.height = 512;
  const b1 = b1Canvas.getContext('2d')!;
  b1.fillStyle = '#d6cfc2';
  b1.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    b1.fillStyle = 'rgba(0,0,0,0.08)';
    b1.fillRect(0, row * 64, 512, 4);
    for (let col = 0; col < 4; col++) {
      const wx = 26 + col * 124;
      const wy = 14 + row * 64;
      const lit = (row + col * 3) % 3 !== 0;
      b1.fillStyle = '#1e293b';
      b1.fillRect(wx - 4, wy - 4, 84, 46);
      b1.fillStyle = lit ? '#fef08a' : '#334155';
      b1.fillRect(wx, wy, 76, 38);
      b1.fillStyle = '#1e293b';
      b1.fillRect(wx + 36, wy, 4, 38);
    }
  }
  const buildingFacadeA = finalizeTexture(b1Canvas, 1, 1, maxAnisotropy);

  // 5. Modern Glass & Brick Facade B
  const b2Canvas = document.createElement('canvas');
  b2Canvas.width = 512;
  b2Canvas.height = 512;
  const b2 = b2Canvas.getContext('2d')!;
  b2.fillStyle = '#475569';
  b2.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const wx = 14 + col * 82;
      const wy = 12 + row * 64;
      b2.fillStyle = (row * col) % 2 === 0 ? '#38bdf8' : '#0f172a';
      b2.fillRect(wx, wy, 64, 44);
    }
  }
  const buildingFacadeB = finalizeTexture(b2Canvas, 1, 1, maxAnisotropy);

  // 6. Desert Sand
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 256;
  sandCanvas.height = 256;
  const sactx = sandCanvas.getContext('2d')!;
  sactx.fillStyle = '#d4a373';
  sactx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    sactx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.12)' : 'rgba(130,90,50,0.12)';
    sactx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  }
  const desertSand = finalizeTexture(sandCanvas, 18, 18, maxAnisotropy);

  // 7. Forest / Mountain Grass Ground
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gctx = grassCanvas.getContext('2d')!;
  gctx.fillStyle = '#365314';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    gctx.fillStyle = i % 2 === 0 ? '#3f6212' : '#4d7c0f';
    gctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const grassGround = finalizeTexture(grassCanvas, 20, 20, maxAnisotropy);

  // 8. Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shctx = shCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(128, 128, 24, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeTexture(shCanvas, 1, 1, 1, true);

  // 9. Showroom Floor Grid
  const showCanvas = document.createElement('canvas');
  showCanvas.width = 512;
  showCanvas.height = 512;
  const shw = showCanvas.getContext('2d')!;
  shw.fillStyle = '#11161f';
  shw.fillRect(0, 0, 512, 512);
  shw.strokeStyle = 'rgba(245, 158, 11, 0.14)';
  shw.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    shw.beginPath();
    shw.moveTo(i, 0);
    shw.lineTo(i, 512);
    shw.stroke();
    shw.beginPath();
    shw.moveTo(0, i);
    shw.lineTo(512, i);
    shw.stroke();
  }
  const showroomFloor = finalizeTexture(showCanvas, 12, 12, maxAnisotropy);

  // 10. Interior Dashboard Dial
  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 512;
  dialCanvas.height = 192;
  const dctx = dialCanvas.getContext('2d')!;
  dctx.fillStyle = '#090b10';
  dctx.fillRect(0, 0, 512, 192);
  // Left RPM gauge, Right Speed gauge
  [128, 384].forEach((cx, idx) => {
    dctx.strokeStyle = idx === 0 ? '#f59e0b' : '#38bdf8';
    dctx.lineWidth = 6;
    dctx.beginPath();
    dctx.arc(cx, 102, 70, Math.PI * 0.75, Math.PI * 2.25);
    dctx.stroke();

    dctx.fillStyle = '#e2e8f0';
    dctx.font = 'bold 24px monospace';
    dctx.textAlign = 'center';
    dctx.fillText(idx === 0 ? 'RPM' : 'KM/H', cx, 138);
  });
  // Center infotainment screen
  dctx.fillStyle = '#1e293b';
  dctx.fillRect(216, 36, 80, 120);
  dctx.fillStyle = '#10b981';
  dctx.font = 'bold 18px sans-serif';
  dctx.textAlign = 'center';
  dctx.fillText('GPS', 256, 98);

  const dashboardDial = finalizeTexture(dialCanvas, 1, 1, maxAnisotropy);

  return {
    asphalt,
    roadStripe,
    sidewalk,
    buildingFacadeA,
    buildingFacadeB,
    desertSand,
    grassGround,
    contactShadow,
    showroomFloor,
    dashboardDial,
    dispose: () => {
      asphalt.dispose();
      roadStripe.dispose();
      sidewalk.dispose();
      buildingFacadeA.dispose();
      buildingFacadeB.dispose();
      desertSand.dispose();
      grassGround.dispose();
      contactShadow.dispose();
      showroomFloor.dispose();
      dashboardDial.dispose();
    },
  };
}
