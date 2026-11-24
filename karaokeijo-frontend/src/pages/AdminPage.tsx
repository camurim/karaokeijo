import React, { useState, useEffect } from 'react';
import { Tv, Smartphone, QrCode, Music, Trophy, HelpCircle, UploadCloud, CreditCard, LogOut, Lock, Download, X } from 'lucide-react';
import { MatchControlSection } from '../components/admin/MatchControlSection';
import { ParticipantManagerSection } from '../components/admin/ParticipantManagerSection';
import { TrackManagerSection } from '../components/admin/TrackManagerSection';
import { QuizManagerSection } from '../components/admin/QuizManagerSection';
import { QRCodeModal } from '../components/admin/QRCodeModal';
import { MediaUploadModal } from '../components/admin/MediaUploadModal';
import { BrandLogo } from '../components/brand/BrandLogo';
import { SubscriptionBanner } from '../components/billing/SubscriptionBanner';
import { DesktopDownloadCard } from '../components/billing/DesktopDownloadCard';
import { useAuth } from '../contexts/AuthContext';
import { isTauri } from '../utils/platform';
import { useKaraokeWebSocket } from '../hooks/useKaraokeWebSocket';
import type { Participant } from '../types';

type AdminTab = 'match' | 'quiz' | 'participants' | 'tracks';

