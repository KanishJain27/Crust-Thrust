import {
  ExhaustCone,
  clamp,
  getCourierAttachPoint,
  lerp,
  samplePowerLineY,
} from './physics';
import {
  AntennaHazard,
  Building,
  CourierState,
  DistrictTheme,
  Drone,
  FloatingCallout,
  LandingPad,
  PizzaState,
  PowerLineHazard,
  StageData,
  WindZone,
} from './types';

export interface ViewportLayout {
  isMobile: boolean;
  isPortrait: boolean;
  worldScale: number;
  logicalW: number;
  logicalH: number;
  anchorXFraction: number;
}

/**
 * Computes responsive world scale and horizontal camera anchor.
 * Desktop viewports (>= 768px wide and >= 540px tall) preserve exact original scaling.
 */
export function computeViewportLayout(viewW: number, viewH: number): ViewportLayout {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  const isMobile = safeW < 768 || safeH < 540;
  const isPortrait = safeW < safeH;

  if (!isMobile) {
    const worldScale = Math.max(0.68, Math.min(1.42, safeH / 720));
    return {
      isMobile: false,
      isPortrait,
      worldScale,
      logicalW: safeW / worldScale,
      logicalH: safeH / worldScale,
      anchorXFraction: 0.34,
    };
  }

  const worldScale = isPortrait
    ? clamp(safeW / 600, 0.5, 0.95)
    : clamp(Math.min(safeH / 580, safeW / 760), 0.56, 0.95);

  return {
    isMobile: true,
    isPortrait,
    worldScale,
    logicalW: safeW / worldScale,
    logicalH: safeH / worldScale,
    anchorXFraction: isPortrait ? 0.38 : 0.34,
  };
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  kind: 'flame' | 'spark' | 'smoke' | 'steam' | 'dust' | 'zap' | 'confetti' | 'frost';
}

export class ParticlePool {
  public readonly items: Particle[];
  private cursor = 0;

  constructor(capacity = 420) {
    this.items = new Array<Particle>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        endSize: 0,
        life: 0,
        maxLife: 1,
        color: '#ffffff',
        alpha: 1,
        gravity: 0,
        kind: 'flame',
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    endSize: number,
    maxLife: number,
    color: string,
    alpha: number,
    gravity: number,
    kind: Particle['kind']
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.endSize = endSize;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.alpha = alpha;
    p.gravity = gravity;
    p.kind = kind;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke' || p.kind === 'steam') {
        p.vx *= Math.exp(-1.5 * dt);
      } else if (p.kind === 'dust') {
        p.vx *= Math.exp(-4.5 * dt);
      }
    }
  }
}

interface SkyTheme {
  top: string;
  mid: string;
  horizon: string;
  sunTop: string;
  sunBottom: string;
  farLayer: string;
  midLayer: string;
  fog: string;
  accent: string;
}

const SKY_THEMES: Record<DistrictTheme, SkyTheme> = {
  sunset: {
    top: '#120826',
    mid: '#311457',
    horizon: '#c2416f',
    sunTop: '#ffe28a',
    sunBottom: '#ff5d6c',
    farLayer: '#231042',
    midLayer: '#1b0d36',
    fog: 'rgba(255, 118, 92, 0.14)',
    accent: '#ff8a5b',
  },
  midtown: {
    top: '#0c0b29',
    mid: '#1c1854',
    horizon: '#5b2a86',
    sunTop: '#9be7ff',
    sunBottom: '#c084fc',
    farLayer: '#171442',
    midLayer: '#121036',
    fog: 'rgba(56, 189, 248, 0.12)',
    accent: '#38bdf8',
  },
  windward: {
    top: '#0a162b',
    mid: '#16355c',
    horizon: '#3c8ea1',
    sunTop: '#d7fff1',
    sunBottom: '#5eead4',
    farLayer: '#102845',
    midLayer: '#0d2038',
    fog: 'rgba(94, 234, 212, 0.14)',
    accent: '#2dd4bf',
  },
  foundry: {
    top: '#1a0a1f',
    mid: '#42162b',
    horizon: '#b8422b',
    sunTop: '#ffd166',
    sunBottom: '#f43f5e',
    farLayer: '#2c1026',
    midLayer: '#210b1f',
    fog: 'rgba(251, 146, 60, 0.14)',
    accent: '#fb923c',
  },
  penthouse: {
    top: '#0b061d',
    mid: '#231247',
    horizon: '#8a2564',
    sunTop: '#fef08a',
    sunBottom: '#ff6b2b',
    farLayer: '#1b0f38',
    midLayer: '#150b2e',
    fog: 'rgba(250, 204, 21, 0.11)',
    accent: '#facc15',
  },
};

export interface RenderContextState {
  stage: StageData;
  courier: CourierState;
  pizza: PizzaState;
  cone: ExhaustCone;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  particles: ParticlePool;
  callouts: FloatingCallout[];
  isTitleMode: boolean;
  /** CSS pixel dimensions of viewport. */
  viewW: number;
  viewH: number;
}

