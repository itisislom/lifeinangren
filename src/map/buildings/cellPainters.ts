import { randomFrom } from "./buildingStyles";

type Context = CanvasRenderingContext2D;

export const CELL = 256;
const GLASS_ROUGHNESS = 24;
const FRAME_ROUGHNESS = 170;
const MATTE_ROUGHNESS = 225;

export class CellPainter {
  constructor(
    private readonly color: Context,
    private readonly rough: Context,
    private readonly left: number,
    private readonly top: number,
  ) {}

  rect(x: number, y: number, w: number, h: number, fill: string | CanvasGradient, roughness: number): void {
    this.color.fillStyle = fill;
    this.color.fillRect(this.left + x, this.top + y, w, h);
    this.rough.fillStyle = `rgb(0,${roughness},0)`;
    this.rough.fillRect(this.left + x, this.top + y, w, h);
  }

  glass(x: number, y: number, w: number, h: number): void {
    this.rect(x, y, w, h, this.shade("#2b3338", "#12161a"), GLASS_ROUGHNESS);
    this.rough.fillStyle = `rgb(255,${GLASS_ROUGHNESS},0)`;
    this.rough.fillRect(this.left + x, this.top + y, w, h);
  }

  veil(x: number, y: number, w: number, h: number, fill: string, opacity: number): void {
    this.color.globalAlpha = opacity;
    this.color.fillStyle = fill;
    this.color.fillRect(this.left + x, this.top + y, w, h);
    this.color.globalAlpha = 1;
  }

  diamond(x: number, y: number, radiusX: number, radiusY: number, fill: string): void {
    this.color.fillStyle = fill;
    this.color.beginPath();
    this.color.moveTo(this.left + x, this.top + y - radiusY);
    this.color.lineTo(this.left + x + radiusX, this.top + y);
    this.color.lineTo(this.left + x, this.top + y + radiusY);
    this.color.lineTo(this.left + x - radiusX, this.top + y);
    this.color.fill();
  }

  blot(x: number, y: number, radius: number, fill: string, opacity: number): void {
    this.color.globalAlpha = opacity;
    this.color.fillStyle = fill;
    this.color.beginPath();
    this.color.arc(this.left + x, this.top + y, radius, 0, Math.PI * 2);
    this.color.fill();
    this.color.globalAlpha = 1;
  }

  ring(x: number, y: number, radius: number, width: number, stroke: string): void {
    this.color.save();
    this.color.beginPath();
    this.color.rect(this.left, this.top, CELL, CELL);
    this.color.clip();
    this.color.strokeStyle = stroke;
    this.color.lineWidth = width;
    this.color.beginPath();
    this.color.arc(this.left + x, this.top + y, radius, 0, Math.PI * 2);
    this.color.stroke();
    this.color.restore();
  }

  text(value: string, x: number, y: number, size: number, fill: string, widest: number): void {
    this.color.fillStyle = fill;
    this.color.font = `bold ${size}px Arial, sans-serif`;
    this.color.textAlign = "center";
    this.color.textBaseline = "middle";
    this.color.fillText(value, this.left + x, this.top + y, widest);
  }

  shade(from: string, to: string): CanvasGradient {
    const gradient = this.color.createLinearGradient(0, this.top, 0, this.top + CELL);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    return gradient;
  }
}

export function paintGlazing(p: CellPainter, sashes: number, frame: string): void {
  const border = 12;
  const post = 9;
  p.rect(0, 0, CELL, CELL, frame, FRAME_ROUGHNESS);
  const width = (CELL - border * 2 - post * (sashes - 1)) / sashes;
  for (let i = 0; i < sashes; i++) {
    const x = border + i * (width + post);
    p.glass(x, border, width, CELL - border * 2);
    if (i === 0) p.rect(x, border + 62, width, 7, frame, FRAME_ROUGHNESS);
  }
}

export function paintSlot(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#8f8a80", FRAME_ROUGHNESS);
  p.glass(20, 24, 216, 208);
}

export function paintDoor(p: CellPainter, base: string, shade: string): void {
  p.rect(0, 0, CELL, CELL, "#4a3b33", FRAME_ROUGHNESS);
  p.rect(14, 12, 142, 244, p.shade(base, shade), 130);
  p.rect(164, 12, 80, 244, p.shade(base, shade), 130);
  p.glass(36, 40, 96, 60);
  p.rect(138, 130, 8, 34, "#b9b6ad", 90);
}

