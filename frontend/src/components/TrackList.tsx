import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { pluralTracksL, useLang, useTr } from '../i18n';
import type { Artist, DiscoverAlbum, MusicProvider, Playlist, Track } from '../types';
import { ArtistLinks } from './ArtistLinks';
import { MdIcon } from './MdIcon';

export function providerBadgeLabel(p: MusicProvider): string {
  if (p === 'soundcloud') return 'SC';
  if (p === 'yandex') return 'ЯМ';
  if (p === 'spotify') return 'SP';
  return 'ВК';
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface TrackListProps {
  tracks: Track[];
  currentTrackUid?: string;
  isPlaying: boolean;
  showAlbumColumn?: boolean;
  initialVisibleCount?: number;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent<HTMLButtonElement>) => void;
  onSelectArtist?: (provider: MusicProvider, artistId: string, artistName: string) => void;
}

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  currentTrackUid,
  isPlaying,
  showAlbumColumn = true,
  initialVisibleCount = 80,
  onSelectTrack,
  onToggleLike,
  onSelectArtist,
}) => {
  const tr = useTr();
  const [visibleCount, setVisibleCount] = useState<number>(initialVisibleCount);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(initialVisibleCount);
  }, [tracks, initialVisibleCount]);

  useEffect(() => {
    if (visibleCount >= tracks.length) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisibleCount(tracks.length);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(tracks.length, prev + 80));
        }
      },
      { rootMargin: '420px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [visibleCount, tracks.length]);

  if (!tracks.length) {
    return (
      <div className="empty">
        {tr('Список треков пуст.', 'Track list is empty.', 'Список треків порожній.')}
      </div>
    );
  }

  const shownTracks = tracks.slice(0, visibleCount);

  return (
    <div className="m3-list">
      {shownTracks.map((t, index) => {
        const isCurrent = t.uid === currentTrackUid;
        return (
          <div
            key={`${t.uid}-${index}`}
            className={`m3-track ${index < 20 ? 'm3-row-enter' : ''} ${isCurrent ? 'on' : ''}`}
            style={index < 20 ? ({ '--ri': index } as React.CSSProperties) : undefined}
            onClick={() => onSelectTrack(t, tracks)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTrack(t, tracks);
              }
            }}
          >
            <div className="m3-track-art">
              {t.cover_url ? (
                <img src={t.cover_url} alt="" loading="lazy" />
              ) : (
                <MdIcon name="note" size={20} />
              )}
              {isCurrent && isPlaying && (
                <div className="m3-track-eq" aria-hidden="true">
                  <span className="m3-eq-bars">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              )}
              <div className="m3-track-play">
                <MdIcon name={isCurrent && isPlaying ? 'pause' : 'play'} size={18} />
              </div>
            </div>

            <div className="m3-track-body">
              <div className="m3-track-title-row">
                <span className="m3-track-title">{t.title}</span>
                {t.explicit && <span className="m3-tag">E</span>}
                <span className="m3-tag m3-tag-prov">{providerBadgeLabel(t.provider)}</span>
              </div>
              <div className="m3-track-sub">
                <ArtistLinks
                  artist={t.artist}
                  artistId={t.artist_id}
                  extraArtists={t.extra?.artists}
                  linkClassName="m3-artist-link"
                  stopPropagation
                  onSelectArtist={
                    onSelectArtist
                      ? (name, id) => onSelectArtist(t.provider, id || '', name)
                      : undefined
                  }
                />
              </div>
            </div>

            {showAlbumColumn && (
              <div className="m3-track-album" title={t.album || ''}>
                {t.album || ''}
              </div>
            )}

            <div className="m3-track-end">
              <button
                type="button"
                className={`icon-btn sm ${t.is_liked ? 'liked' : ''}`}
                onClick={(e) => onToggleLike(t, e)}
                aria-label={tr('Нравится', 'Like', 'Подобається')}
              >
                <MdIcon name="heart" size={18} />
              </button>
              <span className="m3-dur">{formatTime(t.duration)}</span>
            </div>
          </div>
        );
      })}
      {visibleCount < tracks.length && (
        <div ref={sentinelRef} className="m3-list-sentinel" aria-hidden="true" />
      )}
    </div>
  );
};

interface TwoColumnTrackGridProps {
  tracks: Track[];
  currentTrackUid?: string;
  isPlaying: boolean;
  likedSet?: Set<string>;
  queueOverride?: Track[];
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent<HTMLButtonElement>) => void;
  onSelectArtist?: (provider: MusicProvider, artistId: string, artistName: string) => void;
}

