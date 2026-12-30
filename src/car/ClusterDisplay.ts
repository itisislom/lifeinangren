import * as THREE from "three";

const WIDTH = 1024;
const HEIGHT = 424;
const FONT = "Arial, sans-serif";
const START = Math.PI * 0.75;
const SWEEP = Math.PI * 1.5;
const TOP_SPEED = 240;
const TOP_RPM = 8000;
const NEEDLE_FOLLOW = 14;
const REDRAW_STEP = 0.0015;

const SPEED = { x: 512, y: 262, radius: 146 };
const RPM = { x: 196, y: 274, radius: 118 };
const FUEL = { x: 828, y: 274, radius: 118 };

type Dial = typeof SPEED;

export interface ClusterState {
  readonly speed: number;
  readonly rpm: number;
  readonly gear: string;
  readonly isOn: boolean;
}

function drawScale(pen: CanvasRenderingContext2D, dial: Dial, steps: number, parts: number, label: (step: number) => string, redFrom = Infinity): void {
  const { x, y, radius } = dial;
  for (let i = 0; i <= steps * parts; i++) {
    const angle = START + (SWEEP * i) / (steps * parts);
    const isMain = i % parts === 0;
    const inner = radius * (isMain ? 0.84 : 0.91);
    pen.strokeStyle = i / parts >= redFrom ? "#e2382c" : "#eef3f7";
    pen.lineWidth = isMain ? 4 : 2;
    pen.beginPath();
    pen.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    pen.lineTo(x + Math.cos(angle) * radius * 0.97, y + Math.sin(angle) * radius * 0.97);
    pen.stroke();
    if (!isMain) continue;
    pen.fillStyle = "#f3f6f8";
    pen.font = `600 ${Math.round(radius * 0.15)}px ${FONT}`;
    pen.fillText(label(i / parts), x + Math.cos(angle) * radius * 0.68, y + Math.sin(angle) * radius * 0.68);
  }
}

function drawFace(pen: CanvasRenderingContext2D, { x, y, radius }: Dial, ring: string): void {
  pen.fillStyle = "#07090b";
  pen.beginPath();
  pen.arc(x, y, radius * 1.06, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = ring;
  pen.lineWidth = 5;
  pen.stroke();
}

function drawBase(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#030405";
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  drawFace(pen, RPM, "#8d959c");
  drawFace(pen, FUEL, "#8d959c");
  drawFace(pen, SPEED, "#3f8fe0");
  drawScale(pen, RPM, 8, 4, String, 6.5);
  drawScale(pen, SPEED, 12, 4, (step) => String(step * 20));
  drawScale(pen, FUEL, 4, 2, (step) => ["E", "", "½", "", "F"][step]!);
  pen.fillStyle = "#aab4bc";
  pen.font = `500 15px ${FONT}`;
  pen.fillText("x1000 rpm", RPM.x, RPM.y + 44);
  pen.fillText("km/h", SPEED.x, SPEED.y + 76);
  pen.fillText("FUEL", FUEL.x, FUEL.y + 44);
  return canvas;
}

function drawNeedle(pen: CanvasRenderingContext2D, { x, y, radius }: Dial, share: number): void {
  const angle = START + SWEEP * share;
  pen.strokeStyle = "#ff4a33";
  pen.lineCap = "round";
  pen.lineWidth = 6;
  pen.beginPath();
  pen.moveTo(x + Math.cos(angle) * radius * 0.3, y + Math.sin(angle) * radius * 0.3);
  pen.lineTo(x + Math.cos(angle) * radius * 0.9, y + Math.sin(angle) * radius * 0.9);
  pen.stroke();
}

export class ClusterDisplay {
  readonly texture: THREE.CanvasTexture;
  private readonly base = drawBase();
  private readonly pen: CanvasRenderingContext2D;
  private speedShare = 0;
  private rpmShare = 0;
  private fuelShare = 0;
  private shown = "";

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.pen = canvas.getContext("2d")!;
    this.pen.textAlign = "center";
    this.pen.textBaseline = "middle";
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 8;
    this.texture.generateMipmaps = true;
  }

  update(dt: number, { speed, rpm, gear, isOn }: ClusterState): void {
    const follow = 1 - Math.exp(-NEEDLE_FOLLOW * dt);
    const kmh = Math.abs(speed) * 3.6;
    this.speedShare += (Math.min(kmh / TOP_SPEED, 1) - this.speedShare) * follow;
    this.rpmShare += ((isOn ? rpm / TOP_RPM : 0) - this.rpmShare) * follow;
    this.fuelShare += ((isOn ? 0.75 : 0) - this.fuelShare) * follow * 0.25;
    const step = (share: number): number => Math.round(share / REDRAW_STEP);
    const digits = isOn ? String(Math.round(kmh)) : "";
    const state = [step(this.speedShare), step(this.rpmShare), step(this.fuelShare), digits, gear].join();
    if (state === this.shown) return;
    this.shown = state;

    const { pen } = this;
    pen.drawImage(this.base, 0, 0);
    drawNeedle(pen, RPM, this.rpmShare);
    drawNeedle(pen, SPEED, this.speedShare);
    drawNeedle(pen, FUEL, this.fuelShare);
    pen.fillStyle = "#ffffff";
    pen.font = `700 46px ${FONT}`;
    pen.fillText(digits, SPEED.x, SPEED.y - 8);
    pen.fillStyle = "#7fc0ff";
    pen.font = `700 30px ${FONT}`;
    pen.fillText(isOn ? gear : "", SPEED.x, SPEED.y + 38);
    this.texture.needsUpdate = true;
  }
}