const STARS = Array.from({ length: 64 }, (_, i) => {
  const rx = Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
  const ry = Math.abs(Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1;
  return {
    x: rx,
    y: ry * 0.56,
    r: 0.9 + (i % 3) * 0.75,
    phase: i * 1.37,
  };
});

export class GameRenderer {
  private skyCacheCanvas: HTMLCanvasElement | null = null;
  private skyCacheKey = '';
  private mistGrad: CanvasGradient | null = null;
  private mistGradKey = '';
  private bottomGrad: CanvasGradient | null = null;
  private bottomGradH = 0;
  private skylineCache = new Map<
    string,
    { bwRatio: number; bh: number; hasSpire: boolean; windows: Array<{ x: number; y: number; alpha: number }> }
  >();

  public render(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const { viewW, viewH, stage, time } = state;
    const theme = SKY_THEMES[stage.config.district];

    const layout = computeViewportLayout(viewW, viewH);
    const { worldScale, logicalW, logicalH, anchorXFraction, isMobile } = layout;

    ctx.save();
    // 1. Screen-space Sky, Stars & Horizon Sun.
    this.drawSky(ctx, viewW, viewH, stage.config.district, theme, time, state.cameraX);

    // 2. Parallax Distant Skylines & Flying Traffic.
    this.drawParallaxCity(ctx, viewW, viewH, theme, state.cameraX, time);

    // 3. World-space camera transform (continuous sub-pixel precision eliminates 1px jitter).
    ctx.scale(worldScale, worldScale);
    const camOffsetX = logicalW * anchorXFraction - state.cameraX + state.shakeX;
    const camOffsetY = logicalH * 0.5 - state.cameraY + state.shakeY;
    ctx.translate(camOffsetX, camOffsetY);

    const viewLeft = -camOffsetX - 180;
    const viewRight = viewLeft + logicalW + 360;
    const viewBottom = isMobile ? -camOffsetY + logicalH + 40 : 0;

    // 4. Wind zones behind foreground obstacles.
    for (let i = 0; i < stage.windZones.length; i++) {
      const z = stage.windZones[i];
      if (z.x + z.width < viewLeft || z.x > viewRight) continue;
      this.drawWindZone(ctx, z, time);
    }

    // 5. Power lines spanning rooftop gaps.
    for (let i = 0; i < stage.powerLines.length; i++) {
      const line = stage.powerLines[i];
      if (line.x2 < viewLeft || line.x1 > viewRight) continue;
      this.drawPowerLine(ctx, line, time);
    }

    // 6. Rooftop buildings & architectural props.
    for (let i = 0; i < stage.buildings.length; i++) {
      const b = stage.buildings[i];
      if (b.x + b.width < viewLeft || b.x > viewRight) continue;
      this.drawBuilding(ctx, b, time, viewBottom);
    }

    // 7. Rooftop Antennas.
    for (let i = 0; i < stage.antennas.length; i++) {
      const a = stage.antennas[i];
      if (a.x < viewLeft - 40 || a.x > viewRight + 40) continue;
      this.drawAntenna(ctx, a, time);
    }

    // 8. Start & Destination Pads + waving customer!
    if (!state.isTitleMode) {
      this.drawLandingPad(ctx, stage.startPad, false, time);
      this.drawLandingPad(ctx, stage.destinationPad, true, time);
    }

    // 9. Security Drones.
    for (let i = 0; i < stage.drones.length; i++) {
      const d = stage.drones[i];
      if (d.x < viewLeft - 60 || d.x > viewRight + 60) continue;
      this.drawDrone(ctx, d, state.courier, time);
    }

    // 10. Particles (smoke/flame behind foreground entities).
    this.drawParticles(ctx, state.particles, 'back');

    // 11. Jetpack exhaust heat cone & reactive layered flame.
    this.drawJetpackFlame(ctx, state.cone, state.pizza.inHeatZone, time);

    // 12. Elastic Rope + Swinging Pizza Box.
    this.drawRopeAndPizza(ctx, state.courier, state.pizza, state.stage.config.targetTempMin, state.stage.config.targetTempMax, time);

    // 13. Cartoon Pizza Courier.
    this.drawCourier(ctx, state.courier, time);

    // 14. Foreground sparks/steam/confetti particles.
    this.drawParticles(ctx, state.particles, 'front');

    // 15. Floating callouts.
    this.drawCallouts(ctx, state.callouts);

    ctx.restore();

    // 16. Off-screen destination beacon arrow during gameplay.
    if (!state.isTitleMode) {
      const destScreenX = (stage.destinationPad.x + stage.destinationPad.width * 0.5) * worldScale + camOffsetX * worldScale;
      const destScreenY = (stage.destinationPad.y - 68) * worldScale + camOffsetY * worldScale;
      if (destScreenX > viewW - 24) {
        this.drawDestinationArrow(ctx, viewW - 46, clamp(destScreenY, 108, viewH - 130), stage.destinationPad.x - state.courier.x, time);
      }
    }

    // 17. Subtle abyss fog along very bottom edge (cached gradient avoids per-frame allocation).
    if (!this.bottomGrad || this.bottomGradH !== viewH) {
      const grad = ctx.createLinearGradient(0, viewH - 70, 0, viewH);
      grad.addColorStop(0, 'rgba(18, 8, 38, 0)');
      grad.addColorStop(1, 'rgba(14, 5, 28, 0.72)');
      this.bottomGrad = grad;
      this.bottomGradH = viewH;
    }
    ctx.fillStyle = this.bottomGrad;
    ctx.fillRect(0, viewH - 70, viewW, 70);
  }

  private ensureSkyCache(w: number, h: number, district: DistrictTheme, theme: SkyTheme): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${district}-${Math.round(w)}-${Math.round(h)}`;
    if (this.skyCacheCanvas && this.skyCacheKey === key) return this.skyCacheCanvas;

    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const sctx = c.getContext('2d');
    if (!sctx) return null;

    const grad = sctx.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, theme.top);
    grad.addColorStop(0.55, theme.mid);
    grad.addColorStop(1, theme.horizon);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, c.width, c.height);

    // Retro-futuristic banded sunset disk on the calm horizon.
    const sunR = Math.min(c.width, c.height) * 0.19;
    const sunX = c.width * 0.72;
    const sunY = c.height * 0.56;

    const halo = sctx.createRadialGradient(sunX, sunY, sunR * 0.5, sunX, sunY, sunR * 2.1);
    halo.addColorStop(0, theme.fog);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
    sctx.fill();

    sctx.save();
    sctx.beginPath();
    sctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    sctx.clip();

    const sunGrad = sctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, theme.sunTop);
    sunGrad.addColorStop(1, theme.sunBottom);
    sctx.fillStyle = sunGrad;
    sctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

    sctx.fillStyle = theme.mid;
    for (let i = 0; i < 4; i++) {
      const bandY = sunY + sunR * (0.14 + i * 0.2);
      const bandH = 3 + i * 2.8;
      sctx.globalAlpha = 0.26 + i * 0.12;
      sctx.fillRect(sunX - sunR, bandY, sunR * 2, bandH);
    }
    sctx.restore();

    this.skyCacheCanvas = c;
    this.skyCacheKey = key;
    return c;
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    district: DistrictTheme,
    theme: SkyTheme,
    time: number,
    cameraX: number
  ): void {
    const cached = this.ensureSkyCache(w, h, district, theme);
    if (cached) {
      ctx.drawImage(cached, 0, 0, w, h);
    } else {
      ctx.fillStyle = theme.mid;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle twinkling stars (single fillStyle + globalAlpha avoids per-star string allocations).
    ctx.fillStyle = '#fff6e8';
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const twinkle = 0.45 + 0.55 * Math.sin(time * 2.1 + s.phase);
      const px = ((s.x * w - cameraX * 0.025) % w + w) % w;
      const py = s.y * h;
      ctx.globalAlpha = twinkle * 0.75;
      ctx.fillRect(px, py, s.r * 2, s.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  private drawParallaxCity(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: SkyTheme,
    cameraX: number,
    time: number
  ): void {
    // Far skyline silhouettes.
    this.drawSkylineStrip(ctx, w, h, cameraX * 0.12, h * 0.58, 92, theme.farLayer, false, theme.accent, 11);

    // Faint drifting traffic streaks between distant & mid skyline.
    const span = w + 220;
    for (let i = 0; i < 10; i++) {
      const speed = 60 + (i % 4) * 38;
      const dir = i % 2 === 0 ? 1 : -1;
      const rawX = (i * 230 + time * speed * dir - cameraX * 0.18) % span;
      const tx = ((rawX + span) % span) - 110;
      const ty = h * (0.56 + (i % 5) * 0.055);
      ctx.fillStyle = dir === 1 ? 'rgba(255, 198, 102, 0.55)' : 'rgba(244, 63, 142, 0.5)';
      ctx.fillRect(tx, ty, 24 + (i % 3) * 10, 2.2);
    }

    // Mid skyline silhouettes with warm scattered windows.
    this.drawSkylineStrip(ctx, w, h, cameraX * 0.28, h * 0.67, 118, theme.midLayer, true, theme.accent, 37);

    // Horizon mist band (cached gradient avoids per-frame allocation).
    const mistKey = `${Math.round(h)}-${theme.fog}`;
    if (!this.mistGrad || this.mistGradKey !== mistKey) {
      const mist = ctx.createLinearGradient(0, h * 0.68, 0, h);
      mist.addColorStop(0, 'rgba(0,0,0,0)');
      mist.addColorStop(1, theme.fog);
      this.mistGrad = mist;
      this.mistGradKey = mistKey;
    }
    ctx.fillStyle = this.mistGrad;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
  }

  private getSkylineSlot(idx: number, slotW: number, seed: number, drawWindows: boolean) {
    const key = `${seed}:${idx}`;
    let entry = this.skylineCache.get(key);
    if (entry) return entry;

    const hash = Math.abs(Math.sin(idx * 12.9898 + seed) * 43758.5453) % 1;
    const hash2 = Math.abs(Math.sin(idx * 78.233 + seed * 1.7) * 24634.6345) % 1;
    const bwRatio = 0.68 + hash * 0.34;
    const bw = slotW * bwRatio;
    const bh = 90 + hash2 * 185;
    const windows: Array<{ x: number; y: number; alpha: number }> = [];

    if (drawWindows) {
      const cols = Math.max(2, Math.floor((bw - 14) / 14));
      const rows = Math.min(8, Math.floor((bh - 20) / 18));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wh = Math.sin(idx * 19 + r * 31 + c * 17 + seed);
          if (wh > 0.38) {
            windows.push({ x: 8 + c * 14, y: 14 + r * 18, alpha: 0.14 + (wh - 0.38) * 0.28 });
          }
        }
      }
    }

    entry = { bwRatio, bh, hasSpire: hash > 0.72, windows };
    if (this.skylineCache.size > 160) {
      this.skylineCache.clear();
    }
    this.skylineCache.set(key, entry);
    return entry;
  }

  private drawSkylineStrip(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scrollX: number,
    baseY: number,
    slotW: number,
    color: string,
    drawWindows: boolean,
    accent: string,
    seed: number
  ): void {
    const startIdx = Math.floor(scrollX / slotW) - 1;
    const count = Math.ceil(w / slotW) + 3;

    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const slot = this.getSkylineSlot(idx, slotW, seed, drawWindows);
      const bx = idx * slotW - scrollX;
      const bw = slotW * slot.bwRatio;
      const by = baseY + 120 - slot.bh;

      ctx.fillStyle = color;
      ctx.fillRect(bx, by, bw, h - by + 20);

      // Stepped spire on taller towers.
      if (slot.hasSpire) {
        ctx.fillRect(bx + bw * 0.22, by - 22, bw * 0.56, 22);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(bx + bw * 0.22, by - 22, bw * 0.56, 2);
        ctx.globalAlpha = 1;
      }

      if (slot.windows.length > 0) {
        ctx.fillStyle = accent;
        for (let wIdx = 0; wIdx < slot.windows.length; wIdx++) {
          const win = slot.windows[wIdx];
          ctx.globalAlpha = win.alpha;
          ctx.fillRect(bx + win.x, by + win.y, 6, 8);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: Building, time: number, minBottom = 0): void {
    // Rooftop props sit behind the parapet rim.
    for (let i = 0; i < b.props.length; i++) {
      const p = b.props[i];
      const px = b.x + p.offsetX;
      if (p.kind === 'vent') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, b.y - p.height, p.width, p.height);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(px + 3, b.y - p.height + 4, p.width - 6, 3);
        ctx.fillRect(px + 3, b.y - p.height + 9, p.width - 6, 3);
      } else if (p.kind === 'water_tower') {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px + 6, b.y);
        ctx.lineTo(px + 10, b.y - 20);
        ctx.moveTo(px + p.width - 6, b.y);
        ctx.lineTo(px + p.width - 10, b.y - 20);
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.fillRect(px + 4, b.y - 46, p.width - 8, 28);
        ctx.fillStyle = p.accent;
        ctx.fillRect(px + 4, b.y - 38, p.width - 8, 3);
        ctx.beginPath();
        ctx.moveTo(px, b.y - 46);
        ctx.lineTo(px + p.width * 0.5, b.y - 59);
        ctx.lineTo(px + p.width, b.y - 46);
        ctx.closePath();
        ctx.fillStyle = '#29173b';
        ctx.fill();
      } else if (p.kind === 'billboard' || p.kind === 'neon_sign') {
        // Support legs.
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(px + 10, b.y - p.height - 16, 4, p.height + 16);
        ctx.fillRect(px + p.width - 14, b.y - p.height - 16, 4, p.height + 16);
        // Frame.
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2.5;
        ctx.fillRect(px, b.y - p.height - 16, p.width, p.height);
        ctx.strokeRect(px, b.y - p.height - 16, p.width, p.height);
        // Subtle neon pulse on text.
        const glow = 0.8 + 0.2 * Math.sin(time * 4 + b.id);
        ctx.fillStyle = p.accent;
        ctx.globalAlpha = glow;
        ctx.font = '800 13px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label ?? 'PIZZA', px + p.width * 0.5, b.y - p.height * 0.5 - 15);
        ctx.globalAlpha = 1;
      } else if (p.kind === 'restaurant') {
        ctx.fillStyle = p.color;
        ctx.fillRect(px, b.y - p.height, p.width, p.height);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(px, b.y - p.height, p.width, p.height);
        // Warm storefront windows.
        ctx.fillStyle = '#ffd166';
        ctx.globalAlpha = 0.72;
        ctx.fillRect(px + 14, b.y - 28, p.width * 0.34, 24);
        ctx.fillRect(px + p.width * 0.55, b.y - 28, p.width * 0.32, 24);
        ctx.globalAlpha = 1;
        // Sign band on roof.
        ctx.fillStyle = p.accent;
        ctx.fillRect(px + 8, b.y - p.height - 18, p.width - 16, 18);
        ctx.fillStyle = '#140921';
        ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label ?? 'TURBO PIE', px + p.width * 0.5, b.y - p.height - 9);
      } else if (p.kind === 'awning') {
        const stripes = 8;
        const sw = p.width / stripes;
        for (let s = 0; s < stripes; s++) {
          ctx.fillStyle = s % 2 === 0 ? p.color : p.accent;
          ctx.fillRect(px + s * sw, b.y - 44, sw + 0.5, 11);
        }
      }
    }

    const drawHeight = minBottom > 0 ? Math.max(b.height, minBottom - b.y) : b.height;

    // Main building body.
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.width, drawHeight);

    // Side shade for crisp architectural form.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(b.x + b.width - 18, b.y, 18, drawHeight);

    // Bright edge outline on left lip.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(b.x, b.y, 4, drawHeight);

    // Rooftop rim trim.
    ctx.fillStyle = b.trimColor;
    ctx.fillRect(b.x - 2, b.y, b.width + 4, 6);
    ctx.fillStyle = '#140a24';
    ctx.fillRect(b.x, b.y + 6, b.width, 4);

    // Lit window grid.
    const cols = Math.floor((b.width - 34) / 26);
    const rows = Math.min(12, Math.floor((b.height - 30) / 28));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = Math.sin(b.windowSeed + r * 31.7 + c * 17.3);
        const wx = b.x + 18 + c * 26;
        const wy = b.y + 24 + r * 28;
        if (seed > 0.15) {
          ctx.fillStyle = b.windowColor;
          ctx.globalAlpha = seed > 0.72 ? 0.85 : 0.42;
          ctx.fillRect(wx, wy, 14, 16);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(wx + 2, wy + 2, 10, 4);
        } else {
          ctx.fillStyle = 'rgba(10, 6, 24, 0.55)';
          ctx.globalAlpha = 1;
          ctx.fillRect(wx, wy, 14, 16);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawLandingPad(
    ctx: CanvasRenderingContext2D,
    pad: LandingPad,
    isDestination: boolean,
    time: number
  ): void {
    const color = isDestination ? '#10b981' : '#ff8a3d';

    // Pad deck plate.
    ctx.fillStyle = '#1e1635';
    ctx.fillRect(pad.x, pad.y - 5, pad.width, 10);
    ctx.fillStyle = color;
    ctx.fillRect(pad.x, pad.y - 5, pad.width, 3);

    // Striped landing chevrons.
    const pulse = 0.55 + 0.45 * Math.sin(time * 5.5);
    ctx.fillStyle = color;
    ctx.globalAlpha = isDestination ? pulse : 0.6;
    const stripeCount = Math.floor(pad.width / 28);
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(pad.x + 10 + i * 28, pad.y - 2, 14, 4);
    }
    ctx.globalAlpha = 1;

    if (isDestination) {
      // Soft vertical light shaft drawing eye to the drop zone.
      const beam = ctx.createLinearGradient(0, pad.y - 220, 0, pad.y);
      beam.addColorStop(0, 'rgba(16, 185, 129, 0)');
      beam.addColorStop(1, `rgba(16, 185, 129, ${0.18 + pulse * 0.1})`);
      ctx.fillStyle = beam;
      ctx.fillRect(pad.x + 6, pad.y - 220, pad.width - 12, 220);

      // Cute waving customer on the right side of the landing pad.
      const cx = pad.x + pad.width - 30;
      const cy = pad.y - 5;
      const wave = Math.sin(time * 9) * 0.65;
      // Legs.
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy - 12);
      ctx.lineTo(cx - 6, cy);
      ctx.moveTo(cx + 4, cy - 12);
      ctx.lineTo(cx + 6, cy);
      ctx.stroke();
      // Torso.
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(cx - 8, cy - 28, 16, 18, 4);
      ctx.fill();
      // Waving arm.
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 24);
      ctx.lineTo(cx - 18, cy - 36 + Math.sin(wave) * 6);
      ctx.stroke();
      // Head.
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(cx, cy - 36, 7.5, 0, Math.PI * 2);
      ctx.fill();
      // Happy hair/cap.
      ctx.fillStyle = '#f43f8e';
      ctx.beginPath();
      ctx.arc(cx, cy - 39, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();

      // Floating "DROP" sign above pad.
      const bob = Math.sin(time * 3.8) * 5;
      ctx.fillStyle = '#0f2f2b';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(pad.x + pad.width * 0.5 - 46, pad.y - 84 + bob, 92, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LAND HERE', pad.x + pad.width * 0.5, pad.y - 72 + bob);
    }
  }

  private drawAntenna(ctx: CanvasRenderingContext2D, a: AntennaHazard, time: number): void {
    const topY = a.baseY - a.height;
    // Steel mast lattice.
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x - 5, a.baseY);
    ctx.lineTo(a.x, topY);
    ctx.lineTo(a.x + 5, a.baseY);
    ctx.stroke();

    // Cross rungs.
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a.x - 12, topY + 18);
    ctx.lineTo(a.x + 12, topY + 18);
    ctx.moveTo(a.x - 8, topY + 32);
    ctx.lineTo(a.x + 8, topY + 32);
    ctx.stroke();

    // Blinking red hazard tip.
    const blink = 0.45 + 0.55 * Math.sin(time * 7 + a.blinkOffset);
    ctx.fillStyle = `rgba(244, 63, 94, ${0.35 + blink * 0.4})`;
    ctx.beginPath();
    ctx.arc(a.x, topY, 10 + blink * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(a.x, topY, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPowerLine(ctx: CanvasRenderingContext2D, line: PowerLineHazard, time: number): void {
    // Insulator mounts.
    ctx.fillStyle = '#475569';
    ctx.fillRect(line.x1 - 5, line.y1 - 8, 10, 16);
    ctx.fillRect(line.x2 - 5, line.y2 - 8, 10, 16);

    // Outer electric cyan glow.
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = lerp(line.x1, line.x2, t);
      const y = samplePowerLineY(line, t);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Live crackling core wire.
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const x = lerp(line.x1, line.x2, t);
      const jitter = Math.sin(time * 28 + i * 2.1 + line.phase) * (i === 0 || i === 18 ? 0 : 2.2);
      const y = samplePowerLineY(line, t) + jitter;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Bright zap node in the middle.
    const midT = 0.5 + 0.25 * Math.sin(time * 3.4 + line.phase);
    const zx = lerp(line.x1, line.x2, midT);
    const zy = samplePowerLineY(line, midT);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(zx, zy, 3.5 + Math.sin(time * 24) * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawWindZone(ctx: CanvasRenderingContext2D, z: WindZone, time: number): void {
    const isVertical = Math.abs(z.forceY) > Math.abs(z.forceX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(z.x, z.y, z.width, z.height);
    ctx.clip();

    // Subtle translucent tinted corridor so player reads airflow immediately.
    ctx.fillStyle = isVertical ? 'rgba(94, 234, 212, 0.08)' : 'rgba(125, 211, 252, 0.08)';
    ctx.fillRect(z.x, z.y, z.width, z.height);

    // Animated airflow ribbons.
    ctx.strokeStyle = isVertical ? 'rgba(153, 246, 228, 0.42)' : 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const count = isVertical ? 5 : 6;
    for (let i = 0; i < count; i++) {
      if (isVertical) {
        const dir = z.forceY < 0 ? -1 : 1;
        const rx = z.x + ((i + 0.5) / count) * z.width;
        const travel = ((time * 185 + i * 95 + z.phase * 40) % (z.height + 60));
        const ry = dir < 0 ? z.y + z.height + 30 - travel : z.y - 30 + travel;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, ry + dir * 34);
        ctx.stroke();
        // Tiny chevron tip.
        ctx.beginPath();
        ctx.moveTo(rx - 5, ry + dir * 24);
        ctx.lineTo(rx, ry + dir * 34);
        ctx.lineTo(rx + 5, ry + dir * 24);
        ctx.stroke();
      } else {
        const dir = z.forceX < 0 ? -1 : 1;
        const ry = z.y + ((i + 0.5) / count) * z.height;
        const travel = ((time * 220 + i * 110 + z.phase * 40) % (z.width + 80));
        const rx = dir < 0 ? z.x + z.width + 40 - travel : z.x - 40 + travel;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + dir * 42, ry);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx + dir * 32, ry - 5);
        ctx.lineTo(rx + dir * 42, ry);
        ctx.lineTo(rx + dir * 32, ry + 5);
        ctx.stroke();
      }
    }

    // Crisp dashed boundary edges.
    ctx.strokeStyle = isVertical ? 'rgba(94, 234, 212, 0.28)' : 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.strokeRect(z.x + 1, z.y + 1, z.width - 2, z.height - 2);
    ctx.restore();
  }

  private drawDrone(ctx: CanvasRenderingContext2D, d: Drone, courier: CourierState, time: number): void {
    // Seeker telegraph sightline warning BEFORE lunge!
    if (d.type === 'seeker' && d.aiState === 'telegraph') {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.targetX, d.targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      // Pulsing lock ring.
      const r = 22 + Math.sin(time * 28) * 5;
      ctx.strokeStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(d.x, d.y);
    const tilt = clamp(d.vx * 0.0014, -0.25, 0.25);
    ctx.rotate(tilt);

    const isFlash = d.flashTimer > 0;

    if (d.type === 'patrol_h') {
      // Saucer drone with cyan scanner cone.
      ctx.fillStyle = 'rgba(244, 63, 142, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-22, 48);
      ctx.lineTo(22, 48);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isFlash ? '#ffffff' : '#2e1065';
      ctx.strokeStyle = '#f43f8e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Top dome.
      ctx.fillStyle = isFlash ? '#ffffff' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -5, 9, Math.PI, Math.PI * 2);
      ctx.fill();

      // Glowing eye.
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(d.facing * 8, 1, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.type === 'patrol_v') {
      // Twin-rotor vertical lift drone.
      const spin = Math.sin(time * 42 + d.phase) * 10;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-22, -13);
      ctx.lineTo(-22, -4);
      ctx.moveTo(22, -13);
      ctx.lineTo(22, -4);
      ctx.stroke();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22 - 11 + spin * 0.2, -14);
      ctx.lineTo(-22 + 11 - spin * 0.2, -14);
      ctx.moveTo(22 - 11 - spin * 0.2, -14);
      ctx.lineTo(22 + 11 + spin * 0.2, -14);
      ctx.stroke();

      // Body chassis.
      ctx.fillStyle = isFlash ? '#ffffff' : '#1e293b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-18, -8, 36, 20, 7);
      ctx.fill();
      ctx.stroke();

      // Hazard stripe + eye.
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-10, -2, 20, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 6, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Angular crimson Seeker interceptor.
      const angleToPlayer = Math.atan2(courier.y - d.y, courier.x - d.x);
      ctx.rotate(angleToPlayer * 0.25);

      ctx.fillStyle = isFlash ? '#ffffff' : '#3b0f26';
      ctx.strokeStyle = d.aiState === 'telegraph' || d.aiState === 'lunge' ? '#fef08a' : '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(22, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = d.aiState === 'telegraph' ? '#fef08a' : '#ff2e63';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawJetpackFlame(
    ctx: CanvasRenderingContext2D,
    cone: ExhaustCone,
    heatingPizza: boolean,
    time: number
  ): void {
    if (cone.intensity <= 0.04 || cone.length <= 2) return;

    const flicker = 0.92 + 0.14 * Math.sin(time * 58) + 0.06 * Math.sin(time * 97);
    const len = cone.length * flicker;
    const baseW = cone.baseHalfWidth;
    const tipW = cone.tipHalfWidth * (0.94 + 0.1 * Math.cos(time * 43));

    const angle = Math.atan2(cone.dirY, cone.dirX);
    ctx.save();
    ctx.translate(cone.originX, cone.originY);
    ctx.rotate(angle);

    // Subtle heat-zone envelope so players can visually read the pizza-oven range!
    const zoneGrad = ctx.createLinearGradient(0, 0, len + 18, 0);
    zoneGrad.addColorStop(0, heatingPizza ? 'rgba(255, 200, 80, 0.32)' : 'rgba(255, 130, 40, 0.18)');
    zoneGrad.addColorStop(0.75, heatingPizza ? 'rgba(255, 120, 40, 0.18)' : 'rgba(255, 90, 20, 0.09)');
    zoneGrad.addColorStop(1, 'rgba(255, 60, 20, 0)');
    ctx.fillStyle = zoneGrad;
    ctx.beginPath();
    ctx.moveTo(0, -baseW - 5);
    ctx.lineTo(len + 16, -tipW - 10);
    ctx.lineTo(len + 16, tipW + 10);
    ctx.lineTo(0, baseW + 5);
    ctx.closePath();
    ctx.fill();

    // Outer fiery red-orange plume.
    ctx.fillStyle = '#ff4d1a';
    ctx.beginPath();
    ctx.moveTo(-2, -baseW);
    ctx.quadraticCurveTo(len * 0.45, -tipW * 0.85, len, 0);
    ctx.quadraticCurveTo(len * 0.45, tipW * 0.85, -2, baseW);
    ctx.closePath();
    ctx.fill();

    // Mid bright amber layer.
    ctx.fillStyle = '#ffaa1d';
    ctx.beginPath();
    ctx.moveTo(-2, -baseW * 0.72);
    ctx.quadraticCurveTo(len * 0.42, -tipW * 0.56, len * 0.78, 0);
    ctx.quadraticCurveTo(len * 0.42, tipW * 0.56, -2, baseW * 0.72);
    ctx.closePath();
    ctx.fill();

    // Hot white-yellow core.
    ctx.fillStyle = '#fff5c2';
    ctx.beginPath();
    ctx.moveTo(-1, -baseW * 0.4);
    ctx.quadraticCurveTo(len * 0.25, -baseW * 0.52, len * 0.46, 0);
    ctx.quadraticCurveTo(len * 0.25, baseW * 0.52, -1, baseW * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawRopeAndPizza(
    ctx: CanvasRenderingContext2D,
    courier: CourierState,
    pizza: PizzaState,
    targetMin: number,
    targetMax: number,
    time: number
  ): void {
    const attach = getCourierAttachPoint(courier);
    const dx = pizza.x - attach.x;
    const dy = pizza.y - attach.y;
    const dist = Math.hypot(dx, dy);

    // Slight catenary sag when rope is slack; crisp glowing taut cord under stretch.
    const slack = Math.max(0, 1 - dist / 76);
    const midX = (attach.x + pizza.x) * 0.5;
    const midY = (attach.y + pizza.y) * 0.5 + slack * 16;

    // Dark rope outline for legibility against bright flames or neon signs.
    ctx.strokeStyle = '#180c2e';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(attach.x, attach.y);
    ctx.quadraticCurveTo(midX, midY, pizza.x, pizza.y - 8);
    ctx.stroke();

    // Elastic bungee core (shifts slightly warmer under high tension).
    ctx.strokeStyle = pizza.ropeTension > 0.45 ? '#fde047' : '#e2e8f0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(attach.x, attach.y);
    ctx.quadraticCurveTo(midX, midY, pizza.x, pizza.y - 8);
    ctx.stroke();

    // Swinging Pizza Box.
    ctx.save();
    ctx.translate(pizza.x, pizza.y);
    ctx.rotate(pizza.angle);

    // Pop scale when entering PERFECT zone!
    const pop = pizza.perfectPopTimer > 0 ? 1 + Math.sin(pizza.perfectPopTimer * Math.PI * 5) * 0.14 : 1;
    ctx.scale(pop, pop);

    // State halo behind box (fast layered glow circles, no per-frame gradient allocation).
    if (pizza.tempState === 'perfect') {
      const pulse = Math.sin(time * 6) * 3;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, 34 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(52, 211, 153, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 22 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (pizza.tempState === 'burnt') {
      const pulse = Math.sin(time * 16) * 4;
      ctx.fillStyle = 'rgba(255, 69, 0, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, 36 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 107, 43, 0.26)';
      ctx.beginPath();
      ctx.arc(0, 0, 24 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (pizza.tempState === 'cold') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active exhaust glow rim when pizza is actually being heated.
    if (pizza.inHeatZone) {
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.55 + 0.45 * Math.sin(time * 24)})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(-25, -13, 50, 26, 6);
      ctx.stroke();
    }

    // Box base color blends with burn/frost state.
    const isFlash = pizza.flashTimer > 0;
    let bodyColor = '#fff4de';
    let stripeColor = '#ef4444';
    if (isFlash) {
      bodyColor = '#ffffff';
      stripeColor = '#fde047';
    } else if (pizza.tempState === 'burnt' || pizza.burnAmount > 0.45) {
      bodyColor = pizza.tempState === 'burnt' ? '#3d2520' : '#b89476';
      stripeColor = '#ff5722';
    } else if (pizza.tempState === 'cold') {
      bodyColor = '#d8f1ff';
      stripeColor = '#0284c7';
    }

    // Main oversized cardboard box.
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#180c2e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-22, -10, 44, 20, 4);
    ctx.fill();
    ctx.stroke();

    // Box lid crease & red pizza stripe.
    ctx.fillStyle = stripeColor;
    ctx.fillRect(-20, -3, 40, 5);

    // Cute mini pizza slice icon stamped on box front.
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#180c2e';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Brass hook on top where the rope attaches.
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, -10, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Diegetic mini temperature strip right underneath the box for instant glance reading!
    const normTemp = clamp(pizza.temperature / 100, 0, 1);
    const barW = 38;
    ctx.fillStyle = 'rgba(18, 9, 38, 0.85)';
    ctx.fillRect(-barW * 0.5, 14, barW, 4);
    // Perfect zone tick.
    ctx.fillStyle = 'rgba(16, 185, 129, 0.65)';
    ctx.fillRect(-barW * 0.5 + (targetMin / 100) * barW, 14, ((targetMax - targetMin) / 100) * barW, 4);
    // Live temp pip.
    ctx.fillStyle =
      pizza.tempState === 'perfect' ? '#34d399' : pizza.tempState === 'burnt' ? '#ff5722' : '#38bdf8';
    ctx.fillRect(-barW * 0.5 + normTemp * barW - 1.5, 12.5, 3, 7);

    ctx.restore();
  }

  private drawCourier(ctx: CanvasRenderingContext2D, c: CourierState, time: number): void {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.scale(c.facing * c.scaleX, c.scaleY);

    const flash = c.flashTimer > 0;
    const invulnBlink = c.hitCooldown > 0 && Math.floor(time * 16) % 2 === 0;
    if (invulnBlink) {
      ctx.globalAlpha = 0.72;
    }

    // Fluttering delivery scarf behind neck.
    const scarfWave = Math.sin(c.scarfPhase) * 6;
    ctx.strokeStyle = flash ? '#ffffff' : '#ff4d6d';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.quadraticCurveTo(-18, -8 + scarfWave * 0.6, -28, -2 + scarfWave);
    ctx.stroke();

    // Twin-nozzle jetpack on the back.
    ctx.fillStyle = flash ? '#ffffff' : '#94a3b8';
    ctx.strokeStyle = '#140924';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-16, -8, 13, 25, 4);
    ctx.fill();
    ctx.stroke();
    // Jetpack orange stripe.
    ctx.fillStyle = '#ff7a18';
    ctx.fillRect(-14, 0, 9, 5);
    // Nozzle bell.
    ctx.fillStyle = c.thrustPower > 0.1 ? '#ffd166' : '#334155';
    ctx.beginPath();
    ctx.moveTo(-14, 17);
    ctx.lineTo(-4, 17);
    ctx.lineTo(-2, 23);
    ctx.lineTo(-16, 23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Legs (tucked stylishly while flying, planted when grounded).
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    const legKick = c.grounded ? 0 : Math.sin(time * 9) * 3;
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.lineTo(c.grounded ? -5 : -9, c.grounded ? 22 : 19 + legKick);
    ctx.moveTo(4, 10);
    ctx.lineTo(c.grounded ? 6 : 8, c.grounded ? 22 : 20 - legKick);
    ctx.stroke();

    // Delivery sneakers.
    ctx.fillStyle = '#ff6b2b';
    ctx.beginPath();
    ctx.arc(c.grounded ? -4 : -8, c.grounded ? 22 : 19 + legKick, 3.6, 0, Math.PI * 2);
    ctx.arc(c.grounded ? 7 : 9, c.grounded ? 22 : 20 - legKick, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Torso delivery jacket.
    ctx.fillStyle = flash ? '#ffffff' : '#ff6b2b';
    ctx.strokeStyle = '#140924';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-8, -9, 19, 22, 6);
    ctx.fill();
    ctx.stroke();

    // Crisp cream uniform stripe.
    ctx.fillStyle = '#fff5e4';
    ctx.fillRect(0, -7, 4, 18);

    // Steering arm holding jetpack throttle handle.
    ctx.strokeStyle = '#fff5e4';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(6, -1);
    ctx.lineTo(14, 3);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(15, 3, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Helmet.
    ctx.fillStyle = flash ? '#ffffff' : '#fff5e4';
    ctx.strokeStyle = '#140924';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(2, -17, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Racing stripe on helmet.
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(2, -17, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.fill();

    // Cyan glossy visor.
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#140924';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(3, -22, 11, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(5, -20.5, 5, 2.5);

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool, layer: 'back' | 'front'): void {
    const items = pool.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      const isBack = p.kind === 'smoke' || p.kind === 'dust' || p.kind === 'flame';
      if ((layer === 'back') !== isBack) continue;

      const t = 1 - p.life / p.maxLife;
      const r = lerp(p.size, p.endSize, t);
      if (r <= 0.3) continue;

      ctx.globalAlpha = p.alpha * (1 - t);
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.fillRect(p.x - r, p.y - r * 0.5, r * 2, r);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < callouts.length; i++) {
      const c = callouts[i];
      const t = 1 - c.life / c.maxLife;
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const scale = c.scale * (t < 0.15 ? 0.75 + (t / 0.15) * 0.35 : 1.0);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = '800 17px "Bricolage Grotesque", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#140924';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }
  }

  private drawDestinationArrow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    distPx: number,
    time: number
  ): void {
    const bob = Math.sin(time * 6) * 5;
    const meters = Math.max(1, Math.round(distPx / 18));
    ctx.save();
    ctx.translate(x + bob, y);
    ctx.fillStyle = 'rgba(15, 47, 43, 0.92)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-26, -16);
    ctx.lineTo(6, -16);
    ctx.lineTo(22, 0);
    ctx.lineTo(6, 16);
    ctx.lineTo(-26, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${meters}m`, -4, 1);
    ctx.restore();
  }
}
