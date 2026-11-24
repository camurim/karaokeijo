import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ArrowRight, Sparkles, RefreshCw } from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { DesktopDownloadCard } from '../components/billing/DesktopDownloadCard';
import { useAuth } from '../contexts/AuthContext';

interface CheckoutSuccessPageProps {
  onNavigate: (path: string) => void;
}

export const CheckoutSuccessPage: React.FC<CheckoutSuccessPageProps> = ({ onNavigate }) => {
  const { user, refreshMe, isAuthenticated } = useAuth();
  const [attempts, setAttempts] = useState(0);
  const [confirmed, setConfirmed] = useState(user?.subscription_status === 'active');

  useEffect(() => {
    if (confirmed || !isAuthenticated) return;

    const timer = window.setInterval(async () => {
      const updated = await refreshMe();
      setAttempts((n) => n + 1);
      if (updated?.subscription_status === 'active') {
        setConfirmed(true);
        window.clearInterval(timer);
      }
    }, 2000);

    // Primeira checagem imediata
    refreshMe().then((updated) => {
      if (updated?.subscription_status === 'active') {
        setConfirmed(true);
        window.clearInterval(timer);
      }
    });

    return () => window.clearInterval(timer);
  }, [confirmed, isAuthenticated, refreshMe]);

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-[#FFC800]/15 rounded-full blur-[150px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-2xl p-7 sm:p-10 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/60 box-glow-yellow shadow-2xl text-center flex flex-col items-center gap-5">
        <BrandLogo variant="icon" className="w-16 h-16 border-2 border-[#FFC800] shadow-lg" />

        {confirmed ? (
          <>
            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center animate-bounce">
              <CheckCircle2 className="w-11 h-11 text-emerald-400" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" /> Assinatura Ativada
              </span>
              <h1 className="text-3xl font-black text-white">Pagamento Confirmado! 🎉</h1>
              <p className="text-sm text-[#E2D9F3]">
                Seu acesso completo ao Karaokeijo já está liberado na Web e no App Desktop. Prepare o microfone e comece o show!
              </p>
            </div>
            <button
              onClick={() => onNavigate('/admin')}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-base shadow-xl shadow-[#FFC800]/30 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer"
            >
              <span>Acessar Meu Painel Agora</span>
              <ArrowRight className="w-5 h-5 stroke-[2.6]" />
            </button>
            <div className="w-full pt-2 text-left">
              <DesktopDownloadCard
                compact
                title="Baixar Interface Desktop (Windows / Linux)"
                subtitle="Use na TV/projetor com autoplay nativo ou continue no navegador Web."
              />
            </div>
          </>
        ) : !isAuthenticated ? (
          <>
            <div className="w-16 h-16 rounded-full bg-[#FFC800]/20 border-2 border-[#FFC800] flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-[#FFC800]" />
            </div>
            <h1 className="text-2xl font-black text-white">Checkout Concluído!</h1>
            <p className="text-sm text-[#E2D9F3]">
              Seu pagamento foi recebido. Faça login com o e-mail usado na compra para acessar seu painel.
            </p>
            <button
              onClick={() => onNavigate('/login')}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Entrar na Minha Conta</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-[#311752] border-2 border-[#FFC800]/60 flex items-center justify-center">
              <Loader2 className="w-9 h-9 text-[#FFC800] animate-spin" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-black text-white">Confirmando seu pagamento...</h1>
              <p className="text-sm text-[#E2D9F3]">
                Aguardando a confirmação automática do gateway de pagamento. Isso leva apenas alguns segundos.
              </p>
              <p className="text-xs text-[#E2D9F3]/60 font-mono">
                Verificação #{attempts + 1} em andamento...
              </p>
            </div>
            {attempts >= 5 && (
              <div className="flex flex-col sm:flex-row gap-3 w-full pt-2">
                <button
                  onClick={() => refreshMe()}
                  className="flex-1 py-3 rounded-xl bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Verificar Agora</span>
                </button>
                <button
                  onClick={() => onNavigate('/admin')}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] font-black text-xs cursor-pointer"
                >
                  Acessar Meu Painel Agora
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