export function paintGate(p: CellPainter, base: string, shade: string, rust: number, seed: number): void {
  p.rect(0, 0, CELL, CELL, "#3a3633", FRAME_ROUGHNESS);
  p.rect(8, 8, 118, 248, p.shade(base, shade), 150);
  p.rect(130, 8, 118, 248, p.shade(base, shade), 150);
  for (const x of [38, 66, 94, 160, 188, 216]) p.rect(x, 8, 3, 248, shade, 150);
  for (const y of [70, 186]) p.veil(8, y, 240, 5, "#1e1b19", 0.35);
  for (let i = 0; i < rust * 9; i++) {
    const centerX = 16 + randomFrom(seed, i * 3) * 222;
    const depth = randomFrom(seed, i * 3 + 1);
    const centerY = 20 + (1 - depth * depth) * 222;
    const spread = 4 + randomFrom(seed, i * 3 + 2) * 12;
    for (let k = 0; k < 26; k++) {
      const x = centerX + (randomFrom(seed + i, k * 4) + randomFrom(seed + i, k * 4 + 1) - 1) * spread;
      const y = centerY + (randomFrom(seed + i, k * 4 + 2) + randomFrom(seed + i, k * 4 + 3) - 1) * spread * 0.7;
      p.blot(x, y, 0.8 + randomFrom(seed + i, k + 200) * 2.2, k % 3 === 0 ? "#5f341f" : "#85502f", 0.5);
    }
    p.veil(centerX - 1, centerY, 2, spread * 2.4, "#7a4426", 0.35);
  }
  p.veil(8, 226, 240, 30, "#8c7558", 0.4);
  p.rect(112, 128, 32, 12, "#22201e", 120);
}

export function paintBrick(p: CellPainter): void {
  const rows = 16;
  const columns = 9;
  p.rect(0, 0, CELL, CELL, "#b3a493", MATTE_ROUGHNESS);
  const height = CELL / rows;
  const width = CELL / columns;
  const tones = ["#a75f3f", "#b56a45", "#9b5538", "#be7850", "#a9643f"];
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column < columns; column++) {
      const tone = tones[Math.floor(randomFrom(311, row * 20 + column) * tones.length)]!;
      const x = (column + (row % 2) / 2) * width + 1.5;
      const left = Math.max(x, 0);
      p.rect(left, row * height + 1.5, Math.min(x + width - 3, CELL) - left, height - 3, tone, MATTE_ROUGHNESS);
    }
  }
}

export function paintDiamonds(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#d9dcd8", MATTE_ROUGHNESS);
  const step = CELL / 4;
  for (let row = 0; row <= 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = (column + 0.5) * step;
      if (row < 4) p.diamond(x, (row + 0.5) * step, step * 0.46, step * 0.46, "#5b84a6");
      if (row < 4) p.diamond(x, (row + 0.5) * step, step * 0.2, step * 0.2, "#cfd8da");
      if (row > 0 && row < 4 && column > 0) p.diamond(column * step, row * step, step * 0.2, step * 0.2, "#3f6687");
    }
  }
  paintGrout(p, 26, 0.12);
}

export function paintDots(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#d8d6cd", MATTE_ROUGHNESS);
  const count = 26;
  const step = CELL / count;
  for (let i = 0; i < count * count; i++) {
    const roll = randomFrom(97, i);
    if (roll > 0.3) continue;
    const tone = roll < 0.16 ? "#6d6a66" : "#a9a59b";
    p.rect((i % count) * step, Math.floor(i / count) * step, step, step, tone, MATTE_ROUGHNESS);
  }
  paintGrout(p, count, 0.2);
}

function paintGrout(p: CellPainter, count: number, opacity: number): void {
  for (let i = 1; i < count; i++) {
    p.veil((i * CELL) / count, 0, 1, CELL, "#5c5a54", opacity);
    p.veil(0, (i * CELL) / count, CELL, 1, "#5c5a54", opacity);
  }
}

export function paintAircon(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#cfcdc4", 150);
  p.blot(104, 128, 98, "#8f908c", 1);
  for (let radius = 90; radius > 10; radius -= 14) {
    p.blot(104, 128, radius, "#33363a", 0.8);
    p.blot(104, 128, radius - 7, "#a5a6a1", 0.75);
  }
  for (let y = 24; y < 236; y += 16) p.veil(210, y, 34, 6, "#6c6c68", 0.7);
}

export function paintCurtained(p: CellPainter): void {
  const frame = "#e4e5e2";
  const [side, rail, panes] = [8, 24, 3];
  p.rect(0, 0, CELL, CELL, frame, 150);
  const width = (CELL - side * (panes + 1)) / panes;
  for (let pane = 0; pane < panes; pane++) {
    const left = side + pane * (width + side);
    p.rect(left, rail, width, CELL - rail * 2, p.shade("#d9d2bf", "#c2baa6"), GLASS_ROUGHNESS);
    for (let x = 0; x < width; x++) {
      const fold = Math.sin((left + x) * 0.42 + Math.sin((left + x) * 0.09) * 2);
      p.veil(left + x, rail, 1, CELL - rail * 2, fold > 0 ? "#f4efe0" : "#6f6856", Math.abs(fold) * 0.3);
    }
    p.veil(left, rail, width, 26, "#1c1a17", 0.28);
  }
}
