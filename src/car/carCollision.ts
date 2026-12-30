import { CAR, CENTER_AHEAD_OF_ORIGIN } from "./carConfig";

export interface Obstacle {
  readonly ax: number;
  readonly az: number;
  readonly dx: number;
  readonly dz: number;
  readonly radius: number;
}

export interface MovingBody {
  x: number;
  z: number;
  velocityX: number;
  velocityZ: number;
  yawRate: number;
  readonly yaw: number;
  readonly originX: number;
  readonly originZ: number;
}

interface Contact {
  depth: number;
  right: number;
  ahead: number;
  pointRight: number;
  pointAhead: number;
}

const BOUNCE = 0.12;
const SCRAPE = 0.35;
const HALF_WIDTH = CAR.halfWidth - CAR.cornerRadius;
const HALF_LENGTH = CAR.halfLength - CAR.cornerRadius;

function clamp(value: number, limit: number): number {
  return Math.min(Math.max(value, -limit), limit);
}

function clipInside(p: number, d: number, limit: number, range: [number, number]): boolean {
  if (Math.abs(d) < 1e-9) return Math.abs(p) <= limit;
  const t0 = (-limit - p) / d;
  const t1 = (limit - p) / d;
  range[0] = Math.max(range[0], Math.min(t0, t1));
  range[1] = Math.min(range[1], Math.max(t0, t1));
  return range[0] <= range[1];
}

export function findContact(r0: number, a0: number, r1: number, a1: number, radius: number): Contact | null {
  const reach = CAR.cornerRadius + radius;
  const dr = r1 - r0;
  const da = a1 - a0;
  const range: [number, number] = [0, 1];
  if (clipInside(r0, dr, HALF_WIDTH, range) && clipInside(a0, da, HALF_LENGTH, range)) {
    const middle = (range[0] + range[1]) / 2;
    const r = r0 + dr * middle;
    const a = a0 + da * middle;
    const outRight = HALF_WIDTH - Math.abs(r);
    const outAhead = HALF_LENGTH - Math.abs(a);
    if (outRight < outAhead) {
      return { depth: outRight + reach, right: -Math.sign(r || 1), ahead: 0, pointRight: r, pointAhead: a };
    }
    return { depth: outAhead + reach, right: 0, ahead: -Math.sign(a || 1), pointRight: r, pointAhead: a };
  }

  let best: Contact | null = null;
  const consider = (wallR: number, wallA: number, bodyR: number, bodyA: number): void => {
    const awayR = bodyR - wallR;
    const awayA = bodyA - wallA;
    const distance = Math.hypot(awayR, awayA);
    const depth = reach - distance;
    if (depth <= 0 || distance < 1e-6 || (best && depth <= best.depth)) return;
    best = { depth, right: awayR / distance, ahead: awayA / distance, pointRight: wallR, pointAhead: wallA };
  };
  for (const [r, a] of [[r0, a0], [r1, a1]] as const) consider(r, a, clamp(r, HALF_WIDTH), clamp(a, HALF_LENGTH));
  const lengthSquared = dr * dr + da * da;
  if (lengthSquared > 1e-9) {
    for (const r of [-HALF_WIDTH, HALF_WIDTH]) {
      for (const a of [-HALF_LENGTH, HALF_LENGTH]) {
        const t = Math.min(Math.max(((r - r0) * dr + (a - a0) * da) / lengthSquared, 0), 1);
        consider(r0 + dr * t, a0 + da * t, r, a);
      }
    }
  }
  return best;
}

export function resolveHits(body: MovingBody, obstacles: readonly Obstacle[]): number {
  const sin = Math.sin(body.yaw);
  const cos = Math.cos(body.yaw);
  let hardest = 0;
  for (const { ax, az, dx, dz, radius } of obstacles) {
    const x = ax - body.originX;
    const z = az - body.originZ;
    const r0 = x * cos - z * sin;
    const a0 = -x * sin - z * cos;
    const contact = findContact(r0, a0, r0 + dx * cos - dz * sin, a0 - dx * sin - dz * cos, radius);
    if (!contact) continue;
    const nx = contact.right * cos - contact.ahead * sin;
    const nz = -contact.right * sin - contact.ahead * cos;
    body.x += nx * contact.depth;
    body.z += nz * contact.depth;

    const armRight = contact.pointRight;
    const armAhead = contact.pointAhead - CENTER_AHEAD_OF_ORIGIN;
    const forward = -body.velocityX * sin - body.velocityZ * cos + armRight * body.yawRate;
    const right = body.velocityX * cos - body.velocityZ * sin - armAhead * body.yawRate;
    const closing = right * contact.right + forward * contact.ahead;
    if (closing >= 0) continue;
    const push = (dirRight: number, dirAhead: number, speed: number, limit: number): number => {
      const lever = armRight * dirAhead - armAhead * dirRight;
      const wanted = -speed / (1 / CAR.mass + (lever * lever) / CAR.yawInertia);
      const impulse = Math.min(Math.max(wanted, -limit), limit);
      body.velocityX += ((dirRight * cos - dirAhead * sin) * impulse) / CAR.mass;
      body.velocityZ += ((-dirRight * sin - dirAhead * cos) * impulse) / CAR.mass;
      body.yawRate += (lever * impulse) / CAR.yawInertia;
      return Math.abs(impulse);
    };
    const impulse = push(contact.right, contact.ahead, closing * (1 + (closing < -1 ? BOUNCE : 0)), Infinity);
    const sliding = right * -contact.ahead + forward * contact.right;
    push(-contact.ahead, contact.right, sliding, impulse * SCRAPE);
    hardest = Math.max(hardest, -closing);
  }
  return hardest;
}
