import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiUrl, SERVER_URL_CHANGED_EVENT } from '../config/api';
import {
  clearStoredHomePin,
  clearStoredTokens,
  getStoredAccessToken,
  getStoredHomePin,
  getStoredRefreshToken,
  HOME_PIN_REQUIRED_EVENT,
  setStoredHomePin,
  setStoredTokens,
  SUBSCRIPTION_EXPIRED_EVENT,
  SUBSCRIPTION_WARNING_EVENT,
} from '../config/httpClient';
import type { AppMode, AuthUser } from '../types';

interface AuthContextValue {
  appMode: AppMode;
  isConfigLoaded: boolean;
  isLoadingAuth: boolean;
  user: AuthUser | null;
  isAuthenticated: boolean;
  homePin: string;
  isHomePinVerified: boolean;
  graceWarningActive: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (fullName: string, email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  refreshMe: () => Promise<AuthUser | null>;
  verifyHomePin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  clearHomePin: () => void;
  startCheckout: (planId: 'single_pass' | 'pro_recurring', userEmail?: string, fullName?: string) => Promise<string>;
  openCustomerPortal: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appMode, setAppMode] = useState<AppMode>('home');
  const [isConfigLoaded, setIsConfigLoaded] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [homePin, setHomePinState] = useState<string>(() => getStoredHomePin());
  const [isHomePinVerified, setIsHomePinVerified] = useState<boolean>(() => Boolean(getStoredHomePin()));
  const [graceWarningActive, setGraceWarningActive] = useState(false);

