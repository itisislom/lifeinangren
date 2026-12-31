const STEP = 1 / 60;
const MAX_FRAME_TIME = 0.1;
const IDLE_FRAME = 60;

export class GameLoop {
  private accumulator = 0;
  private lastTime: number | null = null;
  private wasActive = false;

  constructor(
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number) => void,
    private readonly onActiveFrame: (frameTime: number) => void,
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
    requestAnimationFrame(this.onFrame);
    const isActive = document.hasFocus();
    const frameTime = this.lastTime === null ? 0 : time - this.lastTime;
    if (!isActive && this.lastTime !== null && frameTime < IDLE_FRAME) return;
    if (isActive && this.wasActive) this.onActiveFrame(frameTime);
    this.wasActive = isActive;
    this.advance(time);
  };
}
