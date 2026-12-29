import { Pause, RotateCcw, Volume2, VolumeX, Wind } from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { TemperatureGauge } from './TemperatureGauge';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
}

export function GameHud({ hud, onPause, onRestart, onToggleMute }: GameHudProps) {
  const lowTime = hud.timeRemaining <= 12;

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Two slim perimeter corner clusters + compact center Temp Gauge */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left Cluster: Delivery, Distance, Timer & Objective */}
        <div className="flex flex-col gap-1.5 min-w-0 max-w-[38vw] sm:max-w-[260px]">
          <div className="px-3 py-2 rounded-xl bg-[rgba(18,9,38,0.82)] border border-white/15 shadow-[0_4px_0_rgba(8,3,20,0.65)]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[10px] font-bold tracking-wider text-[#ffbe85] uppercase whitespace-nowrap">
                {hud.isTutorial ? 'TUTORIAL' : `ORDER ${hud.deliveryNumber}/${hud.totalStages}`}
              </span>
              <span
                className={`font-mono-num text-base sm:text-lg font-bold leading-none ${
                  lowTime ? 'text-[#ff5c7a]' : 'text-[#fff6ec]'
                }`}
              >
                {Math.ceil(hud.timeRemaining)}s
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-white/85">
              <span className="font-display font-bold truncate">{hud.stageTitle}</span>
              <span className="font-mono-num text-[#6ee7b7] whitespace-nowrap">
                {hud.distanceMeters}m
              </span>
            </div>

            {/* Compact Route Progress Line */}
            <div className="mt-1.5 h-1.5 rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-[#34d399] transition-all duration-100"
                style={{ width: `${Math.min(100, Math.max(0, hud.progressPct))}%` }}
              />
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-2.5 text-[11px] font-semibold hud-text-shadow text-[#ffe8cc]/90">
            <span className={hud.bonusMet ? 'text-[#34d399]' : 'text-[#ffd166]'}>
              {hud.bonusMet ? '✓' : '○'} {hud.bonusLabel}
            </span>
          </div>

          {hud.inWindZone && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold text-[#7dd3fc] hud-text-shadow">
              <Wind className="w-3.5 h-3.5" />
              <span>CROSSWIND</span>
            </div>
          )}
        </div>

        {/* Center-Top: Prominent Pizza Temperature Gauge (Desktop) */}
        <div className="hidden md:flex flex-col items-center">
          <TemperatureGauge
            temperature={hud.temperature}
            tempState={hud.tempState}
            targetMin={hud.targetTempMin}
            targetMax={hud.targetTempMax}
            inHeatZone={hud.inHeatZone}
          />
        </div>

        {/* Top-Right Cluster: Score, Health Sockets, Condition Bar & Utility Buttons */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2 pointer-events-auto">
            <div className="px-3 py-1.5 rounded-xl bg-[rgba(18,9,38,0.82)] border border-white/15 shadow-[0_4px_0_rgba(8,3,20,0.65)] text-right">
              <div className="text-[10px] font-bold tracking-wider text-white/60 leading-none">
                SCORE
              </div>
              <div className="font-mono-num text-base sm:text-lg font-bold text-[#ffd166] leading-tight">
                {Math.round(hud.score)}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[rgba(28,15,56,0.88)] border border-white/20 text-[#fff6ec] hover:border-[#72dcff] shadow-[0_3px_0_rgba(8,3,20,0.7)] active:translate-y-0.5 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              tabIndex={-1}
              aria-label="Restart delivery"
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[rgba(28,15,56,0.88)] border border-white/20 text-[#fff6ec] hover:border-[#ffd166] shadow-[0_3px_0_rgba(8,3,20,0.7)] active:translate-y-0.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              tabIndex={-1}
              aria-label="Pause game"
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[rgba(28,15,56,0.88)] border border-white/20 text-[#fff6ec] hover:border-[#ff8438] shadow-[0_3px_0_rgba(8,3,20,0.7)] active:translate-y-0.5 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Health Sockets + Pizza Condition Bar */}
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[rgba(18,9,38,0.82)] border border-white/15">
            <div className="flex items-center gap-1" aria-label={`Health ${hud.courierHealth} of ${hud.courierMaxHealth}`}>
              {Array.from({ length: hud.courierMaxHealth }).map((_, idx) => {
                const full = idx < hud.courierHealth;
                return (
                  <svg key={idx} viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5">
                    <path
                      d="M12 21s-7.5-4.7-9.2-9C1.5 8.5 4.2 5 7.7 5c1.8 0 3.3 1 4.3 2.4C13 6 14.5 5 16.3 5 19.8 5 22.5 8.5 21.2 12c-1.7 4.3-9.2 9-9.2 9z"
                      fill={full ? '#ff4d6d' : 'rgba(255,255,255,0.1)'}
                      stroke="#140924"
                      strokeWidth="2.2"
                    />
                  </svg>
                );
              })}
            </div>

            <div className="flex flex-col min-w-[76px] sm:min-w-[96px]">
              <div className="flex justify-between text-[10px] font-bold tracking-wider leading-none mb-1">
                <span className="text-white/70">BOX</span>
                <span className="font-mono-num text-[#fff6ec]">{hud.pizzaCondition}%</span>
              </div>
              <div className="relative h-2 rounded-full bg-white/12 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#fb7185]/70"
                  style={{ width: `${Math.max(0, Math.min(100, hud.pizzaConditionGhost))}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.pizzaCondition))}%`,
                    backgroundColor:
                      hud.pizzaCondition > 65
                        ? '#ffd166'
                        : hud.pizzaCondition > 35
                          ? '#ff8438'
                          : '#ef4444',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Center Status Banner / Tutorial Card */}
      <div className="flex flex-col items-center gap-2 mb-auto mt-3">
        {hud.isTutorial && hud.tutorialStep && (
          <div className="px-4 py-2.5 rounded-xl bg-[rgba(18,9,38,0.9)] border-2 border-[#34d399]/70 shadow-[0_5px_0_rgba(8,3,20,0.7)] max-w-md text-center">
            <div className="text-[10px] font-bold tracking-wider text-[#6ee7b7] uppercase">
              Tutorial Step {hud.tutorialStepIndex} of {hud.tutorialStepCount} · {hud.tutorialStep.title}
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#fff6ec] mt-0.5">
              {hud.tutorialStep.instruction}
            </p>
          </div>
        )}

        {hud.statusBanner && !hud.isTutorial && (
          <div className="px-4 py-1.5 rounded-lg bg-[rgba(18,9,38,0.85)] border border-[#ffd166]/45 text-sm font-display font-bold text-[#ffd166] tracking-wide">
            {hud.statusBanner}
          </div>
        )}
      </div>

      {/* Mobile Compact Temperature Gauge above touch controls */}
      <div className="md:hidden flex justify-center mb-[116px]">
        <TemperatureGauge
          temperature={hud.temperature}
          tempState={hud.tempState}
          targetMin={hud.targetTempMin}
          targetMax={hud.targetTempMax}
          inHeatZone={hud.inHeatZone}
        />
      </div>

      {/* Desktop Compact Click-to-Fly Thrust Indicator */}
      <div className="hidden md:flex justify-center">
        <div
          aria-live="polite"
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-[11px] font-bold tracking-wider transition-colors duration-100 ${
            hud.mouseThrust
              ? 'bg-[#ff6b2b]/92 border-[#ffe8cc] text-[#1a0a18] shadow-[0_3px_0_#9c2b0e]'
              : 'bg-[rgba(18,9,38,0.72)] border-white/15 text-[#ffe8cc]/80'
          }`}
        >
          <span className="font-mono-num whitespace-nowrap">
            {hud.mouseThrust ? 'THRUST ON' : 'HOLD LEFT-CLICK: FLY UP · RELEASE: FALL'}
          </span>
        </div>
      </div>
    </div>
  );
}
