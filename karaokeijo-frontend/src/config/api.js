import axios from 'axios';
import { isTauri } from '../utils/platform';

export const SERVER_URL_STORAGE_KEY = 'SERVER_URL';
export const DEFAULT_LOCAL_SERVER_URL = 'http://localhost:8000';
export const DEFAULT_SAAS_SERVER_URL =
  import.meta.env?.VITE_API_URL || 'https://api.karaokeijo.com';
export const DEFAULT_SERVER_URL = DEFAULT_SAAS_SERVER_URL;
export const PUBLIC_WEB_URL =
  import.meta.env?.VITE_WEB_URL || 'https://karaokeijo.com';
export const SERVER_URL_CHANGED_EVENT = 'karaokeijo:server-url-changed';

/**
 * Normaliza a URL base do servidor removendo barras finais e garantindo esquema HTTP/HTTPS.
 *
 * @param {string | null | undefined} rawUrl
 * @returns {string}
 */
export function normalizeServerUrl(rawUrl) {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

/**
 * Retorna a URL base configurada do servidor backend.
 * - Na Web: retorna '' (usa caminhos relativos / proxy do Vite ou Nginx).
 * - No Tauri Desktop: lê localStorage("SERVER_URL"), com fallback para VITE_API_URL ou http://localhost:8000.
 *
 * @returns {string}
 */
export function getServerUrl() {
  if (!isTauri()) {
    return '';
  }

  const stored = typeof window !== 'undefined' ? window.localStorage.getItem(SERVER_URL_STORAGE_KEY) : null;
  const envUrl = import.meta.env?.VITE_API_URL;
  return normalizeServerUrl(stored || envUrl || DEFAULT_SERVER_URL);
}

/**
 * Atualiza a URL do servidor no localStorage (usado no modo Tauri Desktop)
 * e notifica a aplicação para reconectar WebSockets e atualizar o axios.
 *
 * @param {string} url
 * @returns {string} URL normalizada efetiva
 */
export function setServerUrl(url) {
  const normalized = normalizeServerUrl(url);
  if (typeof window !== 'undefined') {
    if (normalized) {
      window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
  }

  const effective = getServerUrl();
  if (isTauri()) {
    axios.defaults.baseURL = effective;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SERVER_URL_CHANGED_EVENT, { detail: { serverUrl: effective } }));
  }

  return effective;
}

/**
 * Retorna o prefixo base da API REST:
 * - Web: '/api'
 * - Tauri Desktop: '<SERVER_URL>/api'
 *
 * @returns {string}
 */
export function getApiBaseUrl() {
  const serverUrl = getServerUrl();
  return serverUrl ? `${serverUrl}/api` : '/api';
}

/**
 * Resolve qualquer caminho de endpoint REST para a URL correta conforme a plataforma.
 * Aceita tanto '/api/player/session' quanto '/player/track-finished'.
 *
 * @param {string} path
 * @returns {string}
 */
export function apiUrl(path) {
  if (!path) return getApiBaseUrl();
  if (/^https?:\/\//i.test(path)) return path;

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const serverUrl = getServerUrl();
  return serverUrl ? `${serverUrl}${normalizedPath}` : normalizedPath;
}

/**
 * Monta a URL do WebSocket conforme a plataforma:
 * - Web: usa o host atual (ou porta 8000 quando rodando no dev server Vite na porta 5173).
 * - Tauri Desktop: deriva ws:// ou wss:// a partir de getServerUrl().
 *
 * @param {string} [path='/ws/session']
 * @returns {string}
 */
export function getWsUrl(path = '/ws/session') {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (isTauri()) {
    const serverUrl = getServerUrl();
    const wsBase = serverUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}${normalizedPath}`;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.port === '5173'
    ? `${window.location.hostname}:8000`
    : window.location.host;
  return `${protocol}//${host}${normalizedPath}`;
}

/**
 * Resolve caminhos de mídia relativos (ex: '/karaokeijo-media/...') para o servidor configurado no Desktop.
 *
 * @param {string | null | undefined} url
 * @returns {string}
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const normalizedPath = url.startsWith('/') ? url : `/${url}`;
  const serverUrl = getServerUrl();
  return serverUrl ? `${serverUrl}${normalizedPath}` : normalizedPath;
}

let interceptorInstalled = false;

/**
 * No modo Tauri Desktop, configura axios.defaults.baseURL e intercepta chamadas
 * fetch() relativas para '/api/', '/player/' e '/karaokeijo-media/' de forma transparente,
 * preservando 100% do código React compartilhado entre Web e Desktop.
 */
export function setupDesktopApiBridge() {
  if (!isTauri() || interceptorInstalled || typeof window === 'undefined') {
    return;
  }

  interceptorInstalled = true;
  axios.defaults.baseURL = getServerUrl();

  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string' && /^\/(api|player|karaokeijo-media)(\/|\?|$)/.test(input)) {
      return nativeFetch(apiUrl(input), init);
    }
    return nativeFetch(input, init);
  };
}
