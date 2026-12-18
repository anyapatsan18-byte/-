import React from 'react';
import { X, Package, Footprints, ShoppingBag, ShieldCheck, Heart, Sparkles, Hammer } from 'lucide-react';
import { BAT_PRICE, MAX_BAT_USES, type UpgradeState } from '../game/types';

interface ShopModalProps {
  cash: number;
  packets: number;
  maxPackets: number;
  batUses: number;
  maxBatUses: number;
  hearts: number;
  maxHearts: number;
  upgrades: UpgradeState;
  onBuy: (item: 'refill' | 'bat' | 'sneakers' | 'bag' | 'stealth' | 'semechki' | 'heart') => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  cash,
  packets,
  maxPackets,
  batUses,
  maxBatUses,
  hearts,
  maxHearts,
  upgrades,
  onBuy,
  onClose,
}) => {
  const missing = maxPackets - packets;
  const refillCost = cash < 150 && packets === 0 ? 0 : Math.min(missing * 40, 220);

  const sneakerCosts = [1100, 2100, 3400];
  const bagCosts = [850, 1700, 2800];
  const stealthCosts = [1200, 2400];

  const items: Array<{
    id: 'refill' | 'bat' | 'semechki' | 'bag' | 'sneakers' | 'stealth' | 'heart';
    icon: React.ReactNode;
    title: string;
    desc: string;
    costLabel: string;
    cost: number;
    maxed?: boolean;
  }> = [
    {
      id: 'refill',
      icon: <Package className="w-5 h-5 text-[#4ecbff]" />,
      title: 'Пополнить порошок',
      desc: missing > 0 ? `Дополнить рюкзак (+${missing} пакетиков «Лотос» / «Тайд»).` : 'Рюкзак уже забит под завязку.',
      costLabel: refillCost === 0 && missing > 0 ? 'В долг (0 ₽)' : `${refillCost} ₽`,
      cost: refillCost,
      maxed: missing <= 0,
    },
    {
      id: 'bat',
      icon: <Hammer className="w-5 h-5 text-[#e69f5c]" />,
      title: `Бита (${batUses}/${maxBatUses})`,
      desc: 'На 4 удара. Нажми [F] рядом с ментом, чтобы оглушить его!',
      costLabel: batUses >= MAX_BAT_USES ? 'Целая' : `${BAT_PRICE} ₽`,
      cost: BAT_PRICE,
      maxed: batUses >= MAX_BAT_USES,
    },
    {
      id: 'semechki',
      icon: <Sparkles className="w-5 h-5 text-[#ffe066]" />,
      title: 'Кулёк семечек',
      desc: 'Полная выносливость и +скорость бега на 18 секунд.',
      costLabel: '180 ₽',
      cost: 180,
    },
    {
      id: 'sneakers',
      icon: <Footprints className="w-5 h-5 text-[#8ce99a]" />,
      title: `Адидасы (${upgrades.sneakersLevel}/3)`,
      desc: 'Ускоряют шаг и рывок — легче уходить от ментов.',
      costLabel: upgrades.sneakersLevel >= 3 ? 'Максимум' : `${sneakerCosts[upgrades.sneakersLevel]} ₽`,
      cost: upgrades.sneakersLevel >= 3 ? Infinity : sneakerCosts[upgrades.sneakersLevel],
      maxed: upgrades.sneakersLevel >= 3,
    },
    {
      id: 'bag',
      icon: <ShoppingBag className="w-5 h-5 text-[#74c0fc]" />,
      title: `Спортивная сумка (${upgrades.bagLevel}/3)`,
      desc: 'Больше пакетиков порошка за один заход (до 16 шт).',
      costLabel: upgrades.bagLevel >= 3 ? 'Максимум' : `${bagCosts[upgrades.bagLevel]} ₽`,
      cost: upgrades.bagLevel >= 3 ? Infinity : bagCosts[upgrades.bagLevel],
      maxed: upgrades.bagLevel >= 3,
    },
    {
      id: 'stealth',
      icon: <ShieldCheck className="w-5 h-5 text-[#e599f7]" />,
      title: `Дедова кепка (${upgrades.stealthLevel}/2)`,
      desc: 'Закладка быстрее, менты хуже тебя замечают.',
      costLabel: upgrades.stealthLevel >= 2 ? 'Максимум' : `${stealthCosts[upgrades.stealthLevel]} ₽`,
      cost: upgrades.stealthLevel >= 2 ? Infinity : stealthCosts[upgrades.stealthLevel],
      maxed: upgrades.stealthLevel >= 2,
    },
    {
      id: 'heart',
      icon: <Heart className="w-5 h-5 text-[#ff6b6b]" />,
      title: 'Отмазка у участкового',
      desc: hearts < maxHearts ? 'Восстанавливает 1 сердечко (попытку отмазаться).' : 'Все отмазки уже на месте.',
      costLabel: '650 ₽',
      cost: 650,
      maxed: hearts >= maxHearts,
    },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-xl bg-[#1b1f26] pixel-border p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#323846] pb-3 mb-4">
          <div>
            <h2 className="font-pixel text-base sm:text-lg text-[#ffe066]">ЛАРЁК «ПРОДУКТЫ 24»</h2>
            <p className="text-xs text-[#c5beae] mt-1">Дядя Валера · Порошок, семечки и чёткая экипировка</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-num text-sm font-bold text-[#ffe066]">
              {cash.toLocaleString('ru-RU')} ₽
            </span>
            <button
              onClick={onClose}
              className="p-1.5 bg-[#2a303c] hover:bg-[#3a4252] text-white cursor-pointer"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {items.map((it) => {
            const affordable = !it.maxed && cash >= it.cost;
            return (
              <button
                key={it.id}
                onClick={() => onBuy(it.id)}
                disabled={it.maxed || !affordable}
                className={`text-left p-3 pixel-border transition-colors flex flex-col justify-between gap-2 ${
                  it.maxed
                    ? 'bg-[#22262e] opacity-60 cursor-default'
                    : affordable
                    ? 'bg-[#252b36] hover:bg-[#2f3745] cursor-pointer'
                    : 'bg-[#20242c] opacity-65 cursor-not-allowed'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">{it.icon}</div>
                  <div>
                    <div className="text-sm font-bold text-[#f4f1ea]">{it.title}</div>
                    <div className="text-[11px] text-[#bcb5a5] leading-snug mt-0.5">{it.desc}</div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      it.maxed ? 'text-[#8e95a2]' : affordable ? 'text-[#ffe066]' : 'text-[#ff8787]'
                    }`}
                  >
                    {it.costLabel}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            onClick={onClose}
            className="pixel-btn bg-[#f0c456] text-[#17191e] font-bold text-sm px-6 py-2 cursor-pointer"
          >
            Выйти во двор
          </button>
        </div>
      </div>
    </div>
  );
};
