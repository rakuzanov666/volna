/**
 * Official Spotify Web Playback SDK silent bridge ("Volna").
 * Creates a muted (volume: 0) Spotify Connect device named "Volna" in the browser
 * whenever the user has connected a Spotify Premium OAuth token (with `streaming`
 * + `user-modify-playback-state` scopes).
 *
 * When Volna plays ANY track (even from Yandex Wave, SoundCloud, or Deezer FLAC),
 * the backend syncs playback state to this silent Spotify Connect device so:
 *   1. Spotify API officially sees live playback on device "Volna"
 *   2. Native Spotify <-> Discord integration automatically picks up the track!
 *   3. Spotify history, stats, and recommendations learn from listening.
 */

export type SpotifyBridgeStatus = 'off' | 'connecting' | 'ready' | 'unavailable';

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  setVolume: (vol: number) => Promise<void>;
  addListener: (event: string, cb: (payload: Record<string, unknown>) => void) => void;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (opts: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume: number;
      }) => SpotifyPlayerInstance;
    };
  }
}

let sdkLoadPromise: Promise<boolean> | null = null;

function ensureSpotifySdkLoaded(): Promise<boolean> {
  if (window.Spotify?.Player) return Promise.resolve(true);
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise<boolean>((resolve) => {
    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    const timeout = window.setTimeout(() => resolve(false), 9000);
    window.onSpotifyWebPlaybackSDKReady = () => {
      window.clearTimeout(timeout);
      if (prevReady) prevReady();
      resolve(true);
    };

    const existing = document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://sdk.scdn.co/spotify-player.js';
      s.async = true;
      s.onerror = () => {
        window.clearTimeout(timeout);
        resolve(false);
      };
      document.head.appendChild(s);
    }
  });
  return sdkLoadPromise;
}

export class SpotifyPresenceBridge {
  private player: SpotifyPlayerInstance | null = null;
  private deviceId = '';
  private status: SpotifyBridgeStatus = 'off';
  private onStatusChange?: (status: SpotifyBridgeStatus, deviceId: string) => void;

  public getDeviceId(): string {
    return this.deviceId;
  }

  public getStatus(): SpotifyBridgeStatus {
    return this.status;
  }

  private emit(status: SpotifyBridgeStatus, deviceId = ''): void {
    this.status = status;
    this.deviceId = deviceId;
    this.onStatusChange?.(status, deviceId);
  }

  public async connect(
    getToken: () => Promise<string>,
    onChange?: (status: SpotifyBridgeStatus, deviceId: string) => void
  ): Promise<void> {
    this.onStatusChange = onChange;
    this.disconnect();
    this.emit('connecting', '');

    const loaded = await ensureSpotifySdkLoaded();
    if (!loaded || !window.Spotify?.Player) {
      this.emit('unavailable', '');
      return;
    }

    const player = new window.Spotify.Player({
      name: 'Volna',
      volume: 0,
      getOAuthToken: (cb) => {
        getToken()
          .then((tok) => cb(tok || ''))
          .catch(() => cb(''));
      },
    });

    player.addListener('ready', (data) => {
      const id = String(data.device_id || '');
      // Enforce volume 0 so Spotify never produces duplicate sound
      player.setVolume(0).catch(() => {});
      this.emit('ready', id);
    });

    player.addListener('not_ready', () => {
      this.emit('connecting', '');
    });

    player.addListener('initialization_error', () => this.emit('unavailable', ''));
    player.addListener('authentication_error', () => this.emit('unavailable', ''));
    player.addListener('account_error', () => this.emit('unavailable', ''));

    this.player = player;
    const ok = await player.connect().catch(() => false);
    if (!ok) {
      this.emit('unavailable', '');
    }
  }

  public disconnect(): void {
    if (this.player) {
      try {
        this.player.disconnect();
      } catch {
        // ignore
      }
      this.player = null;
    }
    this.deviceId = '';
    this.status = 'off';
    this.onStatusChange?.('off', '');
  }
}

export const spotifyBridge = new SpotifyPresenceBridge();