interface AdminPageProps {
  onNavigate?: (path: string) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate }) => {
  const { appMode, logout, clearHomePin, openCustomerPortal } = useAuth();
  const {
    session,
    gameState,
    currentTrack,
    settings,
    leaderboard,
    advanceNextTrack,
    finishCurrentTrack,
    refreshState,
  } = useKaraokeWebSocket();

  const getInitialTab = (): AdminTab => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname.includes('/quiz')) return 'quiz';
      if (window.location.pathname.includes('/tracks')) return 'tracks';
    }
    return 'match';
  };

  const [activeTab, setActiveTab] = useState<AdminTab>(getInitialTab);

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname.includes('/quiz')) {
        setActiveTab('quiz');
      } else if (window.location.pathname.includes('/tracks')) {
        setActiveTab('tracks');
      } else {
        setActiveTab('match');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    const newPath =
      tab === 'quiz' ? '/admin/quiz' : tab === 'tracks' ? '/admin/tracks' : '/admin';
    window.history.pushState({}, '', newPath);
  };

  // QR Code Modal State
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [mobileUrl, setMobileUrl] = useState('');
  const [qrCodeBase64, setQrCodeBase64] = useState('');

  // Media Direct Upload Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  // Desktop App Download Modal State (Web only)
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const isDesktopApp = isTauri();

  const handleShowQRCode = (participant: Participant, url: string, qrBase64: string) => {
    setSelectedParticipant(participant);
    setMobileUrl(url);
    setQrCodeBase64(qrBase64);
    setIsQRModalOpen(true);
  };

  const handleUpdateSettings = async (selectionMode: 'random' | 'voting', isVotingActive?: boolean) => {
    try {
      await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selection_mode: selectionMode,
          is_voting_active: isVotingActive,
        }),
      });
      refreshState();
    } catch (err) {
      console.error('Erro ao atualizar configurações:', err);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg-deep text-brand-light flex flex-col antialiased">
      {/* Trial / Grace Period Subscription Banner (SaaS Mode) */}
      <SubscriptionBanner onRenewClick={() => onNavigate?.('/billing/renew')} />

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 w-full px-6 py-4 bg-brand-bg-deep/95 backdrop-blur-xl border-b border-brand-surface flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <BrandLogo variant="icon" className="w-10 h-10 rounded-2xl shadow-md border border-brand-yellow/40" />
          <div>
            <h1 className="text-lg font-black text-white tracking-wide">KARAOKEIJO</h1>
            <p className="text-xs text-brand-yellow font-black uppercase tracking-wider">
              Painel do Administrador
            </p>
          </div>
        </div>

        {/* Quick Actions (Upload MinIO / Telão / Mobile) */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-md shadow-brand-yellow/20 transition-transform active:scale-95 cursor-pointer"
            title="Upload Direto de Músicas e Letras para o MinIO"
          >
            <UploadCloud className="w-4 h-4 stroke-[2.5]" />
            <span className="hidden sm:inline">Upload MinIO</span>
          </button>

          <a
            href="/player"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 hover:border-brand-yellow/60 text-xs font-bold text-brand-muted hover:text-white transition-colors"
          >
            <Tv className="w-4 h-4 text-brand-yellow" />
            <span>Abrir Telão (TV)</span>
          </a>

          <a
            href="/mobile"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 hover:border-brand-orange/60 text-xs font-bold text-brand-muted hover:text-white transition-colors"
          >
            <Smartphone className="w-4 h-4 text-brand-orange" />
            <span>Abrir Mobile</span>
          </a>

          {!isDesktopApp && (
            <button
              onClick={() => setIsDownloadModalOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-surface border border-[#FFC800]/40 hover:border-[#FFC800] text-xs font-bold text-[#FFC800] transition-colors cursor-pointer"
              title="Baixar App Desktop (Windows / Linux)"
            >
              <Download className="w-4 h-4" />
              <span>App Desktop</span>
            </button>
          )}

          {appMode === 'saas' ? (
            <>
              <button
                onClick={() => openCustomerPortal().catch(() => onNavigate?.('/billing/renew'))}
                className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 hover:border-brand-yellow/60 text-xs font-bold text-brand-muted hover:text-white transition-colors cursor-pointer"
                title="Gerenciar assinatura e faturas"
              >
                <CreditCard className="w-4 h-4 text-brand-yellow" />
                <span>Assinatura</span>
              </button>
              <button
                onClick={() => {
                  logout();
                  onNavigate?.('/login');
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 hover:border-red-400/60 text-xs font-bold text-brand-muted hover:text-red-300 transition-colors cursor-pointer"
                title="Sair / Trocar Conta"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden lg:inline">Sair / Trocar Conta</span>
              </button>
            </>
          ) : (
            <button
              onClick={clearHomePin}
              className="p-2 rounded-xl bg-brand-surface border border-brand-purple/40 hover:border-brand-yellow/60 text-brand-muted hover:text-brand-yellow transition-colors cursor-pointer"
              title="Bloquear painel (exigir PIN novamente)"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 flex flex-col gap-6">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-brand-surface pb-3 overflow-x-auto scrollbar-none">
          <button
            onClick={() => handleTabChange('match')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'match'
              ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
              : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Controle da Partida</span>
          </button>

          <button
            onClick={() => handleTabChange('quiz')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'quiz'
              ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
              : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Gestão do Quiz</span>
          </button>

          <button
            onClick={() => handleTabChange('participants')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'participants'
              ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
              : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Participantes & QR Code</span>
          </button>

          <button
            onClick={() => handleTabChange('tracks')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${activeTab === 'tracks'
              ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
              : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
          >
            <Music className="w-4 h-4" />
            <span>Gerenciar Músicas</span>
          </button>
        </div>

        {/* Tab Sections */}
        {activeTab === 'match' && (
          <MatchControlSection
            settings={settings}
            session={session}
            gameState={gameState}
            currentTrack={currentTrack}
            leaderboard={leaderboard}
            onAdvanceTrack={advanceNextTrack}
            onFinishTrack={finishCurrentTrack}
            onUpdateSettings={handleUpdateSettings}
            onRefreshSession={refreshState}
          />
        )}

        {activeTab === 'quiz' && <QuizManagerSection />}

        {activeTab === 'participants' && (
          <ParticipantManagerSection onShowQRCode={handleShowQRCode} />
        )}

        {activeTab === 'tracks' && <TrackManagerSection />}
      </div>

      {/* QR Code Presentation Modal */}
      <QRCodeModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        participant={selectedParticipant}
        mobileUrl={mobileUrl}
        qrCodeBase64={qrCodeBase64}
      />

      {/* Direct Media Upload Modal to MinIO */}
      <MediaUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploadSuccess={() => {
          refreshState();
          setActiveTab('tracks');
        }}
      />

      {/* Desktop App Download Modal (Windows / Linux) */}
      {isDownloadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-3xl">
            <button
              onClick={() => setIsDownloadModalOpen(false)}
              className="absolute top-4 right-4 z-10 p-2 rounded-xl bg-[#311752] text-[#E2D9F3] hover:text-white cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
            <DesktopDownloadCard />
          </div>
        </div>
      )}
    </div>
  );
};

