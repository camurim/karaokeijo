import axios from 'axios';

export const ACCESS_TOKEN_KEY = 'karaokeijo_access_token';
export const REFRESH_TOKEN_KEY = 'karaokeijo_refresh_token';
export const HOME_PIN_SESSION_KEY = 'karaokeijo_home_pin';

export const SUBSCRIPTION_WARNING_EVENT = 'karaokeijo:subscription-warning';
export const SUBSCRIPTION_EXPIRED_EVENT = 'karaokeijo:subscription-expired';
export const HOME_PIN_REQUIRED_EVENT = 'karaokeijo:home-pin-required';

export function getStoredAccessToken(): string | null {
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredTokens(accessToken: string, refreshToken?: string | null): void {
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredTokens(): void {
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function getStoredHomePin(): string {
  try {
    return window.sessionStorage.getItem(HOME_PIN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredHomePin(pin: string): void {
  try {
    if (pin.trim()) {
      window.sessionStorage.setItem(HOME_PIN_SESSION_KEY, pin.trim());
    } else {
      window.sessionStorage.removeItem(HOME_PIN_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearStoredHomePin(): void {
  try {
    window.sessionStorage.removeItem(HOME_PIN_SESSION_KEY);
  } catch {
    // ignore
  }
}

function isInternalApiUrl(urlStr: string): boolean {
  if (urlStr.startsWith('/api/') || urlStr.startsWith('/player/')) return true;
  try {
    const parsed = new URL(urlStr, window.location.origin);
    return parsed.pathname.startsWith('/api/') || parsed.pathname.startsWith('/player/');
  } catch {
    return false;
  }
}

function isAdminApiUrl(urlStr: string): boolean {
  if (urlStr.startsWith('/api/admin')) return true;
  try {
    const parsed = new URL(urlStr, window.location.origin);
    return parsed.pathname.startsWith('/api/admin');
  } catch {
    return false;
  }
}

let interceptorsInstalled = false;

/**
 * Instala interceptors transparentes para fetch() e axios:
 * - Injeta Authorization: Bearer <JWT> em chamadas à API quando logado (SaaS).
 * - Injeta X-Home-Pin em chamadas /api/admin/* quando definido no sessionStorage (Modo Home).
 * - Dispara eventos globais ao receber X-Subscription-Warning: grace_period ou HTTP 402.
 */
export function setupHttpAuthInterceptors(): void {
  if (interceptorsInstalled || typeof window === 'undefined') return;
  interceptorsInstalled = true;

  // 1. Axios Request Interceptor
  axios.interceptors.request.use((config) => {
    const urlStr = String(config.url || '');
    if (isInternalApiUrl(urlStr)) {
      const token = getStoredAccessToken();
      if (token && !config.headers?.Authorization) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
      if (isAdminApiUrl(urlStr)) {
        const pin = getStoredHomePin();
        if (pin && !config.headers?.['X-Home-Pin']) {
          config.headers = config.headers || {};
          config.headers['X-Home-Pin'] = pin;
        }
      }
    }
    return config;
  });

  // 2. Axios Response Interceptor
  axios.interceptors.response.use(
    (response) => {
      const warn = response.headers?.['x-subscription-warning'];
      if (warn === 'grace_period') {
        window.dispatchEvent(new CustomEvent(SUBSCRIPTION_WARNING_EVENT, { detail: { warning: warn } }));
      }
      return response;
    },
    (error) => {
      const status = error?.response?.status;
      if (status === 402) {
        window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EXPIRED_EVENT));
      }
      return Promise.reject(error);
    }
  );

  // 3. Fetch Wrapper Interceptor
  const prevFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    let finalInit = init;
    if (isInternalApiUrl(urlStr)) {
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      const token = getStoredAccessToken();
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (isAdminApiUrl(urlStr)) {
        const pin = getStoredHomePin();
        if (pin && !headers.has('X-Home-Pin')) {
          headers.set('X-Home-Pin', pin);
        }
      }
      finalInit = { ...init, headers };
    }

    const res = await prevFetch(input, finalInit);

    if (isInternalApiUrl(urlStr)) {
      const subWarn = res.headers.get('X-Subscription-Warning');
      if (subWarn === 'grace_period') {
        window.dispatchEvent(new CustomEvent(SUBSCRIPTION_WARNING_EVENT, { detail: { warning: subWarn } }));
      }
      if (res.status === 402) {
        window.dispatchEvent(new CustomEvent(SUBSCRIPTION_EXPIRED_EVENT));
      }
      if (res.status === 401 && isAdminApiUrl(urlStr) && getStoredHomePin()) {
        clearStoredHomePin();
        window.dispatchEvent(new CustomEvent(HOME_PIN_REQUIRED_EVENT));
      }
    }

    return res;
  };
}
