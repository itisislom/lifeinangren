const SCALES = [1, 0.86, 0.74, 0.64] as const;
const SAMPLE_TIME = 1000;
const SLOW_FRAME = 18.5;
const STEADY_FRAME = 17.4;
const LONGEST_FRAME = 250;
const FIRST_WAIT = 8000;
const LONGEST_WAIT = 128000;
const QUICK_RETURN = 4000;

export class RenderScale {
  private step = 0;
  private spent = 0;
  private frames = 0;
  private steadyFor = 0;
  private sinceRaise = Infinity;
  private wait = FIRST_WAIT;

  get value(): number {
    return SCALES[this.step]!;
  }

  measure(frameTime: number): boolean {
    if (frameTime > LONGEST_FRAME) return false;
    this.spent += frameTime;
    this.frames++;
    if (this.spent < SAMPLE_TIME) return false;
    const { spent } = this;
    const average = spent / this.frames;
    this.spent = 0;
    this.frames = 0;
    this.sinceRaise += spent;
    if (average > SLOW_FRAME) return this.lower();
    this.steadyFor = average < STEADY_FRAME ? this.steadyFor + spent : 0;
    return this.steadyFor >= this.wait && this.raise();
  }

  private lower(): boolean {
    this.steadyFor = 0;
    if (this.step === SCALES.length - 1) return false;
    this.wait = this.sinceRaise < QUICK_RETURN ? Math.min(this.wait * 2, LONGEST_WAIT) : FIRST_WAIT;
    this.sinceRaise = Infinity;
    this.step++;
    return true;
  }

  private raise(): boolean {
    this.steadyFor = 0;
    if (this.step === 0) return false;
    this.sinceRaise = 0;
    this.step--;
    return true;
  }
}
