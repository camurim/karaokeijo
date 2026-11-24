import { useState, useEffect, useCallback } from 'react';
import { PlayerPage } from './pages/PlayerPage';
import { MobilePage } from './pages/MobilePage';
import { AdminPage } from './pages/AdminPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { CheckoutSuccessPage } from './pages/CheckoutSuccessPage';
import { BillingRenewPage } from './pages/BillingRenewPage';
import { DesktopHubPage } from './pages/DesktopHubPage';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { useAuth } from './contexts/AuthContext';
import { isTauri } from './utils/platform';
import { Tv, Smartphone, ShieldCheck, Loader2, LayoutGrid } from 'lucide-react';

export function App() {
  const {
    appMode,
    isConfigLoaded,
    isLoadingAuth,
    isAuthenticated,
  } = useAuth();

  const isDesktopApp = isTauri();
  const [currentPath, setCurrentPath] = useState(window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Aguarda detecção inicial de GET /api/system/config no servidor configurado
  if (!isConfigLoaded || isLoadingAuth) {
    return (
      <div className="min-h-screen w-full bg-[#311752] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-[#FFC800] animate-spin" />
        <span className="text-xs font-bold uppercase tracking-widest text-[#E2D9F3]">
          Conectando ao Karaokeijo...
        </span>
      </div>
    );
  }

  const isAdmin = currentPath.startsWith('/admin');
  const isMobile = currentPath.startsWith('/mobile');
  const isPlayer = currentPath.startsWith('/player');
  const isHub = currentPath === '/hub';
  const isLogin = currentPath === '/login';
  const isRegister = currentPath === '/register';
  const isCheckoutSuccess = currentPath.startsWith('/checkout/success');
  const isBillingRenew = currentPath.startsWith('/billing/renew');
  const isRoot = currentPath === '/' || currentPath === '';

  const renderView = () => {
    // Mobile sempre acessível (autenticação própria via token de participante)
    if (isMobile) {
      return <MobilePage />;
    }

    // =========================================================================
    // CENÁRIO B: MODO CASEIRO / LOCAL (Web ou Desktop Tauri)
    // =========================================================================
    if (appMode === 'home') {
      if (isAdmin) {
        return (
          <ProtectedRoute onNavigate={navigateTo} requireHomePin>
            <AdminPage onNavigate={navigateTo} />
          </ProtectedRoute>
        );
      }
      if (isHub && isDesktopApp) {
        return <DesktopHubPage onNavigate={navigateTo} />;
      }
      // No modo home, pula login SaaS e abre diretamente o Telão/Player
      return <PlayerPage />;
    }

    // =========================================================================
    // CENÁRIO A: MODO SAAS NO DESKTOP (Tauri v2)
    // =========================================================================
    if (isDesktopApp) {
      if (isLogin) {
        return <LoginPage onNavigate={navigateTo} />;
      }

      if (isBillingRenew) {
        return (
          <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription={false}>
            <BillingRenewPage onNavigate={navigateTo} />
          </ProtectedRoute>
        );
      }

      if (isCheckoutSuccess) {
        return <CheckoutSuccessPage onNavigate={navigateTo} />;
      }

      if (isAdmin) {
        return (
          <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription>
            <AdminPage onNavigate={navigateTo} />
          </ProtectedRoute>
        );
      }

      if (isPlayer) {
        return (
          <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription>
            <PlayerPage />
          </ProtectedRoute>
        );
      }

      // Raiz '/' ou '/hub' no Desktop SaaS: exige login + assinatura ativa e abre tela de seleção Player/Admin
      return (
        <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription>
          <DesktopHubPage onNavigate={navigateTo} />
        </ProtectedRoute>
      );
    }

    // =========================================================================
    // MODO SAAS NA WEB
    // =========================================================================
    if (isPlayer) {
      return <PlayerPage />;
    }

    if (isLogin) {
      return <LoginPage onNavigate={navigateTo} />;
    }

    if (isRegister) {
      return <RegisterPage onNavigate={navigateTo} />;
    }

    if (isCheckoutSuccess) {
      return <CheckoutSuccessPage onNavigate={navigateTo} />;
    }

    if (isBillingRenew) {
      return (
        <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription={false}>
          <BillingRenewPage onNavigate={navigateTo} />
        </ProtectedRoute>
      );
    }

    if (isAdmin) {
      return (
        <ProtectedRoute onNavigate={navigateTo} requireAuth requireActiveSubscription>
          <AdminPage onNavigate={navigateTo} />
        </ProtectedRoute>
      );
    }

    if (isRoot) {
      return <LandingPage onNavigate={navigateTo} />;
    }

    return <LandingPage onNavigate={navigateTo} />;
  };

  const showFloatingSwitcher =
    appMode === 'home' || (isAuthenticated && (isPlayer || isAdmin || isMobile));

  return (
    <div className="relative w-full min-h-screen bg-[#311752]">
      {renderView()}

      {/* Floating Environment Switcher */}
      {showFloatingSwitcher && (
        <div className="fixed bottom-3 right-3 z-50 opacity-40 hover:opacity-100 transition-opacity flex items-center gap-1.5 p-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 shadow-2xl backdrop-blur-md">
          {isDesktopApp && (
            <button
              onClick={() => navigateTo('/hub')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                isHub ? 'bg-pink-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
              title="Voltar para a tela inicial do Desktop"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Início</span>
            </button>
          )}

          <button
            onClick={() => navigateTo('/player')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              isPlayer || (appMode === 'home' && !isAdmin && !isMobile && !isHub)
                ? 'bg-pink-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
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
      )}
    </div>
  );
}

export default App;