export const TwoColumnTrackGrid: React.FC<TwoColumnTrackGridProps> = ({
  tracks,
  currentTrackUid,
  isPlaying,
  likedSet,
  queueOverride,
  onSelectTrack,
  onToggleLike,
  onSelectArtist,
}) => {
  const tr = useTr();
  const preview = tracks.slice(0, 8);
  const rowsPerCol = Math.max(1, Math.min(4, Math.ceil(preview.length / 2)));
  const queueToPlay = queueOverride && queueOverride.length ? queueOverride : tracks;

  return (
    <div
      className="v27-likes-grid"
      style={{ '--rows': rowsPerCol } as React.CSSProperties}
    >
      {preview.map((t, idx) => {
        const active = currentTrackUid === t.uid;
        const isLiked = Boolean(t.is_liked || likedSet?.has(t.uid));
        return (
          <div
            key={`${t.uid}-${idx}`}
            className={`v27-track-cell ${active ? 'active' : ''}`}
            onClick={() => onSelectTrack(t, queueToPlay)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTrack(t, queueToPlay);
              }
            }}
          >
            <div className="v27-track-cover">
              {t.cover_url ? (
                <img src={t.cover_url} alt="" loading="lazy" />
              ) : (
                <div className="v27-cover-ph">
                  <MdIcon name="note" size={20} />
                </div>
              )}
              {active && isPlaying && (
                <div className="m3-track-eq" aria-hidden="true">
                  <span className="m3-eq-bars">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              )}
              <div className="v27-cover-play">
                <MdIcon name={active && isPlaying ? 'pause' : 'play'} size={18} />
              </div>
            </div>

            <div className="v27-track-meta">
              <div className="v27-track-title">{t.title}</div>
              <div className="v27-track-artist">
                <ArtistLinks
                  artist={t.artist}
                  artistId={t.artist_id}
                  extraArtists={t.extra?.artists}
                  linkClassName="m3-artist-link"
                  stopPropagation
                  onSelectArtist={
                    onSelectArtist
                      ? (name, id) => onSelectArtist(t.provider, id || '', name)
                      : undefined
                  }
                />
              </div>
            </div>

            <button
              type="button"
              className={`v27-cell-like ${isLiked ? 'liked' : ''}`}
              aria-label={
                isLiked
                  ? tr('Убрать лайк', 'Unlike', 'Прибрати лайк')
                  : tr('Нравится', 'Like', 'Подобається')
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(t, e);
              }}
            >
              <MdIcon name="heart" size={18} />
            </button>

            <span className="v27-cell-dur">{formatTime(t.duration)}</span>
          </div>
        );
      })}
    </div>
  );
};

interface SearchableTrackSectionProps {
  title: string;
  tracks: Track[];
  currentTrackUid?: string;
  isPlaying: boolean;
  loading?: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent<HTMLButtonElement>) => void;
  onSelectArtist?: (provider: MusicProvider, artistId: string, artistName: string) => void;
  renderHero: (filteredTracks: Track[]) => React.ReactNode;
}

