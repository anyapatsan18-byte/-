import React, { useEffect, useRef } from 'react';
import {
  Heart,
  Music,
  Pause,
  Volume2,
  VolumeX,
  ShieldAlert,
  MapPin,
  Package,
  Zap,
  CheckCircle2,
  Car,
  Hammer,
  DoorOpen,
  Timer,
} from 'lucide-react';
import { TRACKS, ZONE_NAMES, type HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onSetMinimap: (c: HTMLCanvasElement | null) => void;
  onCycleTrack: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onTouchMove: (x: number, y: number, sprint: boolean) => void;
  onInteract: () => void;
  onSwingBat: () => void;
  onSquat: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onSetMinimap,
  onCycleTrack,
  onToggleMute,
  onTogglePause,
  onTouchMove,
  onInteract,
  onSwingBat,
  onSquat,
}) => {
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    onSetMinimap(miniRef.current);
    return () => onSetMinimap(null);
  }, [onSetMinimap]);

  const pct = hud.ownsCar
    ? Math.min(100, Math.round((hud.districtQuestsDone / Math.max(1, hud.districtQuestsRequired)) * 100))
    : Math.min(100, Math.round((hud.cash / hud.goalCash) * 100));
  const trackMeta = TRACKS.find((t) => t.id === hud.trackId) ?? TRACKS[0];

  const holdDir = (dx: number, dy: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchMove(dx, dy, false);
    },
    onPointerUp: () => onTouchMove(0, 0, false),
    onPointerLeave: () => onTouchMove(0, 0, false),
    onPointerCancel: () => onTouchMove(0, 0, false),
  });

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: District progress / Money + Inventory + Bat + Hearts */}
        <div className="bg-[#16191f]/90 pixel-border p-2.5 min-w-[215px] sm:min-w-[255px]">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-medium text-[#b9b2a2] flex items-center gap-1">
              <Car className="w-3.5 h-3.5 text-[#f0c456]" />
              {hud.ownsCar ? `Район ${hud.districtIndex + 1}/3` : 'На ВАЗ-2106'}
            </span>
            <span className="font-mono-num text-xs font-bold text-[#ffe066]">
              {hud.cash.toLocaleString('ru-RU')} ₽{!hud.ownsCar ? ' / 20к' : ''}
            </span>
          </div>
          <div className="h-2 w-full bg-[#2a2f3a] overflow-hidden mb-1.5">
            <div
              className={`h-full transition-all duration-150 ${hud.canTravelNext ? 'bg-[#51cf66]' : 'bg-[#f0c456]'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {hud.ownsCar && (
            <div className="text-[10px] text-[#c8e0cb] mb-1.5 flex items-center justify-between">
              <span>Задания для переезда:</span>
              <span className="font-mono-num font-bold text-[#8ce99a]">
                {Math.min(hud.districtQuestsDone, hud.districtQuestsRequired)}/{hud.districtQuestsRequired}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1 font-mono-num text-[#d8f1ff]" title="Порошок">
              <Package className="w-3.5 h-3.5 text-[#4ecbff]" />
              {hud.packets}/{hud.maxPackets}
            </span>
            <button
              onClick={onSwingBat}
              className={`pointer-events-auto flex items-center gap-1 font-mono-num cursor-pointer ${
                hud.batUses > 0 ? 'text-[#f3bd7d] hover:text-white' : 'text-[#626873]'
              }`}
              title="Ударить битой [F]"
            >
              <Hammer className="w-3.5 h-3.5" />
              {hud.batUses}/{hud.maxBatUses}
            </button>
            <span className="flex items-center gap-0.5" aria-label={`Отмазки: ${hud.hearts}`}>
              {Array.from({ length: hud.maxHearts }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < hud.hearts ? 'fill-[#e04f4f] text-[#e04f4f]' : 'text-[#444954]'
                  }`}
                />
              ))}
            </span>
            <span className="flex items-center gap-0.5 text-[11px] font-mono-num text-[#d8e0c8]">
              <Zap className={`w-3 h-3 ${hud.semechkiBoost > 0 ? 'text-[#ffe066]' : 'text-[#9ec96f]'}`} />
              {Math.round(hud.stamina)}
            </span>
          </div>
          <div className="h-1 w-full bg-[#2a2f3a] mt-1">
            <div
              className={`h-full ${hud.semechkiBoost > 0 ? 'bg-[#ffe066]' : 'bg-[#74b85e]'}`}
              style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
            />
          </div>
        </div>

        {/* Top-Center: Active Quest OR Chase Warning */}
        <div className="hidden md:flex flex-col items-center max-w-md flex-1">
          {hud.isChased ? (
            <div className="bg-[#5c1919]/95 pixel-border px-4 py-2 text-center">
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#ffd8d8]">
                <ShieldAlert className="w-4 h-4 text-[#ff6b6b]" />
                ПОГОНЯ! {hud.isHidden ? 'СКРЫЛСЯ' : 'В ПОДЪЕЗД / КУСТЫ ИЛИ БИТОЙ [F]'}
              </div>
              <div className="h-1.5 w-48 bg-[#2e1111] mt-1.5 mx-auto overflow-hidden">
                <div className="h-full bg-[#51cf66]" style={{ width: `${Math.round(hud.escapeProgress * 100)}%` }} />
              </div>
            </div>
          ) : hud.canTravelNext ? (
            <div className="bg-[#1b4728]/95 pixel-border px-4 py-2 text-xs font-bold text-[#d3f9d8] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#7cf29c]" />
              {!hud.ownsCar
                ? '20 000 ₽ готовы! Беги покупать ВАЗ-2106!'
                : hud.districtIndex < 2
                ? 'Задания закрыты! Садись в ВАЗ-2106 [E] — в новый район!'
                : 'Финал открыт! Садись в ВАЗ-2106 [E]!'}
            </div>
          ) : hud.activeQuest ? (
            <div className={`pixel-border px-3.5 py-2 text-center ${hud.activeQuest.isSpecial ? 'bg-[#2a1f36]/92' : 'bg-[#16191f]/88'}`}>
              <div className={`text-[11px] font-semibold flex items-center justify-center gap-2 ${hud.activeQuest.isSpecial ? 'text-[#eebefa]' : 'text-[#f0c456]'}`}>
                <span>{hud.activeQuest.title} · {hud.activeQuest.progress}/{hud.activeQuest.requiredCount}</span>
                {hud.activeQuest.timeLeftSec !== null && (
                  <span className="font-mono-num text-[#ff8787] flex items-center gap-0.5">
                    <Timer className="w-3 h-3" />
                    {Math.max(0, Math.ceil(hud.activeQuest.timeLeftSec))}с
                  </span>
                )}
              </div>
              <div className="text-xs text-[#dfd8c8] truncate max-w-[360px]">{hud.activeQuest.desc}</div>
            </div>
          ) : null}
        </div>

        {/* Top-Right: Cassette + Audio + Pause + District / Zone */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onCycleTrack}
              className="flex items-center gap-1.5 bg-[#16191f]/90 hover:bg-[#232833] text-[#ece6d8] pixel-border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
              title="Сменить трек (M)"
            >
              <Music className="w-3.5 h-3.5 text-[#f0c456] shrink-0" />
              <span className="hidden sm:inline">{trackMeta.title}</span>
            </button>
            <button
              onClick={onToggleMute}
              className="bg-[#16191f]/90 hover:bg-[#232833] text-[#ece6d8] pixel-border p-1.5 cursor-pointer"
              aria-label={hud.muted ? 'Включить звук' : 'Выключить звук'}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onTogglePause}
              className="bg-[#16191f]/90 hover:bg-[#232833] text-[#ece6d8] pixel-border p-1.5 cursor-pointer"
              aria-label="Пауза"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-[#16191f]/86 px-2.5 py-1 pixel-border flex items-center gap-1.5 text-[11px] text-[#d5cec0]">
            {hud.insideStairwell ? (
              <>
                <DoorOpen className="w-3 h-3 text-[#8ce99a]" />
                <span>{hud.insideStairwell.title}</span>
              </>
            ) : (
              <>
                <MapPin className="w-3 h-3 text-[#f0c456]" />
                <span>{hud.districtName} · {ZONE_NAMES[hud.zone]}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile chase/quest ribbon */}
      <div className="md:hidden mt-1.5 flex justify-center">
        {hud.isChased ? (
          <div className="bg-[#5c1919]/95 pixel-border px-3 py-1 text-[11px] font-bold text-[#ffd8d8]">
            ПОГОНЯ! {Math.round(hud.escapeProgress * 100)}%
          </div>
        ) : hud.activeQuest ? (
          <div className="bg-[#16191f]/88 pixel-border px-3 py-1 text-[11px] text-[#f0c456]">
            {hud.activeQuest.title}: {hud.activeQuest.progress}/{hud.activeQuest.requiredCount}
            {hud.activeQuest.timeLeftSec !== null ? ` · ${Math.ceil(hud.activeQuest.timeLeftSec)}с` : ''}
          </div>
        ) : null}
      </div>

      {/* TOAST */}
      {hud.toast && (
        <div className="flex justify-center mt-2">
          <div
            className={`px-3.5 py-1.5 pixel-border text-xs font-semibold ${
              hud.toast.tone === 'good' ? 'bg-[#1c4028]/95 text-[#c3fae8]' :
              hud.toast.tone === 'bad' ? 'bg-[#5c1d1d]/95 text-[#ffd8d8]' :
              hud.toast.tone === 'warn' ? 'bg-[#593c14]/95 text-[#ffe8cc]' :
              'bg-[#1c2330]/95 text-[#edf2ff]'
            }`}
          >
            {hud.toast.text}
          </div>
        </div>
      )}

      <div className="flex-1" />

      {/* DIALOGUE */}
      {hud.dialogue && (
        <div className="flex justify-center mb-2">
          <div className="bg-[#15181e]/95 pixel-border px-4 py-2.5 max-w-md text-center">
            <div className="text-[11px] font-bold text-[#f0c456] mb-0.5">{hud.dialogue.speaker}</div>
            <div className="text-xs sm:text-sm text-[#f0ede6] leading-snug">{hud.dialogue.text}</div>
          </div>
        </div>
      )}

      {/* INTERACTION PROMPT */}
      {hud.interactPrompt && (
        <div className="flex justify-center mb-2">
          <button
            onClick={onInteract}
            className="pointer-events-auto bg-[#16191f]/95 text-[#ffe066] pixel-border px-3.5 py-1.5 text-xs font-bold cursor-pointer hover:bg-[#242a35]"
          >
            {hud.interactPrompt}
          </button>
        </div>
      )}

      {/* BOTTOM ROW */}
      <div className="flex items-end justify-between gap-2">
        {!hud.insideStairwell ? (
          <div className="bg-[#14171d]/92 pixel-border p-1.5 shrink-0">
            <canvas
              ref={miniRef}
              width={128}
              height={96}
              className="pixel-canvas block w-[108px] h-[81px] sm:w-[128px] sm:h-[96px]"
            />
            <div className="flex items-center justify-between text-[9px] text-[#afa898] mt-1 font-mono-num">
              <span>● Вы</span>
              <span className="text-[#9be8b0]">■ Дверь</span>
              <span className="text-[#ffd43b]">■ Цель</span>
            </div>
          </div>
        ) : (
          <div className="bg-[#14171d]/90 pixel-border px-3 py-2 text-xs text-[#9be8b0]">
            Внутри подъезда — менты не видят!
          </div>
        )}

        <div className="hidden lg:flex items-center gap-3.5 text-[11px] text-[#cfc8b8] bg-[#16191f]/82 pixel-border px-3.5 py-1.5">
          <span><strong className="text-[#f0c456] font-mono-num">WASD</strong> Бег</span>
          <span><strong className="text-[#f0c456] font-mono-num">Shift</strong> Рывок</span>
          <span><strong className="text-[#f0c456] font-mono-num">E</strong> Действие / Подъезд</span>
          <span><strong className="text-[#f0c456] font-mono-num">F</strong> Бита</span>
          <span><strong className="text-[#f0c456] font-mono-num">C</strong> Корты</span>
          <span><strong className="text-[#f0c456] font-mono-num">M</strong> Трек</span>
        </div>

        {/* Mobile Touch Controls */}
        <div className="flex lg:hidden items-end gap-2 pointer-events-auto">
          <div className="grid grid-cols-3 gap-1 w-[114px]">
            <div />
            <button {...holdDir(0, -1)} className="h-9 bg-[#1b1f27]/90 pixel-border text-xs font-bold text-white active:bg-[#f0c456] active:text-black">▲</button>
            <div />
            <button {...holdDir(-1, 0)} className="h-9 bg-[#1b1f27]/90 pixel-border text-xs font-bold text-white active:bg-[#f0c456] active:text-black">◀</button>
            <button {...holdDir(0, 1)} className="h-9 bg-[#1b1f27]/90 pixel-border text-xs font-bold text-white active:bg-[#f0c456] active:text-black">▼</button>
            <button {...holdDir(1, 0)} className="h-9 bg-[#1b1f27]/90 pixel-border text-xs font-bold text-white active:bg-[#f0c456] active:text-black">▶</button>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              onClick={onInteract}
              className="w-12 h-10 bg-[#f0c456]/95 pixel-border text-[#16181e] font-bold text-xs active:brightness-90"
            >
              E
            </button>
            <button
              onClick={onSwingBat}
              className="w-12 h-9 bg-[#8c542c]/95 pixel-border text-white font-bold text-[10px] active:brightness-110"
            >
              Бита
            </button>
            <button
              onClick={onSquat}
              className="w-12 h-8 bg-[#2a313d]/90 pixel-border text-white font-semibold text-[10px] active:bg-[#3f4959]"
            >
              Корт
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
