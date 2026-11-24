import React, { useState } from 'react';
import {
  Tv,
  ShieldCheck,
  LogOut,
  Settings,
  Server,
  Sparkles,
  Check,
  RotateCcw,
  X,
  Lock,
} from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { SubscriptionBanner } from '../components/billing/SubscriptionBanner';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_LOCAL_SERVER_URL,
  DEFAULT_SAAS_SERVER_URL,
  getServerUrl,
  setServerUrl,
} from '../config/api';

interface DesktopHubPageProps {
  onNavigate: (path: string) => void;
}

export const DesktopHubPage: React.FC<DesktopHubPageProps> = ({ onNavigate }) => {
  const { appMode, user, logout } = useAuth();
  const [isServerModalOpen, setIsServerModalOpen] = useState(false);
  const [serverInput, setServerInput] = useState(() => getServerUrl());
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleSaveServer = (e: React.FormEvent) => {
    e.preventDefault();
    const effective = setServerUrl(serverInput);
    setServerInput(effective);
    setSavedFeedback(true);
    setTimeout(() => {
      setSavedFeedback(false);
      setIsServerModalOpen(false);
    }, 500);
  };

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex flex-col relative overflow-hidden">
      <SubscriptionBanner onRenewClick={() => onNavigate('/billing/renew')} />

      {/* Ambient glows */}
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-[#B438DE]/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute -bottom-24 right-1/4 w-96 h-96 bg-[#FFC800]/15 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Desktop Bar */}
      <header className="relative z-10 w-full max-w-4xl mx-auto px-6 pt-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo variant="icon" className="w-10 h-10 border-2 border-[#FFC800]/70 shadow-md" />
          <div>
            <h1 className="text-base font-black text-white leading-tight">Karaokeijo Desktop</h1>
            <p className="text-[11px] font-bold text-[#E2D9F3]/80">
              {appMode === 'saas'
                ? `${user?.full_name || 'Assinante'} • ${user?.email || ''}`
                : 'Modo Caseiro Local'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setServerInput(getServerUrl());
              setIsServerModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-[#43226D] hover:bg-[#532B87] border border-white/15 text-xs font-bold text-[#E2D9F3] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            title={`Servidor atual: ${getServerUrl()}`}
          >
            <Settings className="w-4 h-4 text-[#FFC800]" />
            <span className="hidden sm:inline">Servidor</span>
          </button>

          {appMode === 'saas' && (
            <button
              onClick={() => {
                logout();
                onNavigate('/login');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#43226D] hover:bg-red-500/20 border border-white/15 hover:border-red-400/50 text-xs font-bold text-red-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair / Trocar Conta</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Selection Hub */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10 max-w-4xl mx-auto w-full">
        <div className="text-center mb-10">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#43226D] border border-[#FFC800]/40 text-[#FFC800] text-[11px] font-black uppercase tracking-wider mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            {appMode === 'saas' ? 'Conta Conectada' : 'Modo Local'}
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-white">
            Como deseja usar este computador?
          </h2>
          <p className="text-sm text-[#E2D9F3] mt-2">
            Escolha entre exibir o Telão do Karaokê ou abrir o Painel de Gestão da Festa.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
          {/* Card 1: Abrir Telão (Player) */}
          <button
            onClick={() => onNavigate('/player')}
            className="group p-8 rounded-3xl bg-gradient-to-b from-[#532B87] to-[#43226D] border-2 border-[#FFC800]/70 hover:border-[#FFC800] box-glow-yellow shadow-2xl text-left flex flex-col justify-between gap-6 transition-all hover:-translate-y-1 cursor-pointer"
          >
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FFC800] to-[#FF8400] text-[#311752] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <Tv className="w-8 h-8 stroke-[2.4]" />
            </div>

            <div>
              <h3 className="text-2xl font-black text-white">Abrir Telão (Player)</h3>
              <p className="text-sm text-[#E2D9F3] mt-1.5 leading-relaxed">
                Reprodução nativa sem bloqueios de autoplay, letras sincronizadas, QR Codes e pódio.
                Pressione <strong className="text-[#FFC800]">F11</strong> para Tela Cheia nativa.
              </p>
            </div>

            <span className="inline-flex items-center justify-center w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] font-black text-sm shadow-lg">
              Iniciar Telão Agora
            </span>
          </button>

          {/* Card 2: Gerenciar Festa (Admin) */}
          <button
            onClick={() => onNavigate('/admin')}
            className="group p-8 rounded-3xl bg-[#43226D]/90 border-2 border-white/15 hover:border-[#FF8400]/70 shadow-2xl text-left flex flex-col justify-between gap-6 transition-all hover:-translate-y-1 cursor-pointer"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#311752] border border-[#FF8400]/50 text-[#FF8400] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <ShieldCheck className="w-8 h-8 stroke-[2.2]" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-2xl font-black text-white">Gerenciar Festa (Admin)</h3>
                {appMode === 'home' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] text-[10px] font-black uppercase">
                    <Lock className="w-3 h-3" /> PIN
                  </span>
                )}
              </div>
              <p className="text-sm text-[#E2D9F3] mt-1.5 leading-relaxed">
                Cadastre participantes, gere QR Codes, faça upload de músicas e controle o modo
                Campeonato ou Quiz.
              </p>
            </div>

            <span className="inline-flex items-center justify-center w-full py-3.5 rounded-2xl bg-[#311752] group-hover:bg-[#532B87] border border-[#FFC800]/40 text-[#FFC800] font-black text-sm transition-colors">
              Abrir Painel Administrativo
            </span>
          </button>
        </div>

        <p className="mt-8 text-[11px] text-[#E2D9F3]/60 font-mono">
          Servidor conectado: {getServerUrl()} ({appMode.toUpperCase()})
        </p>
      </main>

      {/* Modal de Configurações Avançadas de Servidor */}
      {isServerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="relative w-full max-w-md p-6 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/50 shadow-2xl">
            <button
              onClick={() => setIsServerModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-[#311752] text-[#E2D9F3] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-[#FFC800]/20 border border-[#FFC800]/40 text-[#FFC800]">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Configuração de Servidor</h3>
                <p className="text-xs text-[#E2D9F3]">
                  Alterne entre a nuvem SaaS ou um servidor local (Modo Caseiro)
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveServer} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#FFC800] mb-1.5">
                  URL do Servidor (SERVER_URL)
                </label>
                <input
                  type="text"
                  value={serverInput}
                  onChange={(e) => setServerInput(e.target.value)}
                  placeholder="http://192.168.1.50:8000"
                  className="w-full px-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm font-mono"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setServerInput(DEFAULT_SAAS_SERVER_URL)}
                  className="px-3 py-1.5 rounded-lg bg-[#311752] border border-white/15 hover:border-[#FFC800] text-[11px] font-bold text-[#E2D9F3] cursor-pointer"
                >
                  Nuvem SaaS
                </button>
                <button
                  type="button"
                  onClick={() => setServerInput(DEFAULT_LOCAL_SERVER_URL)}
                  className="px-3 py-1.5 rounded-lg bg-[#311752] border border-white/15 hover:border-[#FFC800] text-[11px] font-bold text-[#E2D9F3] cursor-pointer"
                >
                  Local ({DEFAULT_LOCAL_SERVER_URL})
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setServerInput(setServerUrl(''))}
                  className="px-3.5 py-2.5 rounded-xl bg-[#311752] border border-white/15 text-[#E2D9F3] hover:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Padrão</span>
                </button>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{savedFeedback ? 'Conectando...' : 'Salvar e Reconectar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
