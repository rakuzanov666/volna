// Tauri v2 Desktop Bridge — works seamlessly in both Web browser and native Windows Tauri app.

export const DEFAULT_DISCORD_APP_ID = '1579163522556756029';
export const REMOTE_API_ORIGIN = 'https://volna.faketraffic.ru';

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriApp(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  if (isTauriApp()) {
    return `${REMOTE_API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
  }
  return path;
}

export function resolveWsUrl(path: string): string {
  if (isTauriApp()) {
    return `wss://volna.faketraffic.ru${path.startsWith('/') ? path : `/${path}`}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path.startsWith('/') ? path : `/${path}`}`;
}

async function tauriInvoke<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  if (!isTauriApp()) return null;
  try {
    return await window.__TAURI_INTERNALS__!.invoke<T>(cmd, args);
  } catch {
    return null;
  }
}

export const desktopWindow = {
  minimize: () => tauriInvoke('win_minimize'),
  toggleMaximize: () => tauriInvoke<boolean>('win_toggle_maximize'),
  closeToTray: () => tauriInvoke('win_close_to_tray'),
  startDrag: () => tauriInvoke('win_start_drag'),
  isMaximized: () => tauriInvoke<boolean>('win_is_maximized'),
};

export async function getDesktopVersion(): Promise<string | null> {
  return tauriInvoke<string>('get_desktop_version');
}

export async function downloadDesktopUpdate(url: string, version: string): Promise<string> {
  if (!isTauriApp()) throw new Error('Доступно только в приложении для ПК');
  return window.__TAURI_INTERNALS__!.invoke<string>('download_desktop_update', { url, version });
}

export async function installDesktopUpdate(installerPath: string): Promise<void> {
  if (!isTauriApp()) throw new Error('Доступно только в приложении для ПК');
  await window.__TAURI_INTERNALS__!.invoke('install_desktop_update', { installerPath });
}

export function isNewerSemver(remote: string, local: string): boolean {
  const parse = (v: string) =>
    String(v || '')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n.replace(/\D.*$/, ''), 10) || 0);
  const a = parse(remote);
  const b = parse(local);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

export interface DiscordRpcPayload {
  enabled: boolean;
  clientId: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
}

export function syncDiscordRpc(payload: DiscordRpcPayload): void {
  if (!isTauriApp()) return;
  const resolvedCover =
    payload.coverUrl && !/^https?:\/\//i.test(payload.coverUrl)
      ? `${REMOTE_API_ORIGIN}${payload.coverUrl.startsWith('/') ? payload.coverUrl : `/${payload.coverUrl}`}`
      : payload.coverUrl;

  void tauriInvoke('update_discord_rpc', {
    payload: {
      enabled: payload.enabled,
      client_id: (payload.clientId || DEFAULT_DISCORD_APP_ID).trim(),
      title: payload.title || '',
      artist: payload.artist || '',
      album: payload.album || '',
      cover_url: resolvedCover || '',
      is_playing: payload.isPlaying,
      current_time_sec: Math.max(0, Math.floor(payload.currentTimeSec || 0)),
      duration_sec: Math.max(0, Math.floor(payload.durationSec || 0)),
    },
  });
}

export type NativeDesktopAction = 'toggle-play' | 'next' | 'prev';

export function subscribeNativeActions(handler: (action: NativeDesktopAction) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<NativeDesktopAction>;
    if (custom?.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener('volna-native-action', listener);
  return () => window.removeEventListener('volna-native-action', listener);
}
