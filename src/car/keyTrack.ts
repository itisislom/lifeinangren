export type Key = readonly [time: number, value: number];

export function smoothTrack(keys: readonly Key[], time: number): number {
  const last = keys.length - 1;
  if (time <= keys[0]![0]) return keys[0]![1];
  if (time >= keys[last]![0]) return keys[last]![1];
  let i = 0;
  while (time > keys[i + 1]![0]) i++;
  const [t0, v0] = keys[i]!;
  const [t1, v1] = keys[i + 1]!;
  const slope = (at: number): number => {
    if (at === 0 || at === last) return 0;
    const [ta, va] = keys[at - 1]!;
    const [tb, vb] = keys[at + 1]!;
    const value = keys[at]![1];
    return (value - va) * (vb - value) <= 0 ? 0 : (vb - va) / (tb - ta);
  };
  const span = t1 - t0;
  const t = (time - t0) / span;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    v0 * (2 * t3 - 3 * t2 + 1) + slope(i) * span * (t3 - 2 * t2 + t) + v1 * (3 * t2 - 2 * t3) + slope(i + 1) * span * (t3 - t2)
  );
}
