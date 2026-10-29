import React, { useState } from 'react';
import { Tv, Smartphone, QrCode, Music, Trophy } from 'lucide-react';
import { MatchControlSection } from '../components/admin/MatchControlSection';
import { ParticipantManagerSection } from '../components/admin/ParticipantManagerSection';
import { TrackManagerSection } from '../components/admin/TrackManagerSection';
import { QRCodeModal } from '../components/admin/QRCodeModal';
import { BrandLogo } from '../components/brand/BrandLogo';
import { useKaraokeWebSocket } from '../hooks/useKaraokeWebSocket';
import type { Participant } from '../types';

type AdminTab = 'match' | 'participants' | 'tracks';

export const AdminPage: React.FC = () => {
  const {
    currentTrack,
    settings,
    leaderboard,
    advanceNextTrack,
    finishCurrentTrack,
  } = useKaraokeWebSocket();

  const [activeTab, setActiveTab] = useState<AdminTab>('match');

  // QR Code Modal State
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [mobileUrl, setMobileUrl] = useState('');
  const [qrCodeBase64, setQrCodeBase64] = useState('');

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
    } catch (err) {
      console.error('Erro ao atualizar configurações:', err);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg-deep text-brand-light flex flex-col antialiased">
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

        {/* Quick External Links (Telão / Mobile) */}
        <div className="flex items-center gap-2.5">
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
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 flex flex-col gap-6">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-brand-surface pb-3">
          <button
            onClick={() => setActiveTab('match')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'match'
                ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
                : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Controle da Partida</span>
          </button>

          <button
            onClick={() => setActiveTab('participants')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'participants'
                ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
                : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Participantes & QR Code</span>
          </button>

          <button
            onClick={() => setActiveTab('tracks')}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'tracks'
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
            currentTrack={currentTrack}
            leaderboard={leaderboard}
            onAdvanceTrack={advanceNextTrack}
            onFinishTrack={finishCurrentTrack}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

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
    </div>
  );
};

