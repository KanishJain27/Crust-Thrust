import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkCirclePowerLine,
  classifyTempState,
  computeExhaustHeatExposure,
  getCourierAttachPoint,
  getJetpackExhaustCone,
  getWindForceAt,
  resolveCircleAABB,
  stepCourierPhysics,
  stepPizzaPendulum,
  updateTemperature,
} from './physics';
import { computeViewportLayout } from './renderer';
import { STAGE_CONFIGS, buildStage } from './stages';
import { computeRating, evaluateDelivery } from './scoring';
import { CourierState, InputState, PHYSICS_CONSTANTS, PizzaState } from './types';

function makeCourier(overrides: Partial<CourierState> = {}): CourierState {
  return {
    x: 200,
    y: 300,
    vx: 0,
    vy: 0,
    angle: 0,
    facing: 1,
    thrustPower: 0,
    thrustActive: false,
    thrustHoldTime: 0,
    health: 3,
    maxHealth: 3,
    hitCooldown: 0,
    stunTimer: 0,
    flashTimer: 0,
    grounded: false,
    coyoteTimer: 0,
    scaleX: 1,
    scaleY: 1,
    scarfPhase: 0,
    lastLandingVy: 0,
    ...overrides,
  };
}

function makePizza(overrides: Partial<PizzaState> = {}): PizzaState {
  return {
    x: 200,
    y: 300 + PHYSICS_CONSTANTS.ROPE_LENGTH,
    vx: 0,
    vy: 0,
    angle: 0,
    angularVel: 0,
    temperature: 50,
    tempState: 'perfect',
    condition: 100,
    conditionGhost: 100,
    inHeatZone: false,
    heatExposure: 0,
    perfectZoneTime: 0,
    burnAmount: 0,
    hitCooldown: 0,
    flashTimer: 0,
    ropeTension: 0,
    perfectPopTimer: 0,
    burnWarnTimer: 0,
    ...overrides,
  };
}

const NO_INPUT: InputState = {
  left: false,
  right: false,
  thrust: false,
  thrustJustPressed: false,
};

test('gravity pulls courier downward when thrust is released', () => {
  const courier = makeCourier({ y: 200, vy: 0 });
  stepCourierPhysics(courier, NO_INPUT, { x: 0, y: 0 }, 0.05, 20);
  assert.ok(courier.vy > 0, 'expected positive downward velocity');
  assert.ok(courier.y > 200, 'expected courier to fall downward');
});

test('holding thrust ramps flame intensity and lifts courier upward', () => {
  const courier = makeCourier({ y: 400, vy: 0 });
  const thrustInput: InputState = { left: false, right: false, thrust: true, thrustJustPressed: true };
  stepCourierPhysics(courier, thrustInput, { x: 0, y: 0 }, 0.02, 20);
  const earlyPower = courier.thrustPower;
  for (let i = 0; i < 30; i++) {
    stepCourierPhysics(courier, { left: false, right: false, thrust: true, thrustJustPressed: false }, { x: 0, y: 0 }, 0.02, 20);
  }
  assert.ok(courier.thrustPower > earlyPower, 'sustained hold should build stronger flame than tap');
  assert.ok(courier.vy < 0, 'sustained thrust should propel courier upward');
});

test('horizontal movement preserves momentum instead of stopping instantaneously', () => {
  const courier = makeCourier();
  for (let i = 0; i < 20; i++) {
    stepCourierPhysics(courier, { left: false, right: true, thrust: false, thrustJustPressed: false }, { x: 0, y: 0 }, 0.02, 20);
  }
  const speedWhileHolding = courier.vx;
  assert.ok(speedWhileHolding > 120);
  stepCourierPhysics(courier, NO_INPUT, { x: 0, y: 0 }, 0.02, 20);
  assert.ok(courier.vx > speedWhileHolding * 0.7, 'velocity should decay smoothly via drag');
});

test('exhaust heats pizza ONLY when pizza intersects the flame heat zone', () => {
  const courier = makeCourier({ thrustPower: 1.0, thrustActive: true });
  const cone = getJetpackExhaustCone(courier);

  // Directly underneath nozzle inside full flame cone -> strong exposure.
  const hitExposure = computeExhaustHeatExposure(cone.originX, cone.originY + 62, 16, cone);
  assert.ok(hitExposure > 0.35, `expected strong heat exposure inside flame, got ${hitExposure}`);

  // Swung far out to the side -> ZERO heat exposure even with jetpack at 100%!
  const missExposure = computeExhaustHeatExposure(cone.originX + 120, cone.originY + 62, 16, cone);
  assert.equal(missExposure, 0, 'pizza outside flame cone must not be heated');

  // Above the courier -> ZERO heat exposure.
  const aboveExposure = computeExhaustHeatExposure(cone.originX, cone.originY - 80, 16, cone);
  assert.equal(aboveExposure, 0);

  // With jetpack OFF -> ZERO exposure even right underneath.
  const offCourier = makeCourier({ thrustPower: 0, thrustActive: false });
  const offCone = getJetpackExhaustCone(offCourier);
  assert.equal(computeExhaustHeatExposure(offCone.originX, offCone.originY + 60, 16, offCone), 0);
});

