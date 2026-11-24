import React from 'react';
import { Download, Monitor, Terminal, CheckCircle2, Sparkles } from 'lucide-react';
import { DESKTOP_APP_VERSION, DESKTOP_DOWNLOADS, detectUserOS } from '../../config/downloads';

interface DesktopDownloadCardProps {
  compact?: boolean;
  title?: string;
  subtitle?: string;
}

export const DesktopDownloadCard: React.FC<DesktopDownloadCardProps> = ({
  compact = false,
  title = 'Baixe o App Desktop do Karaokeijo',
  subtitle = 'Disponível tanto no período promocional (3 dias grátis) quanto nos planos pagos. Use no navegador Web ou no aplicativo nativo para Windows e Linux.',
}) => {
  const detectedOS = detectUserOS();

  return (
    <div
      className={`rounded-3xl bg-[#43226D]/95 border-2 border-[#FFC800]/45 shadow-2xl ${
        compact ? 'p-5' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#311752] border border-[#FFC800]/40 text-[#FFC800] text-[10px] font-black uppercase tracking-wider mb-2">
            <Sparkles className="w-3 h-3" />
            <span>Web + Desktop (v{DESKTOP_APP_VERSION})</span>
          </div>
          <h3 className={`${compact ? 'text-lg' : 'text-xl sm:text-2xl'} font-black text-white`}>
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#E2D9F3] mt-1">{subtitle}</p>
        </div>
      </div>

      {/* Destaques rápidos do app nativo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-5 text-xs font-bold text-[#F8F5FE]">
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#311752]/80 border border-white/10">
          <CheckCircle2 className="w-4 h-4 text-[#FFC800] shrink-0" />
          <span>Autoplay sem bloqueio de som</span>
        </div>
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#311752]/80 border border-white/10">
          <CheckCircle2 className="w-4 h-4 text-[#FF8400] shrink-0" />
          <span>Tela Cheia nativa (F11)</span>
        </div>
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#311752]/80 border border-white/10">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Mesmo login do período grátis ou pago</span>
        </div>
      </div>

      {/* Botões de download Windows & Linux */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {DESKTOP_DOWNLOADS.map((item) => {
          const isRecommended =
            (detectedOS === 'windows' && item.id === 'windows') ||
            (detectedOS === 'linux' && item.id === 'linux-appimage');
          const Icon = item.os === 'windows' ? Monitor : Terminal;

          return (
            <a
              key={item.id}
              href={item.url}
              download
              className={`group p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                isRecommended
                  ? 'bg-gradient-to-b from-[#532B87] to-[#311752] border-[#FFC800] box-glow-yellow'
                  : 'bg-[#311752]/90 border-white/15 hover:border-[#FFC800]/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl ${
                      item.os === 'windows'
                        ? 'bg-[#FFC800]/20 text-[#FFC800]'
                        : 'bg-[#FF8400]/20 text-[#FF8400]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-black text-white leading-tight">{item.label}</div>
                    <div className="text-[11px] font-bold text-[#FFC800]">{item.format}</div>
                  </div>
                </div>
                {isRecommended && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FFC800] text-[#311752] text-[9px] font-black uppercase">
                    Seu SO
                  </span>
                )}
              </div>

              <p className="text-[11px] text-[#E2D9F3]/85 text-left leading-relaxed">
                {item.description}
              </p>

              <div
                className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-transform group-hover:scale-[1.02] ${
                  isRecommended
                    ? 'bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] shadow-lg'
                    : 'bg-[#43226D] group-hover:bg-[#532B87] text-[#FFC800] border border-[#FFC800]/30'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>Baixar {item.os === 'windows' ? 'Windows' : 'Linux'}</span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
};
