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
export const calendarTexture = () => canvas(256, 384, (c) => {
  c.fillStyle = '#fbf6e6'; c.fillRect(0, 0, 256, 384);
  const g = c.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, '#f39a2d'); g.addColorStop(1, '#c43c2f');
  c.fillStyle = g; c.fillRect(12, 12, 232, 180);
  c.fillStyle = '#ffe28a'; c.beginPath(); c.arc(128, 112, 42, 0, 7); c.fill();
  c.fillStyle = '#264f3c'; c.beginPath(); c.moveTo(12, 192); c.quadraticCurveTo(80, 110, 140, 192); c.quadraticCurveTo(190, 130, 244, 192); c.fill();
  c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
  for (let i = 0; i < 31; i++) { c.fillStyle = i % 7 ? '#222' : '#c1121f'; c.fillText(String(i + 1), 32 + (i % 7) * 32, 226 + Math.floor(i / 7) * 34); }
});
