import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { LoginPage } from '../../pages/LoginPage';
import { BillingRenewPage } from '../../pages/BillingRenewPage';
import { HomePinGate } from './HomePinGate';

interface ProtectedRouteProps {
  children: React.ReactNode;
  onNavigate: (path: string) => void;
  requireAuth?: boolean;
  requireActiveSubscription?: boolean;
  requireHomePin?: boolean;
}

/**
 * Componente declarativo de proteção de rotas compatível com Web e Desktop (Tauri v2):
 * - Modo SaaS: valida JWT persistido e exige assinatura ativa ('trialing', 'active' ou 'grace_period').
 *   Caso expirada, redireciona/exibe a tela de renovação (/billing/renew).
 * - Modo Home: ignora login SaaS; quando requireHomePin=true (rotas /admin/*), exige o PIN local
 *   salvo em sessionStorage para proteger contra convidados na rede ou no PC da festa.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  onNavigate,
  requireAuth = true,
  requireActiveSubscription = true,
  requireHomePin = false,
}) => {
  const { appMode, isAuthenticated, user, isHomePinVerified } = useAuth();

  if (appMode === 'home') {
    if (requireHomePin && !isHomePinVerified) {
      return <HomePinGate onBackToPlayer={() => onNavigate('/player')} />;
    }
    return <>{children}</>;
  }

  // Modo SaaS
  if (requireAuth && !isAuthenticated) {
    return <LoginPage onNavigate={onNavigate} />;
  }

  if (
    requireActiveSubscription &&
    user &&
    !user.is_superadmin &&
    user.subscription_status === 'expired'
  ) {
    return <BillingRenewPage onNavigate={onNavigate} />;
  }

  return <>{children}</>;
};
