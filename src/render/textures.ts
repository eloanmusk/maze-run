import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { createRng } from '../utils/random';

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  return [c, g];
}

function finish(c: HTMLCanvasElement, repeat = true): Texture {
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function speckle(
  g: CanvasRenderingContext2D,
  size: number,
  count: number,
  seed: number,
  strength: number,
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const light = rng() > 0.5;
    g.fillStyle = light ? `rgba(255,255,255,${strength * rng()})` : `rgba(90,50,0,${strength * rng()})`;
    const s = 1 + rng() * 2;
    g.fillRect(rng() * size, rng() * size, s, s);
  }
}

/**
 * Plaster-like wall surface: soft vertical shading, faint stone courses and
 * fine grain. Subtle on purpose; the colour comes from the material.
 */
export function createWallTexture(): Texture {
  const size = 256;
  const [c, g] = canvas(size);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);

  const shade = g.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0, 'rgba(255,255,255,0.0)');
  shade.addColorStop(0.75, 'rgba(120,70,0,0.05)');
  shade.addColorStop(1, 'rgba(120,70,0,0.2)');
  g.fillStyle = shade;
  g.fillRect(0, 0, size, size);

  const courses = 3;
  for (let i = 1; i < courses; i++) {
    const y = Math.round((size / courses) * i);
    g.fillStyle = 'rgba(110,60,0,0.14)';
    g.fillRect(0, y - 1, size, 2);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(0, y + 1, size, 1);
  }
  for (let i = 0; i < courses; i++) {
    const x = i % 2 === 0 ? size / 2 : 0;
    const y0 = (size / courses) * i;
    g.fillStyle = 'rgba(110,60,0,0.1)';
    g.fillRect(x - 1, y0, 2, size / courses);
  }
  speckle(g, size, 2600, 11, 0.07);
  return finish(c);
}

/** Warm stone tiles: 4 x 4 per maze cell, with gentle per-tile variation. */
export function createFloorTexture(): Texture {
  const size = 512;
  const tiles = 4;
  const [c, g] = canvas(size);
  const rng = createRng(29);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const v = (rng() - 0.5) * 0.08;
      g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(120,70,0,${-v})`;
      g.fillRect(tx * step, ty * step, step, step);
    }
  }
  g.fillStyle = 'rgba(130,80,10,0.22)';
  for (let i = 0; i <= tiles; i++) {
    g.fillRect(i * step - 2, 0, 4, size);
    g.fillRect(0, i * step - 2, size, 4);
  }
  speckle(g, size, 5000, 31, 0.06);
  return finish(c);
}

/** Draws landmark symbol `index` centred at (0, 0) with radius r. */
export function drawSymbol(g: CanvasRenderingContext2D, index: number, r: number): void {
  g.beginPath();
  switch (index) {
    case 0:
      g.arc(0, 0, r, 0, Math.PI * 2);
      break;
    case 1:
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
        g.lineTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1 + r * 0.15);
      }
      break;
    case 2:
      g.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      break;
    case 3:
      g.moveTo(0, -r * 1.15);
      g.lineTo(r * 0.8, 0);
      g.lineTo(0, r * 1.15);
      g.lineTo(-r * 0.8, 0);
      break;
    case 4:
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.arc(0, 0, r * 0.5, 0, Math.PI * 2, true);
      break;
    case 5:
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      break;
    case 6: {
      const t = r * 0.36;
      g.moveTo(-t, -r);
      g.lineTo(t, -r);
      g.lineTo(t, -t);
      g.lineTo(r, -t);
      g.lineTo(r, t);
      g.lineTo(t, t);
      g.lineTo(t, r);
      g.lineTo(-t, r);
      g.lineTo(-t, t);
      g.lineTo(-r, t);
      g.lineTo(-r, -t);
      g.lineTo(-t, -t);
      break;
    }
    default:
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r * 1.1 : r * 0.45;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
  }
  g.closePath();
  g.fill('evenodd');
}

/** Floor marking for a landmark junction: a ring with the symbol inside. */
export function createGlyphTexture(symbol: number, color: string): Texture {
  const size = 256;
  const [c, g] = canvas(size);
  g.translate(size / 2, size / 2);
  g.strokeStyle = color;
  g.globalAlpha = 0.85;
  g.lineWidth = 10;
  g.beginPath();
  g.arc(0, 0, 112, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = color;
  drawSymbol(g, symbol, 58);
  return finish(c, false);
}

/** Soft radial glow used for the beacon halo. */
export function createGlowTexture(): Texture {
  const size = 128;
  const [c, g] = canvas(size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,220,180,0.6)');
  grad.addColorStop(1, 'rgba(255,160,90,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return finish(c, false);
}
