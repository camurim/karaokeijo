import React, { useState } from 'react';
import { Mic, Music2, Users, ChevronRight, ChevronLeft, QrCode } from 'lucide-react';
import type { QueueItemPayload, SessionSettings } from '../../types';
import { BrandLogo, ParticipantAvatar } from '../brand/BrandLogo';

interface SideOverlayProps {
  currentTrack: QueueItemPayload | null;
  settings: SessionSettings;
  votingActive: boolean;
  onOpenQRModal?: () => void;
}

export const SideOverlay: React.FC<SideOverlayProps> = ({
  currentTrack,
  settings,
  votingActive,
  onOpenQRModal,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`fixed top-6 left-6 z-40 transition-all duration-500 ease-in-out ${collapsed ? 'w-14' : 'w-80 md:w-96'}`}>
      <div className="relative rounded-3xl bg-brand-surface/90 backdrop-blur-xl p-5 shadow-2xl overflow-hidden border border-brand-purple/40">
        {/* Collapse / Expand toggle button */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute top-4 right-4 p-1.5 rounded-xl bg-brand-surface-light hover:bg-brand-purple/50 text-brand-muted hover:text-white transition-colors cursor-pointer"
          title={collapsed ? 'Expandir painel' : 'Recolher painel'}
        >
          {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
        </button>

        {collapsed ? (
          <div className="flex flex-col items-center gap-6 py-2">
            <BrandLogo variant="icon" className="w-8 h-8 rounded-lg shadow-md" />
            <Mic className="w-6 h-6 text-brand-yellow animate-pulse" />
            <Music2 className="w-6 h-6 text-brand-orange" />
            <button
              onClick={onOpenQRModal}
              title="Abrir QR Codes dos Participantes"
              className="p-1.5 rounded-xl hover:bg-brand-surface-light text-brand-yellow transition-colors cursor-pointer"
            >
              <QrCode className="w-6 h-6" />
            </button>
            <Users className="w-6 h-6 text-brand-purple" />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* 1. Header: Branding & Mode Badge */}
            <div className="flex items-center justify-between pr-8">
              <div className="flex items-center gap-3">
                <BrandLogo variant="horizontal" className="h-8 w-auto drop-shadow-md" />
              </div>
            </div>

            {/* Mode Indicator Pill */}
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-bg-deep/80 border border-brand-purple/30 text-xs">
              <span className={`w-2.5 h-2.5 rounded-full ${votingActive ? 'bg-brand-yellow animate-ping' : 'bg-emerald-400'}`} />
              <span className="text-brand-muted font-medium">
                Modo: <strong className="text-white capitalize">{settings.selection_mode === 'voting' ? 'Votação Popular' : 'Sorteio Aleatório'}</strong>
              </span>
            </div>

            {/* 2. Singer Card (Dono da Vez) */}
            {currentTrack && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-brand-surface-light/80 to-brand-bg-deep/90 border border-brand-yellow/50 box-glow-yellow">
                <div className="flex items-center justify-between mb-3">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm">
                    NO PALCO AGORA
                  </span>
                  <Mic className="w-4 h-4 text-brand-yellow animate-bounce" />
                </div>

                <div className="flex items-center gap-3.5 mb-2">
                  <ParticipantAvatar name={currentTrack.participant.name} size="md" />
                  <div className="truncate">
                    <h3 className="text-xl font-black text-white tracking-tight truncate">
                      {currentTrack.participant.name}
                    </h3>
                    <span className="text-[11px] text-brand-yellow font-bold uppercase tracking-wider">
                      Voz Principal
                    </span>
                  </div>
                </div>

                <div className="mt-2 pt-2 border-t border-brand-purple/30">
                  <div className="text-sm font-extrabold text-white truncate">
                    {currentTrack.track.title}
                  </div>
                  <div className="text-xs text-brand-muted truncate">
                    {currentTrack.track.artist}
                  </div>
                </div>
              </div>
            )}

            {!currentTrack && (
              <div className="p-4 rounded-2xl bg-brand-bg-deep/60 border border-brand-purple/30 text-center text-brand-muted text-sm">
                Palco livre! Aguardando próxima música...
              </div>
            )}

            {/* 3. Mobile QR Code Fast Invitation */}
            <div
              onClick={onOpenQRModal}
              className="p-3.5 rounded-2xl bg-brand-bg-deep/80 hover:bg-brand-bg-deep border border-brand-purple/30 hover:border-brand-yellow/50 flex items-center justify-between cursor-pointer transition-all active:scale-[0.98] group"
              title="Abrir QR Codes dos Participantes"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-brand-surface text-brand-yellow group-hover:scale-110 transition-transform">
                  <QrCode className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-brand-yellow transition-colors">Entre na Fila & Vote</div>
                  <div className="text-[11px] text-brand-muted">Aponte a câmera do celular</div>
                </div>
              </div>
              <span className="text-xs font-bold text-brand-yellow underline group-hover:text-white transition-colors">
                Scan QR
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

