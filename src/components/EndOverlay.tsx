import React from 'react';
import { Play, RotateCcw, Car, ShieldAlert } from 'lucide-react';
import { TRACKS, type GamePhase, type TrackId } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface EndOverlayProps {
  phase: Extract<GamePhase, 'PAUSED' | 'TRANSITION' | 'VICTORY' | 'GAME_OVER'>;
  districtName: string;
  districtIndex: number;
  transitionTargetName: string | null;
  cash: number;
  stats: {
    totalDrops: number;
    totalEscapes: number;
    totalCaught: number;
    totalStuns: number;
    stairwellsVisited: number;
    bottlesCollected: number;
    questsCompleted: number;
    elapsedSec: number;
  };
  trackId: TrackId;
  onResume: () => void;
  onRestart: () => void;
  onSelectTrack: (id: TrackId) => void;
}

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const EndOverlay: React.FC<EndOverlayProps> = ({
  phase,
  districtName,
  districtIndex,
  transitionTargetName,
  cash,
  stats,
  trackId,
  onResume,
  onRestart,
  onSelectTrack,
}) => {
  if (phase === 'TRANSITION') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-gradient-to-t from-black/78 via-transparent to-black/68 pointer-events-none">
        <div className="bg-[#161a21]/92 pixel-border px-7 py-5 text-center max-w-md">
          <div className="text-xs font-mono-num text-[#8ce99a] mb-1">ПЕРЕЕЗД НА ВАЗ-2106</div>
          <h2 className="font-pixel text-base sm:text-lg text-[#ffe066] leading-snug">
            {transitionTargetName || 'НОВЫЙ РАЙОН'}
          </h2>
          <p className="text-xs text-[#d6d0c0] mt-2">
            Шестёрка пыхтит выхлопом и везёт тебя на следующую точку...
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'PAUSED') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68">
        <div className="w-full max-w-sm bg-[#1b1f26] pixel-border p-6 text-center">
          <h2 className="font-pixel text-lg text-[#ffe066] mb-1">ПАУЗА</h2>
          <p className="text-xs text-[#c5beae] mb-5">
            Район {districtIndex + 1}/3: {districtName} ·{' '}
            <span className="font-mono-num text-[#ffe066] font-bold">{cash.toLocaleString('ru-RU')} ₽</span>
          </p>

          <div className="mb-5 text-left">
            <div className="text-[11px] text-[#afa898] mb-1.5">Кассета в плеере:</div>
            <div className="grid grid-cols-1 gap-1.5">
              {TRACKS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => onSelectTrack(t.id)}
                  className={`px-3 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer pixel-border ${
                    trackId === t.id ? 'bg-[#f0c456] text-[#17191e]' : 'bg-[#252b36] text-[#e8e2d5] hover:bg-[#313847]'
                  }`}
                >
                  <span>{t.title}</span>
                  <span className="opacity-75 text-[10px]">{t.subtitle}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={onResume}
              className="pixel-btn flex items-center justify-center gap-2 bg-[#f0c456] text-[#17191e] font-bold text-sm py-2.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Продолжить
            </button>
            <PWAInstallButton compact />
            <button
              onClick={onRestart}
              className="pixel-btn flex items-center justify-center gap-2 bg-[#2b313d] text-[#f0ede6] font-semibold text-xs py-2.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Начать заново
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'VICTORY') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-gradient-to-t from-black/82 via-black/35 to-black/55">
        <div className="w-full max-w-md bg-[#191d24]/94 pixel-border p-6 text-center">
          <Car className="w-10 h-10 text-[#ffe066] mx-auto mb-3" />
          <h2 className="font-pixel text-lg sm:text-xl text-[#8ce99a] leading-snug mb-2">
            ЛЕГЕНДА ВСЕХ РАЙОНОВ!
          </h2>
          <p className="text-sm text-[#e6e0d2] mb-5 leading-relaxed">
            Ты купил ржавый ВАЗ-2106, прошёл Заречье, Промзону и Центральный Проспект
            и уехал в закат под бодрую кассету 90-х!
          </p>

          <div className="grid grid-cols-2 gap-2 text-left bg-[#12151a] pixel-border p-3 mb-5 text-xs">
            <div className="text-[#afa898]">Время</div>
            <div className="font-mono-num font-bold text-right text-white">{fmtTime(stats.elapsedSec)}</div>
            <div className="text-[#afa898]">Закладок</div>
            <div className="font-mono-num font-bold text-right text-[#4ecbff]">{stats.totalDrops}</div>
            <div className="text-[#afa898]">Заданий</div>
            <div className="font-mono-num font-bold text-right text-[#ffe066]">{stats.questsCompleted}</div>
            <div className="text-[#afa898]">Оглушено битой</div>
            <div className="font-mono-num font-bold text-right text-[#f3bd7d]">{stats.totalStuns}</div>
            <div className="text-[#afa898]">Подъездов посещено</div>
            <div className="font-mono-num font-bold text-right text-[#9be8b0]">{stats.stairwellsVisited}</div>
            <div className="text-[#afa898]">Ушёл от погонь</div>
            <div className="font-mono-num font-bold text-right text-[#8ce99a]">{stats.totalEscapes}</div>
          </div>

          <button
            onClick={onRestart}
            className="pixel-btn inline-flex items-center gap-2 bg-[#f0c456] text-[#17191e] font-bold text-sm px-7 py-3 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Ещё один заезд
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/78">
      <div className="w-full max-w-md bg-[#1e191a] pixel-border p-6 text-center">
        <ShieldAlert className="w-10 h-10 text-[#ff6b6b] mx-auto mb-3" />
        <h2 className="font-pixel text-lg text-[#ff8787] leading-snug mb-2">
          ПРИНЯЛИ НА СУТКИ
        </h2>
        <p className="text-sm text-[#e0d8d8] mb-5 leading-relaxed">
          Отмазки закончились в районе «{districtName}». Участковый оформил тебя
          за «стиральную коммерцию» до утра.
        </p>

        <div className="grid grid-cols-2 gap-2 text-left bg-[#141112] pixel-border p-3 mb-5 text-xs">
          <div className="text-[#b8a8a8]">Район</div>
          <div className="font-mono-num font-bold text-right text-white">{districtIndex + 1}/3</div>
          <div className="text-[#b8a8a8]">Закладок</div>
          <div className="font-mono-num font-bold text-right text-[#4ecbff]">{stats.totalDrops}</div>
          <div className="text-[#b8a8a8]">Оглушено битой</div>
          <div className="font-mono-num font-bold text-right text-[#f3bd7d]">{stats.totalStuns}</div>
          <div className="text-[#b8a8a8]">Задержаний</div>
          <div className="font-mono-num font-bold text-right text-[#ff8787]">{stats.totalCaught}</div>
        </div>

        <button
          onClick={onRestart}
          className="pixel-btn inline-flex items-center gap-2 bg-[#f0c456] text-[#17191e] font-bold text-sm px-7 py-3 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Попробовать снова
        </button>
      </div>
    </div>
  );
};
