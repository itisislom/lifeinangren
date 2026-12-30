import { randomFrom } from "./buildingStyles";
import { CELL, type CellPainter } from "./cellPainters";

const MATTE = 215;
const GLOSS = 120;
const GLASS = 26;
const HALF = CELL / 2;
const BLUE = "#1d4fa3";
const NAVY = "#163a7c";
const RED = "#c8343a";
const WHITE = "#f1f1ec";

export function paintMasonry(p: CellPainter): void {
  const rows = 10;
  const columns = 6;
  const tones = ["#dcc4a0", "#e3cdab", "#d2b893", "#ccb08a", "#dfc7a2", "#d6bd99"];
  p.rect(0, 0, CELL, CELL, "#a08a6b", MATTE);
  const height = CELL / rows;
  const width = CELL / columns;
  for (let row = 0; row < rows; row++) {
    const shift = randomFrom(520, row) * 0.3 + (row % 2) * 0.5;
    for (let column = -1; column < columns; column++) {
      const key = row * 20 + ((column + columns) % columns);
      const tone = tones[Math.floor(randomFrom(521, key) * tones.length)]!;
      const left = Math.max(0, (column + shift) * width + 1.5 + randomFrom(522, key) * 1.5);
      const right = Math.min(CELL, (column + shift + 1) * width - 1.5);
      const top = row * height + 1.5 + randomFrom(523, key) * 1.5;
      if (right <= left) continue;
      p.rect(left, top, right - left, height - 3.5, tone, MATTE);
      p.veil(left, top + height - 6, right - left, 2.5, "#5d4a36", 0.35);
      for (let i = 0; i < 9; i++) {
        const x = left + randomFrom(key + 60, i * 2) * (right - left);
        p.veil(x, top + randomFrom(key + 60, i * 2 + 1) * (height - 6), 2, 2, i % 2 ? "#6e583f" : "#dcc6a8", 0.5);
      }
    }
  }
}

export function paintSchoolDoor(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#dedfda", GLOSS);
  p.rect(10, 8, 236, 248, "#ecece7", GLOSS);
  p.rect(38, 26, 180, 122, "#b9b9b3", GLOSS);
  p.rect(46, 32, 164, 110, "#a9bbbb", 70);
  for (let row = 0; row < 14; row++) {
    for (let column = 0; column < 11; column++) {
      const x = 54 + column * 15 + (row % 2) * 7;
      const y = 38 + row * 7.6;
      if (x > 206) continue;
      p.blot(x, y, 4, "#7f9496", 0.6);
      p.blot(x - 1.2, y - 1.2, 2.2, "#eaf3f2", 0.85);
    }
  }
  p.rect(38, 164, 180, 76, "#d6d7d1", GLOSS);
  p.rect(44, 169, 168, 66, "#e6e7e2", GLOSS);
  p.rect(222, 138, 9, 34, "#8d8f8e", 70);
}

function paintEmblem(p: CellPainter, x: number, y: number, radius: number): void {
  p.blot(x, y, radius, WHITE, 1);
  p.blot(x, y, radius * 0.86, RED, 1);
  p.blot(x, y, radius * 0.62, WHITE, 1);
  p.blot(x, y, radius * 0.5, BLUE, 1);
}

export function paintLongSigns(cells: readonly CellPainter[]): void {
  const first = cells[0]!;
  const width = CELL * cells.length;
  for (const p of cells) {
    p.rect(0, 0, CELL, HALF, BLUE, GLOSS);
    p.rect(0, 0, CELL, 7, "#dfe6ee", GLOSS);
    p.rect(0, HALF - 7, CELL, 7, RED, GLOSS);
    p.rect(0, HALF, CELL, HALF, "#17301c", GLOSS);
  }
  first.text("PEPSI", width * 0.27, HALF / 2 + 4, 92, WHITE, 330);
  first.text("MARKET", width * 0.74, HALF / 2 + 4, 92, WHITE, 420);
  paintEmblem(cells[1]!, width * 0.46 - CELL, HALF / 2, 46);
  first.text("ADDMARKET", width / 2, HALF * 1.5 + 4, 112, "#5fd64a", width - 90);
}