test('pizza temperature transitions cleanly across COLD, PERFECT, and BURNT', () => {
  assert.equal(classifyTempState(25, 40, 74), 'cold');
  assert.equal(classifyTempState(55, 40, 74), 'perfect');
  assert.equal(classifyTempState(85, 40, 74), 'burnt');

  // Cooling when outside flame.
  const coldPizza = makePizza({ temperature: 45, tempState: 'perfect' });
  const offCone = getJetpackExhaustCone(makeCourier({ thrustPower: 0 }));
  for (let i = 0; i < 60; i++) {
    updateTemperature(coldPizza, offCone, 4.0, 40, 74, 0.05);
  }
  assert.equal(coldPizza.tempState, 'cold');
  assert.equal(coldPizza.inHeatZone, false);

  // Overheating into burnt when sitting directly inside max flame cone.
  const hotPizza = makePizza({ temperature: 66, tempState: 'perfect' });
  const hotCourier = makeCourier({ thrustPower: 1.0, thrustActive: true });
  const hotCone = getJetpackExhaustCone(hotCourier);
  hotPizza.x = hotCone.originX;
  hotPizza.y = hotCone.originY + 56;
  let sawBurnt = false;
  for (let i = 0; i < 40; i++) {
    const ev = updateTemperature(hotPizza, hotCone, 2.5, 40, 74, 0.05);
    if (ev.enteredBurnt) sawBurnt = true;
  }
  assert.equal(hotPizza.tempState, 'burnt');
  assert.equal(sawBurnt, true);
  assert.ok(hotPizza.burnAmount > 0);
});

test('constrained pendulum pizza swings smoothly and never detaches beyond max stretch', () => {
  const courier = makeCourier({ x: 100, y: 250, vx: 280 });
  const pizza = makePizza({ x: 100, y: 250 + PHYSICS_CONSTANTS.ROPE_LENGTH });

  for (let i = 0; i < 60; i++) {
    courier.x += courier.vx * 0.02;
    stepPizzaPendulum(pizza, courier, { x: 0, y: 0 }, 0.02);
    const attach = getCourierAttachPoint(courier);
    const dist = Math.hypot(pizza.x - attach.x, pizza.y - attach.y);
    assert.ok(
      dist <= PHYSICS_CONSTANTS.ROPE_MAX_STRETCH + 1,
      `rope stretched too far: ${dist}`
    );
  }
  assert.ok(pizza.x < courier.x, 'pizza should lag behind accelerating courier');
  assert.ok(pizza.angle !== 0, 'pizza should visibly tilt while swinging');
});

test('collision helpers detect building AABB and sagging power lines accurately', () => {
  const hit = resolveCircleAABB(100, 195, 16, 50, 200, 120, 300);
  assert.equal(hit.hit, true);
  assert.ok(hit.ny < -0.9);

  const miss = resolveCircleAABB(100, 150, 16, 50, 200, 120, 300);
  assert.equal(miss.hit, false);

  const line = { id: 1, x1: 100, y1: 200, x2: 300, y2: 200, sag: 40, phase: 0 };
  // Midpoint sags down to y = 240.
  assert.equal(checkCirclePowerLine(200, 240, 14, line), true);
  assert.equal(checkCirclePowerLine(200, 180, 14, line), false);
});

test('wind zone applies directional force only inside bounds', () => {
  const zones = [{ id: 1, x: 100, y: 100, width: 200, height: 200, forceX: -200, forceY: 0, phase: 0 }];
  const inside = getWindForceAt(180, 180, zones, 0);
  assert.ok(inside.x < -120);
  const outside = getWindForceAt(40, 180, zones, 0);
  assert.equal(outside.x, 0);
});

test('all stages build cleanly with valid spawn and destination pads', () => {
  for (let i = 0; i < STAGE_CONFIGS.length; i++) {
    const stage = buildStage(i);
    assert.ok(stage.buildings.length >= 4, `stage ${i} should have buildings`);
    assert.ok(stage.destinationPad.x > stage.spawnX + 1200, `stage ${i} destination should be downrange`);
    assert.ok(stage.destinationPad.width >= 150, `stage ${i} landing pad must be fair`);
    for (const d of stage.drones) {
      assert.ok(['patrol_h', 'patrol_v', 'seeker'].includes(d.type));
    }
  }
});

