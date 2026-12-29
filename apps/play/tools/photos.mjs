/**
 * Prepares the surface photographs in src/scene/photos.
 * Source: Poly Haven (https://polyhaven.com), CC0. Run: npm run photos
 * With --stand-in it makes simple noise instead, for work without a network.
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
const LIST = JSON.parse(process.env.PHOTOS ?? 'null') ?? (await import('./photos.json', { with: { type: 'json' } })).default, OUT = 'src/scene/photos', means = {};
for (const [name, { asset, size, tint, quality = 78 }] of Object.entries(LIST)) {
  let diff, nor;
  if (process.argv.includes('--stand-in')) {
    const px = Buffer.from(Array.from({ length: 256 * 256 * 3 }, (_, i) => tint[i % 3] + Math.random() * 30)); diff = await sharp(px, { raw: { width: 256, height: 256, channels: 3 } }).png().toBuffer();
    nor = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#8080ff' } }).png().toBuffer();
  } else {
    const get = async (kind) => { const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${asset}/${asset}_${kind}_1k.jpg`); if (!r.ok) throw new Error(`${asset} ${kind}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
    [diff, nor] = await Promise.all([get('diff'), get('nor_gl')]);
  }
  let img = sharp(diff).resize(size, size); if (name === 'plaster' || name === 'cloth') img = img.grayscale().toColourspace('srgb');
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true }), lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const sum = [0, 0, 0]; for (let i = 0; i < data.length; i++) sum[info.channels < 3 ? 0 : i % 3] += lin(data[i]);
  means[name] = (info.channels < 3 ? [sum[0], sum[0], sum[0]] : sum).map((s) => +(s / (size * size)).toFixed(4));
  await sharp(data, { raw: info }).webp({ quality }).toFile(`${OUT}/${name}.webp`);
  await sharp(nor).resize(size, size).webp({ quality: 82 }).toFile(`${OUT}/${name}_n.webp`);
}
writeFileSync(`${OUT}/means.json`, JSON.stringify(means, null, 1) + '\n');
