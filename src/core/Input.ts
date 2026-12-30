import type { FlyInput } from "../types";

const FORWARD = ["KeyW", "ArrowUp"];
const BACKWARD = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["Space"];
const DOWN = ["KeyC"];
const RUN = ["ShiftLeft", "ShiftRight"];

export class Input {
  readonly move: FlyInput;
  private readonly state = { forward: 0, right: 0, rise: 0, run: false };
  private readonly pressed = new Set<string>();

  constructor(private readonly actions: Readonly<Record<string, () => void>>) {
    this.move = this.state;
    window.addEventListener("keydown", ({ code, repeat }) => {
      if (!repeat) this.actions[code]?.();
      this.pressed.add(code);
      this.update();
    });
    window.addEventListener("keyup", ({ code }) => {
      this.pressed.delete(code);
      this.update();
    });
    window.addEventListener("blur", () => {
      this.pressed.clear();
      this.update();
    });
  }

  private update(): void {
    this.state.forward = this.axis(FORWARD, BACKWARD);
    this.state.right = this.axis(RIGHT, LEFT);
    this.state.rise = this.axis(UP, DOWN);
    this.state.run = RUN.some((code) => this.pressed.has(code));
  }

  private axis(positive: readonly string[], negative: readonly string[]): number {
    const isPressed = (code: string): boolean => this.pressed.has(code);
    return Number(positive.some(isPressed)) - Number(negative.some(isPressed));
  }
}
