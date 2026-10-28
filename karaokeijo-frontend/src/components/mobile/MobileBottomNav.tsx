import React from 'react';
import { Music2, ListMusic, Vote, Star, Trophy } from 'lucide-react';

export type MobileTab = 'catalog' | 'queue' | 'voting' | 'score' | 'ranking';

interface MobileBottomNavProps {
  currentTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  queueCount: number;
  isVotingOpen: boolean;
  hasTrackToScore: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onTabChange,
  queueCount,
  isVotingOpen,
  hasTrackToScore,
}) => {
  const navItems = [
    {
      id: 'catalog' as MobileTab,
      label: 'Catálogo',
      icon: Music2,
    },
    {
      id: 'queue' as MobileTab,
      label: 'Minha Fila',
      icon: ListMusic,
      badge: queueCount > 0 ? queueCount : undefined,
    },
    {
      id: 'voting' as MobileTab,
      label: 'Votação',
      icon: Vote,
      isPulse: isVotingOpen,
    },
    {
      id: 'score' as MobileTab,
      label: 'Avaliar',
      icon: Star,
      isPulse: hasTrackToScore,
    },
    {
      id: 'ranking' as MobileTab,
      label: 'Ranking',
      icon: Trophy,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-brand-bg-deep/95 backdrop-blur-2xl border-t border-brand-surface px-2 pb-safe pt-2">
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const isActive = currentTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-col items-center justify-center py-1.5 px-3 rounded-2xl transition-all duration-200 cursor-pointer min-w-[64px] min-h-[52px] ${
                isActive
                  ? 'text-brand-yellow font-black bg-brand-yellow/10'
                  : 'text-brand-muted hover:text-white'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110 text-brand-yellow' : ''}`} />

                {/* Badge for queue count */}
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm">
                    {item.badge}
                  </span>
                )}

                {/* Pulse dot for active round/voting */}
                {item.isPulse && (
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-yellow opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-brand-orange"></span>
                  </span>
                )}
              </div>

              <span className="text-[11px] mt-1 tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

