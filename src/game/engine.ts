import { GameAudio } from './audio';
import {
  checkCirclePowerLine,
  clamp,
  damp,
  getCourierAttachPoint,
  getJetpackExhaustCone,
  getWindForceAt,
  lerp,
  resolveCircleAABB,
  stepCourierPhysics,
  stepPizzaPendulum,
  updateTemperature,
} from './physics';
import { GameRenderer, ParticlePool, computeViewportLayout } from './renderer';
import { evaluateDelivery } from './scoring';
import { STAGE_CONFIGS, buildStage } from './stages';
import { loadSaveData, persistSaveData, recordStageResult } from './storage';
import {
  CourierState,
  DeliveryResult,
  FloatingCallout,
  GameMode,
  GameOverInfo,
  HudSnapshot,
  InputState,
  PHYSICS_CONSTANTS,
  PizzaState,
  SaveData,
  StageData,
  TutorialStep,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
  onResults: (result: DeliveryResult, save: SaveData) => void;
  onGameOver: (info: GameOverInfo, save: SaveData) => void;
  onSaveChange: (save: SaveData) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private particles = new ParticlePool(440);
  private audio: GameAudio;
  private callbacks: EngineCallbacks;

  private mode: GameMode = 'title';
  private save: SaveData;
  private stageIndex = 1;
  private stage: StageData;

  private courier: CourierState;
  private pizza: PizzaState;

  private cameraX = 0;
  private cameraY = 390;
  private trauma = 0;
  private hitstopTimer = 0;
  private simTime = 0;
  private stageElapsed = 0;
  private hitsTaken = 0;
  private wasEverBurnt = false;
  private callouts: FloatingCallout[] = [];
  private nextCalloutId = 1;
  private currentScorePreview = 0;
  private inWindZone = false;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private hudThrottleTimer = 0;

  // Tutorial progress tracking.
  private tutorialSteps: TutorialStep[] = [];
  private tutorialDistanceFlown = 0;
  private tutorialHeatedPizza = false;
  private tutorialHitPerfect = false;

  // Loop & sizing.
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private viewW = 1280;
  private viewH = 720;
  private resizeObserver: ResizeObserver | null = null;

  // Input hub (keyboard + mouse + touch merged cleanly).
  private keyLeft = false;
  private keyRight = false;
  private keyThrust = false;
  private touchLeft = false;
  private touchRight = false;
  private touchThrust = false;
  private mouseThrust = false;
  private thrustJustPressedQueued = false;

  private particleAccum = 0;
  private endBeatTimer = 0;
  private pendingGameOver: GameOverInfo | null = null;

  // Fixed-rate simulation pacing with pure visual interpolation (zero physics change).
  private static readonly FIXED_DT = 1 / 60;
  private physicsAccum = 0;
  private interpAlpha = 1;
  private prevCourierX = 0;
  private prevCourierY = 0;
  private prevCourierAngle = 0;
  private prevCourierThrust = 0;
  private prevCourierScaleX = 1;
  private prevCourierScaleY = 1;
  private prevCourierScarf = 0;
  private prevPizzaX = 0;
  private prevPizzaY = 0;
  private prevPizzaAngle = 0;
  private prevPizzaTension = 0;
  private prevCamX = 0;
  private prevCamY = 0;
  private renderCourierScratch!: CourierState;
  private renderPizzaScratch!: PizzaState;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D rendering context');
    }
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.save = loadSaveData();
    this.audio = new GameAudio(this.save.soundMuted);

    this.stage = buildStage(1);
    this.courier = this.createCourier(this.stage);
    this.pizza = this.createPizza(this.stage);
    this.cameraX = this.courier.x + 160;
    this.cameraY = 400;
    this.renderCourierScratch = { ...this.courier };
    this.renderPizzaScratch = { ...this.pizza };
    this.snapInterpolation();

    this.handleResize();
    this.bindEvents();
    this.callbacks.onSaveChange(this.save);
    this.syncBodyState();
    this.emitHudSnapshot();
  }

  private snapInterpolation(): void {
    this.prevCourierX = this.courier.x;
    this.prevCourierY = this.courier.y;
    this.prevCourierAngle = this.courier.angle;
    this.prevCourierThrust = this.courier.thrustPower;
    this.prevCourierScaleX = this.courier.scaleX;
    this.prevCourierScaleY = this.courier.scaleY;
    this.prevCourierScarf = this.courier.scarfPhase;
    this.prevPizzaX = this.pizza.x;
    this.prevPizzaY = this.pizza.y;
    this.prevPizzaAngle = this.pizza.angle;
    this.prevPizzaTension = this.pizza.ropeTension;
    this.prevCamX = this.cameraX;
    this.prevCamY = this.cameraY;
  }

  private captureInterpolation(): void {
    this.prevCourierX = this.courier.x;
    this.prevCourierY = this.courier.y;
    this.prevCourierAngle = this.courier.angle;
    this.prevCourierThrust = this.courier.thrustPower;
    this.prevCourierScaleX = this.courier.scaleX;
    this.prevCourierScaleY = this.courier.scaleY;
    this.prevCourierScarf = this.courier.scarfPhase;
    this.prevPizzaX = this.pizza.x;
    this.prevPizzaY = this.pizza.y;
    this.prevPizzaAngle = this.pizza.angle;
    this.prevPizzaTension = this.pizza.ropeTension;
    this.prevCamX = this.cameraX;
    this.prevCamY = this.cameraY;
  }

  private createCourier(stage: StageData): CourierState {
    return {
      x: stage.spawnX,
      y: stage.spawnY - 82,
      vx: 0,
      vy: 0,
      angle: 0,
      facing: 1,
      thrustPower: 0.48,
      thrustActive: true,
      thrustHoldTime: 0.15,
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
    };
  }

  private createPizza(stage: StageData): PizzaState {
    const startTemp = stage.config.startTemp;
    const tempState =
      startTemp < stage.config.targetTempMin
        ? 'cold'
        : startTemp > stage.config.targetTempMax
          ? 'burnt'
          : 'perfect';
    return {
      x: stage.spawnX - 8,
      y: stage.spawnY - 82 + PHYSICS_CONSTANTS.ROPE_LENGTH,
      vx: 0,
      vy: 0,
      angle: 0.08,
      angularVel: 0,
      temperature: startTemp,
      tempState,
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
    };
  }

  private resetTutorialSteps(): void {
    this.tutorialDistanceFlown = 0;
    this.tutorialHeatedPizza = false;
    this.tutorialHitPerfect = false;
    this.tutorialSteps = [
      {
        id: 'fly',
        title: 'Take Off',
        instruction: 'Hold Space / W / Up to fire your jetpack and D / Right to fly east.',
        done: false,
      },
      {
        id: 'heat',
        title: 'Heat the Pizza',
        instruction: 'Hold thrust straight below you so the exhaust cone warms the swinging pizza box.',
        done: false,
      },
      {
        id: 'perfect',
        title: 'Hit Perfect Temp',
        instruction: 'Bring the gauge into the green PERFECT zone, then ease off thrust or swing sideways to cool it.',
        done: false,
      },
      {
        id: 'land',
        title: 'Land on the Green Pad',
        instruction: 'Dodge the antenna and patrol drone, then touch down gently on the destination rooftop!',
        done: false,
      },
    ];
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      const rawDt = (nowMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.silenceLoops();
    this.unbindEvents();
    this.resizeObserver?.disconnect();
  }

  public startStage(index: number, fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.playClick();
    }
    this.stageIndex = clamp(index, 0, STAGE_CONFIGS.length - 1);
    this.stage = buildStage(this.stageIndex);
    this.courier = this.createCourier(this.stage);
    this.pizza = this.createPizza(this.stage);
    this.particles.clear();
    this.callouts = [];
    this.stageElapsed = 0;
    this.hitsTaken = 0;
    this.wasEverBurnt = false;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.endBeatTimer = 0;
    this.pendingGameOver = null;
    this.inWindZone = false;
    this.clearInputs();

    const layout = computeViewportLayout(this.viewW, this.viewH);
    const initLookAhead = layout.isMobile
      ? layout.isPortrait
        ? clamp(layout.logicalW * 0.06, 20, 48)
        : clamp(layout.logicalW * 0.1, 28, 96)
      : clamp(layout.logicalW * 0.14, 18, 150);
    this.cameraX = this.courier.x + initLookAhead;
    this.cameraY = this.courier.y - 35;
    this.physicsAccum = 0;
    this.interpAlpha = 1;
    this.snapInterpolation();

    if (this.stage.config.isTutorial) {
      this.resetTutorialSteps();
    } else {
      this.tutorialSteps = [];
    }

    this.setBanner(
      this.stage.config.isTutorial
        ? 'Tutorial: Hot Start'
        : `Delivery ${this.stageIndex}: ${this.stage.config.title}`,
      2.2
    );

    this.setMode('playing');
    this.emitHudSnapshot();
  }

  public restartStage(): void {
    this.startStage(this.stageIndex);
  }

  public nextStage(): void {
    if (this.stageIndex < STAGE_CONFIGS.length - 1) {
      this.startStage(this.stageIndex + 1);
    } else {
      this.startStage(1);
    }
  }

  public returnToTitle(): void {
    this.audio.unlock();
    this.audio.playClick();
    this.audio.silenceLoops();
    this.stage = buildStage(1);
    this.courier = this.createCourier(this.stage);
    this.courier.x = 260;
    this.courier.y = 330;
    this.courier.grounded = false;
    this.pizza = this.createPizza(this.stage);
    this.pizza.x = this.courier.x - 16;
    this.pizza.y = this.courier.y + PHYSICS_CONSTANTS.ROPE_LENGTH;
    this.pizza.temperature = 56;
    this.pizza.tempState = 'perfect';
    this.particles.clear();
    this.callouts = [];
    this.clearInputs();
    this.physicsAccum = 0;
    this.interpAlpha = 1;
    this.snapInterpolation();
    this.setMode('title');
    this.emitHudSnapshot();
  }

  public pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.audio.playClick();
    this.audio.silenceLoops();
    this.clearInputs();
    this.setMode('paused');
    this.emitHudSnapshot();
  }

  public resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.audio.unlock();
    this.audio.playClick();
    this.lastFrameMs = performance.now();
    this.physicsAccum = 0;
    this.snapInterpolation();
    this.setMode('playing');
    this.emitHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.unlock();
    const nextMuted = !this.save.soundMuted;
    this.audio.setMuted(nextMuted);
    this.save = { ...this.save, soundMuted: nextMuted };
    persistSaveData(this.save);
    if (!nextMuted) this.audio.playClick();
    this.callbacks.onSaveChange(this.save);
    this.emitHudSnapshot();
  }

  public setTouchControl(control: 'left' | 'right' | 'thrust', active: boolean): void {
    this.audio.unlock();
    if (control === 'left') this.touchLeft = active;
    if (control === 'right') this.touchRight = active;
    if (control === 'thrust') {
      this.setThrustInput('touch', active);
    }
  }

  private setThrustInput(source: 'key' | 'mouse' | 'touch', active: boolean): void {
    const wasAnyThrust = this.keyThrust || this.mouseThrust || this.touchThrust;
    if (source === 'key') this.keyThrust = active;
    else if (source === 'mouse') this.mouseThrust = active;
    else this.touchThrust = active;
    const isAnyThrust = this.keyThrust || this.mouseThrust || this.touchThrust;
    if (!wasAnyThrust && isAnyThrust) {
      this.thrustJustPressedQueued = true;
    }
  }

  public getSaveData(): SaveData {
    return this.save;
  }

  public getMode(): GameMode {
    return this.mode;
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    this.syncBodyState();
    this.callbacks.onModeChange(next);
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state =
        this.mode === 'results' ? 'gameover' : this.mode;
    }
  }

  private setBanner(text: string, duration: number): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  private spawnCallout(x: number, y: number, text: string, color: string, scale = 1): void {
    this.callouts.push({
      id: this.nextCalloutId++,
      x,
      y,
      vy: -56,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
      scale,
    });
    if (this.callouts.length > 10) {
      this.callouts.shift();
    }
  }

  private clearInputs(): void {
    this.keyLeft = false;
    this.keyRight = false;
    this.keyThrust = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.touchThrust = false;
    this.mouseThrust = false;
    this.thrustJustPressedQueued = false;
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.viewW = Math.max(320, width);
    this.viewH = Math.max(240, height);

    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (e.repeat && (code === 'KeyP' || code === 'Escape' || code === 'KeyM' || code === 'KeyR')) {
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startStage(1);
      }
      return;
    }

    if (this.mode === 'playing') {
      if (code === 'Escape' || code === 'KeyP') {
        this.pauseGame();
        return;
      }
      this.audio.unlock();
      if (code === 'ArrowLeft' || code === 'KeyA') this.keyLeft = true;
      if (code === 'ArrowRight' || code === 'KeyD') this.keyRight = true;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        this.setThrustInput('key', true);
      }
      return;
    }

    if (this.mode === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        this.resumeGame();
      } else if (code === 'KeyR') {
        this.restartStage();
      }
      return;
    }

    if (this.mode === 'gameover' || this.mode === 'results') {
      if (code === 'KeyR') {
        this.restartStage();
      } else if (code === 'Enter' || code === 'Space') {
        if (this.mode === 'results') this.nextStage();
        else this.restartStage();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') this.keyLeft = false;
    if (code === 'ArrowRight' || code === 'KeyD') this.keyRight = false;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      this.setThrustInput('key', false);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    // Classic click-to-fly: only primary left mouse button on the canvas activates thrust.
    if (this.mode !== 'playing') return;
    if (e.pointerType === 'touch') return;
    if (e.button !== 0) return;

    e.preventDefault();
    this.audio.unlock();
    this.setThrustInput('mouse', true);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    // Safeguard ONLY: release thrust if button was released outside the browser/iframe.
    // Cursor position NEVER affects movement or steering.
    if (this.mouseThrust && (e.buttons & 1) === 0) {
      this.setThrustInput('mouse', false);
    }
  };

  private handlePointerRelease = (e: PointerEvent | MouseEvent): void => {
    if ('pointerType' in e && e.pointerType === 'touch') return;
    if (e.type !== 'pointercancel' && e.button !== 0) return;
    if (this.mouseThrust) {
      this.setThrustInput('mouse', false);
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.mode === 'playing') {
      e.preventDefault();
    }
  };

  private handleDragStart = (e: DragEvent): void => {
    if (this.mode === 'playing') {
      e.preventDefault();
    }
  };

  private handleBlurOrHide = (): void => {
    this.clearInputs();
    this.audio.silenceLoops();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlurOrHide);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerRelease);
    window.addEventListener('pointercancel', this.handlePointerRelease);
    window.addEventListener('mouseup', this.handlePointerRelease);
    document.addEventListener('visibilitychange', this.handleBlurOrHide);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('dragstart', this.handleDragStart);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.canvas.parentElement);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlurOrHide);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerRelease);
    window.removeEventListener('pointercancel', this.handlePointerRelease);
    window.removeEventListener('mouseup', this.handlePointerRelease);
    document.removeEventListener('visibilitychange', this.handleBlurOrHide);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('dragstart', this.handleDragStart);
    window.removeEventListener('resize', this.handleResize);
  }

  private update(dt: number): void {
    this.simTime += dt;

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    if (this.mode === 'paused') {
      return;
    }

    // Animated attract-mode courier flying smoothly over the city on Main Menu.
    if (this.mode === 'title') {
      this.updateTitleAttract(dt);
      this.particles.update(dt);
      return;
    }

    // Brief defeat beat before Game Over modal locks.
    if (this.endBeatTimer > 0) {
      this.endBeatTimer -= dt;
      this.particles.update(dt);
      this.updateCallouts(dt);
      this.audio.silenceLoops();
      if (this.endBeatTimer <= 0 && this.pendingGameOver) {
        const info = this.pendingGameOver;
        this.pendingGameOver = null;
        this.setMode('gameover');
        this.callbacks.onGameOver(info, this.save);
      }
      return;
    }

    if (this.mode === 'results' || this.mode === 'gameover') {
      this.particles.update(dt);
      this.updateCallouts(dt);
      this.audio.updateContinuous(0, 0, 9999, false);
      return;
    }

    // Sim-level hitstop freeze for juicy heavy impacts while shake/particles continue ticking.
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt * 0.45);
      return;
    }

    // Active Gameplay Simulation — consistent 60Hz ticks with smooth visual interpolation.
    const fixedDt = GameEngine.FIXED_DT;
    this.physicsAccum = Math.min(this.physicsAccum + dt, fixedDt * 4);
    let steps = 0;
    while (this.physicsAccum >= fixedDt && steps < 4) {
      this.captureInterpolation();
      const continueLoop = this.stepGameplayFixed(fixedDt);
      this.physicsAccum -= fixedDt;
      steps++;
      if (!continueLoop) {
        this.physicsAccum = 0;
        this.snapInterpolation();
        break;
      }
    }
    this.interpAlpha = clamp(this.physicsAccum / fixedDt, 0, 1);

    // Visual-only effects advance once per display frame for silky smoothness.
    this.particles.update(dt);
    this.updateCallouts(dt);

    // Throttle React HUD updates cleanly (~18Hz).
    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.055) {
      this.hudThrottleTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private stepGameplayFixed(dt: number): boolean {
    this.stageElapsed += dt;

    // Timer check.
    if (this.stageElapsed >= this.stage.config.timeLimit) {
      this.triggerGameOver(
        'Delivery Timed Out',
        `${this.stage.config.customerName} ordered sushi instead. Gotta fly faster!`
      );
      return false;
    }

    const input: InputState = {
      left: this.keyLeft || this.touchLeft,
      right: this.keyRight || this.touchRight,
      thrust: this.keyThrust || this.touchThrust || this.mouseThrust,
      thrustJustPressed: this.thrustJustPressedQueued,
    };
    this.thrustJustPressedQueued = false;

    const prevX = this.courier.x;

    // Shared forward cruise runs at ~76.6% of MAX_VX (276 px/s, another -12.5%) for extra reaction time,
    // tapering smoothly to 0 over the final approach so mouse-only landings stay clean.
    const cruiseSpeed = Math.round(PHYSICS_CONSTANTS.MAX_VX * 0.875 * 0.875);
    const pad = this.stage.destinationPad;
    const distBeforePad = pad.x - this.courier.x;
    let autoCruiseVx = 0;
    if (this.courier.x < pad.x + pad.width + 20) {
      if (this.courier.x >= pad.x - 16) {
        autoCruiseVx = 0;
      } else if (distBeforePad < 160) {
        autoCruiseVx = Math.max(0, (distBeforePad / 160) * cruiseSpeed);
      } else {
        autoCruiseVx = cruiseSpeed;
      }
    }

    // Wind forces at courier & pizza independently.
    const courierWind = getWindForceAt(this.courier.x, this.courier.y, this.stage.windZones, this.simTime);
    const pizzaWind = getWindForceAt(this.pizza.x, this.pizza.y, this.stage.windZones, this.simTime);
    this.inWindZone = Math.hypot(courierWind.x, courierWind.y) > 10 || Math.hypot(pizzaWind.x, pizzaWind.y) > 10;

    // 1. Step courier physics.
    const { ignited, burstTriggered } = stepCourierPhysics(
      this.courier,
      input,
      courierWind,
      dt,
      this.stage.ceilingY,
      autoCruiseVx
    );
    if (ignited || burstTriggered) {
      this.audio.playIgnition();
    }

    // Clamp left boundary behind spawn rooftop.
    if (this.courier.x < -120) {
      this.courier.x = -120;
      if (this.courier.vx < 0) this.courier.vx = 0;
    }

    // 2. Compute jetpack exhaust cone & step constrained pendulum pizza physics.
    const cone = getJetpackExhaustCone(this.courier);
    stepPizzaPendulum(this.pizza, this.courier, pizzaWind, dt);

    // 3. Pizza temperature evolution (only heats when inside exhaust heat zone!).
    const tempEvents = updateTemperature(
      this.pizza,
      cone,
      this.stage.config.coolingRate,
      this.stage.config.targetTempMin,
      this.stage.config.targetTempMax,
      dt
    );

    if (tempEvents.enteredPerfect) {
      this.pizza.perfectPopTimer = 0.4;
      this.audio.playPerfectPing();
      this.spawnCallout(this.pizza.x, this.pizza.y - 26, 'PERFECT TEMP!', '#34d399', 1.1);
      if (this.stage.config.isTutorial) this.tutorialHitPerfect = true;
    } else if (tempEvents.enteredBurnt) {
      this.wasEverBurnt = true;
      this.audio.playBurnWarning();
      this.spawnCallout(this.pizza.x, this.pizza.y - 26, 'BURNING!', '#ff5722', 1.12);
    } else if (tempEvents.enteredCold && this.stageElapsed > 1.2) {
      this.spawnCallout(this.pizza.x, this.pizza.y - 26, 'COOLING DOWN!', '#38bdf8', 0.96);
    }

    if (this.pizza.tempState === 'burnt' && this.pizza.burnWarnTimer <= 0) {
      this.pizza.burnWarnTimer = 1.6;
      this.audio.playBurnWarning();
    }

    if (this.pizza.inHeatZone && this.stage.config.isTutorial) {
      this.tutorialHeatedPizza = true;
    }

    // 4. Update Drone AI & movement patterns (3 distinct archetypes).
    const nearestDroneDist = this.updateDrones(dt);

    // 5. Separate collision resolution for courier & pizza box!
    this.resolveBuildingCollisions();
    this.resolveHazardCollisions();

    // 6. Check defeat conditions.
    if (this.courier.y > this.stage.killY) {
      this.triggerGameOver(
        'Fell Between Skylines',
        'Gravity won that round. Keep a steady feather on the jetpack!'
      );
      return false;
    }
    if (this.courier.health <= 0) {
      this.triggerGameOver(
        'Courier Knocked Out',
        'Too many midair bumps! Watch for drone telegraphs and power lines.'
      );
      return false;
    }
    if (this.pizza.condition <= 0) {
      this.triggerGameOver(
        'Pizza Destroyed',
        'That pie turned into airborne confetti. Protect the box from hazards!'
      );
      return false;
    }

    // 7. Tutorial progression.
    if (this.stage.config.isTutorial) {
      this.tutorialDistanceFlown += Math.max(0, this.courier.x - prevX);
      this.updateTutorialProgress();
    }

    // 8. Check successful delivery landing on destination pad!
    this.checkDestinationDelivery();
    if (this.mode !== 'playing') {
      return false;
    }

    // 9. Spawn flame, smoke, steam, frost & spark particles.
    this.emitAmbientParticles(cone, dt);

    // 10. Smooth camera lookahead so players see upcoming obstacles clearly.
    const layout = computeViewportLayout(this.viewW, this.viewH);
    if (layout.isMobile) {
      if (layout.isPortrait) {
        const maxLook = Math.max(48, layout.logicalW * 0.14);
        const lookAheadX = clamp(this.courier.vx * 0.16 + 32, 24, maxLook);
        const targetCamX = Math.max(this.stage.spawnX + 24, this.courier.x + lookAheadX);
        const targetCamY = clamp(this.courier.y - 35, 255, 455);
        this.cameraX = damp(this.cameraX, targetCamX, 7.8, dt);
        this.cameraY = damp(this.cameraY, targetCamY, 4.8, dt);
      } else {
        const maxLook = Math.min(220, layout.logicalW * 0.14);
        const lookAheadX = clamp(this.courier.vx * 0.42 + 60, 48, maxLook);
        const targetCamX = Math.max(this.stage.spawnX + 80, this.courier.x + lookAheadX);
        const targetCamY = clamp(this.courier.y - 40, 235, 415);
        this.cameraX = damp(this.cameraX, targetCamX, 6.8, dt);
        this.cameraY = damp(this.cameraY, targetCamY, 4.8, dt);
      }
    } else {
      const lookAheadX = clamp(this.courier.vx * 0.52 + 120, 60, 260);
      const targetCamX = Math.max(this.stage.spawnX + 120, this.courier.x + lookAheadX);
      const targetCamY = clamp(this.courier.y - 35, 255, 455);
      this.cameraX = damp(this.cameraX, targetCamX, 5.2, dt);
      this.cameraY = damp(this.cameraY, targetCamY, 4.4, dt);
    }

    // 11. Continuous procedural audio.
    this.audio.updateContinuous(
      this.courier.thrustPower,
      this.pizza.heatExposure,
      nearestDroneDist,
      true
    );

    // 12. Live score estimate for HUD.
    const tempDist =
      this.pizza.tempState === 'perfect'
        ? 0
        : Math.min(
            Math.abs(this.pizza.temperature - this.stage.config.targetTempMin),
            Math.abs(this.pizza.temperature - this.stage.config.targetTempMax)
          );
    const estTemp = Math.max(100, 1000 - tempDist * 14);
    const estCond = (this.pizza.condition / 100) * 900;
    const estProgress = clamp((this.courier.x - this.stage.spawnX) / Math.max(1, this.stage.destinationPad.x - this.stage.spawnX), 0, 1);
    this.currentScorePreview = Math.round((estTemp + estCond) * (0.35 + estProgress * 0.65));

    return true;
  }

  private updateTitleAttract(dt: number): void {
    // Gentle scenic parallax pan with animated courier & real swinging pizza.
    this.courier.grounded = false;
    this.courier.facing = 1;
    const speed = 115;
    this.courier.x += speed * dt;
    if (this.courier.x > this.stage.destinationPad.x - 360) {
      this.courier.x = 220;
      this.pizza.x = this.courier.x - 16;
    }
    const targetY = 305 + Math.sin(this.simTime * 1.45) * 48;
    this.courier.vy = (targetY - this.courier.y) * 3.8;
    this.courier.y = targetY;
    this.courier.vx = speed + Math.sin(this.simTime * 0.9) * 34;
    this.courier.angle = clamp(this.courier.vx * 0.0012, -0.22, 0.25);
    this.courier.thrustActive = Math.sin(this.simTime * 2.7) > -0.35;
    this.courier.thrustPower = damp(this.courier.thrustPower, this.courier.thrustActive ? 0.62 + 0.24 * Math.sin(this.simTime * 3.1) : 0.14, 10, dt);
    this.courier.scarfPhase += dt * 9;

    const cone = getJetpackExhaustCone(this.courier);
    stepPizzaPendulum(this.pizza, this.courier, { x: Math.sin(this.simTime * 1.7) * 55, y: 0 }, dt);
    updateTemperature(this.pizza, cone, 2.2, 40, 74, dt);
    if (this.pizza.temperature < 43) this.pizza.temperature = 46;
    if (this.pizza.temperature > 70) this.pizza.temperature = 64;
    this.pizza.tempState = 'perfect';

    // Gently offset camera so courier floats elegantly on the right half opposite the left-aligned title emblem.
    this.cameraX = this.courier.x - 85;
    this.cameraY = 345;

    this.emitAmbientParticles(cone, dt);
    this.audio.updateContinuous(0, 0, 9999, false);
  }

  private updateDrones(dt: number): number {
    let nearestDist = 9999;

    for (let i = 0; i < this.stage.drones.length; i++) {
      const d = this.stage.drones[i];
      if (d.hitCooldown > 0) d.hitCooldown -= dt;
      if (d.flashTimer > 0) d.flashTimer -= dt;

      const dxToPlayer = this.courier.x - d.x;
      const dyToPlayer = this.courier.y - d.y;
      const dist = Math.hypot(dxToPlayer, dyToPlayer);
      if (dist < nearestDist) nearestDist = dist;

      if (d.type === 'patrol_h') {
        const nextX = d.homeX + Math.sin(this.simTime * d.speed + d.phase) * d.range;
        d.vx = (nextX - d.x) / Math.max(0.001, dt);
        d.x = nextX;
        d.y = d.homeY + Math.sin(this.simTime * d.speed * 1.7 + d.phase) * 14;
        d.facing = d.vx >= 0 ? 1 : -1;
      } else if (d.type === 'patrol_v') {
        const nextY = d.homeY + Math.sin(this.simTime * d.speed + d.phase) * d.range;
        d.vy = (nextY - d.y) / Math.max(0.001, dt);
        d.y = nextY;
        d.x = d.homeX + Math.cos(this.simTime * d.speed * 0.9 + d.phase) * 10;
      } else {
        // Seeker state machine: patrol -> telegraph (0.55s warning!) -> lunge -> recover
        if (d.aiState === 'patrol') {
          d.x = d.homeX + Math.cos(this.simTime * 1.1 + d.phase) * 32;
          d.y = d.homeY + Math.sin(this.simTime * 1.6 + d.phase) * 26;
          if (dist < 310 && this.stageElapsed > 1.0) {
            d.aiState = 'telegraph';
            d.aiTimer = 0.58;
            d.targetX = this.courier.x;
            d.targetY = this.courier.y;
            this.audio.playSeekerTelegraph();
          }
        } else if (d.aiState === 'telegraph') {
          d.aiTimer -= dt;
          // Track gently during first half of telegraph, lock on second half so player can dodge!
          if (d.aiTimer > 0.25) {
            d.targetX = lerp(d.targetX, this.courier.x, dt * 5);
            d.targetY = lerp(d.targetY, this.courier.y, dt * 5);
          }
          if (d.aiTimer <= 0) {
            d.aiState = 'lunge';
            d.aiTimer = 0.62;
            const ang = Math.atan2(d.targetY - d.y, d.targetX - d.x);
            d.vx = Math.cos(ang) * 330;
            d.vy = Math.sin(ang) * 330;
          }
        } else if (d.aiState === 'lunge') {
          d.aiTimer -= dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.aiTimer <= 0) {
            d.aiState = 'recover';
            d.aiTimer = 1.45;
          }
        } else {
          d.aiTimer -= dt;
          d.x = damp(d.x, d.homeX, 1.8, dt);
          d.y = damp(d.y, d.homeY, 1.8, dt);
          if (d.aiTimer <= 0) {
            d.aiState = 'patrol';
          }
        }
      }
    }

    return nearestDist;
  }

  private resolveBuildingCollisions(): void {
    const cw = PHYSICS_CONSTANTS.COURIER_HALF_W;
    const ch = PHYSICS_CONSTANTS.COURIER_HALF_H;
    const wasGrounded = this.courier.grounded;
    this.courier.grounded = false;

    for (let i = 0; i < this.stage.buildings.length; i++) {
      const b = this.stage.buildings[i];

      // Courier vs building rectangle.
      const cHit = resolveCircleAABB(this.courier.x, this.courier.y, ch, b.x - 4, b.y, b.width + 8, b.height);
      if (cHit.hit) {
        this.courier.x += cHit.nx * cHit.overlap;
        this.courier.y += cHit.ny * cHit.overlap;

        if (cHit.ny < -0.65) {
          // Landed on rooftop!
          const impactVy = this.courier.vy;
          this.courier.lastLandingVy = Math.max(0, impactVy);
          if (impactVy > 65) {
            this.courier.grounded = true;
            this.courier.scaleX = impactVy > 220 ? 1.24 : 1.15;
            this.courier.scaleY = impactVy > 220 ? 0.76 : 0.85;
            this.audio.playLand(impactVy < PHYSICS_CONSTANTS.SAFE_LANDING_MAX_VY);
            this.spawnDustBurst(this.courier.x, b.y, impactVy > 220 ? 14 : 7);

            // Very hard slam damages pizza slightly & shakes screen.
            if (impactVy > PHYSICS_CONSTANTS.SAFE_LANDING_MAX_VY + 75) {
              this.trauma = Math.min(1, this.trauma + 0.32);
              this.damagePizza(12, 'HARD LANDING!', '#fbbf24');
            }
          }
          if (this.courier.vy > 0) this.courier.vy = 0;
          this.courier.grounded = true;
        } else if (Math.abs(cHit.nx) > 0.6) {
          if (Math.abs(this.courier.vx) > 130) {
            this.courier.vx *= -0.35;
            this.spawnSparkBurst(this.courier.x - cHit.nx * cw, this.courier.y, 7, '#ffd166');
          } else {
            this.courier.vx = 0;
          }
        } else if (cHit.ny > 0.6 && this.courier.vy < 0) {
          this.courier.vy = 0;
        }
      }

      // Independent pizza box vs building collision!
      const pHit = resolveCircleAABB(
        this.pizza.x,
        this.pizza.y,
        PHYSICS_CONSTANTS.PIZZA_RADIUS,
        b.x,
        b.y,
        b.width,
        b.height
      );
      if (pHit.hit) {
        const impactSpeed = Math.hypot(this.pizza.vx, this.pizza.vy);
        this.pizza.x += pHit.nx * pHit.overlap;
        this.pizza.y += pHit.ny * pHit.overlap;

        const vn = this.pizza.vx * pHit.nx + this.pizza.vy * pHit.ny;
        if (vn < 0) {
          this.pizza.vx -= 1.38 * vn * pHit.nx;
          this.pizza.vy -= 1.38 * vn * pHit.ny;
          // Tangential friction when resting/dragging on rooftop.
          this.pizza.vx *= 0.86;
        }

        if (impactSpeed > 185 && this.pizza.hitCooldown <= 0) {
          const dmg = clamp(Math.round((impactSpeed - 150) * 0.055), 5, 16);
          this.damagePizza(dmg, 'BONK!', '#fbbf24');
          this.spawnSparkBurst(this.pizza.x, this.pizza.y, 6, '#fde68a');
        }

        // Prevent pizza box from overlapping straight inside the courier's legs while grounded.
        if (this.courier.grounded && pHit.ny < -0.65) {
          const dx = this.pizza.x - this.courier.x;
          if (Math.abs(dx) < 34) {
            const side = dx === 0 ? -this.courier.facing : Math.sign(dx);
            this.pizza.vx += side * 95;
            this.pizza.x += side * 2.5;
          }
        }
      }
    }

    if (wasGrounded && !this.courier.grounded && !this.courier.thrustActive) {
      this.courier.coyoteTimer = 0.1;
    }
  }

  private resolveHazardCollisions(): void {
    // 1. Antennas (tip sphere + upper mast).
    for (let i = 0; i < this.stage.antennas.length; i++) {
      const a = this.stage.antennas[i];
      const topY = a.baseY - a.height;

      // Courier vs antenna mast capsule.
      const cClosestY = clamp(this.courier.y, topY, a.baseY);
      if (Math.hypot(this.courier.x - a.x, this.courier.y - cClosestY) < 22 + a.radius) {
        this.damageCourier(1, this.courier.x >= a.x ? 190 : -190, -180, 'OUCH!', '#fb7185');
      }
      // Pizza vs antenna mast capsule.
      const pClosestY = clamp(this.pizza.y, topY, a.baseY);
      if (Math.hypot(this.pizza.x - a.x, this.pizza.y - pClosestY) < PHYSICS_CONSTANTS.PIZZA_RADIUS + a.radius) {
        const pushX = this.pizza.x >= a.x ? 1 : -1;
        this.pizza.vx = pushX * 220;
        this.pizza.vy = -120;
        this.damagePizza(14, 'TOPPING SCRAPE!', '#fb923c');
      }
    }

    // 2. Power lines (electric zap!).
    for (let i = 0; i < this.stage.powerLines.length; i++) {
      const line = this.stage.powerLines[i];
      if (checkCirclePowerLine(this.courier.x, this.courier.y, 18, line)) {
        this.audio.playZap();
        this.damageCourier(1, -this.courier.vx * 0.4, 210, 'ZAP!', '#38bdf8', true);
        this.spawnSparkBurst(this.courier.x, this.courier.y, 18, '#7dd3fc');
      }
      if (checkCirclePowerLine(this.pizza.x, this.pizza.y, PHYSICS_CONSTANTS.PIZZA_RADIUS, line)) {
        this.audio.playZap();
        this.pizza.vy = -210;
        this.damagePizza(18, 'CRISPY ZAP!', '#7dd3fc');
        this.spawnSparkBurst(this.pizza.x, this.pizza.y, 14, '#38bdf8');
      }
    }

    // 3. Drones.
    for (let i = 0; i < this.stage.drones.length; i++) {
      const d = this.stage.drones[i];
      const cDist = Math.hypot(this.courier.x - d.x, this.courier.y - d.y);
      if (cDist < d.radius + 18 && d.hitCooldown <= 0) {
        d.hitCooldown = 0.7;
        d.flashTimer = 0.14;
        const pushX = this.courier.x >= d.x ? 240 : -240;
        const pushY = this.courier.y <= d.y ? -210 : 140;
        this.damageCourier(1, pushX, pushY, 'DRONE HIT!', '#f43f8e');
        this.spawnSparkBurst((this.courier.x + d.x) * 0.5, (this.courier.y + d.y) * 0.5, 16, '#fb7185');
      }

      const pDist = Math.hypot(this.pizza.x - d.x, this.pizza.y - d.y);
      if (pDist < d.radius + PHYSICS_CONSTANTS.PIZZA_RADIUS && d.hitCooldown <= 0) {
        d.hitCooldown = 0.55;
        d.flashTimer = 0.14;
        const ang = Math.atan2(this.pizza.y - d.y, this.pizza.x - d.x);
        this.pizza.vx = Math.cos(ang) * 320;
        this.pizza.vy = Math.sin(ang) * 280 - 90;
        this.damagePizza(20, 'DRONE CHOMP!', '#f43f8e');
        this.spawnSparkBurst((this.pizza.x + d.x) * 0.5, (this.pizza.y + d.y) * 0.5, 14, '#f472b6');
      }
    }
  }

  private damageCourier(
    amount: number,
    knockX: number,
    knockY: number,
    label: string,
    color: string,
    isElectric = false
  ): void {
    if (this.courier.hitCooldown > 0) return;
    this.courier.health = Math.max(0, this.courier.health - amount);
    this.courier.hitCooldown = PHYSICS_CONSTANTS.HIT_COOLDOWN_COURIER;
    this.courier.flashTimer = 0.14;
    this.courier.stunTimer = isElectric ? 0.28 : 0.16;
    this.courier.vx = knockX;
    this.courier.vy = knockY;
    this.hitstopTimer = 0.048;
    this.trauma = Math.min(1, this.trauma + 0.55);
    this.hitsTaken++;
    if (!isElectric) {
      this.audio.playCollision(true);
    }
    this.spawnCallout(this.courier.x, this.courier.y - 34, label, color, 1.15);
  }

  private damagePizza(amount: number, label: string, color: string): void {
    if (this.pizza.hitCooldown > 0) return;
    this.pizza.condition = Math.max(0, this.pizza.condition - amount);
    this.pizza.hitCooldown = PHYSICS_CONSTANTS.HIT_COOLDOWN_PIZZA;
    this.pizza.flashTimer = 0.14;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
    this.trauma = Math.min(1, this.trauma + 0.28);
    this.audio.playCollision(false);
    this.spawnCallout(this.pizza.x, this.pizza.y - 24, label, color, 1.0);
  }

  private checkDestinationDelivery(): void {
    const pad = this.stage.destinationPad;
    const onPadX =
      this.courier.x >= pad.x - 6 && this.courier.x <= pad.x + pad.width + 6;
    const nearPadY = Math.abs(this.courier.y + PHYSICS_CONSTANTS.COURIER_HALF_H - pad.y) <= 14;
    const pizzaSafe =
      this.pizza.x >= pad.x - 36 && this.pizza.x <= pad.x + pad.width + 36;

    if (onPadX && nearPadY && this.courier.grounded && pizzaSafe && Math.abs(this.courier.vx) < 155) {
      this.completeDelivery();
    }
  }

  private completeDelivery(): void {
    const safeLanding = this.courier.lastLandingVy <= PHYSICS_CONSTANTS.SAFE_LANDING_MAX_VY;
    const prevBest = this.save.stages[this.stageIndex]?.bestScore ?? 0;

    const result = evaluateDelivery(
      this.stage.config,
      {
        elapsedTime: this.stageElapsed,
        timeLimit: this.stage.config.timeLimit,
        finalTemp: Math.round(this.pizza.temperature),
        tempState: this.pizza.tempState,
        targetTempMin: this.stage.config.targetTempMin,
        targetTempMax: this.stage.config.targetTempMax,
        pizzaCondition: Math.round(this.pizza.condition),
        courierHealth: this.courier.health,
        courierMaxHealth: this.courier.maxHealth,
        safeLanding,
        perfectZoneTime: this.pizza.perfectZoneTime,
        hitsTaken: this.hitsTaken,
        wasEverBurnt: this.wasEverBurnt,
      },
      prevBest
    );

    this.save = recordStageResult(
      this.save,
      this.stageIndex,
      result.totalScore,
      result.rating,
      STAGE_CONFIGS.length
    );

    this.audio.silenceLoops();
    this.audio.playDeliverySuccess(result.rating === 'S' || result.rating === 'A');
    this.spawnConfetti(this.courier.x, this.courier.y - 25);
    this.clearInputs();
    this.setMode('results');
    this.callbacks.onSaveChange(this.save);
    this.callbacks.onResults(result, this.save);
    this.emitHudSnapshot();
  }

  private triggerGameOver(reason: string, detail: string): void {
    this.audio.silenceLoops();
    this.audio.playGameOver();
    this.trauma = 0.7;
    this.endBeatTimer = 0.45;
    this.clearInputs();
    const progressPct = clamp(
      ((this.courier.x - this.stage.spawnX) /
        Math.max(1, this.stage.destinationPad.x - this.stage.spawnX)) *
        100,
      0,
      100
    );
    this.pendingGameOver = {
      reason,
      detail,
      stageIndex: this.stageIndex,
      stageTitle: this.stage.config.title,
      score: this.currentScorePreview,
      bestScore: this.save.highScore,
      distancePct: Math.round(progressPct),
      elapsedTime: this.stageElapsed,
    };
    this.emitHudSnapshot();
  }

  private updateTutorialProgress(): void {
    if (this.tutorialSteps.length < 4) return;
    if (!this.tutorialSteps[0].done && this.tutorialDistanceFlown > 210) {
      this.tutorialSteps[0].done = true;
      this.spawnCallout(this.courier.x, this.courier.y - 44, 'NICE FLYING!', '#5eead4', 1.0);
    }
    if (!this.tutorialSteps[1].done && this.tutorialHeatedPizza) {
      this.tutorialSteps[1].done = true;
    }
    if (!this.tutorialSteps[2].done && this.tutorialHitPerfect) {
      this.tutorialSteps[2].done = true;
    }
  }

  private emitAmbientParticles(
    cone: ReturnType<typeof getJetpackExhaustCone>,
    dt: number
  ): void {
    this.particleAccum += dt;
    if (this.particleAccum < 0.025) return;
    this.particleAccum = 0;

    // Reactive jetpack sparks & warm ember trail.
    if (cone.intensity > 0.08) {
      const count = cone.intensity > 0.65 ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 0.48;
        const ang = Math.atan2(cone.dirY, cone.dirX) + spread;
        const spd = 110 + cone.intensity * 190 + Math.random() * 80;
        const color = Math.random() > 0.45 ? '#ffd166' : '#ff6b2b';
        this.particles.spawn(
          cone.originX + (Math.random() - 0.5) * 8,
          cone.originY + (Math.random() - 0.5) * 4,
          Math.cos(ang) * spd + this.courier.vx * 0.25,
          Math.sin(ang) * spd + this.courier.vy * 0.2,
          3.5 + cone.intensity * 4.5,
          0.5,
          0.22 + Math.random() * 0.2,
          color,
          0.95,
          40,
          'flame'
        );
      }
    }

    // Pizza state particles: steam (perfect), smoke (burnt), frost (cold), sizzle sparks (heating).
    if (this.pizza.inHeatZone && Math.random() < 0.72) {
      this.particles.spawn(
        this.pizza.x + (Math.random() - 0.5) * 34,
        this.pizza.y - 6,
        (Math.random() - 0.5) * 90,
        -50 - Math.random() * 60,
        2.6,
        0,
        0.32,
        '#fde68a',
        0.95,
        160,
        'spark'
      );
    }

    if (this.pizza.tempState === 'perfect' && Math.random() < 0.55) {
      this.particles.spawn(
        this.pizza.x + (Math.random() - 0.5) * 26,
        this.pizza.y - 10,
        this.pizza.vx * 0.15 + (Math.random() - 0.5) * 18,
        -38 - Math.random() * 26,
        5,
        12,
        0.75,
        '#fff9eb',
        0.48,
        -25,
        'steam'
      );
    } else if (this.pizza.tempState === 'burnt' && Math.random() < 0.85) {
      this.particles.spawn(
        this.pizza.x + (Math.random() - 0.5) * 28,
        this.pizza.y - 8,
        this.pizza.vx * 0.18 + (Math.random() - 0.5) * 26,
        -58 - Math.random() * 38,
        6,
        17,
        0.85,
        Math.random() > 0.3 ? '#3b2b2e' : '#ff5722',
        0.72,
        -35,
        'smoke'
      );
    } else if (this.pizza.tempState === 'cold' && Math.random() < 0.38) {
      this.particles.spawn(
        this.pizza.x + (Math.random() - 0.5) * 32,
        this.pizza.y + (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 25,
        22 + Math.random() * 25,
        2.6,
        0.5,
        0.65,
        '#bae6fd',
        0.85,
        15,
        'frost'
      );
    }

    // Keep attach point warm when rope is stretched.
    if (this.pizza.ropeTension > 0.7 && Math.random() < 0.25) {
      const a = getCourierAttachPoint(this.courier);
      this.particles.spawn(a.x, a.y, (Math.random() - 0.5) * 30, 30, 2, 0, 0.22, '#fde047', 0.7, 0, 'spark');
    }
  }

  private spawnDustBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.spawn(
        x + (Math.random() - 0.5) * 24,
        y - 2,
        (Math.random() - 0.5) * 160,
        -25 - Math.random() * 55,
        5 + Math.random() * 4,
        12,
        0.42 + Math.random() * 0.2,
        '#e2d4c8',
        0.65,
        -10,
        'dust'
      );
    }
  }

  private spawnSparkBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 220;
      this.particles.spawn(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        3.2,
        0.4,
        0.28 + Math.random() * 0.22,
        color,
        1,
        260,
        'spark'
      );
    }
  }

  private spawnConfetti(x: number, y: number): void {
    const colors = ['#ffd166', '#ff4d6d', '#34d399', '#38bdf8', '#fff5e4'];
    for (let i = 0; i < 42; i++) {
      const ang = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = 110 + Math.random() * 280;
      this.particles.spawn(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 60,
        4.5,
        4.5,
        1.4 + Math.random() * 0.7,
        colors[i % colors.length],
        1,
        290,
        'confetti'
      );
    }
  }

  private updateCallouts(dt: number): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      c.vy *= Math.exp(-2.8 * dt);
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
      }
    }
  }

  private emitHudSnapshot(): void {
    const distTotalPx = Math.max(1, this.stage.destinationPad.x - this.stage.spawnX);
    const distRemainPx = Math.max(0, this.stage.destinationPad.x - this.courier.x);
    const progressPct = clamp(((distTotalPx - distRemainPx) / distTotalPx) * 100, 0, 100);

    const activeIdx = this.tutorialSteps.findIndex((s) => !s.done);
    const activeTutorial =
      this.stage.config.isTutorial && this.tutorialSteps.length > 0
        ? this.tutorialSteps[activeIdx === -1 ? this.tutorialSteps.length - 1 : activeIdx]
        : null;

    this.callbacks.onHudUpdate({
      mode: this.mode,
      stageIndex: this.stageIndex,
      stageTitle: this.stage.config.title,
      stageSubtitle: this.stage.config.subtitle,
      isTutorial: Boolean(this.stage.config.isTutorial),
      deliveryNumber: this.stageIndex,
      totalStages: STAGE_CONFIGS.length - 1,
      distanceMeters: Math.round(distRemainPx / PHYSICS_CONSTANTS.PIXELS_PER_METER),
      totalDistanceMeters: Math.round(distTotalPx / PHYSICS_CONSTANTS.PIXELS_PER_METER),
      progressPct,
      timeRemaining: Math.max(0, this.stage.config.timeLimit - this.stageElapsed),
      timeLimit: this.stage.config.timeLimit,
      temperature: this.pizza.temperature,
      tempState: this.pizza.tempState,
      targetTempMin: this.stage.config.targetTempMin,
      targetTempMax: this.stage.config.targetTempMax,
      inHeatZone: this.pizza.inHeatZone,
      pizzaCondition: Math.round(this.pizza.condition),
      pizzaConditionGhost: this.pizza.conditionGhost,
      courierHealth: this.courier.health,
      courierMaxHealth: this.courier.maxHealth,
      score: this.currentScorePreview,
      bestScore: this.save.highScore,
      bonusLabel: this.stage.config.bonusLabel,
      bonusMet: this.stage.config.bonusCheck({
        elapsedTime: this.stageElapsed,
        timeLimit: this.stage.config.timeLimit,
        finalTemp: this.pizza.temperature,
        tempState: this.pizza.tempState,
        targetTempMin: this.stage.config.targetTempMin,
        targetTempMax: this.stage.config.targetTempMax,
        pizzaCondition: this.pizza.condition,
        courierHealth: this.courier.health,
        courierMaxHealth: this.courier.maxHealth,
        safeLanding: true,
        perfectZoneTime: this.pizza.perfectZoneTime,
        hitsTaken: this.hitsTaken,
        wasEverBurnt: this.wasEverBurnt,
      }),
      muted: this.save.soundMuted,
      inWindZone: this.inWindZone,
      mouseThrust: this.mouseThrust,
      tutorialStep: activeTutorial,
      tutorialStepIndex: activeIdx === -1 ? this.tutorialSteps.length : activeIdx + 1,
      tutorialStepCount: this.tutorialSteps.length,
      statusBanner: this.statusBanner,
    });
  }

  private render(): void {
    const shakeMag = this.trauma * this.trauma * 15;
    const shakeX = shakeMag > 0.01 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.01 ? (Math.random() * 2 - 1) * shakeMag : 0;

    // Interpolate purely visual state between fixed 60Hz ticks (zero gameplay/physics change).
    const a = this.mode === 'playing' ? this.interpAlpha : 1;
    let renderCourier = this.courier;
    let renderPizza = this.pizza;
    let camX = this.cameraX;
    let camY = this.cameraY;

    if (this.mode === 'playing') {
      const rc = this.renderCourierScratch;
      Object.assign(rc, this.courier);
      rc.x = this.prevCourierX + (this.courier.x - this.prevCourierX) * a;
      rc.y = this.prevCourierY + (this.courier.y - this.prevCourierY) * a;
      rc.angle = this.prevCourierAngle + (this.courier.angle - this.prevCourierAngle) * a;
      rc.thrustPower = this.prevCourierThrust + (this.courier.thrustPower - this.prevCourierThrust) * a;
      rc.scaleX = this.prevCourierScaleX + (this.courier.scaleX - this.prevCourierScaleX) * a;
      rc.scaleY = this.prevCourierScaleY + (this.courier.scaleY - this.prevCourierScaleY) * a;
      rc.scarfPhase = this.prevCourierScarf + (this.courier.scarfPhase - this.prevCourierScarf) * a;

      const rp = this.renderPizzaScratch;
      Object.assign(rp, this.pizza);
      rp.x = this.prevPizzaX + (this.pizza.x - this.prevPizzaX) * a;
      rp.y = this.prevPizzaY + (this.pizza.y - this.prevPizzaY) * a;
      rp.angle = this.prevPizzaAngle + (this.pizza.angle - this.prevPizzaAngle) * a;
      rp.ropeTension = this.prevPizzaTension + (this.pizza.ropeTension - this.prevPizzaTension) * a;

      camX = this.prevCamX + (this.cameraX - this.prevCamX) * a;
      camY = this.prevCamY + (this.cameraY - this.prevCamY) * a;
      renderCourier = rc;
      renderPizza = rp;
    }

    const cone = getJetpackExhaustCone(renderCourier);

    this.renderer.render(this.ctx, {
      stage: this.stage,
      courier: renderCourier,
      pizza: renderPizza,
      cone,
      cameraX: camX,
      cameraY: camY,
      shakeX,
      shakeY,
      time: this.simTime,
      particles: this.particles,
      callouts: this.callouts,
      isTitleMode: this.mode === 'title',
      viewW: this.viewW,
      viewH: this.viewH,
    });
  }
}