export const SearchableTrackSection: React.FC<SearchableTrackSectionProps> = ({
  title,
  tracks,
  currentTrackUid,
  isPlaying,
  loading = false,
  onSelectTrack,
  onToggleLike,
  onSelectArtist,
  renderHero,
}) => {
  const tr = useTr();
  const [query, setQuery] = useState<string>('');
  const [heroPinnedOut, setHeroPinnedOut] = useState<boolean>(false);
  const heroSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = heroSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setHeroPinnedOut(!entry.isIntersecting && entry.boundingClientRect.top < 80);
      },
      { threshold: 0 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.artist || '').toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q)
    );
  }, [tracks, query]);

  return (
    <>
      <AnimatePresence>
        {heroPinnedOut && tracks.length > 0 && (
          <motion.div
            key="pl-sticky-bar"
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pl-sticky-bar"
          >
            <button
              type="button"
              className="v27-round-act play sm"
              disabled={!filteredTracks.length}
              onClick={() => filteredTracks.length && onSelectTrack(filteredTracks[0], filteredTracks)}
              aria-label={tr('Слушать', 'Play', 'Слухати')}
            >
              <MdIcon name="play" size={16} />
            </button>
            <span className="pl-sticky-title">{title}</span>
            <div className="pl-search-box compact">
              <MdIcon name="search" size={15} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr('Поиск по плейлисту…', 'Search playlist…', 'Пошук по плейлісту…')}
              />
              {query && (
                <button
                  type="button"
                  className="pl-search-clear"
                  onClick={() => setQuery('')}
                  aria-label={tr('Очистить', 'Clear', 'Очистити')}
                >
                  <MdIcon name="close" size={14} />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div ref={heroSentinelRef}>{renderHero(filteredTracks)}</div>

      {!loading && tracks.length > 0 && (
        <div className="pl-toolbar">
          <div className="pl-search-box wide">
            <MdIcon name="search" size={17} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Поиск по плейлисту…', 'Search playlist…', 'Пошук по плейлісту…')}
            />
            {query && (
              <button
                type="button"
                className="pl-search-clear"
                onClick={() => setQuery('')}
                aria-label={tr('Очистить', 'Clear', 'Очистити')}
              >
                <MdIcon name="close" size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="empty">
          {tr('Загружаем треки…', 'Loading tracks…', 'Завантажуємо треки…')}
        </div>
      ) : query.trim() && filteredTracks.length === 0 ? (
        <div className="empty">
          {tr('Ничего не найдено по запросу.', 'No matching tracks found.', 'Нічого не знайдено за запитом.')}
        </div>
      ) : (
        <TrackList
          tracks={filteredTracks}
          currentTrackUid={currentTrackUid}
          isPlaying={isPlaying}
          onSelectTrack={onSelectTrack}
          onToggleLike={onToggleLike}
          onSelectArtist={onSelectArtist}
        />
      )}
    </>
  );
};

interface PlaylistGridProps {
  playlists: Playlist[];
  onOpenPlaylist: (pl: Playlist) => void;
}

export const PlaylistGrid: React.FC<PlaylistGridProps> = ({ playlists, onOpenPlaylist }) => {
  const lang = useLang();
  const tr = useTr();
  if (!playlists.length) {
    return (
      <div className="empty">
        {tr('Плейлисты не найдены.', 'No playlists found.', 'Плейлісти не знайдено.')}
      </div>
    );
  }
  return (
    <div className="grid media-grid">
      {playlists.map((pl, idx) => (
        <motion.button
          key={pl.uid}
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: Math.min(idx * 0.03, 0.25) }}
          whileHover={{ y: -3, scale: 1.015 }}
          whileTap={{ scale: 0.97 }}
          className="tile media-tile"
          onClick={() => onOpenPlaylist(pl)}
        >
          <div className="media-tile-art">
            {pl.cover_url ? (
              <img src={pl.cover_url} alt="" loading="lazy" />
            ) : (
              <MdIcon name="library" size={32} />
            )}
          </div>
          <div className="tile-lines">
            <span className="tile-name">{pl.title}</span>
            <span className="tile-caption">
              {providerBadgeLabel(pl.provider)} • {pluralTracksL(pl.track_count, lang)}
            </span>
          </div>
        </motion.button>
      ))}
    </div>
  );
};

interface AlbumGridProps {
  albums: DiscoverAlbum[];
  onOpenAlbum: (al: DiscoverAlbum) => void;
}

export const AlbumGrid: React.FC<AlbumGridProps> = ({ albums, onOpenAlbum }) => {
  const tr = useTr();
  if (!albums.length) {
    return (
      <div className="empty">
        {tr('Альбомы не найдены.', 'No albums found.', 'Альбоми не знайдено.')}
      </div>
    );
  }
  return (
    <div className="grid media-grid">
      {albums.map((al, idx) => (
        <motion.button
          key={al.uid}
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: Math.min(idx * 0.03, 0.25) }}
          whileHover={{ y: -3, scale: 1.015 }}
          whileTap={{ scale: 0.97 }}
          className="tile media-tile"
          onClick={() => onOpenAlbum(al)}
        >
          <div className="media-tile-art">
            {al.cover_url ? (
              <img src={al.cover_url} alt="" loading="lazy" />
            ) : (
              <MdIcon name="note" size={32} />
            )}
            <span className="media-tile-play-badge" aria-hidden="true">
              <MdIcon name="play" size={18} />
            </span>
          </div>
          <div className="tile-lines">
            <span className="tile-name">{al.title}</span>
            <span className="tile-caption">
              {al.artist}
              {al.year > 0 ? ` • ${al.year}` : ''}
            </span>
          </div>
        </motion.button>
      ))}
    </div>
  );
};

interface ArtistGridProps {
  artists: Artist[];
  onOpenArtist: (ar: Artist) => void;
}

export const ArtistGrid: React.FC<ArtistGridProps> = ({ artists, onOpenArtist }) => {
  const tr = useTr();
  if (!artists.length) {
    return (
      <div className="empty">
        {tr('Артисты не найдены.', 'No artists found.', 'Виконавців не знайдено.')}
      </div>
    );
  }
  return (
    <div className="grid media-grid">
      {artists.map((ar, idx) => (
        <motion.button
          key={ar.uid}
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: Math.min(idx * 0.03, 0.25) }}
          whileHover={{ y: -3, scale: 1.015 }}
          whileTap={{ scale: 0.97 }}
          className="tile media-tile center"
          onClick={() => onOpenArtist(ar)}
        >
          <div className="media-tile-art round">
            {ar.avatar_url ? (
              <img src={ar.avatar_url} alt="" loading="lazy" />
            ) : (
              <span>{ar.name.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <div className="tile-lines">
            <span className="tile-name">{ar.name}</span>
            <span className="tile-caption">
              {providerBadgeLabel(ar.provider)}
              {ar.track_count > 0 ? ` • ${ar.track_count} ${tr('тр.', 'tr.', 'тр.')}` : ''}
            </span>
          </div>
        </motion.button>
      ))}
    </div>
  );
};
