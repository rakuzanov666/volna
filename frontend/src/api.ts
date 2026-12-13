import { isTauriApp, resolveApiUrl } from './utils/desktopBridge';
import type {
  Artist,
  AudioPreference,
  CollectionProvider,
  DiscoverAlbum,
  LinkableProvider,
  LyricsData,
  MusicProvider,
  OnboardingArtist,
  PlaybackResolution,
  Playlist,
  ServicesMap,
  Track,
  UserProfile,
  WaveSettings,
  YandexDiscoverResponse,
} from './types';

const TOKEN_KEY = 'pulsewave_jwt';

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token: string): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(resolveApiUrl(path), { ...init, headers });
  if (!resp.ok) {
    let errMsg = `Ошибка ${resp.status}`;
    try {
      const data = await resp.json();
      if (data?.detail) errMsg = String(data.detail);
    } catch {
      // ignore json parse err
    }
    throw new Error(errMsg);
  }
  const data = await resp.json();
  return (isTauriApp() ? rewriteRelativeApiUrls(data) : data) as T;
}

function rewriteRelativeApiUrls<T>(value: T): T {
  if (typeof value === 'string') {
    return (value.startsWith('/api/') ? resolveApiUrl(value) : value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteRelativeApiUrls(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = rewriteRelativeApiUrls(v);
    }
    return out as T;
  }
  return value;
}

function normalizeUser(user: UserProfile): UserProfile {
  if (user && user.avatar_url && !user.avatar_url.startsWith('data:')) {
    return { ...user, avatar_url: resolveApiUrl(user.avatar_url) };
  }
  return user;
}

export const api = {
  checkUsername: (username: string) =>
    apiFetch<{ available: boolean; reason?: string; username?: string }>(
      `/api/auth/check-username?username=${encodeURIComponent(username)}`
    ),

  register: async (username: string, email: string, password: string, display_name: string) => {
    const res = await apiFetch<{
      status: 'verify_email' | 'ok';
      email?: string;
      username?: string;
      pending_token?: string;
      token?: string;
      user?: UserProfile;
      services?: ServicesMap;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, display_name }),
    });
    return res.user ? { ...res, user: normalizeUser(res.user) } : res;
  },

  login: async (username: string, password: string) => {
    const res = await apiFetch<{
      status: 'ok' | 'verify_email' | '2fa_required';
      token?: string;
      user?: UserProfile;
      services?: ServicesMap;
      email?: string;
      username?: string;
      pending_token?: string;
      email_masked?: string;
      challenge_token?: string;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    return res.user ? { ...res, user: normalizeUser(res.user) } : res;
  },

  verifyEmail: async (token: string) => {
    const res = await apiFetch<{
      ok: boolean;
      token: string;
      user: UserProfile;
      services: ServicesMap;
    }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    return { ...res, user: normalizeUser(res.user) };
  },

  checkVerificationStatus: async (pending_token: string) => {
    const res = await apiFetch<{
      verified: boolean;
      token?: string;
      user?: UserProfile;
      services?: ServicesMap;
    }>(`/api/auth/verification-status?pending_token=${encodeURIComponent(pending_token)}`);
    return res.user ? { ...res, user: normalizeUser(res.user) } : res;
  },

  resendVerification: (pending_token: string, email = '') =>
    apiFetch<{ ok: boolean; already_verified?: boolean; pending_token?: string }>(
      '/api/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ pending_token, email }),
      }
    ),

  verify2FA: async (challenge_token: string, code: string) => {
    const res = await apiFetch<{
      status: 'ok';
      token: string;
      user: UserProfile;
      services: ServicesMap;
    }>('/api/auth/verify-2fa', {
      method: 'POST',
      body: JSON.stringify({ challenge_token, code }),
    });
    return { ...res, user: normalizeUser(res.user) };
  },

  resend2FA: (challenge_token: string) =>
    apiFetch<{ ok: boolean }>('/api/auth/2fa/resend', {
      method: 'POST',
      body: JSON.stringify({ challenge_token }),
    }),

  toggle2FA: async (enabled: boolean) => {
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/2fa/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
    return { user: normalizeUser(res.user) };
  },

  bindEmail: async (email: string) => {
    const res = await apiFetch<{ user: UserProfile; pending_token: string }>(
      '/api/auth/email/bind',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    );
    return { ...res, user: normalizeUser(res.user) };
  },

  getOnboardingArtists: (q = '') =>
    apiFetch<{ artists: OnboardingArtist[] }>(
      `/api/onboarding/artists${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`
    ),

  getRelatedOnboardingArtists: (artistId: string) =>
    apiFetch<{ artists: OnboardingArtist[] }>(
      `/api/onboarding/artists/${encodeURIComponent(artistId)}/related`
    ),

  completeOnboarding: async (artists: OnboardingArtist[]) => {
    const res = await apiFetch<{ ok: boolean; user: UserProfile }>('/api/onboarding/complete', {
      method: 'POST',
      body: JSON.stringify({ artists }),
    });
    return { ...res, user: normalizeUser(res.user) };
  },

  me: async () => {
    const res = await apiFetch<{
      user: UserProfile;
      services: ServicesMap;
      liked_uids: string[];
      last_track?: Track | null;
    }>('/api/auth/me');
    return { ...res, user: normalizeUser(res.user) };
  },

  updateProfile: async (payload: {
    username?: string;
    display_name?: string;
    audio_preference?: AudioPreference;
    avatar_url?: string;
  }) => {
    const res = await apiFetch<{ user: UserProfile; token: string }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return { ...res, user: normalizeUser(res.user) };
  },

  uploadAvatar: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await apiFetch<{ avatar_url: string }>('/api/auth/avatar', {
      method: 'POST',
      body: fd,
    });
    return {
      ...res,
      avatar_url: res.avatar_url && !res.avatar_url.startsWith('data:')
        ? resolveApiUrl(res.avatar_url)
        : res.avatar_url,
    };
  },

  connectService: (provider: LinkableProvider, value: string, mode: string = 'auto') =>
    apiFetch<{ services: ServicesMap }>('/api/services/connect', {
      method: 'POST',
      body: JSON.stringify({ provider, value, mode }),
    }),

  disconnectService: (provider: LinkableProvider) =>
    apiFetch<{ services: ServicesMap }>(`/api/services/${provider}`, {
      method: 'DELETE',
    }),

  saveSharedDeezerArl: (arl: string) =>
    apiFetch<{ configured: boolean; username?: string; can_lossless?: boolean }>(
      '/api/settings/deezer-arl',
      {
        method: 'POST',
        body: JSON.stringify({ arl }),
      }
    ),

  getWave: (
    settings: WaveSettings,
    lastTrackId = '',
    seedArtist = '',
    excludeIds: string[] = [],
    reset = false
  ) => {
    const q = new URLSearchParams({
      provider: settings.provider,
      mood: settings.mood,
      character: settings.character,
      language: settings.language,
    });
    if (settings.excludeLiked) q.set('exclude_liked', 'true');
    if (reset) q.set('reset', 'true');
    if (lastTrackId) q.set('last_track_id', lastTrackId);
    if (seedArtist) q.set('seed_artist', seedArtist);
    if (excludeIds.length > 0) {
      q.set('exclude_ids', excludeIds.slice(-60).join(','));
    }
    return apiFetch<{ provider: MusicProvider; title: string; tracks: Track[] }>(
      `/api/wave?${q.toString()}`
    );
  },

  search: (query: string, provider: 'all' | MusicProvider = 'all') =>
    apiFetch<{ tracks: Track[]; playlists: Playlist[]; artists: Artist[]; albums?: DiscoverAlbum[] }>(
      `/api/search?q=${encodeURIComponent(query)}&provider=${provider}`
    ),

  getCollectionLikes: (provider: CollectionProvider) =>
    apiFetch<{ tracks: Track[] }>(`/api/collection/${provider}/likes`),

  getCollectionPlaylists: (provider: CollectionProvider) =>
    apiFetch<{ playlists: Playlist[] }>(`/api/collection/${provider}/playlists`),

  getCollectionArtists: (provider: CollectionProvider) =>
    apiFetch<{ artists: Artist[] }>(`/api/collection/${provider}/artists`),

  getPlaylistDetail: (provider: MusicProvider, playlistId: string) =>
    apiFetch<{ playlist: Playlist | null; tracks: Track[] }>(
      `/api/playlists/${provider}/${encodeURIComponent(playlistId)}`
    ),

  getArtistDetail: (provider: MusicProvider, artistId: string) =>
    apiFetch<{
      artist: Artist | null;
      tracks: Track[];
      monthly_listeners?: number;
      latest_release?: DiscoverAlbum | null;
      albums?: DiscoverAlbum[];
    }>(`/api/artists/${provider}/${encodeURIComponent(artistId)}`),

  getYandexDiscover: () => apiFetch<YandexDiscoverResponse>('/api/discover/yandex'),

  getYandexAlbum: (albumId: string) =>
    apiFetch<{ album: DiscoverAlbum | null; tracks: Track[] }>(
      `/api/albums/yandex/${encodeURIComponent(albumId)}`
    ),

  getYandexGenreTracks: (genreId: string) =>
    apiFetch<{ genre_id: string; tracks: Track[] }>(
      `/api/genres/yandex/${encodeURIComponent(genreId)}`
    ),

  getLikedUids: (refresh = false) =>
    apiFetch<{ liked_uids: string[] }>(`/api/likes/uids${refresh ? '?refresh=true' : ''}`),

  toggleLike: (track: Track, desiredLiked?: boolean) =>
    apiFetch<{ liked: boolean; track_uid: string }>('/api/likes/toggle', {
      method: 'POST',
      body: JSON.stringify({
        track,
        ...(desiredLiked !== undefined ? { desired_liked: desiredLiked } : {}),
      }),
    }),

  resolvePlayback: async (track: Track, preference?: AudioPreference) => {
    const res = await apiFetch<PlaybackResolution>('/api/playback/resolve', {
      method: 'POST',
      body: JSON.stringify({ track, preference }),
    });
    if (res?.stream_url) {
      res.stream_url = resolveApiUrl(res.stream_url);
    }
    return res;
  },

  getSpotifyOAuthConfig: () =>
    apiFetch<{ client_id: string; redirect_uri: string }>('/api/services/spotify/config'),

  startSpotifyOAuth: (client_id: string, save_default = true) =>
    apiFetch<{ auth_url: string; redirect_uri: string; client_id: string }>(
      '/api/services/spotify/oauth/start',
      {
        method: 'POST',
        body: JSON.stringify({ client_id, save_default }),
      }
    ),

  getSpotifySdkToken: () =>
    apiFetch<{ connected: boolean; token: string; product?: string; auto_refresh?: boolean }>(
      '/api/services/spotify/sdk-token'
    ),

  sendTelemetry: (payload: {
    event: 'start' | 'pause' | 'resume' | 'seek' | 'progress' | 'finish' | 'skip' | 'like' | 'dislike';
    track: Track;
    position: number;
    duration: number;
    is_playing: boolean;
    quality_label?: string;
    matched_ym_id?: string;
    matched_ym_album_id?: string;
    spotify_device_id?: string;
    play_id?: string;
    from_wave?: boolean;
    skip_ynison?: boolean;
  }) =>
    apiFetch<{ ok: boolean; actions: string[] }>('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncTransfer: (payload: {
    source_provider: string;
    target_provider: string;
    playlist_id?: string;
    create_playlist_name?: string;
    limit?: number;
  }) =>
    apiFetch<{
      source_count: number;
      matched_count: number;
      skipped_count: number;
      target_playlist: string;
      message: string;
    }>('/api/sync/transfer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLyrics: (track: Track) => {
    const q = new URLSearchParams({
      provider: track.provider,
      track_id: track.id,
      title: track.title,
      artist: track.artist,
      duration: String(track.duration || 0),
    });
    return apiFetch<LyricsData>(`/api/lyrics?${q.toString()}`);
  },
};
