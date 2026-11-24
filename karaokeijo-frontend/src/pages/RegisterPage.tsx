import React, { useState } from 'react';
import {
  UserPlus,
  User,
  Mail,
  Lock,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  Globe,
  ArrowRight,
} from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { DesktopDownloadCard } from '../components/billing/DesktopDownloadCard';
import { useAuth } from '../contexts/AuthContext';
import type { AuthUser } from '../types';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onNavigate }) => {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeredUser, setRegisteredUser] = useState<AuthUser | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Informe seu nome completo.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas informadas não conferem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const createdUser = await register(fullName, email, password);
      setRegisteredUser(createdUser);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível concluir o cadastro.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Etapa pós-cadastro: oferece uso imediato na Web ou download da interface Desktop (Windows / Linux)
  if (registeredUser) {
    return (
      <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex flex-col items-center justify-center p-4 py-10 relative overflow-hidden">
        <div className="absolute -top-24 left-1/4 w-96 h-96 bg-[#B438DE]/20 rounded-full blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-24 right-1/4 w-96 h-96 bg-[#FFC800]/15 rounded-full blur-[130px] pointer-events-none" />

        <div className="relative z-10 w-full max-w-3xl space-y-6">
          <div className="p-7 sm:p-8 rounded-3xl bg-[#43226D] border-2 border-emerald-400/50 shadow-2xl text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] text-xs font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" /> Período Promocional Ativo • {registeredUser.days_remaining || 3} Dias Grátis
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-white">
                Bem-vindo(a), {registeredUser.full_name}! 🎉
              </h1>
              <p className="text-sm text-[#E2D9F3] max-w-xl mx-auto">
                Sua conta já está liberada! Você pode começar agora mesmo pelo navegador Web ou baixar
                a interface Desktop nativa (Windows / Linux) usando o mesmo e-mail e senha.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-md pt-2">
              <button
                onClick={() => onNavigate('/admin')}
                className="w-full sm:flex-1 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm shadow-xl shadow-[#FFC800]/25 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer"
              >
                <Globe className="w-4 h-4 stroke-[2.5]" />
                <span>Usar na Web Agora</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          <DesktopDownloadCard
            title="Prefere o App Desktop? Baixe para Windows ou Linux"
            subtitle="Ideal para conectar na TV/projetor sem bloqueios de autoplay. Após instalar, entre com o e-mail e senha que você acabou de cadastrar."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute -top-24 left-1/4 w-96 h-96 bg-[#B438DE]/20 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute -bottom-24 right-1/4 w-96 h-96 bg-[#FFC800]/15 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        <button
          onClick={() => onNavigate('/')}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#E2D9F3] hover:text-[#FFC800] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para início</span>
        </button>

        <div className="p-7 sm:p-8 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/40 box-glow-yellow shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandLogo variant="icon" className="w-16 h-16 border-2 border-[#FFC800] shadow-xl mb-3" />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] text-[10px] font-black uppercase tracking-wider mb-2">
              <Sparkles className="w-3 h-3" /> 3 Dias Grátis Sem Cartão
            </span>
            <h1 className="text-2xl font-black text-white">Criar conta no Karaokeijo</h1>
            <p className="text-xs text-[#E2D9F3] mt-1">
              Comece agora com participantes ilimitados e catálogo oficial liberado
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1">Nome completo</label>
              <div className="relative">
                <User className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1">Senha (mín. 6 caracteres)</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Crie uma senha forte"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#FFC800] mb-1">Confirmar senha</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#E2D9F3]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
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
              className="w-full py-3.5 mt-2 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm shadow-xl shadow-[#FFC800]/25 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Criando conta...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>Ativar 3 Dias Grátis</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 text-center text-xs text-[#E2D9F3]">
            Já possui conta?{' '}
            <button
              onClick={() => onNavigate('/login')}
              className="text-[#FFC800] hover:underline font-black cursor-pointer"
            >
              Fazer login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