test('scoring evaluates S-rank perfect deliveries and F-rank disasters properly', () => {
  const cfg = STAGE_CONFIGS[1];
  const perfect = evaluateDelivery(
    cfg,
    {
      elapsedTime: 22,
      timeLimit: cfg.timeLimit,
      finalTemp: 57,
      tempState: 'perfect',
      targetTempMin: cfg.targetTempMin,
      targetTempMax: cfg.targetTempMax,
      pizzaCondition: 98,
      courierHealth: 3,
      courierMaxHealth: 3,
      safeLanding: true,
      perfectZoneTime: 18,
      hitsTaken: 0,
      wasEverBurnt: false,
    },
    0
  );
  assert.equal(perfect.rating, 'S');
  assert.equal(perfect.bonusMet, true);
  assert.equal(perfect.isNewBest, true);

  const disasterRating = computeRating(500, {
    elapsedTime: 65,
    timeLimit: cfg.timeLimit,
    finalTemp: 95,
    tempState: 'burnt',
    targetTempMin: cfg.targetTempMin,
    targetTempMax: cfg.targetTempMax,
    pizzaCondition: 3,
    courierHealth: 1,
    courierMaxHealth: 3,
    safeLanding: false,
    perfectZoneTime: 0,
    hitsTaken: 5,
    wasEverBurnt: true,
  });
  assert.equal(disasterRating, 'F');
});

test('auto-cruise glides courier forward smoothly without directional input', () => {
  const courier = makeCourier({ x: 200, vx: 0 });
  for (let i = 0; i < 60; i++) {
    stepCourierPhysics(courier, NO_INPUT, { x: 0, y: 0 }, 0.02, 20, 140);
  }
  assert.ok(courier.vx > 115 && courier.vx < 165, `expected smooth cruise near 140, got ${courier.vx}`);
  assert.ok(courier.x > 300, 'courier should travel smoothly right across the city');
  assert.equal(courier.facing, 1);
});

test('keyboard left overrides auto-cruise and short thrust click gives upward burst', () => {
  const courier = makeCourier({ y: 400, vx: 140, vy: 80 });
  stepCourierPhysics(
    courier,
    { left: false, right: false, thrust: true, thrustJustPressed: true },
    { x: 0, y: 0 },
    0.02,
    20,
    140
  );
  assert.ok(courier.vy < 0, 'short click burst should propel courier upward');

  for (let i = 0; i < 30; i++) {
    stepCourierPhysics(
      courier,
      { left: true, right: false, thrust: false, thrustJustPressed: false },
      { x: 0, y: 0 },
      0.02,
      20,
      140
    );
  }
  assert.ok(courier.vx < 0, 'holding Left should brake and fly backward against cruise');
  assert.equal(courier.facing, -1);
});

test('original thrust ramp starts from 0.32 and returns ignited flag without released flag', () => {
  const courier = makeCourier({ y: 400, vy: 0, thrustPower: 0, thrustActive: false });
  const res = stepCourierPhysics(
    courier,
    { left: false, right: false, thrust: true, thrustJustPressed: true },
    { x: 0, y: 0 },
    0.02,
    20
  );
  assert.equal(res.ignited, true);
  assert.equal(res.burstTriggered, true);
  assert.ok(courier.thrustPower < 0.32, `expected gradual ramp from 0.32, got ${courier.thrustPower}`);
});

test('rapid thrust cycling keeps pendulum attached and finite', () => {
  const courier = makeCourier({ x: 160, y: 340, vx: 180, vy: 0 });
  const pizza = makePizza({ x: 160, y: 340 + PHYSICS_CONSTANTS.ROPE_LENGTH });
  for (let i = 0; i < 240; i++) {
    const thrustOn = Math.floor(i / 8) % 2 === 0;
    const justPressed = thrustOn && i % 8 === 0;
    stepCourierPhysics(
      courier,
      { left: false, right: false, thrust: thrustOn, thrustJustPressed: justPressed },
      { x: Math.sin(i * 0.2) * 40, y: 0 },
      1 / 60,
      20,
      150
    );
    stepPizzaPendulum(pizza, courier, { x: 0, y: 0 }, 1 / 60);
    const attach = getCourierAttachPoint(courier);
    const dist = Math.hypot(pizza.x - attach.x, pizza.y - attach.y);
    assert.ok(Number.isFinite(dist) && Number.isFinite(pizza.angle), 'pendulum state must remain finite');
    assert.ok(dist <= PHYSICS_CONSTANTS.ROPE_MAX_STRETCH + 1, `rope exceeded max stretch: ${dist}`);
  }
});

