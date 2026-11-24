import { isTauri as tauriIsTauri } from '@tauri-apps/api/core';

/**
 * Retorna true quando a aplicação está rodando dentro do shell desktop Tauri v2.
 */
export function isDesktop() {
  try {
    return tauriIsTauri();
  } catch {
    return false;
  }
}

/**
 * Alias direto para compatibilidade semântica com a API do Tauri.
 */
export function isTauri() {
  return isDesktop();
}

/**
 * Retorna true quando a aplicação está rodando em um navegador Web padrão.
 */
export function isWeb() {
  return !isDesktop();
}

/**
 * Alterna o modo Tela Cheia usando a API nativa da janela no Tauri v2,
 * ou a Fullscreen API do navegador na versão Web.
 *
 * @returns {Promise<boolean>} Novo estado de tela cheia
 */
export async function toggleAppFullscreen() {
  if (isDesktop()) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const appWindow = getCurrentWindow();
    const currentlyFullscreen = await appWindow.isFullscreen();
    const nextState = !currentlyFullscreen;
    await appWindow.setFullscreen(nextState);
    return nextState;
  }

  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen();
    return true;
  }

  if (document.exitFullscreen) {
    await document.exitFullscreen();
  }
  return false;
}

/**
 * Consulta o estado atual de Tela Cheia (nativo no Tauri ou DOM na Web).
 *
 * @returns {Promise<boolean>}
 */
export async function isAppFullscreen() {
  if (isDesktop()) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow().isFullscreen();
  }
  return Boolean(document.fullscreenElement);
}

/**
 * Define se a janela desktop deve permanecer sempre no topo (no-op na Web).
 *
 * @param {boolean} alwaysOnTop
 */
export async function setAppAlwaysOnTop(alwaysOnTop) {
  if (!isDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setAlwaysOnTop(alwaysOnTop);
}

/**
 * Maximiza ou restaura a janela desktop (no-op na Web).
 */
export async function toggleAppMaximize() {
  if (!isDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}
