import { randomFrom } from "./buildingStyles";
import { CELL, type CellPainter } from "./cellPainters";

const MATTE = 215;
const GLASS = 26;

export function paintOrnament(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#e2e1d8", MATTE);
  p.rect(0, 0, 12, CELL, "#2f5f63", MATTE);
  p.rect(CELL - 12, 0, 12, CELL, "#2f5f63", MATTE);
  for (const [x, y] of [[128, 128], [16, 0], [240, 0], [16, 256], [240, 256]] as const) {
    p.ring(x, y, 92, 9, "#2f5f63");
    p.ring(x, y, 58, 7, "#3f7a7c");
    p.diamond(x, y, 34, 34, "#2f5f63");
    p.diamond(x, y, 16, 16, "#e2e1d8");
  }
}

export function paintShopDoor(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#8d8b84", 150);
  p.rect(8, 8, 240, 44, "#1d2326", GLASS);
  p.rect(8, 60, 70, 196, p.shade("#262d30", "#14181a"), GLASS);
  p.rect(84, 60, 78, 196, "#d9d8d2", 140);
  p.rect(92, 68, 62, 180, p.shade("#2f383b", "#171c1f"), GLASS);
  p.rect(168, 60, 80, 196, p.shade("#262d30", "#14181a"), GLASS);
  p.rect(104, 120, 36, 34, "#e8e6de", MATTE);
  for (let x = 14; x < CELL; x += 13) if (x < 82 || x > 164) p.veil(x, 8, 4, 248, "#5b4a40", 0.95);
  for (const y of [30, 110, 180]) {
    p.veil(8, y, 72, 4, "#5b4a40", 0.95);
    p.veil(166, y, 82, 4, "#5b4a40", 0.95);
  }
}

export function paintShopSign([left, right]: readonly [CellPainter, CellPainter]): void {
  for (const p of [left, right]) {
    p.rect(0, 0, CELL, 128, "#efe9e2", MATTE);
    p.rect(0, 128, CELL, 128, "#c8463e", MATTE);
  }
  left.text("ВИНО-ВОДКА", CELL, 66, 88, "#c23a34", CELL * 2 - 40);
  left.text("СИГАРЕТЫ", CELL, 194, 88, "#f2ece4", CELL * 2 - 70);
}

export function paintNumber(p: CellPainter, value: string, wall: string): void {
  p.rect(0, 0, CELL, CELL, wall, MATTE);
  p.text(value, CELL / 2, CELL / 2 + 8, 190, "#26241f", CELL - 24);
}

export function paintCarpets(p: CellPainter): void {
  const rugs = [
    { left: 0, right: 54, tones: ["#6b4a35", "#8a6547", "#54392a"] },
    { left: 54, right: 150, tones: ["#e0c49a", "#d8b07c", "#ead7b6"] },
    { left: 150, right: CELL, tones: ["#b8322b", "#a02823", "#c9463a"] },
  ] as const;
  rugs.forEach(({ left, right, tones }, rug) => {
    p.rect(left, 0, right - left, CELL, tones[0], MATTE);
    for (let i = 0; i < 46; i++) {
      const x = left + randomFrom(60 + rug, i * 3) * (right - left - 10);
      const y = randomFrom(60 + rug, i * 3 + 1) * (CELL - 24);
      p.veil(x, y, 10, 24, tones[1 + (i % 2)]!, 0.55);
    }
    p.veil(right - 4, 0, 4, CELL, "#2a201a", 0.6);
    p.veil(left, CELL - 12, right - left, 12, "#2a201a", 0.25);
  });
}

export function paintBin(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, p.shade("#7fae91", "#5f8a71"), 140);
  for (let x = 0; x < CELL; x += 32) {
    p.veil(x, 0, 12, CELL, "#a9cdb6", 0.5);
    p.veil(x + 20, 0, 8, CELL, "#33523f", 0.45);
  }
  p.rect(0, 0, CELL, 18, "#6d9a7e", 140);
  for (let i = 0; i < 40; i++) {
    p.blot(randomFrom(77, i * 3) * CELL, 120 + randomFrom(77, i * 3 + 1) * 130, 2 + randomFrom(77, i * 3 + 2) * 6, "#6b4630", 0.45);
  }
}
