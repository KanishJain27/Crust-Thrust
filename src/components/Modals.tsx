import { Check, Lock, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { STAGE_CONFIGS } from '../game/stages';
import { DeliveryRating, DeliveryResult, GameOverInfo, SaveData } from '../game/types';

function ratingStyle(rating: DeliveryRating): { bg: string; text: string; label: string } {
  switch (rating) {
    case 'S':
      return { bg: 'bg-[#ffd166]', text: 'text-[#1b0a18]', label: 'Perfect Delivery' };
    case 'A':
      return { bg: 'bg-[#34d399]', text: 'text-[#0b231d]', label: 'Excellent' };
    case 'B':
      return { bg: 'bg-[#38bdf8]', text: 'text-[#092030]', label: 'Good' };
    case 'C':
      return { bg: 'bg-[#fb923c]', text: 'text-[#240e06]', label: 'Room to Improve' };
    case 'F':
      return { bg: 'bg-[#f43f5e]', text: 'text-[#fff5f7]', label: 'Disaster' };
  }
}

export function PauseModal({
  onResume,
  onRestart,
  onMainMenu,
}: {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090314]/70 p-4">
      <div className="arcade-panel rounded-2xl p-6 w-full max-w-sm text-center" role="dialog" aria-modal="true" aria-label="Pause Menu">
        <h2 className="font-display text-3xl font-extrabold text-[#fff6ec] tracking-tight">
          Paused
        </h2>
        <p className="text-sm text-[#ffe8cc]/75 mt-1">
          The pizza is cooling while you catch your breath.
        </p>

        <div className="flex flex-col gap-3 mt-6">
          <button
            type="button"
            onClick={onResume}
            className="arcade-btn-primary w-full py-3 px-5 rounded-xl font-display font-extrabold text-base cursor-pointer flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="arcade-btn-secondary w-full py-2.5 px-5 rounded-xl font-display font-bold text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Delivery</span>
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2 px-4 rounded-xl text-sm font-semibold text-white/75 hover:text-white cursor-pointer"
          >
            Return to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResultsModal({
  result,
  onRetry,
  onNext,
  onMainMenu,
}: {
  result: DeliveryResult;
  onRetry: () => void;
  onNext: () => void;
  onMainMenu: () => void;
}) {
  const rs = ratingStyle(result.rating);
  const hasNext = result.stageIndex < STAGE_CONFIGS.length - 1;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090314]/76 p-4">
      <div className="arcade-panel rounded-2xl p-6 w-full max-w-md" role="dialog" aria-modal="true" aria-label="Delivery Results">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-wider text-[#6ee7b7] uppercase">
              {result.stageIndex === 0 ? 'Tutorial Complete' : `Order ${result.stageIndex} Delivered`}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#fff6ec] mt-0.5">
              {result.stageTitle}
            </h2>
            <p className="text-xs font-semibold text-white/70 mt-0.5">
              {rs.label} · {result.customerName}
            </p>
          </div>

          <div
            className={`${rs.bg} ${rs.text} w-16 h-16 rounded-2xl border-2 border-[#140924] shadow-[0_4px_0_rgba(8,3,20,0.85)] flex items-center justify-center font-display text-4xl font-extrabold shrink-0`}
            aria-label={`Rating ${result.rating}`}
          >
            {result.rating}
          </div>
        </div>

        {/* Customer Reaction */}
        <p className="mt-4 px-3.5 py-2.5 rounded-xl bg-white/8 text-sm italic text-[#ffe8cc]">
          “{result.customerMessage}”
        </p>

        {/* Score Breakdown */}
        <div className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between text-white/80">
            <span>Temperature ({result.metrics.finalTemp}° · {result.metrics.tempState.toUpperCase()})</span>
            <span className="font-mono-num text-[#fff6ec]">+{result.tempScore}</span>
          </div>
          <div className="flex justify-between text-white/80">
            <span>Pizza Condition ({result.metrics.pizzaCondition}%)</span>
            <span className="font-mono-num text-[#fff6ec]">+{result.conditionScore}</span>
          </div>
          <div className="flex justify-between text-white/80">
            <span>Time ({result.metrics.elapsedTime.toFixed(1)}s)</span>
            <span className="font-mono-num text-[#fff6ec]">+{result.timeBonus}</span>
          </div>
          <div className="flex justify-between text-white/80">
            <span>Safe Landing</span>
            <span className="font-mono-num text-[#fff6ec]">+{result.landingBonus}</span>
          </div>
          <div className="flex justify-between text-white/80">
            <span className="flex items-center gap-1.5">
              {result.bonusMet ? <Check className="w-3.5 h-3.5 text-[#34d399]" /> : <X className="w-3.5 h-3.5 text-white/35" />}
              <span className="truncate">{result.bonusLabel}</span>
            </span>
            <span className="font-mono-num text-[#ffd166]">+{result.objectiveBonus}</span>
          </div>

          <div className="pt-2.5 mt-2 border-t border-white/15 flex items-baseline justify-between">
            <span className="font-display font-bold text-base text-[#fff6ec]">
              Total Score {result.isNewBest && <span className="text-xs text-[#ffd166] ml-1">NEW BEST</span>}
            </span>
            <span className="font-mono-num text-2xl font-bold text-[#ffd166]">
              {result.totalScore}
            </span>
          </div>
        </div>

        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={onRetry}
            className="arcade-btn-secondary flex-1 py-2.5 px-4 rounded-xl font-display font-bold text-sm cursor-pointer"
          >
            Retry
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onNext}
            className="arcade-btn-primary flex-1 py-2.5 px-4 rounded-xl font-display font-extrabold text-sm cursor-pointer"
          >
            {hasNext ? 'Next Delivery' : 'Play Again'}
          </button>
        </div>

        <button
          type="button"
          onClick={onMainMenu}
          className="w-full mt-2.5 py-1.5 text-xs font-semibold text-white/65 hover:text-white cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  );
}

export function GameOverModal({
  info,
  onRetry,
  onMainMenu,
}: {
  info: GameOverInfo;
  onRetry: () => void;
  onMainMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090314]/78 p-4">
      <div className="arcade-panel rounded-2xl p-6 w-full max-w-sm text-center" role="dialog" aria-modal="true" aria-label="Game Over">
        <div className="text-xs font-bold tracking-wider text-[#fb7185] uppercase">
          Delivery Failed
        </div>
        <h2 className="font-display text-3xl font-extrabold text-[#fff6ec] mt-1">
          {info.reason}
        </h2>
        <p className="text-sm text-[#ffe8cc]/80 mt-2">{info.detail}</p>

        <div className="grid grid-cols-3 gap-2 mt-5 p-3 rounded-xl bg-white/6 border border-white/10">
          <div>
            <div className="text-[10px] font-bold text-white/55">PROGRESS</div>
            <div className="font-mono-num text-lg font-bold text-[#6ee7b7]">{info.distancePct}%</div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-white/55">SCORE</div>
            <div className="font-mono-num text-lg font-bold text-[#fff6ec]">{info.score}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold text-white/55">BEST</div>
            <div className="font-mono-num text-lg font-bold text-[#ffd166]">{info.bestScore}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="arcade-btn-primary w-full py-3 px-5 rounded-xl font-display font-extrabold text-base cursor-pointer"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2 text-sm font-semibold text-white/70 hover:text-white cursor-pointer"
          >
            Return to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function HowToPlayModal({ onClose, onStartTutorial }: { onClose: () => void; onStartTutorial: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090314]/76 p-4">
      <div className="arcade-panel rounded-2xl p-6 w-full max-w-lg" role="dialog" aria-modal="true" aria-label="How to Play">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-extrabold text-[#fff6ec]">How to Play</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close how to play"
            className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-[#ffe8cc]/90 leading-relaxed">
          <p>
            <strong className="text-[#ffd166]">Your Jetpack Is the Oven.</strong> A giant pizza hangs underneath you on an elastic rope. As you fly and brake, it swings like a real pendulum.
          </p>
          <p>
            <strong className="text-[#34d399]">Hit the Perfect Zone.</strong> Sustained thrust shoots a long exhaust flame straight onto the pizza box, heating it up. Only the flame cone heats the pie—swing it sideways or tap thrust gently to keep it from burning!
          </p>
          <p>
            <strong className="text-[#7dd3fc]">Watch the Hazards.</strong> Dodge patrolling saucer drones, vertical lift drones, telegraphing crimson seekers, rooftop antennas, power lines, and wind zones. Both you and the pizza box can take hits independently.
          </p>
          <div className="pt-2 border-t border-white/12 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <span><strong className="text-[#ffd166]">Hold Left-Click</strong> — Fly Up (Tap for Bursts)</span>
            <span><strong className="text-[#ffd166]">Release Click</strong> — Fall Naturally</span>
            <span><strong className="text-white">Space / W / ↑</strong> — Jetpack Thrust</span>
            <span><strong className="text-white">A / D or ← / →</strong> — Speed / Brake</span>
            <span><strong className="text-white">P / Esc</strong> — Pause</span>
            <span><strong className="text-white">R / M</strong> — Restart / Mute</span>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button
            type="button"
            onClick={onStartTutorial}
            className="arcade-btn-primary flex-1 py-2.5 px-4 rounded-xl font-display font-extrabold text-sm cursor-pointer"
          >
            Play Tutorial
          </button>
          <button
            type="button"
            onClick={onClose}
            className="arcade-btn-secondary py-2.5 px-5 rounded-xl font-display font-bold text-sm cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}

export function StageSelectModal({
  save,
  onSelectStage,
  onClose,
}: {
  save: SaveData;
  onSelectStage: (stageIndex: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090314]/76 p-4">
      <div className="arcade-panel rounded-2xl p-6 w-full max-w-xl" role="dialog" aria-modal="true" aria-label="Select Delivery Stage">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#ffd166]" />
            <h2 className="font-display text-2xl font-extrabold text-[#fff6ec]">Deliveries</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stage select"
            className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STAGE_CONFIGS.map((stage) => {
            const unlocked = stage.index <= save.highestUnlockedStage || stage.isTutorial;
            const rec = save.stages[stage.index];
            return (
              <button
                key={stage.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectStage(stage.index)}
                className={`text-left p-3.5 rounded-xl border-2 transition-colors ${
                  unlocked
                    ? 'bg-white/7 border-white/18 hover:border-[#ff8438] hover:bg-white/12 cursor-pointer'
                    : 'bg-black/25 border-white/8 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-wider text-[#ffbe85] uppercase">
                    {stage.isTutorial ? 'Tutorial' : `Delivery ${stage.index}`}
                  </span>
                  {unlocked ? (
                    rec ? (
                      <span className="font-mono-num text-xs font-bold text-[#ffd166]">
                        {rec.bestRating} · {rec.bestScore}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-white/45">NEW</span>
                    )
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-white/45" />
                  )}
                </div>
                <div className="font-display font-bold text-base text-[#fff6ec] mt-0.5">
                  {stage.title}
                </div>
                <div className="text-xs text-white/65 truncate">{stage.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
