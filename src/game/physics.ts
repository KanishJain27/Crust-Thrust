import {
  CourierState,
  InputState,
  PHYSICS_CONSTANTS,
  PizzaState,
  PowerLineHazard,
  TempState,
  Vec2,
  WindZone,
} from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export interface ExhaustCone {
  /** World origin at the jetpack nozzle exit. */
  originX: number;
  originY: number;
  /** Unit direction vector the flame points toward (roughly down & slightly back). */
  dirX: number;
  dirY: number;
  /** Unit perpendicular vector to the right of flame direction. */
  perpX: number;
  perpY: number;
  /** Effective heat length in pixels (scales with thrustPower). */
  length: number;
  /** Half-width at nozzle base. */
  baseHalfWidth: number;
  /** Half-width at the tip of the heat zone. */
  tipHalfWidth: number;
  /** 0..1 intensity of exhaust heat. */
  intensity: number;
}

export function getCourierAttachPoint(courier: CourierState): Vec2 {
  const cos = Math.cos(courier.angle);
  const sin = Math.sin(courier.angle);
  const lx = 0;
  const ly = 18;
  return {
    x: courier.x + lx * cos - ly * sin,
    y: courier.y + lx * sin + ly * cos,
  };
}

export function getJetpackExhaustCone(courier: CourierState): ExhaustCone {
  const cos = Math.cos(courier.angle);
  const sin = Math.sin(courier.angle);

  // Nozzle sits slightly behind center on the courier's pack.
  const lx = PHYSICS_CONSTANTS.NOZZLE_OFFSET_X * courier.facing;
  const ly = PHYSICS_CONSTANTS.NOZZLE_OFFSET_Y;

  const originX = courier.x + lx * cos - ly * sin;
  const originY = courier.y + lx * sin + ly * cos;

  // Flame points downward in the courier's tilted local frame, subtly biased by lean angle.
  const flameAngle = Math.PI * 0.5 + courier.angle * 0.92;
  const dirX = Math.cos(flameAngle);
  const dirY = Math.sin(flameAngle);
  const perpX = -dirY;
  const perpY = dirX;

  const intensity = courier.thrustPower;
  const length =
    intensity <= 0.04
      ? 0
      : lerp(PHYSICS_CONSTANTS.FLAME_MIN_LEN, PHYSICS_CONSTANTS.FLAME_MAX_LEN, Math.pow(intensity, 0.85));

  return {
    originX,
    originY,
    dirX,
    dirY,
    perpX,
    perpY,
    length,
    baseHalfWidth: 11 + intensity * 6,
    tipHalfWidth: 26 + intensity * 20,
    intensity,
  };
}

/**
 * Evaluates whether the pizza box intersects the jetpack exhaust heat zone.
 * Returns normalized exposure [0..1] based on depth along the flame, lateral proximity,
 * and current flame intensity. Returns 0 whenever the jetpack is off or the pizza
 * swings outside the cone.
 */
export function computeExhaustHeatExposure(
  pizzaX: number,
  pizzaY: number,
  pizzaRadius: number,
  cone: ExhaustCone
): number {
  if (cone.intensity <= 0.05 || cone.length <= 2) {
    return 0;
  }

  const rx = pizzaX - cone.originX;
  const ry = pizzaY - cone.originY;

  const along = rx * cone.dirX + ry * cone.dirY;
  const across = Math.abs(rx * cone.perpX + ry * cone.perpY);

  // Must be in front of nozzle exit (accounting for pizza box radius) and within flame length.
  if (along < -pizzaRadius * 0.4 || along > cone.length + pizzaRadius * 0.7) {
    return 0;
  }

  const t = clamp(along / Math.max(1, cone.length), 0, 1);
  const halfWidthAtDepth = lerp(cone.baseHalfWidth, cone.tipHalfWidth, t) + pizzaRadius * 0.85;

  if (across > halfWidthAtDepth) {
    return 0;
  }

  // Hotter near the inner core and closer to the nozzle.
  const lateralFactor = clamp(1 - (across / halfWidthAtDepth) * 0.72, 0.28, 1);
  const distanceFactor = clamp(1.15 - t * 0.48, 0.55, 1.15);
  const edgeFade =
    along > cone.length - 8
      ? clamp((cone.length + pizzaRadius * 0.7 - along) / (8 + pizzaRadius * 0.7), 0.15, 1)
      : 1;

  return clamp(cone.intensity * lateralFactor * distanceFactor * edgeFade, 0, 1.25);
}

