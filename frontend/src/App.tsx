import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { api, getStoredToken, setStoredToken } from './api';
import type {
  Artist,
  AudioPreference,
  CollectionProvider,
  DiscoverAlbum,
  DiscoverGenre,
  LyricsData,
  MusicProvider,
  OnboardingArtist,
  PlaybackResolution,
  Playlist,
  ServicesMap,
  ThemeMode,
  Track,
  UserProfile,
  WaveSettings,
  YandexDiscoverResponse,
} from './types';
import { LangContext, pluralTracksL, resolveLang, STRINGS, type LangPref } from './i18n';
import { YandexDiscoverSections } from './components/YandexDiscoverSections';
import { AlbumDetailView, ArtistDetailView } from './components/DetailViews';
import {
  extractOklchFromCover,
  setDocumentHueChroma,
  triggerHeartBurst,
} from './utils/colorExtractor';
import { IntroSplash, type SplashMode } from './components/IntroSplash';
import {
  spotifyBridge,
  type SpotifyBridgeStatus,
} from './utils/spotifyPresenceBridge';
import { MdIcon } from './components/MdIcon';
import { ArtistLinks } from './components/ArtistLinks';
import { WaveOrbHero } from './components/WaveOrbHero';
import { LyricsOverlay } from './components/LyricsOverlay';
import {
  AlbumGrid,
  ArtistGrid,
  PlaylistGrid,
  SearchableTrackSection,
  TrackList,
  TwoColumnTrackGrid,
  formatTime,
  providerBadgeLabel,
} from './components/TrackList';
import { AccountModal, ServicesModal, type ServicesHubTab } from './components/Modals';
import { LibraryView } from './components/LibraryView';
import { ServiceDropdown } from './components/ServiceDropdown';
import { ServiceIcon } from './components/ServiceIcon';
import { WindowTitlebar } from './components/WindowTitlebar';
import {
  DEFAULT_DISCORD_APP_ID,
  downloadDesktopUpdate,
  getDesktopVersion,
  installDesktopUpdate,
  isNewerSemver,
  isTauriApp,
  resolveApiUrl,
  resolveWsUrl,
  subscribeNativeActions,
  syncDiscordRpc,
} from './utils/desktopBridge';

type NavTab = 'wave' | 'collection' | 'search';

const EMPTY_SERVICES: ServicesMap = {
  soundcloud: { connected: false },
  yandex: { connected: false },
  vk: { connected: false },
  spotify: { connected: false },
  deezer: { connected: false },
  deezer_shared_available: false,
};

const normalizeAudioPref = (pref?: string | null): AudioPreference => {
  switch (pref) {
    case 'deezer_flac':
    case 'deezer':
      return 'deezer';
    case 'uncensored_sc':
    case 'soundcloud':
      return 'soundcloud';
    case 'max_quality_ym':
    case 'hq_320':
    case 'yandex':
      return 'yandex';
    case 'vk':
      return 'vk';
    case 'native':
      return 'native';
    case 'fcensor_uncensored':
      return 'fcensor_uncensored';
    case 'max_lossless':
    default:
      return 'max_lossless';
  }
};

const LAST_PLAYER_KEY = 'volna_last_player_v1';
const WAVE_SETTINGS_KEY = 'volna_wave_settings_v1';
const NAV_TAB_KEY = 'volna_nav_v1';
const COLL_PROVIDER_KEY = 'volna_coll_provider_v1';
const AUDIO_PREFS_KEY = 'volna_audio_prefs_v1';
const COVER_BACKDROP_KEY = 'volna_cover_backdrop_v1';

interface SavedPlayerState {
  queue: Track[];
  currentIndex: number;
  currentTime: number;
  isWaveMode: boolean;
}

function loadSavedWaveSettings(): WaveSettings {
  try {
    const raw = localStorage.getItem(WAVE_SETTINGS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<WaveSettings>;
      return {
        provider: p.provider || 'auto',
        mood: p.mood || 'all',
        character: p.character || 'default',
        language: p.language || 'any',
        excludeLiked: Boolean(p.excludeLiked),
      };
    }
  } catch {
    // ignore
  }
  return {
    provider: 'auto',
    mood: 'all',
    character: 'default',
    language: 'any',
    excludeLiked: false,
  };
}

function loadSavedAudioPrefs(): { volume: number; muted: boolean; repeatOne: boolean } {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<{ volume: number; muted: boolean; repeatOne: boolean }>;
      return {
        volume: typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.85,
        muted: Boolean(p.muted),
        repeatOne: Boolean(p.repeatOne),
      };
    }
  } catch {
    // ignore
  }
  return { volume: 0.85, muted: false, repeatOne: false };
}

