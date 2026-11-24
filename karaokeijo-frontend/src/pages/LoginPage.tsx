import React, { useState } from 'react';
import {
  LogIn,
  Mail,
  Lock,
  ArrowLeft,
  Loader2,
  AlertCircle,
  ExternalLink,
  Settings,
  Server,
  Check,
} from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { isTauri } from '../utils/platform';
import {
  DEFAULT_LOCAL_SERVER_URL,
  DEFAULT_SAAS_SERVER_URL,
  PUBLIC_WEB_URL,
  getServerUrl,
  setServerUrl,
} from '../config/api';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onNavigate }) => {
  const { login } = useAuth();
  const isDesktopApp = isTauri();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Configurações avançadas de servidor no Desktop (para alternar SaaS <-> Servidor Local / Modo Caseiro)
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverInput, setServerInput] = useState(() => getServerUrl());
  const [serverSaved, setServerSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }
    if (!password) {
      setError('Informe sua senha.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.subscription_status === 'expired' && !user.is_superadmin) {
        onNavigate('/billing/renew');
      } else if (isDesktopApp) {
        onNavigate('/hub');
      } else {
        onNavigate('/admin');
      }
    } catch (err: any) {
      setError(err?.message || 'E-mail ou senha incorretos.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplyServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const effective = setServerUrl(serverInput);
    setServerInput(effective);
    setServerSaved(true);
    setTimeout(() => setServerSaved(false), 1200);
  };

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-[#B438DE]/20 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute -bottom-24 right-1/4 w-96 h-96 bg-[#FF8400]/15 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        {!isDesktopApp && (
          <button
            onClick={() => onNavigate('/')}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#E2D9F3] hover:text-[#FFC800] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para início</span>
          </button>
        )}

        <div className="p-7 sm:p-8 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/40 box-glow-yellow shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo variant="icon" className="w-16 h-16 border-2 border-[#FFC800] shadow-xl mb-3" />
            <h1 className="text-2xl font-black text-white">
              {isDesktopApp ? 'Karaokeijo Desktop' : 'Entrar no Karaokeijo'}
            </h1>
            <p className="text-xs text-[#E2D9F3] mt-1">
              {isDesktopApp
                ? 'Faça login com sua conta de assinante para abrir o Telão e gerenciar festas'
                : 'Acesse seu painel para gerenciar músicas, QR Codes e festas'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1.5">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1.5">Senha</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm shadow-xl shadow-[#FFC800]/25 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Entrando...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 stroke-[2.5]" />
                  <span>Entrar</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 text-center text-xs text-[#E2D9F3]">
            {isDesktopApp ? (
              <a
                href={`${PUBLIC_WEB_URL}/register`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#FFC800] hover:underline font-black"
              >
                <span>Criar conta / Assinar no site</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <>
                Ainda não tem conta?{' '}
                <button
                  onClick={() => onNavigate('/register')}
                  className="text-[#FFC800] hover:underline font-black cursor-pointer"
                >
                  Testar grátis por 3 dias
                </button>
              </>
            )}
          </div>

          {/* Configurações Avançadas de Servidor (exclusivo Desktop Tauri) */}
          {isDesktopApp && (
            <div className="mt-4 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#E2D9F3]/70 hover:text-[#FFC800] transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>
                  {showServerConfig
                    ? 'Ocultar configurações de servidor'
                    : 'Configurações avançadas (Servidor Local / Modo Caseiro)'}
                </span>
              </button>

              {showServerConfig && (
                <form
                  onSubmit={handleApplyServerUrl}
                  className="mt-3 p-3.5 rounded-2xl bg-[#311752]/90 border border-white/10 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFC800]">
                    <Server className="w-3.5 h-3.5" />
                    <span>Endereço do Servidor (SERVER_URL)</span>
                  </div>
                  <input
                    type="text"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="http://192.168.1.50:8000"
                    className="w-full px-3 py-2 rounded-xl bg-[#43226D] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-xs font-mono"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setServerInput(DEFAULT_SAAS_SERVER_URL)}
                        className="px-2 py-1 rounded-lg bg-[#43226D] text-[10px] font-bold text-[#E2D9F3] hover:text-white cursor-pointer"
                      >
                        Nuvem SaaS
                      </button>
                      <button
                        type="button"
                        onClick={() => setServerInput(DEFAULT_LOCAL_SERVER_URL)}
                        className="px-2 py-1 rounded-lg bg-[#43226D] text-[10px] font-bold text-[#E2D9F3] hover:text-white cursor-pointer"
                      >
                        Local
                      </button>
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#FFC800] text-[#311752] text-[11px] font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{serverSaved ? 'Conectando...' : 'Conectar'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