export function paintShopPoster(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, NAVY, GLOSS);
  p.rect(10, 10, CELL - 20, CELL - 20, p.shade("#2a68c4", BLUE), GLOSS);
  for (const [x, tone] of [[70, "#3a1f18"], [128, "#40221a"], [186, "#3a1f18"]] as const) {
    p.rect(x - 9, 62, 18, 40, tone, GLASS);
    p.rect(x - 20, 100, 40, 112, tone, GLASS);
    p.rect(x - 20, 132, 40, 40, BLUE, GLOSS);
    p.rect(x - 20, 148, 40, 9, WHITE, GLOSS);
    p.rect(x - 9, 54, 18, 10, RED, GLOSS);
  }
  p.text("PEPSI", CELL / 2, 34, 44, WHITE, CELL - 40);
}

export function paintShelves(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, p.shade("#3b3732", "#262320"), MATTE);
  const tones = ["#c9443a", "#e0b64a", "#3f7fb8", "#d9d5c8", "#5c9a56", "#d8813c", "#7a4b8f", "#e8e4da"];
  for (let shelf = 0; shelf < 5; shelf++) {
    const base = 48 + shelf * 50;
    let x = 6;
    for (let i = 0; x < CELL - 14; i++) {
      const width = 15 + randomFrom(610 + shelf, i * 3) * 20;
      const height = 18 + randomFrom(610 + shelf, i * 3 + 1) * 20;
      p.rect(x, base - height, width, height, tones[Math.floor(randomFrom(610 + shelf, i * 3 + 2) * tones.length)]!, GLOSS);
      p.rect(x + 2, base - height * 0.62, width - 4, height * 0.3, "#efece2", GLOSS);
      x += width + 3;
    }
    p.rect(0, base, CELL, 6, "#9c958a", GLOSS);
  }
}

export function paintBusSign(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, WHITE, GLOSS);
  p.rect(12, 12, CELL - 24, CELL - 24, "#1f56b0", GLOSS);
  p.rect(46, 44, 164, 168, WHITE, GLOSS);
  p.rect(62, 74, 132, 112, "#16181b", GLOSS);
  p.rect(74, 86, 108, 52, WHITE, GLOSS);
  p.rect(88, 60, 80, 10, "#16181b", GLOSS);
  for (const x of [82, 174]) p.blot(x, 162, 9, WHITE, 1);
  for (const x of [70, 164]) p.rect(x, 186, 22, 16, "#16181b", GLOSS);
}

export function paintZigzag(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#b3bfc6", MATTE);
  const step = CELL / 4;
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const [x, y] = [(column + 0.5) * step, (row + 0.5) * step];
      p.diamond(x, y, step * 0.46, step * 0.46, "#7f97a6");
      p.diamond(x, y, step * 0.26, step * 0.26, "#d5dcdf");
    }
  }
  for (let i = 0; i <= 8; i++) p.veil(0, i * 32 - 1, CELL, 2, "#5a6a73", 0.3);
}

export function paintShopfront(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, p.shade("#2d3a3a", "#1a2122"), GLASS);
  for (const [x, w] of [[18, 60], [98, 70], [186, 50]] as const) p.veil(x, 40, w, 130, "#8fa3a0", 0.18);
  for (let i = 0; i < 26; i++) {
    const x = randomFrom(733, i * 3) * CELL;
    p.veil(x, 176 + randomFrom(733, i * 3 + 1) * 30, 7, 60, i % 3 ? "#5f9a63" : "#a9c9a6", 0.55);
  }
  p.rect(0, 238, CELL, 18, "#d8d8d2", GLOSS);
  p.rect(0, 0, 6, CELL, "#d8d8d2", GLOSS);
  p.rect(CELL - 6, 0, 6, CELL, "#d8d8d2", GLOSS);
}

export function paintBlueShopDoor(p: CellPainter): void {
  p.rect(0, 0, CELL, CELL, "#e9eeee", GLOSS);
  p.rect(12, 10, 232, 246, "#d8dfe0", GLOSS);
  p.rect(26, 24, 204, 130, p.shade("#2f3a3f", "#1a2124"), GLASS);
  p.rect(124, 24, 8, 232, "#e9eeee", GLOSS);
  for (const x of [26, 138]) p.rect(x, 168, 92, 76, "#c3d4da", GLOSS);
  p.rect(56, 60, 52, 36, WHITE, MATTE);
  p.rect(136, 140, 7, 30, "#7d8283", 70);
}