test('mouse-only cruise matches keyboard movement speed, accel, thrust, and fall identically', () => {
  const kb = makeCourier({ x: 200, y: 400, vx: 0, vy: 0 });
  const ms = makeCourier({ x: 200, y: 400, vx: 0, vy: 0 });

  // Hold thrust + move right for 40 frames (0.8s), then release thrust for 20 frames (0.4s).
  for (let i = 0; i < 60; i++) {
    const thrust = i < 40;
    const justPressed = i === 0;
    stepCourierPhysics(
      kb,
      { left: false, right: true, thrust, thrustJustPressed: justPressed },
      { x: 0, y: 0 },
      0.02,
      20,
      PHYSICS_CONSTANTS.MAX_VX
    );
    stepCourierPhysics(
      ms,
      { left: false, right: false, thrust, thrustJustPressed: justPressed },
      { x: 0, y: 0 },
      0.02,
      20,
      PHYSICS_CONSTANTS.MAX_VX
    );
    assert.ok(Math.abs(kb.vy - ms.vy) < 0.001, `vertical velocity diverged at frame ${i}: ${kb.vy} vs ${ms.vy}`);
    assert.ok(Math.abs(kb.y - ms.y) < 0.001, `vertical position diverged at frame ${i}: ${kb.y} vs ${ms.y}`);
    assert.ok(Math.abs(kb.thrustPower - ms.thrustPower) < 0.001, `thrustPower diverged at frame ${i}`);
    assert.ok(Math.abs(kb.vx - ms.vx) < 2, `horizontal velocity diverged at frame ${i}: ${kb.vx} vs ${ms.vx}`);
    assert.ok(Math.abs(kb.x - ms.x) < 2, `horizontal position diverged at frame ${i}: ${kb.x} vs ${ms.x}`);
  }
  assert.ok(kb.vx > 320 && ms.vx > 320, `both should reach near MAX_VX, got kb=${kb.vx}, ms=${ms.vx}`);
});

test('desktop viewport layout remains unchanged across desktop resolutions', () => {
  const desktopSizes: Array<[number, number]> = [
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ];
  for (const [w, h] of desktopSizes) {
    const layout = computeViewportLayout(w, h);
    const expectedScale = Math.max(0.68, Math.min(1.42, h / 720));
    assert.equal(layout.isMobile, false, `expected desktop for ${w}x${h}`);
    assert.equal(layout.worldScale, expectedScale);
    assert.equal(layout.anchorXFraction, 0.34);
    assert.equal(layout.logicalW, w / expectedScale);
    assert.equal(layout.logicalH, h / expectedScale);
  }
});

test('mobile viewport scaling keeps courier well-positioned inside visible area at cruise speed', () => {
  const mobilePortraitSizes: Array<[number, number]> = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [412, 915],
  ];
  for (const [w, h] of mobilePortraitSizes) {
    const layout = computeViewportLayout(w, h);
    assert.equal(layout.isMobile, true);
    assert.equal(layout.isPortrait, true);
    assert.ok(layout.logicalW >= 600, `portrait logicalW too narrow on ${w}x${h}: ${layout.logicalW}`);

    // Simulate steady-state forward cruise speed (276 px/s) camera lookahead.
    const maxLook = Math.max(48, layout.logicalW * 0.14);
    const lookAheadX = Math.max(24, Math.min(maxLook, 276 * 0.16 + 32));
    const camLag = 276 / 7.8;
    const courierLogicalX = layout.logicalW * layout.anchorXFraction - (lookAheadX - camLag);
    const normalizedX = courierLogicalX / layout.logicalW;
    assert.ok(
      normalizedX > 0.22 && normalizedX < 0.38,
      `courier fell out of ideal mobile portrait zone on ${w}x${h}: ${normalizedX.toFixed(3)}`
    );
  }

  const landscape = computeViewportLayout(844, 390);
  assert.equal(landscape.isMobile, true);
  assert.equal(landscape.isPortrait, false);
  const maxLandscapeLook = Math.min(220, landscape.logicalW * 0.14);
  const landscapeLookAhead = Math.max(48, Math.min(maxLandscapeLook, 276 * 0.42 + 60));
  const landscapeCourierX =
    landscape.logicalW * landscape.anchorXFraction - (landscapeLookAhead - 276 / 6.8);
  const landscapeNormX = landscapeCourierX / landscape.logicalW;
  assert.ok(
    landscapeNormX > 0.18 && landscapeNormX < 0.36,
    `courier out of mobile landscape zone: ${landscapeNormX.toFixed(3)}`
  );
});


