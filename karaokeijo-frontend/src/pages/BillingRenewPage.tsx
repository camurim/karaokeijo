import React, { useState } from 'react';
import { AlertTriangle, CreditCard, Crown, ArrowRight, Loader2, LogOut, ExternalLink } from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { useAuth } from '../contexts/AuthContext';

interface BillingRenewPageProps {
  onNavigate: (path: string) => void;
}

export const BillingRenewPage: React.FC<BillingRenewPageProps> = ({ onNavigate }) => {
  const { user, startCheckout, openCustomerPortal, logout } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleRenew = async (planId: 'single_pass' | 'pro_recurring') => {
    setLoadingPlan(planId);
    setError('');
    try {
      const url = await startCheckout(planId);
      window.location.href = url;
    } catch (err: any) {
      setError(err?.message || 'Erro ao gerar link de renovação.');
      setLoadingPlan(null);
    }
  };

  const handlePortal = async () => {
    setLoadingPlan('portal');
    setError('');
    try {
      await openCustomerPortal();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível abrir o portal de faturas.');
      setLoadingPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl p-7 sm:p-10 rounded-3xl bg-[#43226D] border-2 border-[#FF8400]/60 shadow-2xl">
        <div className="flex flex-col items-center text-center gap-3 mb-8">
          <BrandLogo variant="icon" className="w-14 h-14 border-2 border-[#FFC800]" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/20 border border-red-400/50 text-red-200 text-xs font-black uppercase tracking-wider">
            <AlertTriangle className="w-3.5 h-3.5" /> Assinatura Expirada
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Renove para voltar ao palco! 🎤
          </h1>
          <p className="text-sm text-[#E2D9F3] max-w-lg">
            Olá, <strong className="text-white">{user?.full_name || 'Assinante'}</strong>. Seu período de
            teste ou assinatura terminou (incluindo os 3 dias de carência). Seus dados e músicas
            estão preservados — escolha um plano para liberar o painel imediatamente.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold text-center">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-6 rounded-2xl bg-[#311752] border border-white/15 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-lg font-black text-white">Passe Festa / Único</h3>
              <p className="text-xs text-[#E2D9F3]/80 mt-1">
                30 dias de acesso completo sem renovação automática.
              </p>
              <div className="text-3xl font-black text-[#FFC800] mt-4">R$ 29,90</div>
            </div>
            <button
              onClick={() => handleRenew('single_pass')}
              disabled={loadingPlan !== null}
              className="w-full py-3 rounded-xl bg-[#43226D] hover:bg-[#532B87] border border-[#FFC800]/60 text-[#FFC800] font-black text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loadingPlan === 'single_pass' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Comprar Passe 30 Dias</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          <div className="p-6 rounded-2xl bg-gradient-to-b from-[#532B87] to-[#311752] border-2 border-[#FFC800] flex flex-col justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFC800] text-[#311752] text-[10px] font-black uppercase mb-2">
                <Crown className="w-3 h-3" /> Melhor Custo-Benefício
              </span>
              <h3 className="text-lg font-black text-white">Plano Clube Mensal</h3>
              <p className="text-xs text-[#E2D9F3]/90 mt-1">
                Acesso contínuo, renovação automática e 3 dias de carência.
              </p>
              <div className="text-3xl font-black text-[#FFC800] mt-3">
                R$ 19,90 <span className="text-xs font-bold text-[#E2D9F3]">/mês</span>
              </div>
            </div>
            <button
              onClick={() => handleRenew('pro_recurring')}
              disabled={loadingPlan !== null}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
            >
              {loadingPlan === 'pro_recurring' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Assinar Agora</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={handlePortal}
            disabled={loadingPlan !== null}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#E2D9F3] hover:text-[#FFC800] transition-colors cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Gerenciar cartão e faturas</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              logout();
              onNavigate('/login');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-red-300 hover:text-red-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair da conta</span>
          </button>
        </div>
      </div>
    </div>
  );
};
