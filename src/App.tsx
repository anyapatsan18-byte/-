import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import type { HudSnapshot, TrackId } from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { ShopModal } from './components/ShopModal';
import { EndOverlay } from './components/EndOverlay';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleSetMinimap = useCallback((c: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(c);
  }, []);

  const handleStartNew = useCallback(() => engineRef.current?.startNewGame(), []);
  const handleContinue = useCallback(() => engineRef.current?.continueSavedGame(), []);
  const handleCycleTrack = useCallback(() => engineRef.current?.cycleTrack(), []);
  const handleSelectTrack = useCallback((id: TrackId) => engineRef.current?.setTrack(id), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handleTogglePause = useCallback(() => engineRef.current?.togglePause(), []);
  const handleCloseShop = useCallback(() => engineRef.current?.closeShop(), []);
  const handleBuy = useCallback(
    (item: 'refill' | 'bat' | 'sneakers' | 'bag' | 'stealth' | 'semechki' | 'heart') => {
      engineRef.current?.buyShopItem(item);
    },
    []
  );
  const handleTouchMove = useCallback((x: number, y: number, sprint: boolean) => {
    engineRef.current?.setTouchInput(x, y, sprint);
  }, []);
  const handleInteract = useCallback(() => engineRef.current?.triggerInteract(), []);
  const handleSwingBat = useCallback(() => engineRef.current?.triggerSwingBat(), []);
  const handleSquat = useCallback(() => engineRef.current?.toggleSquat(), []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1b1d21]">
      <canvas ref={canvasRef} className="pixel-canvas block w-full h-full object-cover" />
      <div className="scanlines fixed inset-0 z-[5]" aria-hidden="true" />

      {hud?.phase === 'TITLE' && (
        <TitleOverlay
          hasSave={hud.hasSave}
          trackId={hud.trackId}
          muted={hud.muted}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onSelectTrack={handleSelectTrack}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud && hud.phase !== 'TITLE' && hud.phase !== 'VICTORY' && hud.phase !== 'TRANSITION' && (
        <HudOverlay
          hud={hud}
          onSetMinimap={handleSetMinimap}
          onCycleTrack={handleCycleTrack}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onTouchMove={handleTouchMove}
          onInteract={handleInteract}
          onSwingBat={handleSwingBat}
          onSquat={handleSquat}
        />
      )}

      {hud?.phase === 'SHOP' && (
        <ShopModal
          cash={hud.cash}
          packets={hud.packets}
          maxPackets={hud.maxPackets}
          batUses={hud.batUses}
          maxBatUses={hud.maxBatUses}
          hearts={hud.hearts}
          maxHearts={hud.maxHearts}
          upgrades={hud.upgrades}
          onBuy={handleBuy}
          onClose={handleCloseShop}
        />
      )}

      {hud &&
        (hud.phase === 'PAUSED' ||
          hud.phase === 'TRANSITION' ||
          hud.phase === 'VICTORY' ||
          hud.phase === 'GAME_OVER') && (
          <EndOverlay
            phase={hud.phase}
            districtName={hud.districtName}
            districtIndex={hud.districtIndex}
            transitionTargetName={hud.transitionTargetName}
            cash={hud.cash}
            stats={hud.stats}
            trackId={hud.trackId}
            onResume={handleTogglePause}
            onRestart={handleStartNew}
            onSelectTrack={handleSelectTrack}
          />
        )}
    </div>
  );
}