export function classifyTempState(
  temperature: number,
  targetMin: number,
  targetMax: number
): TempState {
  if (temperature < targetMin) return 'cold';
  if (temperature > targetMax) return 'burnt';
  return 'perfect';
}

export function updateTemperature(
  pizza: PizzaState,
  cone: ExhaustCone,
  coolingRate: number,
  targetMin: number,
  targetMax: number,
  dt: number
): { enteredPerfect: boolean; enteredBurnt: boolean; enteredCold: boolean } {
  const prevState = pizza.tempState;
  const exposure = computeExhaustHeatExposure(pizza.x, pizza.y, PHYSICS_CONSTANTS.PIZZA_RADIUS, cone);

  pizza.heatExposure = exposure;
  pizza.inHeatZone = exposure > 0.04;

  // Natural cooling scales gently upward when very hot (radiative heat loss).
  const ambientFactor = 0.85 + (pizza.temperature / 100) * 0.45;
  let delta = -coolingRate * ambientFactor;

  if (pizza.inHeatZone) {
    // Only heats when intersecting the flame's heat zone!
    delta += PHYSICS_CONSTANTS.BASE_HEAT_RATE * exposure;
  }

  pizza.temperature = clamp(pizza.temperature + delta * dt, 0, 100);
  const nextState = classifyTempState(pizza.temperature, targetMin, targetMax);
  pizza.tempState = nextState;

  if (nextState === 'perfect') {
    pizza.perfectZoneTime += dt;
  }
  if (nextState === 'burnt') {
    const overheat = clamp((pizza.temperature - targetMax) / Math.max(10, 100 - targetMax), 0.15, 1);
    pizza.burnAmount = clamp(pizza.burnAmount + overheat * 0.28 * dt, 0, 1);
    // Prolonged heavy burning also slowly wears down pizza condition.
    if (pizza.temperature > targetMax + 10) {
      pizza.condition = Math.max(0, pizza.condition - overheat * 4.2 * dt);
    }
  }

  return {
    enteredPerfect: prevState !== 'perfect' && nextState === 'perfect',
    enteredBurnt: prevState !== 'burnt' && nextState === 'burnt',
    enteredCold: prevState !== 'cold' && nextState === 'cold',
  };
}

export function getWindForceAt(
  x: number,
  y: number,
  windZones: WindZone[],
  time: number
): Vec2 {
  let fx = 0;
  let fy = 0;
  for (let i = 0; i < windZones.length; i++) {
    const z = windZones[i];
    if (x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height) {
      // Gentle gusting modulation so wind feels alive and readable.
      const gust = 0.82 + 0.28 * Math.sin(time * 2.8 + z.phase + y * 0.012);
      fx += z.forceX * gust;
      fy += z.forceY * gust;
    }
  }
  return { x: fx, y: fy };
}

