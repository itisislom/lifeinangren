import { randomFrom } from "./buildingStyles";
import { CELL, type CellPainter } from "./cellPainters";

const MATTE = 215;

export function paintBanner(context: CanvasRenderingContext2D, rough: CanvasRenderingContext2D, left: number, top: number, width: number): void {
  context.fillStyle = "#1f58a6";
  context.fillRect(left, top, width, CELL);
  rough.fillStyle = `rgb(0,${MATTE},0)`;
  rough.fillRect(left, top, width, CELL);
  context.fillStyle = "#f3d23a";
  context.font = "bold 118px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("ШКОЛА №34-МАКТАБ", left + width / 2, top + CELL / 2, width - 60);
  context.strokeStyle = "#f3d23a";
  context.lineWidth = 6;
  context.strokeRect(left + 14, top + 14, width - 28, CELL - 28);
}

export function paintMural(painters: readonly CellPainter[]): void {
  painters.forEach((p, part) => {
    p.rect(0, 0, CELL, CELL, p.shade("#6fa9c6", "#5f9f86"), MATTE);
    for (let i = 0; i < 70; i++) {
      const roll = (k: number): number => randomFrom(700 + part, i * 4 + k);
      const tones = ["#3f7f9f", "#8cc3cf", "#4f8f6e", "#e2d8a4", "#2f668c", "#79b48d"];
      const tone = tones[Math.floor(roll(3) * tones.length)]!;
      p.diamond(24 + roll(0) * (CELL - 48), 24 + roll(1) * (CELL - 48), 8 + roll(2) * 15, 8 + roll(1) * 15, tone);
    }
    const sunX = part === 0 ? 190 : 66;
    p.blot(sunX, 92, 42, "#e9cf6a", 0.9);
    p.blot(sunX, 92, 28, "#d99b45", 0.9);
    p.veil(0, 200, CELL, 56, "#3f7a55", 0.7);
  });
}

export function paintMedallion(p: CellPainter, wall: string): void {
  p.rect(0, 0, CELL, CELL, wall, MATTE);
  p.blot(128, 128, 124, "#e6e2d3", 1);
  p.blot(128, 128, 110, "#3f86a6", 1);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    p.blot(128 + Math.cos(angle) * 62, 128 + Math.sin(angle) * 62, 26, "#e4d8a2", 1);
  }
  p.blot(128, 128, 38, "#b9603f", 1);
}

export function paintStar(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#b9ced8", MATTE);
  p.rect(16, 16, CELL - 32, CELL - 32, "#a3c0ce", MATTE);
  p.rect(62, 62, 132, 132, "#2f6fae", MATTE);
  p.diamond(128, 128, 94, 94, "#2f6fae");
  p.diamond(128, 128, 62, 62, "#dfe6e6");
  p.diamond(128, 128, 34, 34, "#3f86bd");
  for (let i = 1; i < 32; i++) {
    p.veil(i * 8, 0, 1, CELL, "#5c6a70", 0.25);
    p.veil(0, i * 8, CELL, 1, "#5c6a70", 0.25);
  }
}

export function paintBlueMosaic(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#5f8fc0", MATTE);
  const tones = ["#4c80b6", "#5f8fc0", "#6f9dca", "#5687bb", "#83abd1"];
  for (let i = 0; i < 32 * 32; i++) {
    const roll = randomFrom(911, i);
    const tone = roll > 0.96 ? "#ccd7dc" : tones[Math.floor(roll * tones.length)]!;
    p.rect((i % 32) * 8, Math.floor(i / 32) * 8, 8, 8, tone, MATTE);
  }
  for (let i = 1; i < 32; i++) {
    p.veil(i * 8, 0, 1, CELL, "#1b3c5e", 0.35);
    p.veil(0, i * 8, CELL, 1, "#1b3c5e", 0.35);
  }
}

export function paintWhiteDoor(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#dcdcd6", 150);
  for (const x of [14, 134]) {
    p.rect(x, 14, 108, 150, p.shade("#39454b", "#1a2024"), 26);
    p.rect(x, 176, 108, 70, "#cfcfc8", 150);
  }
  p.rect(120, 130, 16, 26, "#8b8d8c", 80);
}
