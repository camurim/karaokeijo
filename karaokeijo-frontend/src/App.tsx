import { useState, useEffect } from 'react';
import { PlayerPage } from './pages/PlayerPage';
import { MobilePage } from './pages/MobilePage';
import { AdminPage } from './pages/AdminPage';
import { Tv, Smartphone, ShieldCheck } from 'lucide-react';

export function App() {
  const [currentPath, setCurrentPath] = useState(window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (path: string) => {
    window.history.pushState({}, '', path);
    setCurrentPath(path);
  };

  const isAdmin = currentPath.startsWith('/admin');
  const isMobile = currentPath.startsWith('/mobile');

  return (
    <div className="relative w-full h-full min-h-screen bg-slate-950">
      {/* Route Views */}
      {isAdmin ? (
        <AdminPage />
      ) : isMobile ? (
        <MobilePage />
      ) : (
        <PlayerPage />
      )}

      {/* Floating Environment Switcher */}
      <div className="fixed bottom-3 right-3 z-50 opacity-40 hover:opacity-100 transition-opacity flex items-center gap-1.5 p-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 shadow-2xl backdrop-blur-md">
        <button
          onClick={() => navigateTo('/player')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
            !isAdmin && !isMobile ? 'bg-pink-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
          }`}
          title="Ver Telão da TV (/player)"
        >
          <Tv className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Telão</span>
        </button>

        <button
          onClick={() => navigateTo('/mobile')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
            isMobile ? 'bg-pink-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
          }`}
          title="Ver Interface Mobile (/mobile)"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Mobile</span>
        </button>

        <button
          onClick={() => navigateTo('/admin')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
            isAdmin ? 'bg-pink-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
          }`}
          title="Ver Painel do Administrador (/admin)"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Admin</span>
        </button>
      </div>
    </div>
  );
}

export default App;
