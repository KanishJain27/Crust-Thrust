import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Map, Play, Volume2, VolumeX } from 'lucide-react';
import { GameEngine } from './game/engine';
import { STAGE_CONFIGS } from './game/stages';
import { createDefaultSave } from './game/storage';
import {
  DeliveryResult,
  GameMode,
  GameOverInfo,
  HudSnapshot,
  SaveData,
} from './game/types';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import {
  GameOverModal,
  HowToPlayModal,
  PauseModal,
  ResultsModal,
  StageSelectModal,
} from './components/Modals';
import { TitleEmblem } from './components/TitleEmblem';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  stageIndex: 1,
  stageTitle: STAGE_CONFIGS[1].title,
  stageSubtitle: STAGE_CONFIGS[1].subtitle,
  isTutorial: false,
  deliveryNumber: 1,
  totalStages: STAGE_CONFIGS.length - 1,
  distanceMeters: 140,
  totalDistanceMeters: 140,
  progressPct: 0,
  timeRemaining: STAGE_CONFIGS[1].timeLimit,
  timeLimit: STAGE_CONFIGS[1].timeLimit,
  temperature: 56,
  tempState: 'perfect',
  targetTempMin: 40,
  targetTempMax: 74,
  inHeatZone: false,
  pizzaCondition: 100,
  pizzaConditionGhost: 100,
  courierHealth: 3,
  courierMaxHealth: 3,
  score: 0,
  bestScore: 0,
  bonusLabel: STAGE_CONFIGS[1].bonusLabel,
  bonusMet: false,
  muted: false,
  inWindZone: false,
  mouseThrust: false,
  tutorialStep: null,
  tutorialStepIndex: 1,
  tutorialStepCount: 4,
  statusBanner: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [save, setSave] = useState<SaveData>(createDefaultSave);
  const [result, setResult] = useState<DeliveryResult | null>(null);
  const [gameOverInfo, setGameOverInfo] = useState<GameOverInfo | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showStages, setShowStages] = useState(false);

  // Mount Canvas game engine strictly once so React HUD updates never reset simulation.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onModeChange: (nextMode) => setMode(nextMode),
      onResults: (res, nextSave) => {
        setResult(res);
        setSave(nextSave);
      },
      onGameOver: (info, nextSave) => {
        setGameOverInfo(info);
        setSave(nextSave);
      },
      onSaveChange: (nextSave) => setSave(nextSave),
    });

    engineRef.current = engine;
    engine.start();

    // Support ?autostart=1 and optional ?stage=N query parameters.
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const stageParam = Number.parseInt(params.get('stage') ?? '1', 10);
      const validStage = Number.isNaN(stageParam) ? 1 : stageParam;
      engine.startStage(validStage, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handlePlay = (stageIdx = 1) => {
    setShowHowTo(false);
    setShowStages(false);
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startStage(stageIdx);
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#120926]">
      {/* Isolated Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        draggable={false}
        className="block w-full h-full touch-none select-none"
        aria-label="CRUST CONTROL game canvas"
      />

      {/* Main Menu Overlay — Anchored on Left Negative Space opposite the flying courier */}
      {mode === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 md:p-14 pointer-events-none">
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto">
              <div className="text-xs font-mono-num font-bold tracking-wider text-[#ffd166] hud-text-shadow">
                BEST {save.highScore}
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={save.soundMuted ? 'Unmute sound' : 'Mute sound'}
              className="pointer-events-auto w-11 h-11 rounded-xl flex items-center justify-center bg-[rgba(22,11,46,0.84)] border-2 border-white/20 text-[#fff6ec] hover:border-[#72dcff] shadow-[0_4px_0_rgba(8,3,20,0.75)] cursor-pointer"
            >
              {save.soundMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>

          {/* Left-third Title Lockup & Primary Actions — anchored in calm starry sky */}
          <div className="mt-4 sm:mt-8 mb-auto max-w-xl pointer-events-auto">
            <TitleEmblem />

            <p className="mt-2.5 pl-2 text-sm sm:text-base text-[#ffe8cc]/92 hud-text-shadow max-w-md leading-snug">
              Your jetpack exhaust is the pizza oven. Swing the pie, dodge the drones, nail the temperature.
            </p>

            <div className="mt-5 pl-2 flex flex-wrap sm:flex-nowrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={() => handlePlay(1)}
                className="arcade-btn-primary py-3 px-7 rounded-2xl font-display font-extrabold text-lg tracking-wide cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => setShowStages(true)}
                className="arcade-btn-secondary py-3 px-5 rounded-2xl font-display font-bold text-sm cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Map className="w-4 h-4" />
                <span>Deliveries</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHowTo(true)}
                className="arcade-btn-secondary py-3 px-5 rounded-2xl font-display font-bold text-sm cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
                <span>How to Play</span>
              </button>
            </div>
          </div>

          {/* Clean single-line control hint in bottom safe margin */}
          <div className="flex justify-center sm:justify-start pl-2">
            <span className="px-3 py-1 rounded-lg bg-[rgba(14,7,30,0.74)] border border-white/10 text-xs font-semibold tracking-wide text-[#ffe8cc]">
              Hold Left-Click to Fly · or Space / W / Up · A / D Speed · P / Esc Pause
            </span>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {(mode === 'playing' || mode === 'paused') && (
        <GameHud
          hud={hud}
          onPause={() => engineRef.current?.pauseGame()}
          onRestart={() => engineRef.current?.restartStage()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Mobile Touch Controls */}
      {mode === 'playing' && (
        <MobileControls
          onControl={(control, active) =>
            engineRef.current?.setTouchControl(control, active)
          }
        />
      )}

      {/* Modals */}
      {mode === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={() => engineRef.current?.restartStage()}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {mode === 'results' && result && (
        <ResultsModal
          result={result}
          onRetry={() => engineRef.current?.restartStage()}
          onNext={() => engineRef.current?.nextStage()}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {mode === 'gameover' && gameOverInfo && (
        <GameOverModal
          info={gameOverInfo}
          onRetry={() => engineRef.current?.restartStage()}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {showHowTo && mode === 'title' && (
        <HowToPlayModal
          onClose={() => setShowHowTo(false)}
          onStartTutorial={() => handlePlay(0)}
        />
      )}

      {showStages && mode === 'title' && (
        <StageSelectModal
          save={save}
          onSelectStage={(idx) => handlePlay(idx)}
          onClose={() => setShowStages(false)}
        />
      )}
    </main>
  );
}
