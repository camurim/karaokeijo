export interface DesktopDownloadOption {
  id: 'windows' | 'linux-appimage' | 'linux-deb';
  os: 'windows' | 'linux';
  label: string;
  format: string;
  description: string;
  url: string;
}

export const DESKTOP_APP_VERSION =
  import.meta.env?.VITE_DESKTOP_APP_VERSION || '1.0.0';

export const DESKTOP_DOWNLOADS: DesktopDownloadOption[] = [
  {
    id: 'windows',
    os: 'windows',
    label: 'Windows (64-bit)',
    format: '.exe (Instalador)',
    description: 'Windows 10 / 11 • Autoplay nativo WebView2 e Tela Cheia F11',
    url:
      import.meta.env?.VITE_DESKTOP_DOWNLOAD_WINDOWS_URL ||
      '/downloads/Karaokeijo_setup_x64.exe',
  },
  {
    id: 'linux-appimage',
    os: 'linux',
    label: 'Linux (Universal)',
    format: '.AppImage',
    description: 'Ubuntu, Fedora, Mint, Arch • Execute direto sem instalar',
    url:
      import.meta.env?.VITE_DESKTOP_DOWNLOAD_LINUX_APPIMAGE_URL ||
      '/downloads/Karaokeijo_amd64.AppImage',
  },
  {
    id: 'linux-deb',
    os: 'linux',
    label: 'Linux (Debian / Ubuntu)',
    format: '.deb',
    description: 'Instalador nativo para Ubuntu, Debian e derivados',
    url:
      import.meta.env?.VITE_DESKTOP_DOWNLOAD_LINUX_DEB_URL ||
      '/downloads/Karaokeijo_amd64.deb',
  },
];

export function detectUserOS(): 'windows' | 'linux' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const ua = `${navigator.userAgent || ''} ${navigator.platform || ''}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('linux')) return 'linux';
  return 'other';
}
