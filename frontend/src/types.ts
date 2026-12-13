export type MusicProvider = 'soundcloud' | 'yandex' | 'vk' | 'spotify';
export type LinkableProvider = MusicProvider | 'deezer';
export type CollectionProvider = MusicProvider | 'local';
export type AudioPreference =
  | 'max_lossless'
  | 'fcensor_uncensored'
  | 'yandex'
  | 'soundcloud'
  | 'vk'
  | 'deezer'
  | 'uncensored_sc'
  | 'max_quality_ym'
  | 'deezer_flac'
  | 'hq_320'
  | 'native';
export type ThemeMode = 'dark' | 'light';

export interface TrackArtistRef {
  id?: string;
  name: string;
}

export interface Track {
  uid: string;
  id: string;
  provider: MusicProvider;
  title: string;
  artist: string;
  artist_id: string;
  album: string;
  duration: number;
  cover_url: string;
  raw_cover_url?: string;
  explicit: boolean;
  is_liked: boolean;
  permalink_url: string;
  extra?: Record<string, unknown>;
}

export interface Playlist {
  uid: string;
  id: string;
  provider: MusicProvider;
  title: string;
  description: string;
  cover_url: string;
  track_count: number;
  owner_id: string;
  owner_name: string;
}

export interface Artist {
  uid: string;
  id: string;
  provider: MusicProvider;
  name: string;
  avatar_url: string;
  followers_count: number;
  track_count: number;
}

export interface OnboardingArtist {
  id: string;
  name: string;
  avatar_url: string;
}

export interface UserProfile {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string;
  audio_preference: AudioPreference;
  created_at: string;
  email?: string;
  email_verified?: boolean;
  two_factor_enabled?: boolean;
  onboarding_done?: boolean;
  favorite_artists?: OnboardingArtist[];
}

export interface ServiceConnectionInfo {
  connected: boolean;
  auth_type?: 'token' | 'profile' | 'oauth' | 'oauth_pkce' | 'arl';
  external_user_id?: string;
  external_username?: string;
  external_avatar?: string;
  extra?: {
    has_plus?: boolean;
    login?: string;
    permalink_url?: string;
    screen_name?: string;
    can_lossless?: boolean;
    can_hq?: boolean;
    product?: string;
    client_id?: string;
    auto_refresh?: boolean;
  };
}

export interface ServicesMap {
  soundcloud: ServiceConnectionInfo;
  yandex: ServiceConnectionInfo;
  vk: ServiceConnectionInfo;
  spotify: ServiceConnectionInfo;
  deezer: ServiceConnectionInfo;
  deezer_shared_available?: boolean;
}

export interface PlaybackResolution {
  stream_url: string;
  mode: 'direct' | 'hls';
  resolved_provider: MusicProvider | 'deezer' | 'hires_flac' | 'monochrome' | 'fcensor';
  switched: boolean;
  quality_label: string;
  matched_track_id: string;
  telemetry_ym_id?: string;
  telemetry_ym_album_id?: string;
}

export interface DiscoverArtistRef {
  id: string;
  name: string;
  avatar_url: string;
}

export interface DiscoverAlbum {
  id: string;
  uid: string;
  provider: MusicProvider;
  title: string;
  artist: string;
  artist_id?: string;
  artists?: TrackArtistRef[];
  artist_avatar?: string;
  type?: string;
  release_date?: string;
  likes_count?: number;
  cover_url: string;
  year: number;
  explicit: boolean;
  track_count: number;
}

export interface InStyleGroup {
  artist: DiscoverArtistRef;
  albums: DiscoverAlbum[];
}

export interface DiscoverGenre {
  id: string;
  title: string;
  color: string;
}

export interface YandexDiscoverResponse {
  in_style: InStyleGroup[];
  personal_playlists: Playlist[];
  editorial_playlists: Playlist[];
  new_releases: DiscoverAlbum[];
  genres: DiscoverGenre[];
  chart: Track[];
}

export interface LyricWord {
  text: string;
  start: number;
  end: number;
  part?: boolean;
}

export interface LyricBgLine {
  time: number;
  end_time: number;
  text: string;
  words: LyricWord[];
}

export interface LyricLine {
  time: number;
  end_time?: number;
  text: string;
  opposite?: boolean;
  words?: LyricWord[];
  background?: LyricBgLine[];
}

export interface LyricsData {
  synced: boolean;
  word_synced?: boolean;
  has_duet?: boolean;
  source: string;
  lines: LyricLine[];
  plain: string;
}

export interface WaveSettings {
  provider: 'auto' | 'soundcloud' | 'yandex' | 'vk';
  mood: 'all' | 'active' | 'fun' | 'calm' | 'sad';
  character: 'default' | 'favorite' | 'discover' | 'popular';
  language: 'any' | 'russian' | 'not-russian' | 'without-words';
  excludeLiked?: boolean;
}
