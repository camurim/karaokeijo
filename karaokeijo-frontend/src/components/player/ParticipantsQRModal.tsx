import React, { useState, useEffect, useCallback } from 'react';
import { X, QrCode, ChevronLeft, ChevronRight, Copy, Check, Users, ExternalLink, Sparkles } from 'lucide-react';
import type { Participant } from '../../types';
import { BrandLogo, ParticipantAvatar } from '../brand/BrandLogo';

interface ParticipantsQRModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ParticipantQRCodeData {
  id: number;
  name: string;
  mobile_url: string;
  qr_code_base64: string;
}

export const ParticipantsQRModal: React.FC<ParticipantsQRModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [qrCache, setQrCache] = useState<{ [id: number]: ParticipantQRCodeData }>({});
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingQR, setIsLoadingQR] = useState(false);
  const [copied, setCopied] = useState(false);

  // Fetch participants when modal opens
  useEffect(() => {
    if (!isOpen) return;

    const fetchParticipants = async () => {
      setIsLoadingList(true);
      try {
        const res = await fetch('/api/admin/participants');
        if (res.ok) {
          const data: Participant[] = await res.json();
          setParticipants(data);
          if (data.length > 0) {
            setSelectedIndex(0);
          }
        }
      } catch (err) {
        console.error('Erro ao buscar lista de participantes:', err);
      } finally {
        setIsLoadingList(false);
      }
    };

    fetchParticipants();
  }, [isOpen]);

  const selectedParticipant = participants[selectedIndex] || null;

  // Fetch or retrieve QR Code for the active selected participant
  const fetchQRCode = useCallback(async (participant: Participant) => {
    if (qrCache[participant.id]) return;

    setIsLoadingQR(true);
    try {
      const res = await fetch(`/api/admin/participants/${participant.id}/qrcode`);
      if (res.ok) {
        const data: ParticipantQRCodeData = await res.json();
        setQrCache((prev) => ({ ...prev, [participant.id]: data }));
      }
    } catch (err) {
      console.error('Erro ao obter QR Code do participante:', err);
    } finally {
      setIsLoadingQR(false);
    }
  }, [qrCache]);

  useEffect(() => {
    if (selectedParticipant) {
      fetchQRCode(selectedParticipant);
    }
  }, [selectedParticipant, fetchQRCode]);

  // Keyboard navigation (Esc to close, Arrow keys to navigate)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : participants.length - 1));
      } else if (e.key === 'ArrowRight') {
        setSelectedIndex((prev) => (prev < participants.length - 1 ? prev + 1 : 0));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, participants.length, onClose]);

  const handleCopyLink = () => {
    const currentQR = selectedParticipant ? qrCache[selectedParticipant.id] : null;
    if (currentQR?.mobile_url) {
      navigator.clipboard.writeText(currentQR.mobile_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  const currentQR = selectedParticipant ? qrCache[selectedParticipant.id] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-bg-deep/90 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl p-6 sm:p-8 rounded-3xl bg-brand-surface border-2 border-brand-purple/50 shadow-2xl flex flex-col items-center text-center max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-brand-surface-light text-brand-muted hover:text-white transition-colors cursor-pointer"
          title="Fechar (Esc)"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-1">
          <BrandLogo variant="icon" className="w-10 h-10 rounded-2xl shadow-md border border-brand-yellow/40" />
          <div className="text-left">
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5" />
              Acesso Mobile à Partida
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              QR Codes dos Participantes
            </h2>
          </div>
        </div>

        <p className="text-xs text-brand-muted mt-1 max-w-md">
          Aponte a câmera do celular para o QR Code do seu perfil para acessar a fila pessoal e enviar votos!
        </p>

        {isLoadingList ? (
          <div className="py-16 flex flex-col items-center gap-3">
            <Sparkles className="w-8 h-8 text-brand-yellow animate-spin" />
            <span className="text-sm font-bold text-brand-muted">Carregando participantes...</span>
          </div>
        ) : participants.length === 0 ? (
          <div className="my-8 p-6 rounded-2xl bg-brand-bg-deep/80 border border-brand-purple/40 max-w-md flex flex-col items-center gap-3">
            <Users className="w-12 h-12 text-brand-muted" />
            <h3 className="text-base font-bold text-white">Nenhum participante cadastrado</h3>
            <p className="text-xs text-brand-muted">
              Abra o painel do Administrador (<strong className="text-brand-yellow">/admin</strong>) para cadastrar os cantores e gerar os acessos exclusivos.
            </p>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center mt-5">
            {/* Participant Pill Selector Bar */}
            <div className="w-full flex items-center justify-center gap-2 overflow-x-auto pb-2 px-2 no-scrollbar">
              {participants.map((p, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedIndex(idx)}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-2xl transition-all cursor-pointer shrink-0 border ${
                      isSelected
                        ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep border-brand-yellow font-black shadow-lg shadow-brand-yellow/30 scale-105'
                        : 'bg-brand-surface-light hover:bg-brand-purple/30 text-brand-light border-brand-purple/30 font-bold opacity-80 hover:opacity-100'
                    }`}
                  >
                    <ParticipantAvatar name={p.name} size="sm" />
                    <span className="text-xs">{p.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Main Participant QR Card */}
            {selectedParticipant && (
              <div className="relative mt-4 w-full max-w-md p-6 rounded-3xl bg-brand-bg-deep border border-brand-purple/40 shadow-inner flex flex-col items-center gap-4">
                {/* Navigation arrows for switching participant */}
                {participants.length > 1 && (
                  <>
                    <button
                      onClick={() => setSelectedIndex((prev) => (prev > 0 ? prev - 1 : participants.length - 1))}
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-yellow hover:text-white transition-all cursor-pointer"
                      title="Participante anterior (Seta esquerda)"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      onClick={() => setSelectedIndex((prev) => (prev < participants.length - 1 ? prev + 1 : 0))}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-yellow hover:text-white transition-all cursor-pointer"
                      title="Próximo participante (Seta direita)"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                {/* Selected Participant Badge */}
                <div className="flex flex-col items-center">
                  <ParticipantAvatar name={selectedParticipant.name} size="lg" className="border-3 border-brand-yellow shadow-xl" />
                  <h3 className="text-2xl font-black text-white mt-2">
                    {selectedParticipant.name}
                  </h3>
                  <span className="text-[11px] font-bold text-brand-yellow uppercase tracking-wider">
                    Participante #{selectedParticipant.id}
                  </span>
                </div>

                {/* QR Code Container */}
                <div className="p-4 rounded-2xl bg-white shadow-2xl border-4 border-brand-yellow flex items-center justify-center min-w-[220px] min-h-[220px]">
                  {isLoadingQR || !currentQR ? (
                    <div className="w-48 h-48 flex flex-col items-center justify-center gap-2 text-slate-700">
                      <Sparkles className="w-8 h-8 text-brand-orange animate-spin" />
                      <span className="text-xs font-bold">Gerando código...</span>
                    </div>
                  ) : (
                    <img
                      src={currentQR.qr_code_base64}
                      alt={`QR Code para ${selectedParticipant.name}`}
                      className="w-48 h-48 sm:w-56 sm:h-56 object-contain"
                    />
                  )}
                </div>

                {/* Direct Link and Copy Action */}
                {currentQR && (
                  <div className="w-full flex flex-col gap-2 mt-1">
                    <div className="p-2.5 rounded-xl bg-brand-surface border border-brand-purple/40 text-xs text-brand-muted font-mono break-all select-all text-center">
                      {currentQR.mobile_url}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopyLink}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 border border-brand-purple/40 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? 'Link Copiado!' : 'Copiar Link'}</span>
                      </button>

                      <a
                        href={currentQR.mobile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-md shadow-brand-yellow/20"
                      >
                        <span>Abrir Link</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer Note */}
        <div className="mt-5 text-[11px] text-brand-muted font-medium">
          Dica: Use as setas do teclado (← / →) para alternar entre participantes • [Esc] para fechar
        </div>
      </div>
    </div>
  );
};