  const tryRefreshToken = useCallback(async (): Promise<AuthUser | null> => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) return null;
    try {
      const res = await fetch(apiUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        clearStoredTokens();
        return null;
      }
      const data = await res.json();
      setStoredTokens(data.access_token, data.refresh_token);
      setUser(data.user);
      setGraceWarningActive(data.user?.subscription_status === 'grace_period' || Boolean(data.user?.in_grace_period));
      return data.user;
    } catch {
      return null;
    }
  }, []);

  const refreshMe = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await fetch(apiUrl('/api/auth/me'));
      if (!res.ok) {
        if (res.status === 401) {
          // Tenta renovar silenciosamente via refresh_token persistido no app desktop/web
          const renewed = await tryRefreshToken();
          if (renewed) return renewed;
          clearStoredTokens();
          setUser(null);
        }
        return null;
      }
      const data: AuthUser = await res.json();
      setUser(data);
      setGraceWarningActive(data.subscription_status === 'grace_period' || data.in_grace_period);
      return data;
    } catch {
      return null;
    }
  }, [tryRefreshToken]);

  const reloadSystemConfig = useCallback(async () => {
    setIsLoadingAuth(true);
    let detectedMode: AppMode = 'home';

    try {
      const cfgRes = await fetch(apiUrl('/api/system/config'));
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg.mode === 'saas' || cfg.mode === 'home') {
          detectedMode = cfg.mode;
        }
      }
    } catch {
      detectedMode = 'home';
    }

    setAppMode(detectedMode);
    setIsConfigLoaded(true);

    if (detectedMode === 'saas') {
      const token = getStoredAccessToken();
      const refreshToken = getStoredRefreshToken();
      if (token) {
        await refreshMe();
      } else if (refreshToken) {
        await tryRefreshToken();
      } else {
        setUser(null);
      }
    } else {
      await refreshMe();
    }

    setIsLoadingAuth(false);
  }, [refreshMe, tryRefreshToken]);

  // 1. Detecta APP_MODE via GET /api/system/config ao iniciar e ao trocar SERVER_URL no Desktop
  useEffect(() => {
    reloadSystemConfig();

    const onServerChanged = () => {
      reloadSystemConfig();
    };
    window.addEventListener(SERVER_URL_CHANGED_EVENT, onServerChanged);
    return () => {
      window.removeEventListener(SERVER_URL_CHANGED_EVENT, onServerChanged);
    };
  }, [reloadSystemConfig]);

  // 2. Escuta eventos globais dos interceptors (grace_period, 402 expired, home PIN inválido)
  useEffect(() => {
    const onWarning = () => setGraceWarningActive(true);
    const onExpired = () => {
      setUser((prev) =>
        prev ? { ...prev, subscription_status: 'expired', is_subscription_valid: false } : prev
      );
      if (window.location.pathname.startsWith('/admin')) {
        window.history.pushState({}, '', '/billing/renew');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    };
    const onPinRequired = () => {
      setHomePinState('');
      setIsHomePinVerified(false);
    };

    window.addEventListener(SUBSCRIPTION_WARNING_EVENT, onWarning);
    window.addEventListener(SUBSCRIPTION_EXPIRED_EVENT, onExpired);
    window.addEventListener(HOME_PIN_REQUIRED_EVENT, onPinRequired);

    return () => {
      window.removeEventListener(SUBSCRIPTION_WARNING_EVENT, onWarning);
      window.removeEventListener(SUBSCRIPTION_EXPIRED_EVENT, onExpired);
      window.removeEventListener(HOME_PIN_REQUIRED_EVENT, onPinRequired);
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.detail === 'string' ? data.detail : 'E-mail ou senha inválidos.');
    }
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    setGraceWarningActive(data.user?.subscription_status === 'grace_period');
    return data.user;
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string): Promise<AuthUser> => {
    const res = await fetch(apiUrl('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.detail === 'string' ? data.detail : 'Não foi possível criar sua conta.');
    }
    setStoredTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    setGraceWarningActive(false);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearStoredTokens();
    setUser(null);
    setGraceWarningActive(false);
  }, []);

  const verifyHomePin = useCallback(async (pin: string): Promise<{ ok: boolean; error?: string }> => {
    const cleaned = pin.trim();
    if (!cleaned) {
      return { ok: false, error: 'Informe o PIN administrativo.' };
    }
    try {
      const res = await fetch(apiUrl('/api/admin/settings'), {
        headers: { 'X-Home-Pin': cleaned },
      });
      if (res.ok) {
        setStoredHomePin(cleaned);
        setHomePinState(cleaned);
        setIsHomePinVerified(true);
        return { ok: true };
      }
      const err = await res.json().catch(() => ({}));
      return {
        ok: false,
        error: typeof err.detail === 'string' ? err.detail : 'PIN inválido. Tente novamente.',
      };
    } catch {
      return { ok: false, error: 'Não foi possível conectar ao servidor para validar o PIN.' };
    }
  }, []);

  const clearHomePin = useCallback(() => {
    clearStoredHomePin();
    setHomePinState('');
    setIsHomePinVerified(false);
  }, []);

  const startCheckout = useCallback(
    async (
      planId: 'single_pass' | 'pro_recurring',
      userEmail?: string,
      fullName?: string
    ): Promise<string> => {
      const origin = window.location.origin;
      const res = await fetch(apiUrl('/api/billing/create-checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: planId,
          user_email: userEmail || undefined,
          full_name: fullName || undefined,
          success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?checkout=canceled#planos`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Erro ao iniciar checkout.');
      }
      return data.checkout_url;
    },
    []
  );

  const openCustomerPortal = useCallback(async () => {
    const res = await fetch(apiUrl('/api/billing/customer-portal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ return_url: `${window.location.origin}/admin` }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.detail === 'string' ? data.detail : 'Erro ao abrir portal de assinatura.');
    }
    window.location.href = data.portal_url;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        appMode,
        isConfigLoaded,
        isLoadingAuth,
        user,
        isAuthenticated: appMode === 'home' ? true : Boolean(user && getStoredAccessToken()),
        homePin,
        isHomePinVerified,
        graceWarningActive,
        login,
        register,
        logout,
        refreshMe,
        verifyHomePin,
        clearHomePin,
        startCheckout,
        openCustomerPortal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  }
  return ctx;
}
