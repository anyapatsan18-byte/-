import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as installed app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        className={`pixel-btn inline-flex items-center justify-center gap-2 bg-[#2b3b4e] hover:bg-[#364a61] text-[#f0f4f8] font-semibold cursor-pointer whitespace-nowrap ${
          compact ? 'text-xs px-3 py-2' : 'text-sm px-5 py-3.5'
        }`}
        title="Установить игру как приложение без установщика"
      >
        <Download className={compact ? 'w-3.5 h-3.5 text-[#74c0fc]' : 'w-4 h-4 text-[#74c0fc]'} />
        {compact ? 'Установить игру' : 'Установить на устройство'}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-sm bg-[#1b1f26] pixel-border p-5 text-left">
            <div className="flex items-start justify-between gap-2 mb-3">
              <h3 className="font-pixel text-xs sm:text-sm text-[#ffe066]">УСТАНОВКА БЕЗ ФАЙЛОВ</h3>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1 bg-[#2a303c] text-white cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-xs text-[#e2dcd0] leading-relaxed mb-4">
                1. Нажми кнопку <strong>«Поделиться»</strong> внизу Safari.<br />
                2. Выбери <strong>«На экран «Домой»»</strong>.<br />
                Игра появится отдельным значком и будет работать офлайн!
              </p>
            ) : (
              <p className="text-xs text-[#e2dcd0] leading-relaxed mb-4">
                1. Открой опубликованную ссылку игры в <strong>Chrome / Edge / Яндекс Браузере</strong>.<br />
                2. Нажми значок <strong>установки</strong> в правой части адресной строки (или меню ⋮ → «Сохранить и поделиться» → «Установить как приложение»).<br />
                Игра появится на рабочем столе отдельным окном и будет работать даже без интернета!
              </p>
            )}
            <button
              onClick={() => setShowGuide(false)}
              className="pixel-btn w-full bg-[#f0c456] text-[#17191e] font-bold text-xs py-2.5 cursor-pointer"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
