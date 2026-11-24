import React, { useEffect, useState } from 'react';
import {
  Tv,
  Smartphone,
  Trophy,
  Sparkles,
  Check,
  ArrowRight,
  Music,
  Users,
  ShieldCheck,
  Zap,
  Crown,
  X,
  Loader2,
} from 'lucide-react';
import { BrandLogo } from '../components/brand/BrandLogo';
import { DesktopDownloadCard } from '../components/billing/DesktopDownloadCard';
import { useAuth } from '../contexts/AuthContext';
import { apiUrl } from '../config/api';
import type { BillingPlan } from '../types';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const FALLBACK_PLANS: BillingPlan[] = [
  {
    id: 'trial',
    name: 'Teste Grátis (3 Dias)',
    description: 'Acesso completo, sem compromisso e sem cartão de crédito.',
    plan_type: 'trial',
    checkout_mode: null,
    price_cents: 0,
    currency: 'BRL',
    billing_interval: 'trial',
    duration_days: 3,
    grace_period_days: 3,
    requires_credit_card: false,
    benefits: [
      'Participantes Ilimitados',
      'Upload ilimitado de músicas próprias',
      'Acesso ao Catálogo Oficial Karaokeijo',
      'Quiz musical com IA e Ranking por Mediana',
    ],
  },
  {
    id: 'single_pass',
    name: 'Passe Festa / Único',
    description: 'Pagamento único com 30 dias de acesso completo. Ideal para eventos avulsos.',
    plan_type: 'one_time',
    checkout_mode: 'payment',
    price_cents: 2990,
    currency: 'BRL',
    billing_interval: 'one_time',
    duration_days: 30,
    grace_period_days: 3,
    requires_credit_card: false,
    benefits: [
      'Participantes Ilimitados',
      'Upload ilimitado de músicas próprias',
      'Acesso ao Catálogo Oficial Karaokeijo',
      'Sem renovação automática — pague só quando usar',
    ],
  },
  {
    id: 'pro_recurring',
    name: 'Plano Clube / Recorrente',
    description: 'Assinatura mensal contínua com renovação automática e carência de 3 dias.',
    plan_type: 'recurring',
    checkout_mode: 'subscription',
    price_cents: 1990,
    currency: 'BRL',
    billing_interval: 'month',
    duration_days: 30,
    grace_period_days: 3,
    requires_credit_card: true,
    benefits: [
      'Participantes Ilimitados',
      'Upload ilimitado de músicas próprias',
      'Acesso ao Catálogo Oficial Karaokeijo',
      'Renovação automática + Portal de faturas',
    ],
  },
];

