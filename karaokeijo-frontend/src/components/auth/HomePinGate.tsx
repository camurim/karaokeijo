import React, { useState } from 'react';
import { Lock, ShieldCheck, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '../brand/BrandLogo';
import { useAuth } from '../../contexts/AuthContext';

interface HomePinGateProps {
  onBackToPlayer: () => void;
}

export const HomePinGate: React.FC<HomePinGateProps> = ({ onBackToPlayer }) => {
  const { verifyHomePin } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsChecking(true);
    const result = await verifyHomePin(pin);
    setIsChecking(false);
    if (!result.ok) {
      setError(result.error || 'PIN incorreto.');
    }
  };

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex items-center justify-center p-4">
      <div className="w-full max-w-md p-7 sm:p-8 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/50 box-glow-yellow shadow-2xl">
        <button
          onClick={onBackToPlayer}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#E2D9F3] hover:text-[#FFC800] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para o Telão</span>
        </button>

        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo variant="icon" className="w-14 h-14 border-2 border-[#FFC800] mb-3" />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] text-[10px] font-black uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3.5 h-3.5" /> Modo Caseiro Protegido
          </span>
          <h1 className="text-2xl font-black text-white">PIN Administrativo</h1>
          <p className="text-xs text-[#E2D9F3] mt-1">
            Digite o PIN configurado em <code className="text-[#FFC800]">HOME_MODE_SECRET_PIN</code>{' '}
            para liberar o painel nesta sessão.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Lock className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Digite o PIN local"
              className="w-full pl-10 pr-4 py-3.5 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-center tracking-[0.25em] font-mono text-base"
              autoFocus
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isChecking}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isChecking ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Validando PIN...</span>
              </>
            ) : (
              <span>Desbloquear Painel Admin</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
