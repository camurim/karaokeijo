export function isDesktop(): boolean;
export function isTauri(): boolean;
export function isWeb(): boolean;
export function toggleAppFullscreen(): Promise<boolean>;
export function isAppFullscreen(): Promise<boolean>;
export function setAppAlwaysOnTop(alwaysOnTop: boolean): Promise<void>;
export function toggleAppMaximize(): Promise<void>;