export function stepCourierPhysics(
  courier: CourierState,
  input: InputState,
  wind: Vec2,
  dt: number,
  ceilingY: number,
  autoCruiseVx = 0
): { ignited: boolean; burstTriggered: boolean } {
  const canControl = courier.stunTimer <= 0;
  const moveLeft = canControl && input.left;
  const moveRight = canControl && input.right;
  const wantsThrust = canControl && input.thrust;
  const justPressedThrust = canControl && input.thrustJustPressed;

  const wasThrusting = courier.thrustActive;
  courier.thrustActive = wantsThrust;

  let ignited = false;
  let burstTriggered = false;

  if (wantsThrust) {
    if (!wasThrusting) {
      ignited = true;
      courier.thrustHoldTime = 0;
    }
    courier.thrustHoldTime += dt;
    // Original thrust ramp starting at 0.32 and climbing smoothly to 1.0 while held.
    const holdRamp = clamp(0.32 + Math.min(1, courier.thrustHoldTime * 4.2) * 0.68, 0.32, 1.0);
    courier.thrustPower = damp(courier.thrustPower, holdRamp, 18, dt);
    courier.grounded = false;
    courier.coyoteTimer = 0;
  } else {
    courier.thrustHoldTime = 0;
    courier.thrustPower = damp(courier.thrustPower, 0, 18, dt);
  }

  // Distinct crisp feel when tapping thrust: quick upward hop.
  if (justPressedThrust) {
    burstTriggered = true;
    const groundedBoost = courier.grounded || courier.coyoteTimer > 0 ? 1.15 : 0.85;
    const kick = PHYSICS_CONSTANTS.BURST_IMPULSE * groundedBoost;
    courier.vy = Math.min(courier.vy, 120) - kick;
    courier.grounded = false;
    courier.coyoteTimer = 0;
    courier.scaleX = 0.86;
    courier.scaleY = 1.16;
  }

  // Horizontal acceleration with momentum, drag, and shared forward cruise.
  let ax = wind.x;
  let dir = 0;
  if (moveLeft && !moveRight) dir = -1;
  else if (moveRight && !moveLeft) dir = 1;

  const accelMult = courier.grounded ? 1.22 : 1.0;
  const cruisingForward = dir === 0 && canControl && autoCruiseVx > 0;
  if (dir !== 0) {
    ax += dir * PHYSICS_CONSTANTS.HORIZ_ACCEL * accelMult;
    courier.facing = dir as 1 | -1;
  } else if (cruisingForward) {
    // Match keyboard horizontal acceleration up to the cruise target, easing only near target speed.
    const speedError = autoCruiseVx - courier.vx;
    if (autoCruiseVx >= PHYSICS_CONSTANTS.MAX_VX || speedError >= 35) {
      ax += PHYSICS_CONSTANTS.HORIZ_ACCEL * accelMult;
    } else if (speedError > 0) {
      ax += Math.min(PHYSICS_CONSTANTS.HORIZ_ACCEL * accelMult, speedError * 14);
    } else {
      ax += clamp(speedError * 6, -PHYSICS_CONSTANTS.HORIZ_ACCEL * 0.8, 0);
    }
    courier.facing = 1;
  }

  // Vertical acceleration: gravity minus jetpack thrust.
  let ay = PHYSICS_CONSTANTS.GRAVITY + wind.y;
  if (courier.thrustPower > 0.02) {
    ay -= PHYSICS_CONSTANTS.THRUST_ACCEL * courier.thrustPower;
  }

  courier.vx += ax * dt;
  courier.vy += ay * dt;

  // Exponential air/ground drag for fluid momentum (identical for keyboard & mouse cruise).
  const effectiveDir = dir !== 0 ? dir : cruisingForward && courier.vx < autoCruiseVx ? 1 : 0;
  const dragX = courier.grounded ? PHYSICS_CONSTANTS.GROUND_DRAG_X : PHYSICS_CONSTANTS.AIR_DRAG_X;
  if (effectiveDir === 0 && autoCruiseVx <= 0) {
    courier.vx *= Math.exp(-dragX * dt);
  } else if (effectiveDir !== 0 && Math.sign(effectiveDir) !== Math.sign(courier.vx)) {
    courier.vx *= Math.exp(-dragX * dt);
  } else if (effectiveDir !== 0) {
    courier.vx *= Math.exp(-(dragX * 0.22) * dt);
  }
  courier.vy *= Math.exp(-PHYSICS_CONSTANTS.AIR_DRAG_Y * dt);

  courier.vx = clamp(courier.vx, -PHYSICS_CONSTANTS.MAX_VX, PHYSICS_CONSTANTS.MAX_VX);
  courier.vy = clamp(courier.vy, PHYSICS_CONSTANTS.MAX_VY_UP, PHYSICS_CONSTANTS.MAX_VY_DOWN);

  courier.x += courier.vx * dt;
  courier.y += courier.vy * dt;

  // Soft ceiling boundary with gentle bounce cushion.
  if (courier.y - PHYSICS_CONSTANTS.COURIER_HALF_H < ceilingY) {
    courier.y = ceilingY + PHYSICS_CONSTANTS.COURIER_HALF_H;
    if (courier.vy < 0) courier.vy *= -0.14;
  }

  // Original body lean driven by horizontal velocity and input direction.
  const targetAngle = courier.grounded
    ? clamp(courier.vx * 0.00045, -0.1, 0.1)
    : clamp(courier.vx * 0.00112 + dir * 0.09, -0.34, 0.34);
  courier.angle = damp(courier.angle, targetAngle, 12.5, dt);

  // Relax squash/stretch back toward (1, 1).
  courier.scaleX = damp(courier.scaleX, 1, 14, dt);
  courier.scaleY = damp(courier.scaleY, 1, 14, dt);

  // Animate fluttering scarf speed from courier velocity.
  const speed = Math.hypot(courier.vx, courier.vy);
  courier.scarfPhase += dt * (5.2 + speed * 0.036);

  if (courier.coyoteTimer > 0 && !courier.grounded) {
    courier.coyoteTimer = Math.max(0, courier.coyoteTimer - dt);
  }
  if (courier.hitCooldown > 0) courier.hitCooldown = Math.max(0, courier.hitCooldown - dt);
  if (courier.stunTimer > 0) courier.stunTimer = Math.max(0, courier.stunTimer - dt);
  if (courier.flashTimer > 0) courier.flashTimer = Math.max(0, courier.flashTimer - dt);

  return { ignited, burstTriggered };
}

