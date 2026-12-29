import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';

interface MobileControlsProps {
  onControl: (control: 'left' | 'right' | 'thrust', active: boolean) => void;
}

export function MobileControls({ onControl }: MobileControlsProps) {
  const bind = (control: 'left' | 'right' | 'thrust') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onControl(control, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onControl(control, false);
    },
    onPointerCancel: () => onControl(control, false),
  });

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-4 pb-5 pointer-events-none md:hidden"
      aria-label="Touch flight controls"
    >
      {/* Left / Right directional pads */}
      <div className="flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          aria-label="Move left"
          {...bind('left')}
          className="touch-control-btn w-16 h-16 rounded-2xl flex items-center justify-center bg-[rgba(28,15,56,0.82)] border-2 border-[#72dcff]/50 text-[#fff6ec] active:bg-[#38bdf8] active:text-[#140924] shadow-[0_4px_0_rgba(8,3,20,0.75)]"
        >
          <ChevronLeft className="w-8 h-8" />
        </button>
        <button
          type="button"
          aria-label="Move right"
          {...bind('right')}
          className="touch-control-btn w-16 h-16 rounded-2xl flex items-center justify-center bg-[rgba(28,15,56,0.82)] border-2 border-[#72dcff]/50 text-[#fff6ec] active:bg-[#38bdf8] active:text-[#140924] shadow-[0_4px_0_rgba(8,3,20,0.75)]"
        >
          <ChevronRight className="w-8 h-8" />
        </button>
      </div>

      {/* Large Jetpack Thrust Button */}
      <button
        type="button"
        aria-label="Jetpack thrust"
        {...bind('thrust')}
        className="touch-control-btn pointer-events-auto w-24 h-24 rounded-full flex flex-col items-center justify-center bg-[#ff6b2b]/92 border-3 border-[#ffe8cc] text-[#1a0a18] active:scale-95 active:bg-[#ffd166] shadow-[0_5px_0_#9c2b0e]"
      >
        <Flame className="w-8 h-8" />
        <span className="text-[11px] font-display font-extrabold tracking-wider">THRUST</span>
      </button>
    </div>
  );
}
