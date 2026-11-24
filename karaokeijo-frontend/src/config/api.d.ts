export const SERVER_URL_STORAGE_KEY: string;
export const DEFAULT_LOCAL_SERVER_URL: string;
export const DEFAULT_SAAS_SERVER_URL: string;
export const DEFAULT_SERVER_URL: string;
export const PUBLIC_WEB_URL: string;
export const SERVER_URL_CHANGED_EVENT: string;

export function normalizeServerUrl(rawUrl?: string | null): string;
export function getServerUrl(): string;
export function setServerUrl(url: string): string;
export function getApiBaseUrl(): string;
export function apiUrl(path: string): string;
export function getWsUrl(path?: string): string;
export function resolveMediaUrl(url?: string | null): string;
export function setupDesktopApiBridge(): void;
