import React from 'react';
import { LogOut } from 'lucide-react';
import type { Participant } from '../../types';
import { BrandLogo } from '../brand/BrandLogo';

interface MobileHeaderProps {
  participant: Participant;
  isConnected: boolean;
  onLogout: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  participant,
  isConnected,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 w-full px-4 py-3 bg-brand-bg-deep/95 backdrop-blur-xl border-b border-brand-surface flex items-center justify-between">
      <div className="flex items-center gap-3">
        <BrandLogo variant="icon" className="w-10 h-10 rounded-2xl shadow-md border border-brand-yellow/40" />
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-black text-white tracking-wider">KARAOKEIJO</h1>
            <span className="flex items-center gap-1 text-[10px] font-bold text-brand-muted">
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'}`} />
              {isConnected ? 'Ao vivo' : 'Offline'}
            </span>
          </div>
          <p className="text-xs text-brand-muted font-medium truncate max-w-[160px]">
            Cantor(a): <strong className="text-brand-yellow font-extrabold">{participant.name}</strong>
          </p>
        </div>
      </div>

      <button
        onClick={onLogout}
        className="p-2 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-muted hover:text-white transition-colors cursor-pointer"
        title="Sair da sessão"
      >
        <LogOut className="w-4 h-4" />
      </button>
    </header>
  );
};