function formatPriceBRL(cents: number): string {
  if (cents <= 0) return 'Grátis';
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { user, isAuthenticated, startCheckout } = useAuth();
  const [plans, setPlans] = useState<BillingPlan[]>(FALLBACK_PLANS);
  const [checkoutPlanModal, setCheckoutPlanModal] = useState<'single_pass' | 'pro_recurring' | null>(null);
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);

  useEffect(() => {
    fetch(apiUrl('/api/billing/plans'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.plans?.length) {
          setPlans(data.plans);
        }
      })
      .catch(() => {});
  }, []);

  const handlePlanClick = async (plan: BillingPlan) => {
    if (plan.id === 'trial') {
      onNavigate('/register');
      return;
    }

    const planKey = plan.id === 'pro_recurring' ? 'pro_recurring' : 'single_pass';

    if (isAuthenticated && user) {
      setIsStartingCheckout(true);
      try {
        const url = await startCheckout(planKey);
        window.location.href = url;
      } catch (err: any) {
        setCheckoutError(err?.message || 'Erro ao iniciar checkout.');
        setCheckoutPlanModal(planKey);
      } finally {
        setIsStartingCheckout(false);
      }
      return;
    }

    setCheckoutError('');
    setCheckoutPlanModal(planKey);
  };

  const handleDirectLandingCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlanModal) return;
    if (!buyerEmail.trim() || !buyerEmail.includes('@')) {
      setCheckoutError('Informe um e-mail válido para receber seu acesso imediato.');
      return;
    }

    setIsStartingCheckout(true);
    setCheckoutError('');
    try {
      const url = await startCheckout(checkoutPlanModal, buyerEmail.trim(), buyerName.trim() || undefined);
      window.location.href = url;
    } catch (err: any) {
      setCheckoutError(err?.message || 'Não foi possível criar a sessão de checkout.');
      setIsStartingCheckout(false);
    }
  };

  const features = [
    {
      icon: Tv,
      title: 'Player no Telão',
      description:
        'Interface cinematográfica para TV ou projetor com letras LRC sincronizadas, vídeos, áudio HD, pódio e confetes em tempo real.',
      accent: 'from-[#FFC800] to-[#FF8400]',
    },
    {
      icon: Smartphone,
      title: 'Controle pelo Celular',
      description:
        'Sem instalar nenhum app! Cada convidado escaneia seu QR Code para escolher músicas, votar e dar notas direto do navegador.',
      accent: 'from-[#B438DE] to-[#FF8400]',
    },
    {
      icon: Trophy,
      title: 'Ranking Justo (Mediana)',
      description:
        'Sistema anti-sabotagem baseado na mediana das notas dos jurados, com bônus de consenso para quem acertar o tom da galera.',
      accent: 'from-[#FFC800] to-emerald-400',
    },
    {
      icon: Sparkles,
      title: 'Quiz Musical com IA',
      description:
        'Entre uma música e outra no Modo Campeonato, dispute perguntas de velocidade revisadas por IA para virar o placar!',
      accent: 'from-pink-500 to-[#FFC800]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#311752] text-[#F8F5FE] overflow-x-hidden selection:bg-[#FFC800] selection:text-[#311752]">
      {/* Ambient background lights */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 left-1/4 w-[600px] h-[600px] rounded-full bg-[#B438DE]/20 blur-[160px]" />
        <div className="absolute top-1/3 -right-32 w-[500px] h-[500px] rounded-full bg-[#FF8400]/15 blur-[150px]" />
        <div className="absolute bottom-0 left-1/3 w-[550px] h-[450px] rounded-full bg-[#FFC800]/10 blur-[160px]" />
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-40 bg-[#311752]/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <button
            onClick={() => onNavigate('/')}
            className="flex items-center gap-3 cursor-pointer"
          >
            <BrandLogo variant="icon" className="w-10 h-10 border-2 border-[#FFC800]/70 shadow-lg" />
            <div className="text-left">
              <span className="text-lg font-black tracking-wide text-white block leading-none">
                KARAOKEIJO
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FFC800]">
                Show de Karaokê
              </span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#E2D9F3]">
            <a href="#recursos" className="hover:text-[#FFC800] transition-colors">
              Recursos
            </a>
            <a href="#planos" className="hover:text-[#FFC800] transition-colors">
              Planos e Preços
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                onClick={() => onNavigate('/admin')}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-xs sm:text-sm shadow-lg shadow-[#FFC800]/25 transition-transform active:scale-95 cursor-pointer"
              >
                Ir para Meu Painel
              </button>
            ) : (
              <>
                <button
                  onClick={() => onNavigate('/login')}
                  className="px-4 py-2 rounded-xl bg-[#43226D] hover:bg-[#532B87] border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  Entrar
                </button>
                <button
                  onClick={() => onNavigate('/register')}
                  className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-xs sm:text-sm shadow-lg shadow-[#FFC800]/25 transition-transform active:scale-95 cursor-pointer"
                >
                  Testar Grátis
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-20 md:pt-20 md:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 text-center lg:text-left flex flex-col items-center lg:items-start gap-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#43226D] border border-[#FFC800]/40 text-[#FFC800] text-xs font-black uppercase tracking-wider shadow-lg">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>3 dias grátis • Sem cartão de crédito</span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-[1.08] tracking-tight">
              Transforme qualquer festa em um{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFC800] via-[#FFD93D] to-[#FF8400] karaoke-glow-yellow">
                show de Karaokê
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#E2D9F3] max-w-2xl leading-relaxed">
              Participantes ilimitados, sincronização instantânea pelo celular via QR Code,
              letras sincronizadas no telão, votação ao vivo e Quiz Musical com IA. Tudo pronto em
              menos de 2 minutos.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto pt-2">
              <button
                onClick={() => onNavigate('/register')}
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-base shadow-2xl shadow-[#FFC800]/30 flex items-center justify-center gap-2.5 transition-transform active:scale-95 cursor-pointer"
              >
                <span>Testar Grátis por 3 Dias</span>
                <ArrowRight className="w-5 h-5 stroke-[2.8]" />
              </button>

              <a
                href="#planos"
                className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-[#43226D] hover:bg-[#532B87] border-2 border-[#FFC800]/40 hover:border-[#FFC800] text-white font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
              >
                <span>Ver Planos</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-[#E2D9F3]/85 font-bold pt-2">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#FFC800]" /> Participantes ilimitados
              </span>
              <span className="flex items-center gap-1.5">
                <Music className="w-4 h-4 text-[#FF8400]" /> Catálogo oficial + uploads próprios
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> Web + App Desktop nativo
              </span>
            </div>
          </div>

          {/* Hero Visual Card */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-md p-6 sm:p-8 rounded-3xl bg-[#43226D]/95 border-2 border-[#FFC800]/50 box-glow-yellow shadow-2xl flex flex-col items-center text-center gap-5">
              <BrandLogo
                variant="horizontal"
                className="w-64 sm:w-72 h-auto animate-float-gentle drop-shadow-[0_12px_30px_rgba(255,200,0,0.35)]"
              />

              <div className="w-full p-4 rounded-2xl bg-[#311752]/90 border border-[#B438DE]/40 text-left space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] font-black uppercase text-[10px]">
                    No Palco Agora
                  </span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    Ao vivo
                  </span>
                </div>
                <p className="font-black text-white text-lg">Evidências — Chitãozinho &amp; Xororó</p>
                <p className="text-xs text-[#FFC800] font-mono">
                  ♪ E nessa loucura de dizer que não te quero... ♪
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 w-full text-center">
                <div className="p-3 rounded-2xl bg-[#311752]/80 border border-white/10">
                  <div className="text-lg font-black text-[#FFC800]">∞</div>
                  <div className="text-[11px] text-[#E2D9F3] font-bold">Cantores</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#311752]/80 border border-white/10">
                  <div className="text-lg font-black text-[#FF8400]">QR</div>
                  <div className="text-[11px] text-[#E2D9F3] font-bold">Sem App</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#311752]/80 border border-white/10">
                  <div className="text-lg font-black text-emerald-400">IA</div>
                  <div className="text-[11px] text-[#E2D9F3] font-bold">Quiz Musical</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DOWNLOAD DESKTOP SECTION (liberado imediatamente para usuários cadastrados: trial ou pagantes) */}
      {isAuthenticated && user && user.subscription_status !== 'expired' && (
        <section id="download" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pb-8">
          <DesktopDownloadCard
            title={`Olá, ${user.full_name}! Baixe a interface Desktop ou use na Web`}
            subtitle="Seu acesso já está liberado tanto no período promocional quanto nos planos pagos. Escolha Windows ou Linux para instalar o Player nativo."
          />
        </section>
      )}

      {/* FEATURES SECTION */}
      <section id="recursos" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-black uppercase tracking-widest text-[#FFC800]">
            Feito para animar a noite inteira
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-white mt-2">
            Tudo o que seu karaokê precisa em um só lugar
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="p-6 rounded-3xl bg-[#43226D]/85 border border-white/10 hover:border-[#FFC800]/50 transition-all shadow-xl flex flex-col gap-4 group"
              >
                <div
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${feat.accent} text-[#311752] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform`}
                >
                  <Icon className="w-6 h-6 stroke-[2.4]" />
                </div>
                <h3 className="text-lg font-black text-white">{feat.title}</h3>
                <p className="text-sm text-[#E2D9F3]/90 leading-relaxed">{feat.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* PRICING SECTION */}
      <section id="planos" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-16 pb-24">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-black uppercase tracking-widest text-[#FFC800]">
            Planos transparentes
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-white mt-2">
            Escolha como quer fazer o seu show
          </h2>
          <p className="text-sm sm:text-base text-[#E2D9F3] mt-3">
            Todos os planos incluem <strong className="text-[#FFC800]">participantes ilimitados</strong>,
            upload de músicas próprias e acesso ao catálogo oficial Karaokeijo.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const isHighlighted = plan.id === 'pro_recurring';
            const displayName =
              plan.id === 'single_pass'
                ? 'Passe Festa / Único'
                : plan.id === 'pro_recurring'
                ? 'Plano Clube / Recorrente'
                : 'Teste Grátis (3 Dias)';

            return (
              <div
                key={plan.id}
                className={`relative p-7 rounded-3xl flex flex-col justify-between transition-transform hover:-translate-y-1 ${
                  isHighlighted
                    ? 'bg-gradient-to-b from-[#532B87] to-[#43226D] border-2 border-[#FFC800] box-glow-yellow shadow-2xl'
                    : 'bg-[#43226D]/90 border border-white/15 shadow-xl'
                }`}
              >
                {isHighlighted && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg whitespace-nowrap">
                    <Crown className="w-3.5 h-3.5" />
                    <span>Mais Popular</span>
                  </div>
                )}

                <div>
                  <h3 className="text-xl font-black text-white">{displayName}</h3>
                  <p className="text-xs text-[#E2D9F3]/85 mt-1.5 min-h-[36px]">{plan.description}</p>

                  <div className="mt-6 mb-6 pb-6 border-b border-white/10">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-4xl font-black text-[#FFC800]">
                        {formatPriceBRL(plan.price_cents)}
                      </span>
                      {plan.id === 'pro_recurring' && (
                        <span className="text-xs font-bold text-[#E2D9F3]">/mês</span>
                      )}
                      {plan.id === 'single_pass' && (
                        <span className="text-xs font-bold text-[#E2D9F3]">/30 dias</span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#E2D9F3]/75 mt-1 font-semibold">
                      {plan.id === 'trial'
                        ? 'Sem compromisso • Ativação imediata'
                        : plan.id === 'single_pass'
                        ? 'Pagamento único • Sem renovação automática'
                        : 'Renovação automática • Cancele quando quiser'}
                    </p>
                  </div>

                  <ul className="space-y-3 mb-8">
                    {plan.benefits.map((benefit, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-[#F8F5FE]">
                        <span className="mt-0.5 p-0.5 rounded-full bg-[#FFC800]/20 text-[#FFC800] shrink-0">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => handlePlanClick(plan)}
                  disabled={isStartingCheckout}
                  className={`w-full py-3.5 px-5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer ${
                    isHighlighted
                      ? 'bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] shadow-xl shadow-[#FFC800]/25'
                      : 'bg-[#311752] hover:bg-[#532B87] border border-[#FFC800]/50 text-[#FFC800]'
                  }`}
                >
                  <span>
                    {plan.id === 'trial'
                      ? 'Começar 3 Dias Grátis'
                      : plan.id === 'single_pass'
                      ? 'Comprar Passe 30 Dias'
                      : 'Assinar Plano Clube'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#271142]/80 py-8 text-center text-xs text-[#E2D9F3]/70">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BrandLogo variant="icon" className="w-6 h-6" />
            <span className="font-black text-white">Karaokeijo</span>
            <span>• Todos os direitos reservados</span>
          </div>
          <span>3 dias de carência garantidos em todas as assinaturas.</span>
        </div>
      </footer>

      {/* Direct Checkout Email Modal (Landing Page) */}
      {checkoutPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="relative w-full max-w-md p-6 sm:p-7 rounded-3xl bg-[#43226D] border-2 border-[#FFC800]/50 shadow-2xl">
            <button
              onClick={() => setCheckoutPlanModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-[#311752] text-[#E2D9F3] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-xl font-black text-white">
              {checkoutPlanModal === 'pro_recurring' ? 'Assinar Plano Clube' : 'Comprar Passe Festa (30 dias)'}
            </h3>
            <p className="text-xs text-[#E2D9F3] mt-1">
              Informe seu e-mail para liberar sua conta automaticamente assim que o pagamento for confirmado.
            </p>

            <form onSubmit={handleDirectLandingCheckout} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#FFC800] mb-1">Seu nome</label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ex: Maria Silva"
                  className="w-full px-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#FFC800] mb-1">Seu e-mail *</label>
                <input
                  type="email"
                  required
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full px-4 py-3 rounded-xl bg-[#311752] border border-white/15 focus:border-[#FFC800] focus:outline-none text-white text-sm"
                  autoFocus
                />
              </div>

              {checkoutError && (
                <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold">
                  {checkoutError}
                </div>
              )}

              <button
                type="submit"
                disabled={isStartingCheckout}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFC800] to-[#FF8400] hover:brightness-110 text-[#311752] font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
              >
                {isStartingCheckout ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Redirecionando ao Checkout...</span>
                  </>
                ) : (
                  <>
                    <span>Ir para Pagamento Seguro</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