/**
 * Constrained elastic pendulum simulation for the swinging pizza box.
 * Uses 4 substeps + progressive elastic tension + tangential damping so the rope
 * never jitters, snaps, or teleports while conveying vivid physical weight.
 */
export function stepPizzaPendulum(
  pizza: PizzaState,
  courier: CourierState,
  wind: Vec2,
  dt: number
): void {
  const subSteps = 4;
  const subDt = dt / subSteps;
  const attach = getCourierAttachPoint(courier);
  const restLen = PHYSICS_CONSTANTS.ROPE_LENGTH;

  for (let s = 0; s < subSteps; s++) {
    // Gravity + wind sensitivity (oversized flat pizza box catches gusts naturally).
    pizza.vy += (PHYSICS_CONSTANTS.PIZZA_GRAVITY + wind.y * 1.24) * subDt;
    pizza.vx += wind.x * 1.38 * subDt;

    // Aerodynamic drag proportional to flat-box motion.
    pizza.vx *= Math.exp(-0.62 * subDt);
    pizza.vy *= Math.exp(-0.48 * subDt);

    // Exhaust downwash gently flutters and pushes the pizza down when actually inside the flame.
    if (pizza.inHeatZone) {
      const push = 265 * pizza.heatExposure;
      pizza.vy += push * subDt;
      // Tiny turbulent flutter inside the plasma cone gives alive personality.
      pizza.vx += Math.sin(courier.scarfPhase * 3.1 + s) * 28 * pizza.heatExposure * subDt;
    }

    pizza.x += pizza.vx * subDt;
    pizza.y += pizza.vy * subDt;

    // Vector from courier harness attach point to pizza.
    let dx = pizza.x - attach.x;
    let dy = pizza.y - attach.y;
    let dist = Math.hypot(dx, dy);

    if (dist < 0.001) {
      dx = 0;
      dy = 1;
      dist = 1;
    }

    const nx = dx / dist;
    const ny = dy / dist;

    // Progressive elastic bungee constraint beyond rest length; slack when bunched underneath.
    if (dist > restLen) {
      const stretch = dist - restLen;
      const springK = 28 + stretch * 0.65;
      const relVx = pizza.vx - courier.vx;
      const relVy = pizza.vy - courier.vy;
      const relRadialVel = relVx * nx + relVy * ny;

      const pullForce = springK * stretch + 8.4 * relRadialVel;
      if (pullForce > 0) {
        pizza.vx -= nx * pullForce * subDt;
        pizza.vy -= ny * pullForce * subDt;
      }

      // Softly clamp maximum stretch with radial velocity cancelation (zero snapping).
      if (dist > PHYSICS_CONSTANTS.ROPE_MAX_STRETCH) {
        const excess = dist - PHYSICS_CONSTANTS.ROPE_MAX_STRETCH;
        pizza.x -= nx * excess;
        pizza.y -= ny * excess;
        if (relRadialVel > 0) {
          pizza.vx -= nx * relRadialVel * 0.92;
          pizza.vy -= ny * relRadialVel * 0.92;
        }
      }

      pizza.ropeTension = damp(pizza.ropeTension, clamp(stretch / 18, 0, 1), 18, subDt);
    } else {
      pizza.ropeTension = damp(pizza.ropeTension, 0, 12, subDt);
    }

    // Clamp extreme velocities for numerical stability.
    pizza.vx = clamp(pizza.vx, -680, 680);
    pizza.vy = clamp(pizza.vy, -620, 680);

    // Fluid swing rotation combining rope angle, horizontal inertia lag & slight air wobble.
    const ropeAngle = Math.atan2(ny, nx) - Math.PI * 0.5;
    const targetAngle = clamp(ropeAngle * 0.85 - (pizza.vx - courier.vx) * 0.00085, -0.78, 0.78);
    const angleError = targetAngle - pizza.angle;
    pizza.angularVel += angleError * 46 * subDt;
    pizza.angularVel *= Math.exp(-8.6 * subDt);
    pizza.angle = clamp(pizza.angle + pizza.angularVel * subDt, -0.9, 0.9);
  }

  // Visual timers and delayed damage bar.
  if (pizza.hitCooldown > 0) pizza.hitCooldown = Math.max(0, pizza.hitCooldown - dt);
  if (pizza.flashTimer > 0) pizza.flashTimer = Math.max(0, pizza.flashTimer - dt);
  if (pizza.perfectPopTimer > 0) pizza.perfectPopTimer = Math.max(0, pizza.perfectPopTimer - dt);
  if (pizza.burnWarnTimer > 0) pizza.burnWarnTimer = Math.max(0, pizza.burnWarnTimer - dt);
  pizza.conditionGhost = damp(pizza.conditionGhost, pizza.condition, 3.4, dt);
}