function loadSavedPlayerState(): SavedPlayerState | null {
  try {
    const raw = localStorage.getItem(LAST_PLAYER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPlayerState;
    if (
      Array.isArray(parsed?.queue) &&
      parsed.queue.length > 0 &&
      typeof parsed.currentIndex === 'number' &&
      parsed.currentIndex >= 0 &&
      parsed.currentIndex < parsed.queue.length
    ) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('m3_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [coverBackdrop, setCoverBackdrop] = useState<boolean>(() => {
    try {
      const s = localStorage.getItem(COVER_BACKDROP_KEY);
      return s === 'false' ? false : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COVER_BACKDROP_KEY, String(coverBackdrop));
    } catch {
      // ignore
    }
  }, [coverBackdrop]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('m3_theme', theme);
  }, [theme]);

  // Navigation & Overlays
  const [nav, setNav] = useState<NavTab>(() => {
    try {
      const s = localStorage.getItem(NAV_TAB_KEY);
      if (s === 'wave' || s === 'collection' || s === 'search') return s;
    } catch {
      // ignore
    }
    return 'wave';
  });
  useEffect(() => {
    try {
      localStorage.setItem(NAV_TAB_KEY, nav);
    } catch {
      // ignore
    }
  }, [nav]);

  const [accountOpen, setAccountOpen] = useState<boolean>(false);
  const [servicesModal, setServicesModal] = useState<{
    open: boolean;
    tab: ServicesHubTab;
    mode?: 'settings' | 'services';
  }>({
    open: false,
    tab: 'yandex',
    mode: 'services',
  });
  const [fullscreenState, setFullscreenState] = useState<{
    open: boolean;
    showLyrics: boolean;
  }>({ open: false, showLyrics: true });
  const [qualityMenuOpen, setQualityMenuOpen] = useState<boolean>(false);
  const [mobileQualityOpen, setMobileQualityOpen] = useState<boolean>(false);
  const [qualitySubmenu, setQualitySubmenu] = useState<'main' | 'services'>('main');
  useEffect(() => {
    if (!qualityMenuOpen && !mobileQualityOpen) setQualitySubmenu('main');
  }, [qualityMenuOpen, mobileQualityOpen]);
  const [snackMsg, setSnackMsg] = useState<string>('');
  const [desktopUpdate, setDesktopUpdate] = useState<{
    version: string;
    url: string;
    state: 'available' | 'downloading' | 'ready' | 'installing';
    installerPath?: string;
  } | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState<boolean>(false);

  // Auth & Services
  const [user, setUser] = useState<UserProfile | null>(null);
  const [services, setServices] = useState<ServicesMap>(EMPTY_SERVICES);
  const [spotifyBridgeStatus, setSpotifyBridgeStatus] = useState<SpotifyBridgeStatus>('off');
  const [likedSet, setLikedSet] = useState<Set<string>>(new Set());
  const [audioPref, setAudioPref] = useState<AudioPreference>('max_lossless');
  const [yandexDiscover, setYandexDiscover] = useState<YandexDiscoverResponse | null>(null);
  const [langPref, setLangPref] = useState<LangPref>(() => {
    try {
      const saved = localStorage.getItem('volna_lang') as LangPref | null;
      if (saved === 'system' || saved === 'ru' || saved === 'en' || saved === 'uk') return saved;
    } catch {
      // ignore
    }
    return 'system';
  });
  useEffect(() => {
    try {
      localStorage.setItem('volna_lang', langPref);
    } catch {
      // ignore
    }
  }, [langPref]);
  const lang = resolveLang(langPref);
  const L = STRINGS[lang];
  const tr = useCallback(
    (ru: string, en: string, uk: string) => (lang === 'en' ? en : lang === 'uk' ? uk : ru),
    [lang]
  );

  // Audio Engine & Telemetry refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sbarPillRef = useRef<HTMLDivElement | null>(null);
  const sbarTimeRef = useRef<HTMLSpanElement | null>(null);
  const sbarDragRef = useRef<number | null>(null);
  const sbarVolRef = useRef<HTMLDivElement | null>(null);
  const sbarVolDraggingRef = useRef<boolean>(false);
  const sbarVolDragValRef = useRef<number>(0.85);
  const hlsRef = useRef<Hls | null>(null);
  const playReqIdRef = useRef<number>(0);
  const waveReqIdRef = useRef<number>(0);
  const waveRefillInFlightRef = useRef<boolean>(false);
  const playSessionIdRef = useRef<string>('');
  const ynisonWsRef = useRef<WebSocket | null>(null);
  const ynisonConnectedRef = useRef<boolean>(false);
  const suppressYnisonUntilRef = useRef<number>(0);
  const suppressYnisonVolUntilRef = useRef<number>(0);
  const volumeRef = useRef<number>(0.85);
  const mutedRef = useRef<boolean>(false);
  const queueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const loadAndPlayTrackRef = useRef<
    ((track: Track, prefOverride?: AudioPreference, seekToSec?: number) => Promise<void>) | null
  >(null);
  const qualityWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileQualityWrapRef = useRef<HTMLDivElement | null>(null);
  const miniSwipeRef = useRef<{
    x: number;
    y: number;
    id: number;
    active: boolean;
    dx: number;
  } | null>(null);
  const miniSwipeSuppressClickRef = useRef<boolean>(false);

  const savedInitRef = useRef<SavedPlayerState | null>(null);
  if (savedInitRef.current === null) {
    savedInitRef.current = loadSavedPlayerState() || {
      queue: [],
      currentIndex: -1,
      currentTime: 0,
      isWaveMode: false,
    };
  }
  const hasLoadedStreamRef = useRef<boolean>(false);

  const [queue, setQueue] = useState<Track[]>(() => savedInitRef.current?.queue || []);
  const [currentIndex, setCurrentIndex] = useState<number>(
    () => savedInitRef.current?.currentIndex ?? -1
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(
    () => savedInitRef.current?.currentTime || 0
  );
  const [duration, setDuration] = useState<number>(() => {
    const s = savedInitRef.current;
    return s && s.currentIndex >= 0 && s.queue[s.currentIndex]
      ? s.queue[s.currentIndex].duration || 0
      : 0;
  });
  const savedAudioPrefsRef = useRef(loadSavedAudioPrefs());
  const [volume, setVolume] = useState<number>(() => savedAudioPrefsRef.current.volume);
  const [muted, setMuted] = useState<boolean>(() => savedAudioPrefsRef.current.muted);
  volumeRef.current = volume;
  mutedRef.current = muted;
  const [repeatOne, setRepeatOne] = useState<boolean>(() => savedAudioPrefsRef.current.repeatOne);
  const [resolution, setResolution] = useState<PlaybackResolution | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify({ volume, muted, repeatOne }));
      } catch {
        // ignore
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [volume, muted, repeatOne]);

  // Wave
  const [isWaveMode, setIsWaveMode] = useState<boolean>(
    () => savedInitRef.current?.isWaveMode || false
  );
  const isWaveModeRef = useRef<boolean>(isWaveMode);
  isWaveModeRef.current = isWaveMode;
  const [isLoadingWave, setIsLoadingWave] = useState<boolean>(false);
  const [waveTracks, setWaveTracks] = useState<Track[]>([]);
  const [waveSettings, setWaveSettings] = useState<WaveSettings>(() => loadSavedWaveSettings());

  useEffect(() => {
    try {
      localStorage.setItem(WAVE_SETTINGS_KEY, JSON.stringify(waveSettings));
    } catch {
      // ignore
    }
  }, [waveSettings]);

  // Lyrics
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState<boolean>(false);

  // Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchProvider, setSearchProvider] = useState<'all' | MusicProvider>('all');
  const [searchTab, setSearchTab] = useState<'top' | 'tracks' | 'albums' | 'artists' | 'playlists'>('top');
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<{
    tracks: Track[];
    playlists: Playlist[];
    artists: Artist[];
    albums: DiscoverAlbum[];
  }>({ tracks: [], playlists: [], artists: [], albums: [] });

  // Collection
  const collManuallyPickedRef = useRef<boolean>(false);
  const [collProvider, setCollProvider] = useState<CollectionProvider>(() => {
    try {
      const s = localStorage.getItem(COLL_PROVIDER_KEY);
      if (s === 'soundcloud' || s === 'yandex' || s === 'spotify' || s === 'vk') {
        return s;
      }
    } catch {
      // ignore
    }
    return 'spotify';
  });
  useEffect(() => {
    try {
      localStorage.setItem(COLL_PROVIDER_KEY, collProvider);
    } catch {
      // ignore
    }
  }, [collProvider]);
  const [discordRpcEnabled, setDiscordRpcEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('volna_discord_rpc_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('volna_discord_rpc_v1', discordRpcEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [discordRpcEnabled]);

  const [discordAppId, setDiscordAppId] = useState<string>(() => {
    try {
      return localStorage.getItem('volna_discord_app_id_v1') || DEFAULT_DISCORD_APP_ID;
    } catch {
      return DEFAULT_DISCORD_APP_ID;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('volna_discord_app_id_v1', discordAppId);
    } catch {
      // ignore
    }
  }, [discordAppId]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return !getStoredToken() || !sessionStorage.getItem('volna_intro_seen');
    } catch {
      return true;
    }
  });
  const [splashMode, setSplashMode] = useState<SplashMode>('loading');
  const [splashReady, setSplashReady] = useState<boolean>(false);
  const [collLoading, setCollLoading] = useState<boolean>(false);
  const [collLikes, setCollLikes] = useState<Track[]>([]);
  const [collPlaylists, setCollPlaylists] = useState<Playlist[]>([]);
  const [collArtists, setCollArtists] = useState<Artist[]>([]);

  // Detail drill-down
  const [detailView, setDetailView] = useState<{
    type: 'playlist' | 'artist' | 'album';
    title: string;
    subtitle: string;
    cover: string;
    provider: MusicProvider;
    tracks: Track[];
    loading: boolean;
    albumMeta?: DiscoverAlbum;
    monthlyListeners?: number;
    latestRelease?: DiscoverAlbum | null;
    albums?: DiscoverAlbum[];
  } | null>(null);

  const currentTrack: Track | null =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const snack = useCallback((msg: string) => {
    setSnackMsg(msg);
  }, []);

  useEffect(() => {
    if (!snackMsg) return;
    const t = setTimeout(() => setSnackMsg(''), 2500);
    return () => clearTimeout(t);
  }, [snackMsg]);

  // Close quality menus on outside click
  useEffect(() => {
    if (!qualityMenuOpen && !mobileQualityOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (qualityMenuOpen && qualityWrapRef.current && !qualityWrapRef.current.contains(target)) {
        setQualityMenuOpen(false);
      }
      if (
        mobileQualityOpen &&
        mobileQualityWrapRef.current &&
        !mobileQualityWrapRef.current.contains(target)
      ) {
        setMobileQualityOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [qualityMenuOpen, mobileQualityOpen]);

  // Connect muted official Spotify Web Playback SDK device ("Volna") whenever Spotify is linked
  useEffect(() => {
    if (!user || !services.spotify?.connected) {
      spotifyBridge.disconnect();
      setSpotifyBridgeStatus('off');
      return;
    }
    spotifyBridge.connect(
      async () => {
        const res = await api.getSpotifySdkToken();
        return res.token || '';
      },
      (status) => setSpotifyBridgeStatus(status)
    );
    return () => {
      spotifyBridge.disconnect();
    };
  }, [
    user?.id,
    services.spotify?.connected,
    services.spotify?.auth_type,
    services.spotify?.external_user_id,
  ]);

  // Handle fallback full-page Spotify OAuth callback (?spotify=ok or ?spotify_err=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const spOk = params.get('spotify');
    const spErr = params.get('spotify_err');
    if (!spOk && !spErr) return;
    if (spOk === 'ok') {
      snack(
        tr(
          'Spotify подключён через Client ID • автопродление активно',
          'Spotify connected via Client ID • auto-refresh active',
          'Spotify підключено через Client ID • автопродовження активне'
        )
      );
      api
        .me()
        .then((me) => setServices(me.services))
        .catch(() => {});
    } else if (spErr) {
      snack(`Spotify: ${spErr}`);
    }
    params.delete('spotify');
    params.delete('spotify_err');
    const cleanSearch = params.toString();
    const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }, [snack, tr]);

  // Telemetry dispatcher (Yandex /play-audio + Rotor + persistent Ynison "Volna" + Spotify Connect "Volna")
  const reportTelemetry = useCallback(
    (
      event:
        | 'start'
        | 'pause'
        | 'resume'
        | 'seek'
        | 'progress'
        | 'finish'
        | 'skip'
        | 'like'
        | 'dislike',
      trackOverride?: Track | null,
      resOverride?: PlaybackResolution | null,
      playingOverride?: boolean,
      posOverride?: number
    ) => {
      const tr = trackOverride ?? currentTrack;
      if (!tr || !user) return;
      const res = resOverride ?? resolution;
      const pos = posOverride ?? audioRef.current?.currentTime ?? 0;
      const dur = audioRef.current?.duration || tr.duration || 0;
      const nowPlaying = playingOverride ?? isPlaying;

      if (
        ynisonConnectedRef.current &&
        ynisonWsRef.current &&
        ynisonWsRef.current.readyState === WebSocket.OPEN &&
        Date.now() >= suppressYnisonUntilRef.current &&
        ['start', 'resume', 'pause', 'seek', 'progress'].includes(event)
      ) {
        const q = queueRef.current;
        const cIdx = currentIndexRef.current;
        const winStart = Math.max(0, cIdx - 3);
        const winEnd = Math.min(q.length, winStart + 20);
        const items: { id: string; album_id?: string; title?: string; cover_url?: string }[] = [];
        let mappedIdx = -1;
        for (let i = winStart; i < winEnd; i++) {
          const item = q[i];
          const rawId =
            item.provider === 'yandex'
              ? String(item.id || '').replace('ym:', '').split(':')[0].trim()
              : i === cIdx
                ? String(res?.telemetry_ym_id || '').replace('ym:', '').split(':')[0].trim()
                : '';
          if (rawId) {
            if (i === cIdx) mappedIdx = items.length;
            items.push({
              id: rawId,
              album_id:
                i === cIdx && res?.telemetry_ym_album_id
                  ? String(res.telemetry_ym_album_id)
                  : String((item.extra as Record<string, unknown> | undefined)?.album_id || ''),
              title: item.title,
              cover_url: item.raw_cover_url || '',
            });
          }
        }
        if (mappedIdx < 0) {
          const fallbackId =
            tr.provider === 'yandex'
              ? String(tr.id || '').replace('ym:', '').split(':')[0].trim()
              : String(res?.telemetry_ym_id || '').replace('ym:', '').split(':')[0].trim();
          if (fallbackId) {
            items.length = 0;
            items.push({
              id: fallbackId,
              album_id:
                String(res?.telemetry_ym_album_id || '') ||
                String((tr.extra as Record<string, unknown> | undefined)?.album_id || ''),
              title: tr.title,
              cover_url: tr.raw_cover_url || '',
            });
            mappedIdx = 0;
          }
        }
        if (items.length > 0 && mappedIdx >= 0) {
          try {
            ynisonWsRef.current.send(
              JSON.stringify({
                type: 'state',
                queue: items,
                current_index: mappedIdx,
                progress_ms: Math.max(0, Math.round((Number.isFinite(pos) ? pos : 0) * 1000)),
                duration_ms: Math.max(0, Math.round((Number.isFinite(dur) ? dur : tr.duration || 0) * 1000)),
                paused: !nowPlaying,
                is_wave: isWaveModeRef.current,
                volume: mutedRef.current ? 0 : volumeRef.current,
              })
            );
          } catch {
            // ignore ws send errors
          }
        }
      }

      api
        .sendTelemetry({
          event,
          track: tr,
          position: Number.isFinite(pos) ? pos : 0,
          duration: Number.isFinite(dur) ? dur : tr.duration || 0,
          is_playing: nowPlaying,
          quality_label: res?.quality_label || 'Volna',
          matched_ym_id: res?.telemetry_ym_id || '',
          matched_ym_album_id: res?.telemetry_ym_album_id || '',
          spotify_device_id: spotifyBridge.getDeviceId(),
          play_id: playSessionIdRef.current,
          from_wave: isWaveMode,
          skip_ynison: ynisonConnectedRef.current,
        })
        .catch(() => {});
    },
    [currentTrack, user, resolution, isPlaying, isWaveMode]
  );

  // Periodic 25s telemetry heartbeat while playing
  useEffect(() => {
    if (!isPlaying || !currentTrack || !user) return;
    const id = window.setInterval(() => {
      reportTelemetry('progress', currentTrack, resolution, true);
    }, 25000);
    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack, user, resolution, reportTelemetry]);

  // Persist last played track, queue & position to localStorage so player always restores it on reload
  useEffect(() => {
    if (!currentTrack || currentIndex < 0) return;
    const persist = () => {
      try {
        const sliced = queue.slice(0, 30);
        const safeIdx = Math.min(currentIndex, sliced.length - 1);
        const pos =
          audioRef.current && hasLoadedStreamRef.current && Number.isFinite(audioRef.current.currentTime)
            ? audioRef.current.currentTime
            : currentTime;
        localStorage.setItem(
          LAST_PLAYER_KEY,
          JSON.stringify({
            queue: sliced,
            currentIndex: safeIdx,
            currentTime: Math.max(0, pos),
            isWaveMode,
          } satisfies SavedPlayerState)
        );
      } catch {
        // ignore storage quota errors
      }
    };
    persist();
    const id = window.setInterval(persist, 3000);
    return () => window.clearInterval(id);
  }, [currentTrack?.uid, currentIndex, queue.length, isWaveMode]);

  // Sync platform likes from connected services (Yandex / SoundCloud / VK / Spotify)
  const syncPlatformLikes = useCallback(async (refresh = false) => {
    try {
      const res = await api.getLikedUids(refresh);
      if (Array.isArray(res.liked_uids)) {
        setLikedSet(new Set(res.liked_uids));
      }
    } catch {
      // keep existing likedSet on transient error
    }
  }, []);

  // Initial load: verify email param + auth gate + real preloading (collection, discover, personalized wave)
  useEffect(() => {
    setDocumentHueChroma(295, 1);

    const preloadUserData = async (
      meServices: ServicesMap,
      savedWave: WaveSettings,
      waveProv: WaveSettings['provider'],
      needWaveSeed: boolean
    ) => {
      const isConnectedProv = (p: CollectionProvider) =>
        p === 'local' || Boolean(meServices[p]?.connected);
      let savedColl: CollectionProvider = 'soundcloud';
      try {
        const rawColl = localStorage.getItem(COLL_PROVIDER_KEY) as CollectionProvider | null;
        if (rawColl && isConnectedProv(rawColl)) savedColl = rawColl;
        else if (meServices.yandex?.connected) savedColl = 'yandex';
        else if (meServices.spotify?.connected) savedColl = 'spotify';
        else if (meServices.soundcloud?.connected) savedColl = 'soundcloud';
        else if (meServices.vk?.connected) savedColl = 'vk';
        else savedColl = 'local';
      } catch {
        // ignore
      }
      setCollProvider(savedColl);

      const tasks: Promise<unknown>[] = [syncPlatformLikes(false)];
      if (meServices.yandex?.connected) {
        tasks.push(
          api
            .getYandexDiscover()
            .then((d) => setYandexDiscover(d))
            .catch(() => {})
        );
      }
      if (savedColl === 'local') {
        tasks.push(
          api
            .getCollectionLikes('local')
            .then((r) => setCollLikes(r.tracks))
            .catch(() => {})
        );
      } else if (meServices[savedColl]?.connected) {
        tasks.push(
          api
            .getCollectionLikes(savedColl)
            .then((r) => setCollLikes(r.tracks))
            .catch(() => {}),
          api
            .getCollectionPlaylists(savedColl)
            .then((r) => setCollPlaylists(r.playlists))
            .catch(() => {}),
          api
            .getCollectionArtists(savedColl)
            .then((r) => setCollArtists(r.artists))
            .catch(() => {})
        );
      }
      if (needWaveSeed) {
        tasks.push(
          (async () => {
            try {
              setIsLoadingWave(true);
              const w = await api.getWave({
                ...savedWave,
                provider: waveProv,
              });
              setWaveTracks(w.tracks);
              if (w.tracks.length > 0) {
                queueRef.current = w.tracks;
                currentIndexRef.current = 0;
                isWaveModeRef.current = true;
                setQueue(w.tracks);
                setCurrentIndex(0);
                setCurrentTime(0);
                setDuration(w.tracks[0].duration || 0);
                setIsWaveMode(true);
              }
            } catch {
              // ignore
            } finally {
              setIsLoadingWave(false);
            }
          })()
        );
      }
      await Promise.allSettled(tasks);
    };

    const init = async () => {
      const savedWave = loadSavedWaveSettings();
      let initialWaveProv: WaveSettings['provider'] = savedWave.provider;
      let restoredSomething = (savedInitRef.current?.queue.length || 0) > 0;

      // Handle email verification link redirect (?verify_email=...)
      const urlParams = new URLSearchParams(window.location.search);
      const verifyTok = urlParams.get('verify_email');
      if (verifyTok) {
        try {
          const vRes = await api.verifyEmail(verifyTok);
          if (vRes.token) {
            setStoredToken(vRes.token);
            snack(tr('Почта подтверждена!', 'Email verified!', 'Пошту підтверджено!'));
          }
        } catch (err: unknown) {
          snack(err instanceof Error ? err.message : tr('Ошибка подтверждения почты', 'Email verification failed', 'Помилка підтвердження пошти'));
        } finally {
          urlParams.delete('verify_email');
          const cleanQ = urlParams.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${cleanQ ? `?${cleanQ}` : ''}${window.location.hash}`
          );
        }
      }

      const tok = getStoredToken();
      if (!tok) {
        setShowIntro(true);
        setSplashMode('auth');
        return;
      }

      try {
        const me = await api.me();
        setUser(me.user);
        setServices(me.services);
        setLikedSet(new Set(me.liked_uids));
        setAudioPref(normalizeAudioPref(me.user.audio_preference));

        const isSavedWaveProvValid =
          (initialWaveProv === 'yandex' && me.services.yandex?.connected) ||
          (initialWaveProv === 'vk' && me.services.vk?.connected) ||
          initialWaveProv === 'soundcloud';
        if (!isSavedWaveProvValid) {
          if (me.services.yandex?.connected) initialWaveProv = 'yandex';
          else if (me.services.vk?.connected) initialWaveProv = 'vk';
          else initialWaveProv = 'auto';
        }
        setWaveSettings((prev) => ({ ...prev, provider: initialWaveProv }));

        if (!restoredSomething && me.last_track) {
          queueRef.current = [me.last_track];
          currentIndexRef.current = 0;
          setQueue([me.last_track]);
          setCurrentIndex(0);
          setCurrentTime(0);
          setDuration(me.last_track.duration || 0);
          restoredSomething = true;
        }

        if (me.user.onboarding_done === false) {
          setShowIntro(true);
          setSplashMode('onboarding');
          return;
        }

        await preloadUserData(me.services, savedWave, initialWaveProv, !restoredSomething);
        setSplashReady(true);
      } catch {
        setStoredToken('');
        setShowIntro(true);
        setSplashMode('auth');
      }
    };
    void init();
  }, []);

  const handleSplashAuthComplete = useCallback(
    async (u: UserProfile, _tok: string, srv?: ServicesMap) => {
      setUser(u);
      setAudioPref(normalizeAudioPref(u.audio_preference));
      const activeServices = srv || EMPTY_SERVICES;
      if (srv) setServices(srv);
      syncPlatformLikes(false);
      if (u.onboarding_done === false) {
        setSplashMode('onboarding');
        return;
      }
      setSplashMode('loading');
      setSplashReady(false);
      try {
        const me = await api.me();
        setServices(me.services);
        setLikedSet(new Set(me.liked_uids));
        if (me.last_track) {
          queueRef.current = [me.last_track];
          currentIndexRef.current = 0;
          setQueue([me.last_track]);
          setCurrentIndex(0);
          setDuration(me.last_track.duration || 0);
        } else {
          const w = await api.getWave(waveSettings, '', '', [], true);
          setWaveTracks(w.tracks);
          if (w.tracks.length > 0) {
            queueRef.current = w.tracks;
            currentIndexRef.current = 0;
            isWaveModeRef.current = true;
            setQueue(w.tracks);
            setCurrentIndex(0);
            setDuration(w.tracks[0].duration || 0);
            setIsWaveMode(true);
          }
        }
      } catch {
        // ignore preload fallback
      } finally {
        void activeServices;
        setSplashReady(true);
      }
    },
    [syncPlatformLikes, waveSettings]
  );

  const handleOnboardingDone = useCallback(
    async (artists: OnboardingArtist[]) => {
      try {
        const res = await api.completeOnboarding(artists);
        setUser(res.user);
      } catch {
        // continue gracefully
      }
      try {
        setIsLoadingWave(true);
        const w = await api.getWave(waveSettings, '', '', [], true);
        setWaveTracks(w.tracks);
        if (w.tracks.length > 0) {
          queueRef.current = w.tracks;
          currentIndexRef.current = 0;
          isWaveModeRef.current = true;
          setQueue(w.tracks);
          setCurrentIndex(0);
          setCurrentTime(0);
          setDuration(w.tracks[0].duration || 0);
          setIsWaveMode(true);
          void loadAndPlayTrackRef.current?.(w.tracks[0]);
        }
      } catch {
        // ignore
      } finally {
        setIsLoadingWave(false);
      }
      setShowIntro(false);
      try {
        sessionStorage.setItem('volna_intro_seen', '1');
      } catch {
        // ignore
      }
    },
    [waveSettings]
  );

  // Update perceptual OKLCH hue & chroma (--h, --c) from cover artwork
  useEffect(() => {
    const cover = currentTrack?.cover_url || waveTracks[0]?.cover_url || '';
    const fallbackHue =
      currentTrack?.provider === 'yandex'
        ? 80
        : currentTrack?.provider === 'spotify'
        ? 145
        : currentTrack?.provider === 'vk'
        ? 255
        : 295;

    extractOklchFromCover(cover, fallbackHue).then(({ h, c }) => {
      setDocumentHueChroma(h, c);
    });
  }, [currentTrack?.uid, currentTrack?.cover_url, waveTracks]);

  // Fetch SP Lyrics whenever currentTrack changes
  useEffect(() => {
    if (!currentTrack) {
      setLyricsData(null);
      return;
    }
    let cancelled = false;
    setLyricsLoading(true);
    api
      .getLyrics(currentTrack)
      .then((data) => {
        if (!cancelled) setLyricsData(data);
      })
      .catch(() => {
        if (!cancelled) setLyricsData(null);
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.uid]);

  // Core stream loader — immediately stops previous track/HLS so old audio can NEVER keep playing
  const loadAndPlayTrack = useCallback(
    async (track: Track, prefOverride?: AudioPreference, seekToSec = 0) => {
      const audio = audioRef.current;
      if (!audio) return;

      const reqId = ++playReqIdRef.current;
      playSessionIdRef.current = `volna-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
      hasLoadedStreamRef.current = false;

      // 1. Immediately halt & detach previous stream before resolving new track
      try {
        audio.pause();
      } catch {
        // ignore
      }
      if (hlsRef.current) {
        try {
          hlsRef.current.stopLoad();
          hlsRef.current.detachMedia();
          hlsRef.current.destroy();
        } catch {
          // ignore
        }
        hlsRef.current = null;
      }
      audio.removeAttribute('src');
      audio.load();

      setIsPlaying(false);
      setIsBuffering(true);
      setCurrentTime(seekToSec);
      setDuration(track.duration || 0);

      try {
        let res: PlaybackResolution;
        try {
          res = await api.resolvePlayback(track, prefOverride || audioPref);
        } catch (firstErr) {
          if (reqId !== playReqIdRef.current) return;
          // Automatic fallback to native provider if preferred router failed
          if ((prefOverride || audioPref) !== 'native') {
            res = await api.resolvePlayback(track, 'native');
          } else {
            throw firstErr;
          }
        }
        if (reqId !== playReqIdRef.current) return;
        setResolution(res);

        const onStarted = () => {
          if (reqId !== playReqIdRef.current) return;
          hasLoadedStreamRef.current = true;
          setIsBuffering(false);
          setIsPlaying(true);
          reportTelemetry('start', track, res, true);
        };

        if (res.mode === 'hls' && Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            startPosition: seekToSec > 0 ? seekToSec : -1,
            xhrSetup: (xhr) => {
              xhr.withCredentials = false;
            },
          });
          hlsRef.current = hls;
          hls.attachMedia(audio);
          hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            if (reqId !== playReqIdRef.current) return;
            hls.loadSource(res.stream_url);
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (reqId !== playReqIdRef.current) return;
            if (seekToSec > 0) audio.currentTime = seekToSec;
            audio
              .play()
              .then(onStarted)
              .catch(() => {
                if (reqId === playReqIdRef.current) {
                  setIsBuffering(false);
                  setIsPlaying(false);
                }
              });
          });
          hls.on(Hls.Events.ERROR, (_ev, data) => {
            if (reqId !== playReqIdRef.current) return;
            if (data.fatal) {
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                hls.startLoad();
              } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                hls.recoverMediaError();
              } else {
                setIsBuffering(false);
                setIsPlaying(false);
                snack(
                  tr(
                    'Поток прервался, попробуй ещё раз',
                    'Stream interrupted, please try again',
                    'Потік перервався, спробуй ще раз'
                  )
                );
              }
            }
          });
        } else {
          audio.src = res.stream_url;
          audio.load();
          if (seekToSec > 0) audio.currentTime = seekToSec;
          await audio.play();
          if (reqId === playReqIdRef.current) onStarted();
        }

        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist,
            album: track.album || res.quality_label,
            artwork: track.cover_url ? [{ src: track.cover_url, sizes: '512x512' }] : [],
          });
        }
      } catch (err: unknown) {
        if (reqId === playReqIdRef.current) {
          setIsBuffering(false);
          setIsPlaying(false);
          snack(
            err instanceof Error
              ? err.message
              : tr('Не удалось включить трек', 'Could not play track', 'Не вдалося увімкнути трек')
          );
        }
      }
    },
    [audioPref, snack, reportTelemetry, tr]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (
        ynisonConnectedRef.current &&
        ynisonWsRef.current &&
        ynisonWsRef.current.readyState === WebSocket.OPEN &&
        Date.now() >= suppressYnisonVolUntilRef.current
      ) {
        try {
          ynisonWsRef.current.send(
            JSON.stringify({
              type: 'volume',
              volume: muted ? 0 : volume,
            })
          );
        } catch {
          // ignore
        }
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [volume, muted]);

  useEffect(() => {
    queueRef.current = queue;
    currentIndexRef.current = currentIndex;
  }, [queue, currentIndex]);

  useEffect(() => {
    loadAndPlayTrackRef.current = loadAndPlayTrack;
  }, [loadAndPlayTrack]);

  // Bidirectional Yandex Music Ynison remote control for Web ("Volna (Web)")
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token || !services.yandex?.connected) {
      ynisonConnectedRef.current = false;
      try {
        ynisonWsRef.current?.close();
      } catch {
        // ignore
      }
      ynisonWsRef.current = null;
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const clientTag = isTauriApp() ? 'desktop' : 'web';
      const url = resolveWsUrl(
        `/api/ws/ynison?token=${encodeURIComponent(token)}&client=${clientTag}`
      );
      const ws = new WebSocket(url);
      ynisonWsRef.current = ws;

      ws.onopen = () => {
        ynisonConnectedRef.current = true;
        try {
          ws.send(
            JSON.stringify({
              type: 'volume',
              volume: mutedRef.current ? 0 : volumeRef.current,
            })
          );
        } catch {
          // ignore
        }
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 25000);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data || '{}'));
          if (msg.type === 'ynison_ready') {
            try {
              ws.send(
                JSON.stringify({
                  type: 'volume',
                  volume: mutedRef.current ? 0 : volumeRef.current,
                })
              );
            } catch {
              // ignore
            }
          } else if (msg.type === 'ynison_volume' && typeof msg.volume === 'number') {
            const v = Math.max(0, Math.min(1, Number(msg.volume)));
            suppressYnisonVolUntilRef.current = Date.now() + 1200;
            setMuted(v <= 0.001);
            setVolume(v);
            if (audioRef.current) {
              audioRef.current.volume = v;
            }
          } else if (msg.type === 'ynison_play_queue' && Array.isArray(msg.tracks) && msg.tracks.length > 0) {
            const tracks = msg.tracks as Track[];
            const idx = Math.max(0, Math.min(Number(msg.index) || 0, tracks.length - 1));
            const posSec = Math.max(0, (Number(msg.position_ms) || 0) / 1000);
            const paused = Boolean(msg.paused);
            const waveFlag = Boolean(msg.is_wave);
            const currentUid = queueRef.current[currentIndexRef.current]?.uid;
            const targetTrack = tracks[idx];
            suppressYnisonUntilRef.current = Date.now() + 3000;
            queueRef.current = tracks;
            currentIndexRef.current = idx;
            isWaveModeRef.current = waveFlag;
            setQueue(tracks);
            setCurrentIndex(idx);
            setIsWaveMode(waveFlag);
            if (currentUid && targetTrack?.uid === currentUid && hasLoadedStreamRef.current) {
              const audio = audioRef.current;
              if (audio) {
                if (paused && !audio.paused) {
                  audio.pause();
                  setIsPlaying(false);
                } else if (!paused && audio.paused) {
                  audio.play().then(() => setIsPlaying(true)).catch(() => {});
                }
              }
            } else if (loadAndPlayTrackRef.current) {
              loadAndPlayTrackRef.current(tracks[idx], undefined, posSec).then(() => {
                if (paused && audioRef.current) {
                  audioRef.current.pause();
                  setIsPlaying(false);
                }
              });
            }
          } else if (msg.type === 'ynison_index') {
            const q = queueRef.current;
            const idx = Number(msg.index);
            if (idx >= 0 && idx < q.length) {
              const posSec = Math.max(0, (Number(msg.position_ms) || 0) / 1000);
              const paused = Boolean(msg.paused);
              const currentUid = q[currentIndexRef.current]?.uid;
              suppressYnisonUntilRef.current = Date.now() + 3000;
              currentIndexRef.current = idx;
              setCurrentIndex(idx);
              if (currentUid && q[idx]?.uid === currentUid && hasLoadedStreamRef.current) {
                const audio = audioRef.current;
                if (audio) {
                  if (paused && !audio.paused) {
                    audio.pause();
                    setIsPlaying(false);
                  } else if (!paused && audio.paused) {
                    audio.play().then(() => setIsPlaying(true)).catch(() => {});
                  }
                }
              } else if (loadAndPlayTrackRef.current) {
                loadAndPlayTrackRef.current(q[idx], undefined, posSec).then(() => {
                  if (paused && audioRef.current) {
                    audioRef.current.pause();
                    setIsPlaying(false);
                  }
                });
              }
            }
          } else if (msg.type === 'ynison_status' || msg.type === 'ynison_pause') {
            suppressYnisonUntilRef.current = Date.now() + 1800;
            const audio = audioRef.current;
            const paused = msg.type === 'ynison_pause' ? true : Boolean(msg.paused);
            if (audio) {
              if (typeof msg.position_ms === 'number' && msg.position_ms >= 0) {
                const targetSec = msg.position_ms / 1000;
                if (Math.abs((audio.currentTime || 0) - targetSec) > 1.8) {
                  audio.currentTime = targetSec;
                  setCurrentTime(targetSec);
                }
              }
              if (paused && !audio.paused) {
                audio.pause();
                setIsPlaying(false);
              } else if (!paused && audio.paused) {
                audio.play().then(() => setIsPlaying(true)).catch(() => {});
              }
            }
          }
        } catch {
          // ignore parse error
        }
      };

      ws.onclose = (ev) => {
        ynisonConnectedRef.current = false;
        if (pingTimer) window.clearInterval(pingTimer);
        pingTimer = null;
        if (ynisonWsRef.current === ws) ynisonWsRef.current = null;
        if (!cancelled && ev.code !== 4401 && ev.code !== 4404) {
          reconnectTimer = window.setTimeout(connect, 4500);
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    };

    connect();
    return () => {
      cancelled = true;
      ynisonConnectedRef.current = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      try {
        ynisonWsRef.current?.close();
      } catch {
        // ignore
      }
      ynisonWsRef.current = null;
    };
  }, [user, services.yandex?.connected]);

  const launchWave = useCallback(
    async (settingsToUse: WaveSettings, seedArtist = '', resetSession = false) => {
      const reqId = ++waveReqIdRef.current;
      setIsLoadingWave(true);
      try {
        const excludeIds = Array.from(
          new Set([...queueRef.current, ...waveTracks].map((x) => x.id).filter(Boolean))
        );
        const res = await api.getWave(settingsToUse, '', seedArtist, excludeIds, resetSession);
        if (reqId !== waveReqIdRef.current) return;
        const filteredTracks = settingsToUse.excludeLiked
          ? res.tracks.filter((x) => !x.is_liked && !likedSet.has(x.uid))
          : res.tracks;
        const tracksToUse = filteredTracks.length ? filteredTracks : res.tracks;
        if (!tracksToUse.length) {
          snack(
            tr(
              'Треки для выбранных настроек не найдены',
              'No tracks found for selected settings',
              'Треки для вибраних налаштувань не знайдено'
            )
          );
          return;
        }
        queueRef.current = tracksToUse;
        currentIndexRef.current = 0;
        isWaveModeRef.current = true;
        setWaveTracks(tracksToUse);
        setIsWaveMode(true);
        setQueue(tracksToUse);
        setCurrentIndex(0);
        setCurrentTime(0);
        setDuration(tracksToUse[0].duration || 0);
        await loadAndPlayTrack(tracksToUse[0]);
      } catch (err: unknown) {
        if (reqId === waveReqIdRef.current) {
          snack(err instanceof Error ? err.message : tr('Ошибка волны', 'Wave error', 'Помилка хвилі'));
        }
      } finally {
        if (reqId === waveReqIdRef.current) {
          setIsLoadingWave(false);
        }
      }
    },
    [loadAndPlayTrack, snack, waveTracks, likedSet, tr]
  );

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) {
      if (waveTracks.length > 0) {
        waveReqIdRef.current++;
        queueRef.current = waveTracks;
        currentIndexRef.current = 0;
        isWaveModeRef.current = true;
        setIsWaveMode(true);
        setQueue(waveTracks);
        setCurrentIndex(0);
        setCurrentTime(0);
        setDuration(waveTracks[0].duration || 0);
        loadAndPlayTrack(waveTracks[0]);
      } else {
        launchWave(waveSettings);
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      reportTelemetry('pause', currentTrack, resolution, false);
    } else if (!hasLoadedStreamRef.current) {
      // Restored track from previous session: resolve fresh stream & resume right from saved timestamp!
      loadAndPlayTrack(currentTrack, undefined, currentTime);
    } else {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          reportTelemetry('resume', currentTrack, resolution, true);
        })
        .catch(() => {
          loadAndPlayTrack(currentTrack, undefined, currentTime);
        });
    }
  }, [
    currentTrack,
    currentTime,
    waveTracks,
    isPlaying,
    loadAndPlayTrack,
    launchWave,
    waveSettings,
    reportTelemetry,
    resolution,
  ]);

  const handleSelectTrack = useCallback(
    (track: Track, newQueue: Track[], waveFlag = false) => {
      if (currentTrack?.uid === track.uid && queue.length === newQueue.length) {
        togglePlayPause();
        return;
      }
      if (currentTrack && isPlaying) {
        reportTelemetry('skip', currentTrack, resolution, false);
      }
      const idx = newQueue.findIndex((x) => x.uid === track.uid);
      const targetIdx = idx >= 0 ? idx : 0;
      waveReqIdRef.current++;
      queueRef.current = newQueue;
      currentIndexRef.current = targetIdx;
      isWaveModeRef.current = waveFlag;
      setIsWaveMode(waveFlag);
      setQueue(newQueue);
      setCurrentIndex(targetIdx);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      loadAndPlayTrack(newQueue[targetIdx]);
    },
    [
      currentTrack,
      isPlaying,
      queue.length,
      togglePlayPause,
      loadAndPlayTrack,
      reportTelemetry,
      resolution,
    ]
  );

  const handleNext = useCallback(
    async (naturalFinish = false) => {
      if (!queue.length) return;
      if (currentTrack && !naturalFinish) {
        reportTelemetry('skip', currentTrack, resolution, false);
      }
      let nextIdx = currentIndex + 1;
      if (isWaveMode && waveSettings.excludeLiked) {
        while (
          nextIdx < queue.length &&
          (queue[nextIdx].is_liked || likedSet.has(queue[nextIdx].uid))
        ) {
          nextIdx += 1;
        }
      }
      if (nextIdx < queue.length) {
        currentIndexRef.current = nextIdx;
        setCurrentIndex(nextIdx);
        setCurrentTime(0);
        setDuration(queue[nextIdx].duration || 0);
        loadAndPlayTrack(queue[nextIdx]);

        if (
          isWaveMode &&
          queue.length - nextIdx <= 3 &&
          !isLoadingWave &&
          !waveRefillInFlightRef.current
        ) {
          waveRefillInFlightRef.current = true;
          try {
            const lastTrack = queue[queue.length - 1];
            const excludeIds = queue.map((x) => x.id).filter(Boolean);
            const more = await api.getWave(waveSettings, lastTrack?.id || '', '', excludeIds);
            if (!isWaveModeRef.current) return;
            const incoming = waveSettings.excludeLiked
              ? more.tracks.filter((x) => !x.is_liked && !likedSet.has(x.uid))
              : more.tracks;
            if (incoming.length) {
              setQueue((prev) => {
                const existing = new Set(prev.map((x) => x.uid));
                const nextQueue = [...prev, ...incoming.filter((x) => !existing.has(x.uid))];
                queueRef.current = nextQueue;
                return nextQueue;
              });
              setWaveTracks((prev) => {
                const existing = new Set(prev.map((x) => x.uid));
                return [...prev, ...incoming.filter((x) => !existing.has(x.uid))];
              });
            }
          } catch {
            // ignore
          } finally {
            waveRefillInFlightRef.current = false;
          }
        }
      } else if (isWaveMode) {
        const reqId = ++waveReqIdRef.current;
        try {
          setIsLoadingWave(true);
          const excludeIds = queueRef.current.map((x) => x.id).filter(Boolean);
          const more = await api.getWave(waveSettings, currentTrack?.id || '', '', excludeIds);
          if (reqId !== waveReqIdRef.current || !isWaveModeRef.current) return;
          const latestQueue = queueRef.current;
          const existing = new Set(latestQueue.map((x) => x.uid));
          const fresh = more.tracks.filter(
            (x) =>
              !existing.has(x.uid) &&
              !(waveSettings.excludeLiked && (x.is_liked || likedSet.has(x.uid)))
          );
          if (fresh.length) {
            const combined = [...latestQueue, ...fresh];
            const nextStartIdx = latestQueue.length;
            queueRef.current = combined;
            currentIndexRef.current = nextStartIdx;
            setQueue(combined);
            setWaveTracks(combined);
            setCurrentIndex(nextStartIdx);
            loadAndPlayTrack(combined[nextStartIdx]);
          }
        } catch (err: unknown) {
          if (reqId === waveReqIdRef.current) {
            snack(
              err instanceof Error
                ? err.message
                : tr('Не удалось продлить волну', 'Failed to load more tracks', 'Не вдалося продовжити хвилю')
            );
          }
        } finally {
          if (reqId === waveReqIdRef.current) {
            setIsLoadingWave(false);
          }
        }
      } else {
        setIsPlaying(false);
      }
    },
    [
      queue,
      currentIndex,
      isWaveMode,
      isLoadingWave,
      waveSettings,
      likedSet,
      currentTrack,
      loadAndPlayTrack,
      snack,
      reportTelemetry,
      resolution,
    ]
  );

  const handlePrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      currentIndexRef.current = prevIdx;
      setCurrentIndex(prevIdx);
      setCurrentTime(0);
      setDuration(queue[prevIdx].duration || 0);
      loadAndPlayTrack(queue[prevIdx]);
    }
  }, [currentIndex, queue, loadAndPlayTrack]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => handleNext(false));
    navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
  }, [handleNext, handlePrev]);

  // Load Yandex Discovery («В стиле», Подборки, Новые релизы, Жанры) when Yandex is connected
  useEffect(() => {
    if (!user || !services.yandex?.connected) {
      setYandexDiscover(null);
      return;
    }
    let cancelled = false;
    api
      .getYandexDiscover()
      .then((res) => {
        if (!cancelled) setYandexDiscover(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, services.yandex?.connected]);

  const handleToggleWaveHero = () => {
    if (isWaveMode && currentTrack) {
      togglePlayPause();
      return;
    }
    launchWave(waveSettings, '', false);
  };

  const handleAudioPrefChange = (nextPref: AudioPreference) => {
    setAudioPref(nextPref);
    setQualityMenuOpen(false);
    setMobileQualityOpen(false);
    if (user) {
      api.updateProfile({ audio_preference: nextPref }).catch(() => {});
    }
    if (currentTrack) {
      const pos = audioRef.current?.currentTime || 0;
      const found = availableQualityOptions.find((q) => q.id === nextPref);
      snack(`${found?.title || nextPref}`);
      loadAndPlayTrack(currentTrack, nextPref, pos);
    }
  };

  const handleToggleLike = async (track: Track, e?: React.MouseEvent<HTMLButtonElement>) => {
    if (e) e.stopPropagation();
    if (!user) {
      setAccountOpen(true);
      snack(tr('Займи @ник, чтобы сохранять треки', 'Claim @handle to save tracks', 'Займи @нік, щоб зберігати треки'));
      return;
    }
    const wasLiked = Boolean(track.is_liked || likedSet.has(track.uid));
    if (!wasLiked && e?.currentTarget) {
      triggerHeartBurst(e.currentTarget);
    }
    try {
      const res = await api.toggleLike(track, !wasLiked);
      setLikedSet((prev) => {
        const copy = new Set(prev);
        if (res.liked) copy.add(track.uid);
        else copy.delete(track.uid);
        return copy;
      });
      if (res.liked) reportTelemetry('like', track);
      snack(
        res.liked
          ? tr('Добавлено в «Мне нравится»', 'Added to Liked Songs', 'Додано в «Мені подобається»')
          : tr('Удалено из «Мне нравится»', 'Removed from Liked Songs', 'Видалено з «Мені подобається»')
      );
      const patch = (list: Track[]) =>
        list.map((t) => (t.uid === track.uid ? { ...t, is_liked: res.liked } : t));
      setQueue(patch);
      setWaveTracks(patch);
      setCollLikes((prev) =>
        collProvider === 'local' && !res.liked
          ? prev.filter((t) => t.uid !== track.uid)
          : patch(prev)
      );
      setSearchResults((prev) => ({ ...prev, tracks: patch(prev.tracks) }));
      if (detailView) setDetailView({ ...detailView, tracks: patch(detailView.tracks) });
    } catch (err: unknown) {
      snack(err instanceof Error ? err.message : tr('Ошибка', 'Error', 'Помилка'));
    }
  };

  const handleDislikeSkip = () => {
    if (!currentTrack) return;
    reportTelemetry('dislike', currentTrack, resolution, false);
    snack(tr('Пропущено — рекомендации обновлены', 'Skipped — recommendations updated', 'Пропущено — рекомендації оновлено'));
    handleNext(true);
  };

  // Native Desktop (Tauri) tray & global media shortcut actions
  const nativeActionsRef = useRef({
    togglePlayPause,
    handleNext,
    handlePrev,
    handleToggleLike,
    handleDislikeSkip,
  });
  nativeActionsRef.current = {
    togglePlayPause,
    handleNext,
    handlePrev,
    handleToggleLike,
    handleDislikeSkip,
  };

  useEffect(() => {
    return subscribeNativeActions((action) => {
      if (action === 'toggle-play') nativeActionsRef.current.togglePlayPause();
      else if (action === 'next') nativeActionsRef.current.handleNext(false);
      else if (action === 'prev') nativeActionsRef.current.handlePrev();
    });
  }, []);

  // Sync Discord Rich Presence in Tauri desktop app
  const lastRpcSyncRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  useEffect(() => {
    if (!isTauriApp()) return;
    const key = `${discordRpcEnabled}|${discordAppId}|${currentTrack?.uid || ''}|${isPlaying ? 1 : 0}|${Math.floor(duration || 0)}`;
    const now = Date.now();
    if (key === lastRpcSyncRef.current.key && now - lastRpcSyncRef.current.at < 2000) {
      return;
    }
    lastRpcSyncRef.current = { key, at: now };
    syncDiscordRpc({
      enabled: discordRpcEnabled,
      clientId: discordAppId || DEFAULT_DISCORD_APP_ID,
      title: currentTrack?.title || '',
      artist: currentTrack?.artist || '',
      album: currentTrack?.album || '',
      coverUrl: currentTrack?.cover_url || '',
      isPlaying,
      currentTimeSec: audioRef.current?.currentTime || currentTime || 0,
      durationSec: duration || currentTrack?.duration || 0,
    });
  }, [discordRpcEnabled, discordAppId, currentTrack, isPlaying, duration]);

  // Yandex Music-style keyboard shortcuts (works on EN and RU layouts via e.code)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inputType =
        target?.tagName === 'INPUT' ? ((target as HTMLInputElement).type || 'text').toLowerCase() : '';
      const isNonTextInput =
        inputType === 'range' ||
        inputType === 'checkbox' ||
        inputType === 'radio' ||
        inputType === 'button';
      const isTyping =
        !!target &&
        ((target.tagName === 'INPUT' && !isNonTextInput) ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Ctrl+K -> Focus search even when typing
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        setDetailView(null);
        setNav('search');
        setFullscreenState((prev) => (prev.open ? { ...prev, open: false } : prev));
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
        return;
      }

      if (e.code === 'Escape') {
        if (fullscreenState.open) {
          setFullscreenState((prev) => ({ ...prev, open: false }));
        } else if (servicesModal.open) {
          setServicesModal((prev) => ({ ...prev, open: false }));
        } else if (accountOpen) {
          setAccountOpen(false);
        }
        return;
      }

      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      const audio = audioRef.current;
      switch (e.code) {
        case 'Space':
        case 'KeyK':
          e.preventDefault();
          nativeActionsRef.current.togglePlayPause();
          break;
        case 'KeyN':
          e.preventDefault();
          nativeActionsRef.current.handleNext(false);
          break;
        case 'KeyP':
          e.preventDefault();
          nativeActionsRef.current.handlePrev();
          break;
        case 'KeyL':
        case 'ArrowRight':
          if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
            e.preventDefault();
            const nextSec = Math.min(audio.duration, (audio.currentTime || 0) + 10);
            audio.currentTime = nextSec;
            setCurrentTime(nextSec);
          }
          break;
        case 'KeyJ':
        case 'ArrowLeft':
          if (audio) {
            e.preventDefault();
            const nextSec = Math.max(0, (audio.currentTime || 0) - 10);
            audio.currentTime = nextSec;
            setCurrentTime(nextSec);
          }
          break;
        case 'KeyM':
          e.preventDefault();
          setMuted((m) => !m);
          break;
        case 'Equal':
        case 'NumpadAdd':
        case 'ArrowUp':
          e.preventDefault();
          setMuted(false);
          setVolume((v) => Math.min(1, Math.round((v + 0.1) * 100) / 100));
          break;
        case 'Minus':
        case 'NumpadSubtract':
        case 'ArrowDown':
          e.preventDefault();
          setMuted(false);
          setVolume((v) => Math.max(0, Math.round((v - 0.1) * 100) / 100));
          break;
        case 'KeyF':
          if (currentTrack) {
            e.preventDefault();
            void nativeActionsRef.current.handleToggleLike(currentTrack);
          }
          break;
        case 'KeyD':
          if (currentTrack) {
            e.preventDefault();
            nativeActionsRef.current.handleDislikeSkip();
          }
          break;
        case 'KeyR':
          e.preventDefault();
          setRepeatOne((r) => {
            snack(
              !r
                ? tr('Повтор трека включён', 'Repeat track enabled', 'Повтор треку увімкнено')
                : tr('Повтор трека выключен', 'Repeat track disabled', 'Повтор треку вимкнено')
            );
            return !r;
          });
          break;
        case 'KeyT':
          if (currentTrack) {
            e.preventDefault();
            setFullscreenState((prev) => ({
              open: !prev.open,
              showLyrics: true,
            }));
          }
          break;
        case 'Slash':
          e.preventDefault();
          setDetailView(null);
          setNav('search');
          setFullscreenState((prev) => (prev.open ? { ...prev, open: false } : prev));
          window.setTimeout(() => searchInputRef.current?.focus(), 60);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, fullscreenState.open, servicesModal.open, accountOpen, snack]);

  // Desktop OTA update check on startup and every 30 minutes
  useEffect(() => {
    if (!isTauriApp()) return;
    let cancelled = false;
    const checkUpdate = async () => {
      try {
        const localVer = await getDesktopVersion();
        if (!localVer || cancelled) return;
        const resp = await fetch(resolveApiUrl('/api/app/desktop/latest'), {
          cache: 'no-store',
        });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          version?: string;
          download_url?: string;
        };
        const remoteVer = String(data?.version || '').trim();
        const remoteUrl = String(data?.download_url || '').trim();
        if (remoteVer && remoteUrl && isNewerSemver(remoteVer, localVer)) {
          setDesktopUpdate((prev) => {
            if (prev && prev.version === remoteVer) return prev;
            setUpdateBannerDismissed(false);
            return { version: remoteVer, url: remoteUrl, state: 'available' };
          });
        }
      } catch {
        // silent update check failure
      }
    };
    void checkUpdate();
    const id = window.setInterval(checkUpdate, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const handleDesktopUpdateAction = useCallback(async () => {
    if (!desktopUpdate) return;
    if (desktopUpdate.state === 'available') {
      const targetVer = desktopUpdate.version;
      const targetUrl = desktopUpdate.url;
      setDesktopUpdate((prev) => (prev ? { ...prev, state: 'downloading' } : prev));
      try {
        const installerPath = await downloadDesktopUpdate(targetUrl, targetVer);
        setDesktopUpdate((prev) =>
          prev ? { ...prev, state: 'ready', installerPath } : prev
        );
      } catch (err: unknown) {
        setDesktopUpdate((prev) => (prev ? { ...prev, state: 'available' } : prev));
        snack(
          err instanceof Error
            ? err.message
            : tr('Не удалось загрузить обновление', 'Failed to download update', 'Не вдалося завантажити оновлення')
        );
      }
    } else if (desktopUpdate.state === 'ready' && desktopUpdate.installerPath) {
      setDesktopUpdate((prev) => (prev ? { ...prev, state: 'installing' } : prev));
      try {
        await installDesktopUpdate(desktopUpdate.installerPath);
      } catch (err: unknown) {
        setDesktopUpdate((prev) => (prev ? { ...prev, state: 'ready' } : prev));
        snack(
          err instanceof Error
            ? err.message
            : tr('Не удалось запустить установщик', 'Failed to launch installer', 'Не вдалося запустити інсталятор')
        );
      }
    }
  }, [desktopUpdate, snack, tr]);

  useEffect(() => {
    if (nav !== 'collection' || !user) return;
    if (collProvider !== 'local' && !services[collProvider]?.connected) return;
    let cancelled = false;
    setCollLoading(true);
    const load = async () => {
      try {
        if (collProvider === 'local') {
          const r = await api.getCollectionLikes('local');
          if (!cancelled) {
            setCollLikes(r.tracks);
            setCollPlaylists([]);
            setCollArtists([]);
          }
        } else {
          const [likesRes, playlistsRes, artistsRes] = await Promise.allSettled([
            api.getCollectionLikes(collProvider),
            api.getCollectionPlaylists(collProvider),
            api.getCollectionArtists(collProvider),
          ]);
          if (cancelled) return;
          if (likesRes.status === 'fulfilled') setCollLikes(likesRes.value.tracks);
          else setCollLikes([]);
          if (playlistsRes.status === 'fulfilled') setCollPlaylists(playlistsRes.value.playlists);
          else setCollPlaylists([]);
          if (artistsRes.status === 'fulfilled') setCollArtists(artistsRes.value.artists);
          else setCollArtists([]);
          if (likesRes.status === 'rejected' && playlistsRes.status === 'rejected') {
            const err = likesRes.reason;
            snack(
              err instanceof Error
                ? err.message
                : tr('Ошибка коллекции', 'Collection error', 'Помилка колекції')
            );
          }
        }
      } catch (err: unknown) {
        if (!cancelled)
          snack(
            err instanceof Error
              ? err.message
              : tr('Ошибка коллекции', 'Collection error', 'Помилка колекції')
          );
      } finally {
        if (!cancelled) setCollLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [nav, collProvider, user, services, snack, tr]);

  const executeSearch = useCallback(
    async (qText: string, prov: 'all' | MusicProvider = searchProvider) => {
      const trimmed = qText.trim();
      if (!trimmed) return;
      setNav('search');
      setDetailView(null);
      setSearchTab('top');
      setSearchLoading(true);
      try {
        const res = await api.search(trimmed, prov);
        setSearchResults({
          tracks: res.tracks || [],
          playlists: res.playlists || [],
          artists: res.artists || [],
          albums: res.albums || [],
        });
      } catch (err: unknown) {
        snack(err instanceof Error ? err.message : tr('Ошибка поиска', 'Search error', 'Помилка пошуку'));
      } finally {
        setSearchLoading(false);
      }
    },
    [searchProvider, snack, tr]
  );

  const openPlaylistDetail = async (pl: Playlist) => {
    setDetailView({
      type: 'playlist',
      title: pl.title,
      subtitle: `${providerBadgeLabel(pl.provider)} • ${tr('Плейлист', 'Playlist', 'Плейліст')}`,
      cover: pl.cover_url,
      provider: pl.provider,
      tracks: [],
      loading: true,
    });
    try {
      const res = await api.getPlaylistDetail(pl.provider, pl.id);
      setDetailView({
        type: 'playlist',
        title: res.playlist?.title || pl.title,
        subtitle: `${providerBadgeLabel(pl.provider)} • ${pluralTracksL(res.tracks.length, lang)}`,
        cover: res.playlist?.cover_url || pl.cover_url,
        provider: pl.provider,
        tracks: res.tracks,
        loading: false,
      });
    } catch (err: unknown) {
      snack(
        err instanceof Error
          ? err.message
          : tr('Не удалось открыть плейлист', 'Could not open playlist', 'Не вдалося відкрити плейліст')
      );
      setDetailView(null);
    }
  };

  const openArtistDetail = async (
    provider: MusicProvider,
    artistId: string,
    fallbackName = tr('Артист', 'Artist', 'Виконавець'),
    fallbackCover = ''
  ) => {
    setDetailView({
      type: 'artist',
      title: fallbackName,
      subtitle: `${providerBadgeLabel(provider)} • ${tr('Исполнитель', 'Artist', 'Виконавець')}`,
      cover: fallbackCover,
      provider,
      tracks: [],
      loading: true,
    });
    try {
      const res = await api.getArtistDetail(provider, artistId);
      setDetailView({
        type: 'artist',
        title: res.artist?.name || fallbackName,
        subtitle: `${providerBadgeLabel(provider)} • ${tr('Исполнитель', 'Artist', 'Виконавець')}`,
        cover: res.artist?.avatar_url || fallbackCover,
        provider,
        tracks: res.tracks,
        loading: false,
        monthlyListeners: res.monthly_listeners,
        latestRelease: res.latest_release,
        albums: res.albums || [],
      });
    } catch (err: unknown) {
      snack(
        err instanceof Error
          ? err.message
          : tr('Не удалось открыть артиста', 'Could not open artist', 'Не вдалося відкрити виконавця')
      );
      setDetailView(null);
    }
  };

  const openArtistByRef = async (
    provider: MusicProvider,
    artistName: string,
    artistId?: string,
    fallbackCover = ''
  ) => {
    const cleanId = (artistId || '').trim();
    if (cleanId) {
      await openArtistDetail(provider, cleanId, artistName, fallbackCover);
      return;
    }
    const q = artistName.trim();
    if (!q) return;
    try {
      const res = await api.search(q, provider);
      const qLower = q.toLowerCase();
      const exact = res.artists.find((a) => a.name.trim().toLowerCase() === qLower);
      const partial = res.artists.find((a) => {
        const n = a.name.trim().toLowerCase();
        return n.includes(qLower) || qLower.includes(n);
      });
      const match = exact || partial;
      if (match?.id) {
        await openArtistDetail(provider, match.id, match.name, match.avatar_url || fallbackCover);
        return;
      }
    } catch {
      // Fallback to search view if artist resolution fails
    }
    executeSearch(q);
  };

  const openAlbumDetail = async (al: DiscoverAlbum) => {
    setDetailView({
      type: 'album',
      title: al.title,
      subtitle: `${al.artist} • ${L.albumBadge}`,
      cover: al.cover_url,
      provider: al.provider,
      tracks: [],
      loading: true,
      albumMeta: al,
    });
    try {
      const res = await api.getYandexAlbum(al.id);
      setDetailView({
        type: 'album',
        title: res.album?.title || al.title,
        subtitle: `${res.album?.artist || al.artist} • ${res.tracks.length}`,
        cover: res.album?.cover_url || al.cover_url,
        provider: al.provider,
        tracks: res.tracks,
        loading: false,
        albumMeta: res.album || al,
      });
    } catch (err: unknown) {
      snack(
        err instanceof Error
          ? err.message
          : tr('Не удалось открыть альбом', 'Could not open album', 'Не вдалося відкрити альбом')
      );
      setDetailView(null);
    }
  };

  const openGenreDetail = async (g: DiscoverGenre) => {
    const ymName = tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика');
    setDetailView({
      type: 'playlist',
      title: g.title,
      subtitle: `${ymName} • ${L.genreBadge}`,
      cover: '',
      provider: 'yandex',
      tracks: [],
      loading: true,
    });
    try {
      const res = await api.getYandexGenreTracks(g.id);
      setDetailView({
        type: 'playlist',
        title: g.title,
        subtitle: `${ymName} • ${res.tracks.length}`,
        cover: res.tracks[0]?.cover_url || '',
        provider: 'yandex',
        tracks: res.tracks,
        loading: false,
      });
    } catch (err: unknown) {
      snack(
        err instanceof Error
          ? err.message
          : tr('Не удалось загрузить жанр', 'Could not load genre', 'Не вдалося завантажити жанр')
      );
      setDetailView(null);
    }
  };

  const shuffleAndPlay = (tracksToPlay: Track[]) => {
    if (!tracksToPlay.length) return;
    const copy = [...tracksToPlay];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    handleSelectTrack(copy[0], copy, false);
  };

  const effectiveDur = duration || currentTrack?.duration || 0;
  const shownPos = currentTime;
  const seekRatio = effectiveDur > 0 ? Math.max(0, Math.min(1, shownPos / effectiveDur)) : 0;

  // 60-120fps GPU interpolation for bottom player bar (pauses automatically when fullscreen is open)
  useEffect(() => {
    if (!isPlaying || !currentTrack || fullscreenState.open || effectiveDur <= 0) return;
    const audio = audioRef.current;
    if (!audio) return;
    let raf = 0;
    let lastRaw = Number.isFinite(audio.currentTime) ? audio.currentTime : currentTime;
    let anchorPos = lastRaw;
    let anchorPerf = performance.now();
    let lastUiSec = -1;

    const tick = (nowPerf: number) => {
      if (sbarDragRef.current === null) {
        const raw = Number.isFinite(audio.currentTime) ? audio.currentTime : anchorPos;
        if (Math.abs(raw - lastRaw) > 0.001) {
          lastRaw = raw;
          anchorPos = raw;
          anchorPerf = nowPerf;
        }
        const pos = !audio.paused
          ? Math.min(effectiveDur, anchorPos + Math.max(0, (nowPerf - anchorPerf) / 1000))
          : raw;
        const ratio = Math.max(0, Math.min(1, pos / effectiveDur));
        if (sbarPillRef.current) {
          sbarPillRef.current.style.setProperty('--p', ratio.toFixed(5));
        }
        const secInt = Math.floor(pos);
        if (sbarTimeRef.current && secInt !== lastUiSec) {
          lastUiSec = secInt;
          sbarTimeRef.current.textContent = formatTime(pos);
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, currentTrack?.uid, fullscreenState.open, effectiveDur]);
  const volInt = muted ? 0 : Math.round(volume * 100);
  const currentLiked = !!(currentTrack && (currentTrack.is_liked || likedSet.has(currentTrack.uid)));

  // Only expose quality options for actually linked accounts (no linked account = no menu item!)
  const hasAnyLinkedQualityAccount = !!(
    user &&
    (services.yandex?.connected ||
      services.deezer?.connected ||
      services.deezer_shared_available ||
      services.soundcloud?.connected ||
      services.vk?.connected ||
      services.spotify?.connected)
  );
  type QualityOption = {
    id: AudioPreference;
    short: string;
    title: string;
    desc: string;
  };
  const primaryQualityOptions: QualityOption[] = [
    {
      id: 'max_lossless',
      short: L.qMaxShort,
      title: L.qMaxTitle,
      desc: L.qMaxDesc,
    },
    {
      id: 'fcensor_uncensored',
      short: L.qUncensoredShort,
      title: L.qUncensoredTitle,
      desc: L.qUncensoredDesc,
    },
    {
      id: 'native',
      short: L.qNativeShort,
      title: L.qNativeTitle,
      desc: L.qNativeDesc,
    },
  ];
  const linkedServiceQualityOptions: QualityOption[] = [
    ...(user && services.yandex?.connected
      ? [
          {
            id: 'yandex' as const,
            short: tr('Яндекс', 'Yandex', 'Яндекс'),
            title: tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика'),
            desc: tr(
              'Прямой поток Яндекс Музыки (HQ / FLAC)',
              'Direct Yandex Music stream (HQ / FLAC)',
              'Прямий потік Яндекс Музики (HQ / FLAC)'
            ),
          },
        ]
      : []),
    ...(user && services.soundcloud?.connected
      ? [
          {
            id: 'soundcloud' as const,
            short: 'SoundCloud',
            title: 'SoundCloud',
            desc: tr(
              'Поиск и поток через SoundCloud',
              'Search and stream via SoundCloud',
              'Пошук і потік через SoundCloud'
            ),
          },
        ]
      : []),
    ...(user && services.vk?.connected
      ? [
          {
            id: 'vk' as const,
            short: tr('ВК', 'VK', 'ВК'),
            title: tr('ВК Музыка', 'VK Music', 'ВК Музика'),
            desc: tr(
              'Поток напрямую из ВК Музыки',
              'Stream directly from VK Music',
              'Потік напряму з ВК Музики'
            ),
          },
        ]
      : []),
    ...(user && services.deezer?.connected
      ? [
          {
            id: 'deezer' as const,
            short: 'Deezer FLAC',
            title: 'Deezer FLAC',
            desc: 'Deezer HiFi Lossless 1411 kbps',
          },
        ]
      : []),
  ];
  const availableQualityOptions: QualityOption[] = [
    ...primaryQualityOptions,
    ...linkedServiceQualityOptions,
  ];
  const activeQualityMeta =
    availableQualityOptions.find((q) => q.id === audioPref) || primaryQualityOptions[0];
  const activeServiceQuality =
    linkedServiceQualityOptions.find((q) => q.id === audioPref) || null;

  // Only expose search provider tabs for actually linked accounts (+ public SoundCloud)
  const linkedSearchProviders: Array<{ id: MusicProvider; label: string }> = [
    { id: 'soundcloud', label: 'SoundCloud' },
    ...(services.yandex?.connected ? [{ id: 'yandex' as const, label: tr('Яндекс', 'Yandex', 'Яндекс') }] : []),
    ...(services.spotify?.connected ? [{ id: 'spotify' as const, label: 'Spotify' }] : []),
    ...(services.vk?.connected ? [{ id: 'vk' as const, label: tr('ВК', 'VK', 'ВК') }] : []),
  ];
  const availableSearchTabs: Array<{ id: 'all' | MusicProvider; label: string }> =
    linkedSearchProviders.length > 1
      ? [{ id: 'all', label: tr('Все сервисы', 'All Services', 'Усі сервіси') }, ...linkedSearchProviders]
      : linkedSearchProviders;

  // Collection providers: priority Spotify -> Yandex -> SoundCloud -> VK -> local favorites
  const availableCollProviders: Array<{ id: CollectionProvider; label: string; code: string }> = [
    ...(services.spotify?.connected
      ? [{ id: 'spotify' as const, label: 'Spotify', code: 'SP' }]
      : []),
    ...(services.yandex?.connected
      ? [{ id: 'yandex' as const, label: tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика'), code: 'ЯМ' }]
      : []),
    ...(services.soundcloud?.connected
      ? [{ id: 'soundcloud' as const, label: 'SoundCloud', code: 'SC' }]
      : []),
    ...(services.vk?.connected ? [{ id: 'vk' as const, label: tr('ВК Музыка', 'VK Music', 'ВК Музика'), code: 'ВК' }] : []),
    { id: 'local', label: tr('Избранное', 'Favorites', 'Вибране'), code: '✦' },
  ];

  // Keep selected search/quality/collection in sync if a service is disconnected
  useEffect(() => {
    if (!availableQualityOptions.some((o) => o.id === audioPref)) {
      setAudioPref(availableQualityOptions[0]?.id || 'fcensor_uncensored');
    }
  }, [availableQualityOptions.length, audioPref]);

  useEffect(() => {
    if (!availableSearchTabs.some((t) => t.id === searchProvider)) {
      setSearchProvider('all');
    }
  }, [availableSearchTabs.length, searchProvider]);

  useEffect(() => {
    const topConnected = availableCollProviders[0]?.id || 'local';
    if (!availableCollProviders.some((c) => c.id === collProvider)) {
      setCollProvider(topConnected);
    } else if (!collManuallyPickedRef.current && collProvider === 'local' && topConnected !== 'local') {
      setCollProvider(topConnected);
    }
  }, [availableCollProviders.length, availableCollProviders[0]?.id, collProvider]);

  const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: 'home' | 'search' | 'library' }> = [
    { id: 'search', label: L.navSearch, icon: 'search' },
    { id: 'wave', label: L.navWave, icon: 'home' },
    { id: 'collection', label: L.navLibrary, icon: 'library' },
  ];

  const linkedServicesCount = [
    services.yandex?.connected,
    services.soundcloud?.connected,
    services.spotify?.connected,
    services.vk?.connected,
  ].filter(Boolean).length;

  const stageKey = detailView ? `detail-${detailView.title}` : nav;

  return (
    <LangContext.Provider value={lang}>
      <MotionConfig reducedMotion="user">
      <IntroSplash
        visible={showIntro}
        mode={splashMode}
        readyToFinish={splashReady}
        onFinish={() => {
          setShowIntro(false);
          try {
            sessionStorage.setItem('volna_intro_seen', '1');
          } catch {
            // ignore
          }
        }}
        onAuthComplete={handleSplashAuthComplete}
        onOnboardingDone={handleOnboardingDone}
      />
      <div className={`m3-app v22-shell ${isTauriApp() ? 'is-tauri-desktop' : ''}`}>
        <WindowTitlebar />
        <AnimatePresence>
          {coverBackdrop && currentTrack?.cover_url && (
            <motion.div
              key={currentTrack.cover_url}
              className="v22-cover-bg-layer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: 'easeInOut' }}
              style={{ backgroundImage: `url("${currentTrack.cover_url}")` }}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>
        <audio
          ref={audioRef}
          crossOrigin="anonymous"
          preload="auto"
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            if (!hasLoadedStreamRef.current) return;
            reportTelemetry('finish', currentTrack, resolution, false);
            if (repeatOne && audioRef.current) {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => {});
            } else {
              handleNext(true);
            }
          }}
        />

        {/* Docked Yandex Music × Spotify Left Sidebar (flush with bottom player bar) */}
        <aside className="v22-sidebar" aria-label={tr('Боковая панель', 'Sidebar', 'Бічна панель')}>
          <div className="v22-sidebar-top">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="v22-brand-row"
              onClick={() => {
                setNav('wave');
                setDetailView(null);
              }}
            >
              <span className="v22-brand-star">
                <MdIcon name="geminiStar" size={32} />
              </span>
              <span className="v22-brand-text">
                <span className="v22-brand-name">Volna</span>
              </span>
            </motion.button>

            <nav className="v22-sidebar-nav" aria-label={tr('Навигация', 'Navigation', 'Навігація')}>
              {NAV_ITEMS.map((item) => {
                const active = nav === item.id && !detailView;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.97 }}
                    className={`v22-snav-item ${active ? 'active' : ''}`}
                    onClick={() => {
                      setNav(item.id);
                      setDetailView(null);
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="v22-sidebar-pill"
                        className="v22-snav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="v22-snav-ico">
                      <MdIcon name={item.icon} size={22} />
                    </span>
                    <span className="v22-snav-label">{item.label}</span>
                  </motion.button>
                );
              })}
            </nav>
          </div>

          <div className="v22-sidebar-bottom">
            <div className="v22-settings-row">
              <motion.button
                type="button"
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.97 }}
                className="v22-snav-item"
                onClick={() => setServicesModal({ open: true, tab: 'yandex', mode: 'settings' })}
              >
                <span className="v22-snav-ico">
                  <svg
                    viewBox="0 0 24 24"
                    width="21"
                    height="21"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </span>
                <span className="v22-snav-label">{L.navSettings}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                className="v22-theme-btn"
                onClick={() => setServicesModal({ open: true, tab: 'yandex', mode: 'services' })}
                aria-label={tr('Сервисы', 'Services', 'Сервіси')}
                title={tr('Сервисы', 'Services', 'Сервіси')}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                className="v22-theme-btn"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label={tr('Сменить тему', 'Toggle theme', 'Змінити тему')}
                title={tr('Сменить тему', 'Toggle theme', 'Змінити тему')}
              >
                <MdIcon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
              </motion.button>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              className="v22-profile-btn"
              onClick={() => setAccountOpen(true)}
            >
              <span className="v22-profile-avatar">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt={user.username} />
                ) : (
                  <MdIcon name="user" size={20} />
                )}
              </span>
              <span className="v22-profile-meta">
                <span className="v22-profile-name">
                  {user ? user.display_name || `@${user.username}` : tr('Войти', 'Sign In', 'Увійти')}
                </span>
                <span className={`v22-profile-badge ${linkedServicesCount > 0 ? 'connected' : ''}`}>
                  {user
                    ? linkedServicesCount > 0
                      ? lang === 'en'
                        ? `${linkedServicesCount} ${linkedServicesCount === 1 ? 'service' : 'services'}`
                        : lang === 'uk'
                        ? `${linkedServicesCount} ${linkedServicesCount === 1 ? 'сервіс' : 'сервіси'}`
                        : `${linkedServicesCount} сервис${linkedServicesCount === 1 ? '' : 'а'}`
                      : `@${user.username}`
                    : tr('Аккаунт Volna', 'Volna Account', 'Акаунт Volna')}
                </span>
              </span>
            </motion.button>
          </div>
        </aside>

        {/* Main Scrollable Stage */}
        <div className="m3-shell">
          {/* Mobile Top Bar (hidden >= 960px) */}
          <header className="m-topbar">
            <button
              type="button"
              className="m-topbar-brand"
              onClick={() => {
                setNav('wave');
                setDetailView(null);
              }}
            >
              <span className="m-topbar-star">
                <MdIcon name="geminiStar" size={22} />
              </span>
              <span>Volna</span>
            </button>

            <div className="m-topbar-actions">
              {hasAnyLinkedQualityAccount && availableQualityOptions.length > 1 && (
                <div ref={mobileQualityWrapRef} className="m-topbar-quality-wrap">
                  <button
                    type="button"
                    className={`sbar-quality-pill m-topbar-qpill ${
                      mobileQualityOpen ? 'open' : ''
                    }`}
                    onClick={() => setMobileQualityOpen((v) => !v)}
                    title={L.qHead}
                  >
                    <MdIcon name="hq" size={15} />
                    <span>{activeQualityMeta.short}</span>
                  </button>

                  <AnimatePresence>
                    {mobileQualityOpen && (
                      <motion.div
                        key="mobile-quality-popover"
                        initial={{ opacity: 0, scale: 0.92, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94, y: -6 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className="sbar-quality-popover m-topbar-quality-popover"
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {qualitySubmenu === 'main' ? (
                            <motion.div
                              key="mqpop-main"
                              className="qpop-view"
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -10 }}
                              transition={{ duration: 0.16, ease: [0.2, 0.85, 0.3, 1] }}
                            >
                              <div className="qpop-head">{L.qHead}</div>
                              {primaryQualityOptions.map((opt) => (
                                <motion.button
                                  key={opt.id}
                                  type="button"
                                  whileTap={{ scale: 0.97 }}
                                  className={`qpop-item ${audioPref === opt.id ? 'selected' : ''}`}
                                  onClick={() => handleAudioPrefChange(opt.id)}
                                >
                                  <div className="qpop-main">
                                    <span className="qpop-title">{opt.title}</span>
                                    <span className="qpop-desc">{opt.desc}</span>
                                  </div>
                                  {audioPref === opt.id && <MdIcon name="check" size={18} />}
                                </motion.button>
                              ))}

                              {linkedServiceQualityOptions.length > 0 && (
                                <>
                                  <div className="qpop-divider" />
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.98 }}
                                    className={`qpop-services-row ${
                                      activeServiceQuality ? 'has-active' : ''
                                    }`}
                                    onClick={() => setQualitySubmenu('services')}
                                  >
                                    <span className="qpop-services-left">
                                      <svg
                                        viewBox="0 0 24 24"
                                        width="17"
                                        height="17"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.75"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        <path d="M12 3L3 7.5 12 12l9-4.5L12 3z" />
                                        <path d="M3 12l9 4.5 9-4.5" />
                                        <path d="M3 16.5L12 21l9-4.5" />
                                      </svg>
                                      <span>{L.qServicesLabel}</span>
                                    </span>
                                    <span className="qpop-services-right">
                                      {activeServiceQuality && (
                                        <span className="qpop-services-badge">
                                          {activeServiceQuality.short}
                                        </span>
                                      )}
                                      <svg
                                        viewBox="0 0 24 24"
                                        width="16"
                                        height="16"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        <path d="M9 6l6 6-6 6" />
                                      </svg>
                                    </span>
                                  </motion.button>
                                </>
                              )}
                            </motion.div>
                          ) : (
                            <motion.div
                              key="mqpop-services"
                              className="qpop-view"
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              transition={{ duration: 0.16, ease: [0.2, 0.85, 0.3, 1] }}
                            >
                              <button
                                type="button"
                                className="qpop-subhead"
                                onClick={() => setQualitySubmenu('main')}
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  width="16"
                                  height="16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.9"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M15 6l-6 6 6 6" />
                                </svg>
                                <span>{L.qServicesLabel}</span>
                              </button>
                              <div className="qpop-divider" />
                              {linkedServiceQualityOptions.map((opt) => (
                                <motion.button
                                  key={opt.id}
                                  type="button"
                                  whileTap={{ scale: 0.97 }}
                                  className={`qpop-item qpop-svc-item ${
                                    audioPref === opt.id ? 'selected' : ''
                                  }`}
                                  onClick={() => handleAudioPrefChange(opt.id)}
                                >
                                  <div className="qpop-svc-lead">
                                    <ServiceIcon id={opt.id} size={26} />
                                    <div className="qpop-main">
                                      <span className="qpop-title">{opt.title}</span>
                                      <span className="qpop-desc">{opt.desc}</span>
                                    </div>
                                  </div>
                                  {audioPref === opt.id && <MdIcon name="check" size={18} />}
                                </motion.button>
                              ))}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <button
                type="button"
                className="m-topbar-icon-btn"
                onClick={() => setServicesModal({ open: true, tab: 'yandex', mode: 'settings' })}
                aria-label={L.navSettings}
                title={L.navSettings}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="19"
                  height="19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>

              <button
                type="button"
                className="m-topbar-avatar"
                onClick={() => setAccountOpen(true)}
                aria-label={tr('Аккаунт', 'Account', 'Акаунт')}
                title={user ? user.display_name || `@${user.username}` : tr('Войти', 'Sign In', 'Увійти')}
              >
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt={user.username} />
                ) : (
                  <MdIcon name="user" size={18} />
                )}
              </button>
            </div>
          </header>

          {desktopUpdate && !updateBannerDismissed && (
            <div className="v29-update-bar" role="status">
              <div className="v29-update-left">
                <span className="v29-update-dot" aria-hidden="true" />
                <span className="v29-update-text">
                  {tr(
                    `Вышло обновление — v${desktopUpdate.version}`,
                    `Update available — v${desktopUpdate.version}`,
                    `Вийшло оновлення — v${desktopUpdate.version}`
                  )}
                </span>
              </div>
              <div className="v29-update-actions">
                <button
                  type="button"
                  className="v29-update-btn"
                  disabled={
                    desktopUpdate.state === 'downloading' ||
                    desktopUpdate.state === 'installing'
                  }
                  onClick={handleDesktopUpdateAction}
                >
                  {desktopUpdate.state === 'downloading'
                    ? tr('Загрузка…', 'Downloading…', 'Завантаження…')
                    : desktopUpdate.state === 'ready'
                      ? tr('Установить', 'Install', 'Встановити')
                      : desktopUpdate.state === 'installing'
                        ? tr('Перезапуск…', 'Restarting…', 'Перезапуск…')
                        : tr('Загрузить', 'Download', 'Завантажити')}
                </button>
                <button
                  type="button"
                  className="v29-update-close"
                  onClick={() => setUpdateBannerDismissed(true)}
                  aria-label={tr('Скрыть', 'Dismiss', 'Приховати')}
                >
                  <MdIcon name="close" size={16} />
                </button>
              </div>
            </div>
          )}

          <main className="m3-stage-body">
            <AnimatePresence mode="wait">
              <motion.div
                key={stageKey}
                initial={
                  detailView
                    ? { opacity: 0, y: 26, scale: 0.96, filter: 'blur(6px)' }
                    : { opacity: 0, y: -12, scale: 0.985, filter: 'blur(0px)' }
                }
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={
                  detailView
                    ? { opacity: 0, y: 22, scale: 0.965, filter: 'blur(4px)' }
                    : { opacity: 0, y: -14, scale: 0.98, filter: 'blur(0px)' }
                }
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`m3-stage-pane ${nav === 'wave' && !detailView ? 'wave-centered-pane' : ''}`}
              >
                {detailView ? (
                  detailView.type === 'album' ? (
                    <AlbumDetailView
                      title={detailView.title}
                      cover={detailView.cover}
                      provider={detailView.provider}
                      albumMeta={detailView.albumMeta}
                      tracks={detailView.tracks}
                      loading={detailView.loading}
                      currentTrackUid={currentTrack?.uid}
                      isPlaying={isPlaying}
                      likedSet={likedSet}
                      onBack={() => setDetailView(null)}
                      onPlayTrack={(t, q) => handleSelectTrack(t, q, false)}
                      onShuffle={shuffleAndPlay}
                      onToggleLike={handleToggleLike}
                      onOpenArtist={(p, id, name, av) => openArtistByRef(p, name, id, av)}
                    />
                  ) : detailView.type === 'artist' ? (
                    <ArtistDetailView
                      name={detailView.title}
                      avatar={detailView.cover}
                      provider={detailView.provider}
                      monthlyListeners={detailView.monthlyListeners}
                      tracks={detailView.tracks}
                      latestRelease={detailView.latestRelease}
                      albums={detailView.albums}
                      loading={detailView.loading}
                      currentTrackUid={currentTrack?.uid}
                      isPlaying={isPlaying}
                      likedSet={likedSet}
                      onBack={() => setDetailView(null)}
                      onPlayTrack={(t, q) => handleSelectTrack(t, q, false)}
                      onLaunchArtistWave={(name) => {
                        setDetailView(null);
                        setNav('wave');
                        launchWave(waveSettings, name);
                      }}
                      onToggleLike={handleToggleLike}
                      onOpenAlbum={openAlbumDetail}
                    />
                  ) : (
                    <div className="m3-detail">
                      <button
                        type="button"
                        className="m3-chip"
                        onClick={() => setDetailView(null)}
                      >
                        {tr('← Назад', '← Back', '← Назад')}
                      </button>

                      <SearchableTrackSection
                        title={detailView.title}
                        tracks={detailView.tracks}
                        loading={detailView.loading}
                        currentTrackUid={currentTrack?.uid}
                        isPlaying={isPlaying}
                        onSelectTrack={(t, q) => handleSelectTrack(t, q, false)}
                        onToggleLike={handleToggleLike}
                        onSelectArtist={(p, id, name) => openArtistByRef(p, name, id)}
                        renderHero={(filtered) => (
                          <motion.div
                            className="m3-detail-head"
                            initial={{ opacity: 0, y: 12, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.32, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <div className="m3-detail-art">
                              {detailView.cover ? (
                                <img src={detailView.cover} alt="" />
                              ) : (
                                <MdIcon name="note" size={40} />
                              )}
                            </div>
                            <div className="m3-detail-info">
                              <div className="tile-caption">{detailView.subtitle}</div>
                              <h1 className="m3-detail-title">{detailView.title}</h1>
                              <div className="chips-wrap">
                                <button
                                  type="button"
                                  className="fbtn"
                                  disabled={!filtered.length}
                                  onClick={() =>
                                    filtered.length &&
                                    handleSelectTrack(filtered[0], filtered, false)
                                  }
                                >
                                  {tr('Слушать', 'Play', 'Слухати')}
                                </button>
                                <button
                                  type="button"
                                  className="m3-chip"
                                  disabled={!filtered.length}
                                  onClick={() => shuffleAndPlay(filtered)}
                                >
                                  {tr('Вразброс', 'Shuffle', 'Вперемішку')}
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      />
                    </div>
                  )
                ) : nav === 'collection' ? (
                  <LibraryView
                    userLoggedIn={!!user}
                    collProvider={collProvider}
                    availableCollProviders={availableCollProviders}
                    providerConnected={collProvider === 'local' || !!services[collProvider]?.connected}
                    loading={collLoading}
                    likes={collLikes}
                    playlists={collPlaylists}
                    artists={collArtists}
                    currentTrackUid={currentTrack?.uid}
                    isPlaying={isPlaying}
                    likedSet={likedSet}
                    onChangeProvider={(next) => {
                      collManuallyPickedRef.current = true;
                      setCollProvider(next);
                    }}
                    onOpenConnect={(tab) =>
                      setServicesModal({ open: true, tab: tab || 'yandex', mode: 'services' })
                    }
                    onRequireAuth={() => setAccountOpen(true)}
                    onSelectTrack={(t, q) => handleSelectTrack(t, q, false)}
                    onShufflePlay={shuffleAndPlay}
                    onToggleLike={handleToggleLike}
                    onOpenPlaylist={openPlaylistDetail}
                    onOpenArtist={(p, id, name, cov) =>
                      openArtistByRef(p, name || tr('Артист', 'Artist', 'Виконавець'), id, cov)
                    }
                  />
                ) : nav === 'search' ? (
                  <div>
                    <form
                      className="v21-search-hero"
                      onSubmit={(e) => {
                        e.preventDefault();
                        executeSearch(searchQuery);
                      }}
                    >
                      <MdIcon name="search" size={20} />
                      <input
                        ref={searchInputRef}
                        type="text"
                        placeholder={tr(
                          'Поиск треков, артистов, плейлистов…',
                          'Search tracks, artists, playlists…',
                          'Пошук треків, виконавців, плейлістів…'
                        )}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="clear-search-btn"
                          onClick={() => setSearchQuery('')}
                          aria-label={tr('Очистить', 'Clear', 'Очистити')}
                        >
                          <MdIcon name="close" size={16} />
                        </button>
                      )}
                    </form>
                    <div className="search-controls-row">
                      <div className="search-tabs-bar" role="tablist">
                        {(
                          [
                            { id: 'top', label: tr('Топ', 'Top', 'Топ') },
                            { id: 'tracks', label: tr('Треки', 'Tracks', 'Треки') },
                            { id: 'albums', label: tr('Альбомы', 'Albums', 'Альбоми') },
                            { id: 'artists', label: tr('Исполнители', 'Artists', 'Виконавці') },
                            { id: 'playlists', label: tr('Плейлисты', 'Playlists', 'Плейлісти') },
                          ] as const
                        ).map((tab) => {
                          const active = searchTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              className={`search-tab-pill ${active ? 'active' : ''}`}
                              onClick={() => setSearchTab(tab.id)}
                            >
                              {active && (
                                <motion.span
                                  layoutId="search-tab-active-bg"
                                  className="search-tab-bg"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                />
                              )}
                              <span className="search-tab-label">{tab.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {availableSearchTabs.length > 1 && (
                        <ServiceDropdown<'all' | MusicProvider>
                          compact
                          value={searchProvider}
                          ariaLabel={tr(
                            'Выбрать сервис для поиска',
                            'Select search service',
                            'Обрати сервіс для пошуку'
                          )}
                          options={availableSearchTabs.map((p) => ({
                            id: p.id,
                            label: p.label,
                            connected: p.id !== 'all',
                          }))}
                          onChange={(next) => {
                            setSearchProvider(next);
                            if (searchQuery.trim()) executeSearch(searchQuery, next);
                          }}
                        />
                      )}
                    </div>

                    {searchLoading ? (
                      <div className="empty">
                        {tr(
                          'Ищем треки, альбомы, артистов и плейлисты…',
                          'Searching tracks, albums, artists, and playlists…',
                          'Шукаємо треки, альбоми, виконавців та плейлісти…'
                        )}
                      </div>
                    ) : searchTab === 'tracks' ? (
                      <TrackList
                        tracks={searchResults.tracks}
                        currentTrackUid={currentTrack?.uid}
                        isPlaying={isPlaying}
                        onSelectTrack={(t, q) => handleSelectTrack(t, q, false)}
                        onToggleLike={handleToggleLike}
                        onSelectArtist={(p, id, name) => openArtistByRef(p, name, id)}
                      />
                    ) : searchTab === 'albums' ? (
                      <AlbumGrid albums={searchResults.albums} onOpenAlbum={openAlbumDetail} />
                    ) : searchTab === 'artists' ? (
                      <ArtistGrid
                        artists={searchResults.artists}
                        onOpenArtist={(ar) =>
                          openArtistDetail(ar.provider, ar.id, ar.name, ar.avatar_url)
                        }
                      />
                    ) : searchTab === 'playlists' ? (
                      <PlaylistGrid
                        playlists={searchResults.playlists}
                        onOpenPlaylist={openPlaylistDetail}
                      />
                    ) : (
                      <>
                        {searchResults.tracks.length > 0 && (
                          <section className="search-top-sec">
                            <button
                              type="button"
                              className="v27-sec-title-btn"
                              onClick={() => setSearchTab('tracks')}
                            >
                              <span>{tr('Треки', 'Tracks', 'Треки')}</span>
                              <span className="v27-chev-r" aria-hidden="true">›</span>
                            </button>
                            <TwoColumnTrackGrid
                              tracks={searchResults.tracks.slice(0, 8)}
                              queueOverride={searchResults.tracks}
                              currentTrackUid={currentTrack?.uid}
                              isPlaying={isPlaying}
                              likedSet={likedSet}
                              onSelectTrack={(t, q) => handleSelectTrack(t, q, false)}
                              onToggleLike={handleToggleLike}
                              onSelectArtist={(p, id, name) => openArtistByRef(p, name, id)}
                            />
                          </section>
                        )}
                        {searchResults.artists.length > 0 && (
                          <section className="search-top-sec">
                            <button
                              type="button"
                              className="v27-sec-title-btn"
                              onClick={() => setSearchTab('artists')}
                            >
                              <span>{tr('Исполнители', 'Artists', 'Виконавці')}</span>
                              <span className="v27-chev-r" aria-hidden="true">›</span>
                            </button>
                            <ArtistGrid
                              artists={searchResults.artists.slice(0, 6)}
                              onOpenArtist={(ar) =>
                                openArtistDetail(ar.provider, ar.id, ar.name, ar.avatar_url)
                              }
                            />
                          </section>
                        )}
                        {searchResults.albums.length > 0 && (
                          <section className="search-top-sec">
                            <button
                              type="button"
                              className="v27-sec-title-btn"
                              onClick={() => setSearchTab('albums')}
                            >
                              <span>{tr('Альбомы', 'Albums', 'Альбоми')}</span>
                              <span className="v27-chev-r" aria-hidden="true">›</span>
                            </button>
                            <AlbumGrid
                              albums={searchResults.albums.slice(0, 6)}
                              onOpenAlbum={openAlbumDetail}
                            />
                          </section>
                        )}
                        {searchResults.playlists.length > 0 && (
                          <section className="search-top-sec">
                            <button
                              type="button"
                              className="v27-sec-title-btn"
                              onClick={() => setSearchTab('playlists')}
                            >
                              <span>{tr('Плейлисты', 'Playlists', 'Плейлісти')}</span>
                              <span className="v27-chev-r" aria-hidden="true">›</span>
                            </button>
                            <PlaylistGrid
                              playlists={searchResults.playlists.slice(0, 6)}
                              onOpenPlaylist={openPlaylistDetail}
                            />
                          </section>
                        )}
                        {!searchResults.tracks.length &&
                          !searchResults.artists.length &&
                          !searchResults.albums.length &&
                          !searchResults.playlists.length && (
                            <div className="empty">
                              {tr('Ничего не найдено.', 'Nothing found.', 'Нічого не знайдено.')}
                            </div>
                          )}
                      </>
                    )}
                  </div>
                ) : (
                  /* Clean Uncluttered Home: Greeting + Fluid «Моя Волна» Centerpiece */
                  <div className="v22-home-clean">
                    <div className="v22-greeting-wrap">
                      <h1 className="v22-greeting">
                        {(() => {
                          const h = new Date().getHours();
                          const g =
                            h >= 5 && h <= 11
                              ? L.greetMorning
                              : h >= 12 && h <= 17
                                ? L.greetDay
                                : h >= 18 && h <= 22
                                  ? L.greetEvening
                                  : L.greetNight;
                          const nick = (user?.display_name || user?.username || '').trim();
                          return nick ? `${g}, ${nick}` : `${g}!`;
                        })()}
                      </h1>
                    </div>
                    <WaveOrbHero
                      isPlaying={isPlaying}
                      isWaveActive={isWaveMode}
                      isLoadingWave={isLoadingWave}
                      currentTrack={currentTrack}
                      waveSettings={waveSettings}
                      services={services}
                      onToggleWave={handleToggleWaveHero}
                      onRefreshWave={() => launchWave(waveSettings, '', true)}
                      onUpdateSettings={(next) => {
                        setWaveSettings(next);
                        launchWave(next, '', true);
                      }}
                      onOpenConnectModal={(prov) => setServicesModal({ open: true, tab: prov })}
                    />
                    {yandexDiscover && (
                      <YandexDiscoverSections
                        discover={yandexDiscover}
                        labels={{
                          inStyle: L.inStyle,
                          compilations: L.compilations,
                          newReleases: L.newReleases,
                          genres: L.genres,
                        }}
                        onOpenAlbum={openAlbumDetail}
                        onOpenPlaylist={openPlaylistDetail}
                        onOpenGenre={openGenreDetail}
                      />
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* ── Persistent Spotify-Style Bottom Player Bar ── */}
        <footer className="spotify-bar">
          {/* Left: Cover + Track Meta + Like/Dislike (mobile swipe left/right to skip!) */}
          <div
            className="sbar-left"
            onPointerDown={(e) => {
              if (!currentTrack || !window.matchMedia('(max-width: 959px)').matches) return;
              if ((e.target as HTMLElement).closest('.sbar-rate')) return;
              miniSwipeRef.current = {
                x: e.clientX,
                y: e.clientY,
                id: e.pointerId,
                active: false,
                dx: 0,
              };
            }}
            onPointerMove={(e) => {
              const st = miniSwipeRef.current;
              if (!st || st.id !== e.pointerId) return;
              const dx = e.clientX - st.x;
              const dy = e.clientY - st.y;
              if (!st.active) {
                if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
                  st.active = true;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                } else {
                  return;
                }
              }
              st.dx = dx;
              e.currentTarget.style.transition = 'none';
              e.currentTarget.style.transform = `translateX(${dx * 0.6}px)`;
              e.currentTarget.style.opacity = String(1 - Math.min(Math.abs(dx) / 300, 0.5));
            }}
            onPointerUp={(e) => {
              const st = miniSwipeRef.current;
              miniSwipeRef.current = null;
              e.currentTarget.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
              e.currentTarget.style.transform = '';
              e.currentTarget.style.opacity = '';
              if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              if (st?.active && Math.abs(st.dx) > 64) {
                miniSwipeSuppressClickRef.current = true;
                window.setTimeout(() => {
                  miniSwipeSuppressClickRef.current = false;
                }, 50);
                if (st.dx < 0) handleNext(false);
                else handlePrev();
              }
            }}
            onPointerCancel={(e) => {
              miniSwipeRef.current = null;
              e.currentTarget.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
              e.currentTarget.style.transform = '';
              e.currentTarget.style.opacity = '';
            }}
          >
            <motion.button
              type="button"
              whileHover={{ scale: currentTrack ? 1.05 : 1 }}
              whileTap={{ scale: currentTrack ? 0.94 : 1 }}
              className="sbar-cover-btn"
              disabled={!currentTrack}
              onClick={() => {
                if (miniSwipeSuppressClickRef.current) return;
                if (currentTrack) setFullscreenState({ open: true, showLyrics: false });
              }}
              title={tr('Развернуть плеер', 'Expand player', 'Розгорнути плеєр')}
            >
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={currentTrack?.uid || 'empty'}
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.08 }}
                  transition={{ duration: 0.25 }}
                  className="sbar-cover-inner"
                >
                  {currentTrack?.cover_url ? (
                    <img src={currentTrack.cover_url} alt={currentTrack.title} />
                  ) : (
                    <MdIcon name="geminiStar" size={22} />
                  )}
                </motion.span>
              </AnimatePresence>
              {currentTrack && (
                <span className="sbar-cover-expand">
                  <MdIcon name="expand" size={16} />
                </span>
              )}
            </motion.button>

            <div
              className="sbar-meta"
              onClick={(e) => {
                if (!currentTrack || miniSwipeSuppressClickRef.current) return;
                if ((e.target as HTMLElement).closest('button, a')) return;
                setFullscreenState({ open: true, showLyrics: false });
              }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={currentTrack?.uid || 'none'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  style={{ minWidth: 0 }}
                >
                  <div className="sbar-title">
                    {currentTrack ? currentTrack.title : 'Volna'}
                  </div>
                  <div className="sbar-artist">
                    {currentTrack ? (
                      <>
                        <ArtistLinks
                          artist={currentTrack.artist}
                          artistId={currentTrack.artist_id}
                          extraArtists={currentTrack.extra?.artists}
                          linkClassName="sbar-artist-link"
                          onSelectArtist={(name, id) => openArtistByRef(currentTrack.provider, name, id)}
                        />
                        {resolution && (
                          <span className="sbar-res-dot"> · {resolution.quality_label}</span>
                        )}
                      </>
                    ) : (
                      tr('Загружаем трек…', 'Loading track…', 'Завантажуємо трек…')
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {currentTrack && (
              <div className="sbar-rate">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.82 }}
                  className={`sbar-icon-btn ${currentLiked ? 'active' : ''}`}
                  onClick={(e) => handleToggleLike(currentTrack, e)}
                  title={tr('Мне нравится', 'Like', 'Мені подобається')}
                >
                  <MdIcon name="heart" size={18} />
                </motion.button>
                {isWaveMode && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.82 }}
                    className="sbar-icon-btn sbar-dislike-btn"
                    onClick={handleDislikeSkip}
                    title={tr('Пропустить в волне', 'Skip in vibe', 'Пропустити у хвилі')}
                  >
                    <MdIcon name="heartoff" size={18} />
                  </motion.button>
                )}
              </div>
            )}
          </div>

          {/* Center: Spotify Transport + Progress Bar */}
          <div className="sbar-center">
            <div className="sbar-controls">
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                className="sbar-icon-btn sm sbar-dislike-btn"
                onClick={handleDislikeSkip}
                disabled={!currentTrack}
                title={tr('Не нравится / Пропустить', 'Dislike / Skip', 'Не подобається / Пропустити')}
              >
                <MdIcon name="heartoff" size={18} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                className="sbar-icon-btn sm"
                onClick={() => queue.length > 1 && shuffleAndPlay(queue)}
                disabled={!queue.length}
                title={tr('Перемешать', 'Shuffle', 'Перемішати')}
              >
                <MdIcon name="shuffle" size={18} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                className="sbar-icon-btn"
                onClick={handlePrev}
                disabled={!currentTrack}
                title={tr('Предыдущий', 'Previous', 'Попередній')}
              >
                <MdIcon name="prev" size={22} />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.9 }}
                className={`sbar-play-btn ${isPlaying ? 'playing' : ''}`}
                onClick={togglePlayPause}
                aria-label={tr('Плей / Пауза', 'Play / Pause', 'Плей / Пауза')}
              >
                <MdIcon name={isPlaying ? 'pause' : 'play'} size={22} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                className="sbar-icon-btn"
                onClick={() => handleNext(false)}
                disabled={!currentTrack}
                title={tr('Следующий', 'Next', 'Наступний')}
              >
                <MdIcon name="next" size={22} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                className={`sbar-icon-btn sm ${repeatOne ? 'active' : ''}`}
                onClick={() => setRepeatOne((v) => !v)}
                title={tr('Повтор', 'Repeat', 'Повтор')}
              >
                <MdIcon name="repeat" size={18} />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.82 }}
                className={`sbar-icon-btn sm ${currentLiked ? 'active' : ''}`}
                onClick={(e) => currentTrack && handleToggleLike(currentTrack, e)}
                disabled={!currentTrack}
                title={tr('Мне нравится', 'Like', 'Мені подобається')}
              >
                <MdIcon name="heart" size={18} />
              </motion.button>
            </div>

            <div className="sbar-progress-row">
              <span ref={sbarTimeRef} className="sbar-time">{formatTime(shownPos)}</span>
              <div
                ref={sbarPillRef}
                className="sbar-pill"
                role="slider"
                tabIndex={0}
                aria-label={tr('Позиция', 'Position', 'Позиція')}
                aria-valuemin={0}
                aria-valuemax={Math.round(effectiveDur || 1)}
                aria-valuenow={Math.round(shownPos)}
                style={{ '--p': seekRatio.toFixed(5) } as React.CSSProperties}
                onPointerDown={(e) => {
                  if (!effectiveDur || isBuffering) return;
                  if (e.button !== 0 && e.pointerType === 'mouse') return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.classList.add('dragging');
                  const r = e.currentTarget.getBoundingClientRect();
                  const pct = r.width > 0 ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : 0;
                  const sec = pct * effectiveDur;
                  sbarDragRef.current = sec;
                  e.currentTarget.style.setProperty('--p', pct.toFixed(5));
                  if (sbarTimeRef.current) sbarTimeRef.current.textContent = formatTime(sec);
                }}
                onPointerMove={(e) => {
                  if (sbarDragRef.current === null || !effectiveDur) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  if (r.width <= 0) return;
                  const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                  const sec = pct * effectiveDur;
                  sbarDragRef.current = sec;
                  e.currentTarget.style.setProperty('--p', pct.toFixed(5));
                  if (sbarTimeRef.current) sbarTimeRef.current.textContent = formatTime(sec);
                }}
                onPointerUp={(e) => {
                  if (sbarDragRef.current === null) return;
                  const finalSec = sbarDragRef.current;
                  sbarDragRef.current = null;
                  e.currentTarget.classList.remove('dragging');
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  if (audioRef.current) audioRef.current.currentTime = finalSec;
                  setCurrentTime(finalSec);
                  reportTelemetry('seek', currentTrack, resolution, isPlaying, finalSec);
                }}
                onPointerCancel={(e) => {
                  sbarDragRef.current = null;
                  e.currentTarget.classList.remove('dragging');
                }}
              >
                <div className="sbar-pill-track">
                  <div className="sbar-pill-fill" />
                </div>
              </div>
              <span className="sbar-time">{effectiveDur ? formatTime(effectiveDur) : '0:00'}</span>
            </div>
          </div>

          {/* Right: Quality Popover (ONLY when an account is linked!) + Lyrics + Volume + Fullscreen */}
          <div className="sbar-right">
            {hasAnyLinkedQualityAccount && availableQualityOptions.length > 1 && (
              <div ref={qualityWrapRef} className="sbar-quality-wrap">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  className={`sbar-quality-pill ${qualityMenuOpen ? 'open' : ''}`}
                  onClick={() => setQualityMenuOpen((v) => !v)}
                  title={L.qHead}
                >
                  <MdIcon name="hq" size={16} />
                  <span>{activeQualityMeta.short}</span>
                </motion.button>

                <AnimatePresence>
                  {qualityMenuOpen && (
                    <motion.div
                      key="quality-popover"
                      initial={{ opacity: 0, scale: 0.9, y: 12 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.92, y: 8 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="sbar-quality-popover"
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {qualitySubmenu === 'main' ? (
                          <motion.div
                            key="qpop-main"
                            className="qpop-view"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.16, ease: [0.2, 0.85, 0.3, 1] }}
                          >
                            <div className="qpop-head">{L.qHead}</div>
                            {primaryQualityOptions.map((opt) => (
                              <motion.button
                                key={opt.id}
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                className={`qpop-item ${audioPref === opt.id ? 'selected' : ''}`}
                                onClick={() => handleAudioPrefChange(opt.id)}
                              >
                                <div className="qpop-main">
                                  <span className="qpop-title">{opt.title}</span>
                                  <span className="qpop-desc">{opt.desc}</span>
                                </div>
                                {audioPref === opt.id && <MdIcon name="check" size={18} />}
                              </motion.button>
                            ))}

                            {linkedServiceQualityOptions.length > 0 && (
                              <>
                                <div className="qpop-divider" />
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.98 }}
                                  className={`qpop-services-row ${
                                    activeServiceQuality ? 'has-active' : ''
                                  }`}
                                  onClick={() => setQualitySubmenu('services')}
                                >
                                  <span className="qpop-services-left">
                                    <svg
                                      viewBox="0 0 24 24"
                                      width="17"
                                      height="17"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.75"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M12 3L3 7.5 12 12l9-4.5L12 3z" />
                                      <path d="M3 12l9 4.5 9-4.5" />
                                      <path d="M3 16.5L12 21l9-4.5" />
                                    </svg>
                                    <span>{L.qServicesLabel}</span>
                                  </span>
                                  <span className="qpop-services-right">
                                    {activeServiceQuality && (
                                      <span className="qpop-services-badge">
                                        {activeServiceQuality.short}
                                      </span>
                                    )}
                                    <svg
                                      viewBox="0 0 24 24"
                                      width="16"
                                      height="16"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M9 6l6 6-6 6" />
                                    </svg>
                                  </span>
                                </motion.button>
                              </>
                            )}
                          </motion.div>
                        ) : (
                          <motion.div
                            key="qpop-services"
                            className="qpop-view"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            transition={{ duration: 0.16, ease: [0.2, 0.85, 0.3, 1] }}
                          >
                            <button
                              type="button"
                              className="qpop-subhead"
                              onClick={() => setQualitySubmenu('main')}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                width="16"
                                height="16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M15 6l-6 6 6 6" />
                              </svg>
                              <span>{L.qServicesLabel}</span>
                            </button>
                            <div className="qpop-divider" />
                            {linkedServiceQualityOptions.map((opt) => (
                              <motion.button
                                key={opt.id}
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                className={`qpop-item qpop-svc-item ${
                                  audioPref === opt.id ? 'selected' : ''
                                }`}
                                onClick={() => handleAudioPrefChange(opt.id)}
                              >
                                <div className="qpop-svc-lead">
                                  <ServiceIcon id={opt.id} size={26} />
                                  <div className="qpop-main">
                                    <span className="qpop-title">{opt.title}</span>
                                    <span className="qpop-desc">{opt.desc}</span>
                                  </div>
                                </div>
                                {audioPref === opt.id && <MdIcon name="check" size={18} />}
                              </motion.button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              className={`sbar-icon-btn ${
                fullscreenState.open && fullscreenState.showLyrics ? 'active' : ''
              }`}
              disabled={!currentTrack}
              onClick={() =>
                currentTrack &&
                setFullscreenState((prev) =>
                  prev.open && prev.showLyrics
                    ? { open: false, showLyrics: true }
                    : { open: true, showLyrics: true }
                )
              }
              title={tr('Текст песни (SP Lyrics)', 'Lyrics (SP Lyrics)', 'Текст пісні (SP Lyrics)')}
            >
              <MdIcon name="lyrics" size={20} />
            </motion.button>

            <div className="sbar-vol">
              <button
                type="button"
                className="sbar-icon-btn sm"
                onClick={() => setMuted((m) => !m)}
                title={tr('Звук', 'Sound', 'Звук')}
              >
                <MdIcon name={muted || volInt === 0 ? 'mute' : 'vol'} size={19} />
              </button>
              <div
                ref={sbarVolRef}
                className="sbar-pill vol"
                role="slider"
                tabIndex={0}
                aria-label={tr('Громкость', 'Volume', 'Гучність')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={volInt}
                style={{ '--p': (muted ? 0 : volume).toFixed(4) } as React.CSSProperties}
                onPointerDown={(e) => {
                  if (e.button !== 0 && e.pointerType === 'mouse') return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.classList.add('dragging');
                  sbarVolDraggingRef.current = true;
                  const r = e.currentTarget.getBoundingClientRect();
                  const pct = r.width > 0 ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : volume;
                  sbarVolDragValRef.current = pct;
                  e.currentTarget.style.setProperty('--p', pct.toFixed(4));
                  if (audioRef.current) {
                    audioRef.current.muted = false;
                    audioRef.current.volume = pct;
                  }
                }}
                onPointerMove={(e) => {
                  if (!sbarVolDraggingRef.current) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  if (r.width <= 0) return;
                  const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                  sbarVolDragValRef.current = pct;
                  e.currentTarget.style.setProperty('--p', pct.toFixed(4));
                  if (audioRef.current) {
                    audioRef.current.muted = false;
                    audioRef.current.volume = pct;
                  }
                }}
                onPointerUp={(e) => {
                  if (!sbarVolDraggingRef.current) return;
                  sbarVolDraggingRef.current = false;
                  e.currentTarget.classList.remove('dragging');
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  setMuted(false);
                  setVolume(sbarVolDragValRef.current);
                }}
                onPointerCancel={(e) => {
                  sbarVolDraggingRef.current = false;
                  e.currentTarget.classList.remove('dragging');
                }}
              >
                <div className="sbar-pill-track">
                  <div className="sbar-pill-fill" />
                </div>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              className={`sbar-icon-btn ${
                fullscreenState.open && !fullscreenState.showLyrics ? 'active' : ''
              }`}
              disabled={!currentTrack}
              onClick={() =>
                currentTrack &&
                setFullscreenState((prev) =>
                  prev.open && !prev.showLyrics
                    ? { open: false, showLyrics: false }
                    : { open: true, showLyrics: false }
                )
              }
              title={tr('Полноэкранный режим (без текста)', 'Fullscreen (cover only)', 'Повноекранний режим (без тексту)')}
            >
              <MdIcon name="expand" size={20} />
            </motion.button>
          </div>
        </footer>

        {/* Mobile Bottom Navigation Tabs (Icon-Only) */}
        <nav className="bar">
          {NAV_ITEMS.map((item) => {
            const active = nav === item.id && !detailView;
            return (
              <button
                key={item.id}
                type="button"
                className={active ? 'on' : ''}
                title={item.label}
                aria-label={item.label}
                onClick={() => {
                  setNav(item.id);
                  setDetailView(null);
                }}
              >
                <span className="ind">
                  {active && (
                    <motion.span
                      layoutId="mobile-active-pill"
                      className="ind-bg"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span className="ind-ico">
                    <MdIcon name={item.icon} size={22} />
                  </span>
                </span>
              </button>
            );
          })}
          <button
            type="button"
            title={tr('Сервисы', 'Services', 'Сервіси')}
            aria-label={tr('Сервисы', 'Services', 'Сервіси')}
            onClick={() => setServicesModal({ open: true, tab: 'yandex', mode: 'services' })}
          >
            <span className="ind">
              <span className="ind-ico">
                <MdIcon name="link" size={22} />
              </span>
            </span>
          </button>
        </nav>

        {/* SP Lyrics + Kawarp Fullscreen Player */}
        <LyricsOverlay
          open={fullscreenState.open}
          showLyrics={fullscreenState.showLyrics}
          track={currentTrack}
          resolution={resolution}
          lyrics={lyricsData}
          loading={lyricsLoading}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={effectiveDur}
          volume={volume}
          muted={muted}
          repeatOne={repeatOne}
          isLiked={currentLiked}
          audioEl={audioRef.current}
          onToggleShowLyrics={() =>
            setFullscreenState((prev) => ({ ...prev, showLyrics: !prev.showLyrics }))
          }
          onTogglePlay={togglePlayPause}
          onPrev={handlePrev}
          onNext={() => handleNext(false)}
          onShuffle={() => queue.length > 1 && shuffleAndPlay(queue)}
          onToggleRepeat={() => setRepeatOne((v) => !v)}
          onSeek={(sec) => {
            if (audioRef.current) audioRef.current.currentTime = sec;
            setCurrentTime(sec);
            reportTelemetry('seek', currentTrack, resolution, isPlaying, sec);
          }}
          onVolumeChange={(val) => {
            setMuted(false);
            setVolume(val);
          }}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleLike={(e) => currentTrack && handleToggleLike(currentTrack, e)}
          onSelectArtist={(artistName, artistId) =>
            currentTrack
              ? openArtistByRef(currentTrack.provider, artistName, artistId)
              : executeSearch(artistName)
          }
          onClose={() => setFullscreenState((prev) => ({ ...prev, open: false }))}
        />

        {/* MD3 Spring Dialogs */}
        <AccountModal
          open={accountOpen}
          user={user}
          onClose={() => setAccountOpen(false)}
          onAuthSuccess={(u, _tok, srv) => {
            setUser(u);
            setAudioPref(normalizeAudioPref(u.audio_preference));
            if (srv) setServices(srv);
            syncPlatformLikes(false);
            snack(`${tr('Привет,', 'Hi,', 'Привіт,')} @${u.username}`);
          }}
          onLogout={() => {
            setStoredToken('');
            setUser(null);
            setServices(EMPTY_SERVICES);
            setLikedSet(new Set());
            setShowIntro(true);
            setSplashMode('auth');
            snack(tr('Вы вышли из аккаунта', 'Signed out', 'Ви вийшли з акаунту'));
          }}
        />

        <ServicesModal
          open={servicesModal.open}
          mode={servicesModal.mode || 'services'}
          initialTab={servicesModal.tab}
          user={user}
          services={services}
          spotifyBridgeStatus={spotifyBridgeStatus}
          coverBackdrop={coverBackdrop}
          onToggleCoverBackdrop={() => setCoverBackdrop((v) => !v)}
          discordRpcEnabled={discordRpcEnabled}
          onToggleDiscordRpc={() => setDiscordRpcEnabled((v) => !v)}
          discordAppId={discordAppId}
          onChangeDiscordAppId={setDiscordAppId}
          langPref={langPref}
          onChangeLangPref={setLangPref}
          onClose={() => setServicesModal({ ...servicesModal, open: false })}
          onServicesUpdated={(next) => {
            setServices(next);
            syncPlatformLikes(true);
            snack(tr('Сервисы обновлены', 'Services updated', 'Сервіси оновлено'));
          }}
          onRequireAuth={() => {
            setServicesModal({ ...servicesModal, open: false });
            setAccountOpen(true);
          }}
          onSnack={snack}
        />

        <AnimatePresence>
          {snackMsg && (
            <motion.div
              key="volna-snack"
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className="snack show"
            >
              {snackMsg}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </MotionConfig>
    </LangContext.Provider>
  );
};
