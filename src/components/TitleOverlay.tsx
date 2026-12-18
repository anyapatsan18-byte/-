import React from 'react';
import { Play, RotateCcw, Volume2, VolumeX, Music } from 'lucide-react';
import { TRACKS, type TrackId } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  hasSave: boolean;
  trackId: TrackId;
  muted: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onSelectTrack: (id: TrackId) => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasSave,
  trackId,
  muted,
  onStartNew,
  onContinue,
  onSelectTrack,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-between p-5 md:p-10 bg-gradient-to-t from-[#12141a]/92 via-[#12141a]/48 to-[#12141a]/75">
      {/* Top quiet bar: cassette selector & mute */}
      <div className="w-full max-w-4xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-[#dfd8c8]">
          <Music className="w-4 h-4 text-[#f0c456] shrink-0" />
          <span className="hidden sm:inline font-medium text-[#cfc7b4]">Кассета 90-х:</span>
          <div className="flex items-center gap-1 bg-[#1b1e25]/90 p-1 pixel-border">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                onClick={() => onSelectTrack(t.id)}
                className={`px-2.5 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  trackId === t.id
                    ? 'bg-[#f0c456] text-[#17191e]'
                    : 'text-[#cbc4b6] hover:text-white hover:bg-[#2a2f3a]'
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={onToggleMute}
          className="p-2 bg-[#1b1e25]/90 text-[#e8e2d5] hover:text-[#f0c456] pixel-border cursor-pointer"
          title={muted ? 'Включить звук' : 'Выключить звук'}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Center focal title + actions */}
      <div className="flex flex-col items-center text-center max-w-2xl">
        <div className="mb-3 text-xs md:text-sm font-mono-num tracking-wide text-[#f0c456]">
          Микрорайон · 1997 · Стиральный порошок
        </div>
        <h1
          className="font-pixel text-2xl sm:text-3xl md:text-4xl leading-snug text-[#f7f4ec] mb-4 drop-shadow-[0_4px_0_#111317]"
          style={{ textWrap: 'balance' }}
        >
          ПАЦАН И ПОРОШОК
        </h1>
        <p className="text-sm sm:text-base text-[#dcd6c7] max-w-lg leading-relaxed mb-7 drop-shadow-[0_2px_0_#111317]">
          Раскладывай пакетики со стиральным порошком, заходи в подъезды за тайниками,
          отбивайся битой от ментов и накопи{' '}
          <span className="font-mono-num font-bold text-[#f0c456]">20 000 ₽</span>{' '}
          на ржавый <span className="font-bold text-white">ВАЗ-2106</span> — чтобы проехать все 3 района!
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {hasSave ? (
            <>
              <button
                onClick={onContinue}
                className="pixel-btn flex items-center gap-2.5 bg-[#f0c456] text-[#17191e] font-bold text-sm sm:text-base px-7 py-3.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Продолжить
              </button>
              <button
                onClick={onStartNew}
                className="pixel-btn flex items-center gap-2 bg-[#2a303c] text-[#f0ede6] font-semibold text-sm px-5 py-3.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Новая игра
              </button>
            </>
          ) : (
            <button
              onClick={onStartNew}
              className="pixel-btn flex items-center gap-2.5 bg-[#f0c456] text-[#17191e] font-bold text-sm sm:text-base px-9 py-3.5 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Играть
            </button>
          )}
          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom concise controls legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[#cfc8b8] bg-[#14171d]/80 px-5 py-2.5 pixel-border">
        <span><strong className="text-[#f0c456] font-mono-num">WASD</strong> — ходьба</span>
        <span><strong className="text-[#f0c456] font-mono-num">Shift</strong> — рывок</span>
        <span><strong className="text-[#f0c456] font-mono-num">E / Space</strong> — действие и подъезд</span>
        <span><strong className="text-[#f0c456] font-mono-num">F</strong> — удар битой</span>
        <span><strong className="text-[#f0c456] font-mono-num">C</strong> — на корты</span>
        <span><strong className="text-[#f0c456] font-mono-num">M</strong> — сменить трек</span>
      </div>
    </div>
  );
};
