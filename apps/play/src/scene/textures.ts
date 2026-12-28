import * as T from 'three';

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  const t = new T.CanvasTexture(el);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function speckle(c: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * alpha})`;
    const r = Math.random() * 3 + 0.5;
    c.fillRect(Math.random() * w, Math.random() * h, r, r);
  }
}
/** Painted plaster with a darker lower band, as in many Indian homes. */
export const wallTexture = () => canvas(1024, 1024, (c) => {
  c.fillStyle = '#e9e1c9'; c.fillRect(0, 0, 1024, 1024);
  c.fillStyle = '#4f9c97'; c.fillRect(0, 700, 1024, 324);
  c.fillStyle = '#7d3b2a'; c.fillRect(0, 694, 1024, 7);
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024, r = 40 + Math.random() * 120;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(90,70,40,${Math.random() * 0.07})`); g.addColorStop(1, 'rgba(90,70,40,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  speckle(c, 1024, 1024, 9000, 0.06);
});
/** Red-oxide floor tiles with a patterned border. */
export const floorTexture = () => canvas(512, 512, (c) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = Math.random() * 14;
    c.fillStyle = (i + j) % 2 ? `rgb(${150 + v},${62 + v},${44 + v})` : `rgb(${206 + v},${188 + v},${152 + v})`;
    c.fillRect(i * 128, j * 128, 128, 128);
    c.strokeStyle = 'rgba(40,20,10,.55)'; c.lineWidth = 3; c.strokeRect(i * 128, j * 128, 128, 128);
  }
  speckle(c, 512, 512, 5000, 0.09);
});
export const woodTexture = () => canvas(256, 256, (c) => {
  c.fillStyle = '#6e4322'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    c.strokeStyle = `rgba(${Math.random() < 0.5 ? '35,16,4' : '170,110,60'},${Math.random() * 0.3})`;
    c.beginPath(); const y = Math.random() * 256; c.moveTo(0, y);
    c.bezierCurveTo(80, y + 8, 160, y - 8, 256, y + Math.random() * 6); c.stroke();
  }
});
export const calendarTexture = () => canvas(256, 384, (c) => {
  c.fillStyle = '#fbf6e6'; c.fillRect(0, 0, 256, 384);
  const g = c.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, '#f39a2d'); g.addColorStop(1, '#c43c2f');
  c.fillStyle = g; c.fillRect(12, 12, 232, 180);
  c.fillStyle = '#ffe28a'; c.beginPath(); c.arc(128, 112, 42, 0, 7); c.fill();
  c.fillStyle = '#264f3c'; c.beginPath(); c.moveTo(12, 192); c.quadraticCurveTo(80, 110, 140, 192); c.quadraticCurveTo(190, 130, 244, 192); c.fill();
  c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
  for (let i = 0; i < 31; i++) { c.fillStyle = i % 7 ? '#222' : '#c1121f'; c.fillText(String(i + 1), 32 + (i % 7) * 32, 226 + Math.floor(i / 7) * 34); }
});
