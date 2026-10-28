import React from 'react';
import { X, Download, ExternalLink } from 'lucide-react';
import type { Participant } from '../../types';
import { BrandLogo, ParticipantAvatar } from '../brand/BrandLogo';

interface QRCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  participant: Participant | null;
  mobileUrl: string;
  qrCodeBase64: string;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  isOpen,
  onClose,
  participant,
  mobileUrl,
  qrCodeBase64,
}) => {
  if (!isOpen || !participant) return null;

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = qrCodeBase64;
    link.download = `qrcode-${participant.name.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-bg-deep/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md p-6 rounded-3xl bg-brand-surface border border-brand-purple/40 shadow-2xl flex flex-col items-center gap-4 text-center">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-brand-surface-light text-brand-muted hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mt-2">
          <BrandLogo variant="icon" className="w-10 h-10 rounded-2xl shadow-md border border-brand-yellow/40" />
          <ParticipantAvatar name={participant.name} size="md" />
        </div>

        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
            Acesso Mobile do Participante
          </span>
          <h2 className="text-2xl font-black text-white mt-0.5">
            {participant.name}
          </h2>
          <p className="text-xs text-brand-muted mt-1">
            Peça para o participante apontar a câmera do celular para este QR Code.
          </p>
        </div>

        {/* QR Code Base64 Image */}
        <div className="p-4 rounded-2xl bg-white shadow-xl flex items-center justify-center border-4 border-brand-yellow">
          <img
            src={qrCodeBase64}
            alt={`QR Code para ${participant.name}`}
            className="w-52 h-52 object-contain"
          />
        </div>

        {/* URL Link and Actions */}
        <div className="w-full flex flex-col gap-2.5 mt-2">
          <div className="p-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-xs text-brand-muted font-mono break-all select-all text-left">
            {mobileUrl}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="flex-1 py-3 px-4 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 border border-brand-purple/40 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Imagem</span>
            </button>

            <a
              href={mobileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-lg shadow-brand-yellow/30"
            >
              <span>Abrir no Navegador</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

