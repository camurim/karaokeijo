import React from 'react';
import { AlertTriangle, Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface SubscriptionBannerProps {
  onRenewClick: () => void;
}

export const SubscriptionBanner: React.FC<SubscriptionBannerProps> = ({ onRenewClick }) => {
  const { appMode, user, graceWarningActive } = useAuth();

  if (appMode !== 'saas' || !user || user.is_superadmin) {
    return null;
  }

  const isGrace = user.subscription_status === 'grace_period' || user.in_grace_period || graceWarningActive;
  const isTrialing = user.subscription_status === 'trialing';

  if (isGrace) {
    return (
      <div className="w-full px-4 sm:px-6 py-3 bg-gradient-to-r from-[#FF8400] to-[#F57200] text-[#311752] border-b border-white/20 shadow-lg">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-black">
            <AlertTriangle className="w-5 h-5 shrink-0 stroke-[2.6]" />
            <span>
              Sua assinatura venceu! Você está no período de carência de{' '}
              {user.grace_days_remaining || 3} {user.grace_days_remaining === 1 ? 'dia' : 'dias'}.
              Renove para evitar o bloqueio.
            </span>
          </div>
          <button
            onClick={onRenewClick}
            className="px-4 py-1.5 rounded-xl bg-[#311752] hover:bg-[#43226D] text-[#FFC800] font-black text-xs flex items-center gap-1.5 shadow transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <span>Renovar Agora</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (isTrialing) {
    const days = Math.max(0, user.days_remaining);
    return (
      <div className="w-full px-4 sm:px-6 py-2.5 bg-[#43226D] border-b border-[#FFC800]/30 text-[#F8F5FE]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
            <Sparkles className="w-4 h-4 text-[#FFC800] shrink-0" />
            <span>
              Período de experiência:{' '}
              <strong className="text-[#FFC800]">
                {days === 1 ? 'resta 1 dia' : `restam ${days} dias`}
              </strong>
              . Assine agora para não interromper suas festas.
            </span>
          </div>
          <button
            onClick={onRenewClick}
            className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-xs flex items-center gap-1.5 shadow transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <span>Ver Planos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
