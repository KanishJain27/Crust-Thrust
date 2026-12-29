import { Flame, Snowflake, Sparkles } from 'lucide-react';
import { TempState } from '../game/types';

interface TemperatureGaugeProps {
  temperature: number;
  tempState: TempState;
  targetMin: number;
  targetMax: number;
  inHeatZone: boolean;
}

export function TemperatureGauge({
  temperature,
  tempState,
  targetMin,
  targetMax,
  inHeatZone,
}: TemperatureGaugeProps) {
  const pct = Math.max(0, Math.min(100, temperature));

  const stateLabel =
    tempState === 'perfect' ? 'PERFECT' : tempState === 'burnt' ? 'BURNT' : 'COLD';

  const stateColor =
    tempState === 'perfect'
      ? 'text-[#34d399]'
      : tempState === 'burnt'
        ? 'text-[#ff6b4a]'
        : 'text-[#5cd4ff]';

  const borderAccent =
    tempState === 'perfect'
      ? 'border-[#10b981]'
      : tempState === 'burnt'
        ? 'border-[#ff5722]'
        : 'border-[#38bdf8]';

  return (
    <div
      className={`px-3.5 py-2 rounded-xl bg-[rgba(18,9,38,0.88)] border-2 ${borderAccent} shadow-[0_4px_0_rgba(8,3,20,0.75)] min-w-[238px] sm:min-w-[300px]`}
      aria-label={`Pizza temperature ${Math.round(temperature)} degrees, ${stateLabel}`}
    >
      <div className="flex items-center justify-between mb-1.5 text-[11px] font-bold tracking-wider">
        <span className="flex items-center gap-1.5 text-[#ffe8cc]">
          {tempState === 'perfect' ? (
            <Sparkles className="w-3.5 h-3.5 text-[#34d399]" />
          ) : tempState === 'burnt' ? (
            <Flame className="w-3.5 h-3.5 text-[#ff6b4a]" />
          ) : (
            <Snowflake className="w-3.5 h-3.5 text-[#5cd4ff]" />
          )}
          <span>PIZZA TEMP</span>
          {inHeatZone && (
            <span className="text-[#ffd166] font-mono-num">· HEATING</span>
          )}
        </span>
        <span className={`flex items-center gap-1.5 font-mono-num ${stateColor}`}>
          <span>{Math.round(temperature)}°</span>
          <span>{stateLabel}</span>
        </span>
      </div>

      {/* Segmented Thermometer Track */}
      <div className="relative h-3.5 rounded-full overflow-hidden bg-[#0e0620] border border-white/15">
        {/* Cold band */}
        <div
          className="absolute top-0 bottom-0 left-0 bg-[#0284c7]/75"
          style={{ width: `${targetMin}%` }}
        />
        {/* Perfect band */}
        <div
          className="absolute top-0 bottom-0 bg-[#10b981]"
          style={{ left: `${targetMin}%`, width: `${Math.max(4, targetMax - targetMin)}%` }}
        />
        {/* Burnt band */}
        <div
          className="absolute top-0 bottom-0 right-0 bg-[#dc2626]/85"
          style={{ left: `${targetMax}%` }}
        />

        {/* Zone separator ticks */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#0e0620]"
          style={{ left: `${targetMin}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#0e0620]"
          style={{ left: `${targetMax}%` }}
        />

        {/* Live needle indicator */}
        <div
          className="absolute top-[-2px] bottom-[-2px] left-0 w-full pointer-events-none transition-transform duration-75"
          style={{ transform: `translateX(${pct}%)` }}
        >
          <div className="absolute top-0 bottom-0 -left-1 w-2 rounded-sm bg-[#fff8eb] border border-[#140924] shadow-[0_0_6px_rgba(255,255,255,0.7)]" />
        </div>
      </div>

      <div className="flex justify-between mt-1 text-[10px] font-bold tracking-wider text-white/65">
        <span className="text-[#7dd3fc]">COLD</span>
        <span className="text-[#6ee7b7]">PERFECT</span>
        <span className="text-[#fca5a5]">BURNT</span>
      </div>
    </div>
  );
}
