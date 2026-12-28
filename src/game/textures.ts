import * as THREE from 'three';

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  stucco: THREE.CanvasTexture;
  corrugated: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  glooHex: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  bumpNoise: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const prep = (c: HTMLCanvasElement, repeatX: number, repeatY: number, srgb = true) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };

  // Vibrant coastal island grass/earth tile
  const [gCanvas, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#5c9c56';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 3 + Math.random() * 14;
    gCtx.fillStyle = i % 3 === 0 ? 'rgba(116,178,86,0.28)' : i % 3 === 1 ? 'rgba(62,118,62,0.24)' : 'rgba(186,166,104,0.14)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grass = prep(gCanvas, 16, 16, true);

  // Mediterranean stucco wall texture
  const [sCanvas, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#efe5d2';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(210,192,162,0.25)' : 'rgba(255,250,240,0.22)';
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 16, 6);
  }
  sCtx.fillStyle = 'rgba(120,104,88,0.18)';
  sCtx.fillRect(0, 224, 256, 32); // lower plinth band
  const stucco = prep(sCanvas, 2, 1, true);

  // Industrial corrugated metal texture
  const [mCanvas, mCtx] = makeCanvas(256);
  for (let x = 0; x < 256; x += 16) {
    mCtx.fillStyle = '#cfd8e3';
    mCtx.fillRect(x, 0, 8, 256);
    mCtx.fillStyle = '#9aa8b8';
    mCtx.fillRect(x + 8, 0, 8, 256);
  }
  mCtx.fillStyle = 'rgba(40,55,75,0.2)';
  mCtx.fillRect(0, 0, 256, 12);
  mCtx.fillRect(0, 244, 256, 12);
  const corrugated = prep(mCanvas, 2, 1, true);

  // Clean sunlit asphalt road with subtle aggregate
  const [rCanvas, rCtx] = makeCanvas(256);
  rCtx.fillStyle = '#475569';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.18)';
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  rCtx.fillStyle = 'rgba(251,191,36,0.75)';
  rCtx.fillRect(123, 0, 10, 110);
  rCtx.fillRect(123, 150, 10, 106);
  const road = prep(rCanvas, 1, 6, true);

  // Crystalline hex pattern for Gloo Walls
  const [hCanvas, hCtx] = makeCanvas(256);
  const grad = hCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#a5f3fc');
  grad.addColorStop(0.5, '#38bdf8');
  grad.addColorStop(1, '#0284c7');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.strokeStyle = 'rgba(255,255,255,0.52)';
  hCtx.lineWidth = 3;
  const rHex = 26;
  const hStep = rHex * 1.732;
  for (let row = -1; row < 8; row++) {
    for (let col = -1; col < 8; col++) {
      const cx = col * rHex * 1.5;
      const cy = row * hStep + (col % 2 === 0 ? 0 : hStep * 0.5);
      hCtx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (Math.PI / 3) * s;
        const px = cx + Math.cos(a) * rHex * 0.88;
        const py = cy + Math.sin(a) * rHex * 0.88;
        if (s === 0) hCtx.moveTo(px, py);
        else hCtx.lineTo(px, py);
      }
      hCtx.closePath();
      hCtx.stroke();
    }
  }
  const glooHex = prep(hCanvas, 1.6, 1, true);

  // Soft radial contact shadow disc
  const [shCanvas, shCtx] = makeCanvas(128);
  const sg = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(6, 14, 24, 0.55)');
  sg.addColorStop(0.6, 'rgba(6, 14, 24, 0.24)');
  sg.addColorStop(1, 'rgba(6, 14, 24, 0)');
  shCtx.fillStyle = sg;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);
  shadowDisc.colorSpace = THREE.SRGBColorSpace;

  // Grayscale micro-relief bump map
  const [bCanvas, bCtx] = makeCanvas(128);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 128, Math.random() * 128, 4, 4);
  }
  const bumpNoise = prep(bCanvas, 4, 4, false);

  return {
    grass,
    stucco,
    corrugated,
    road,
    glooHex,
    shadowDisc,
    bumpNoise,
    dispose: () => {
      grass.dispose();
      stucco.dispose();
      corrugated.dispose();
      road.dispose();
      glooHex.dispose();
      shadowDisc.dispose();
      bumpNoise.dispose();
    },
  };
}