/** Circle vs Axis-Aligned Bounding Box overlap helper with push-out normal. */
export function resolveCircleAABB(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; nx: number; ny: number; overlap: number } {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) {
    return { hit: false, nx: 0, ny: 0, overlap: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    return {
      hit: true,
      nx: dx / dist,
      ny: dy / dist,
      overlap: radius - dist,
    };
  }

  // Center lies inside rectangle — push out along shallowest axis.
  const leftPen = cx - rx;
  const rightPen = rx + rw - cx;
  const topPen = cy - ry;
  const bottomPen = ry + rh - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
  if (minPen === topPen) return { hit: true, nx: 0, ny: -1, overlap: topPen + radius };
  if (minPen === bottomPen) return { hit: true, nx: 0, ny: 1, overlap: bottomPen + radius };
  if (minPen === leftPen) return { hit: true, nx: -1, ny: 0, overlap: leftPen + radius };
  return { hit: true, nx: 1, ny: 0, overlap: rightPen + radius };
}

/** Distance from point to quadratic catenary curve representing a power line. */
export function samplePowerLineY(line: PowerLineHazard, t: number): number {
  const linearY = lerp(line.y1, line.y2, t);
  const sagOffset = 4 * line.sag * t * (1 - t);
  return linearY + sagOffset;
}

export function checkCirclePowerLine(
  cx: number,
  cy: number,
  radius: number,
  line: PowerLineHazard
): boolean {
  const minX = Math.min(line.x1, line.x2) - radius;
  const maxX = Math.max(line.x1, line.x2) + radius;
  if (cx < minX || cx > maxX) return false;

  const segments = 10;
  let prevX = line.x1;
  let prevY = samplePowerLineY(line, 0);
  const rSq = radius * radius;

  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const x = lerp(line.x1, line.x2, t);
    const y = samplePowerLineY(line, t);

    const sx = x - prevX;
    const sy = y - prevY;
    const segLenSq = sx * sx + sy * sy;
    const proj = segLenSq > 0.0001 ? clamp(((cx - prevX) * sx + (cy - prevY) * sy) / segLenSq, 0, 1) : 0;
    const px = prevX + sx * proj;
    const py = prevY + sy * proj;
    const dx = cx - px;
    const dy = cy - py;
    if (dx * dx + dy * dy <= rSq) {
      return true;
    }

    prevX = x;
    prevY = y;
  }
  return false;
}
