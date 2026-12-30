const STEP = 1 / 60;
const MAX_FRAME_TIME = 0.1;

export class GameLoop {
  private accumulator = 0;
  private lastTime: number | null = null;

  constructor(
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number) => void,
  ) {}

  start(): void {
    requestAnimationFrame(this.onFrame);
  }

  advance(time: number): void {
    const elapsed = this.lastTime === null ? 0 : (time - this.lastTime) / 1000;
    this.lastTime = time;
    this.accumulator += Math.min(Math.max(elapsed, 0), MAX_FRAME_TIME);
    while (this.accumulator >= STEP) {
      this.step(STEP);
      this.accumulator -= STEP;
    }
    this.render(this.accumulator / STEP);
  }

  private readonly onFrame = (time: number): void => {
    this.advance(time);
    requestAnimationFrame(this.onFrame);
  };
}
