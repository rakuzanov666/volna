import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { type Lang, useLang, useTr } from '../i18n';
import type { DiscoverAlbum, MusicProvider, Track } from '../types';
import { ArtistLinks } from './ArtistLinks';
import { formatTime } from './TrackList';
import { MdIcon } from './MdIcon';

function formatListeners(n: number | undefined, lang: Lang): string {
  if (!n || n <= 0) return '';
  const locale = lang === 'en' ? 'en-US' : lang === 'uk' ? 'uk-UA' : 'ru-RU';
  const suffix =
    lang === 'en'
      ? 'monthly listeners'
      : lang === 'uk'
      ? 'слухачів на місяць'
      : 'слушателей в месяц';
  return `${n.toLocaleString(locale)} ${suffix}`;
}

function albumSubLabel(al: DiscoverAlbum, singleLabel: string): string {
  const parts: string[] = [];
  if (al.year > 0) parts.push(String(al.year));
  if (al.type === 'single') parts.push(singleLabel);
  return parts.join(' • ');
}

interface AlbumDetailViewProps {
  title: string;
  cover: string;
  provider: MusicProvider;
  albumMeta?: DiscoverAlbum;
  tracks: Track[];
  loading: boolean;
  currentTrackUid?: string;
  isPlaying: boolean;
  likedSet: Set<string>;
  onBack: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onShuffle: (tracks: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenArtist: (provider: MusicProvider, artistId: string, artistName: string, avatarUrl?: string) => void;
}

export const AlbumDetailView: React.FC<AlbumDetailViewProps> = ({
  title,
  cover,
  provider,
  albumMeta,
  tracks,
  loading,
  currentTrackUid,
  isPlaying,
  likedSet,
  onBack,
  onPlayTrack,
  onShuffle,
  onToggleLike,
  onOpenArtist,
}) => {
  const tr = useTr();
  const artistName = albumMeta?.artist || tracks[0]?.artist || '';
  const artistId = albumMeta?.artist_id || tracks[0]?.artist_id || '';
  const year = albumMeta?.year || 0;
  const kindLabel =
    albumMeta?.type === 'single' ? tr('Сингл', 'Single', 'Сингл') : tr('Альбом', 'Album', 'Альбом');
  const isAlbumActive = tracks.some((t) => t.uid === currentTrackUid) && isPlaying;

  return (
    <div className="v27-album-page">
      <div className="v27-detail-topbar">
        <button
          type="button"
          className="v27-back-circle"
          onClick={onBack}
          aria-label={tr('Назад', 'Back', 'Назад')}
        >
          ‹
        </button>
      </div>

      <div className="v27-hero-row">
        <div className="v27-hero-cover">
          {cover ? (
            <img src={cover} alt={title} />
          ) : (
            <div className="v27-art-fallback">
              <MdIcon name="note" size={56} />
            </div>
          )}
        </div>

        <div className="v27-hero-info">
          <div className="v27-hero-kicker">{kindLabel}</div>
          <h1 className="v27-hero-title">{title}</h1>

          {artistName && (
            <div className="v27-hero-artist-row">
              {albumMeta?.artist_avatar && (
                <img src={albumMeta.artist_avatar} alt="" className="v27-mini-avatar" />
              )}
              <ArtistLinks
                artist={artistName}
                artistId={artistId}
                extraArtists={albumMeta?.artists ?? tracks[0]?.extra?.artists}
                linkClassName="v27-artist-link"
                onSelectArtist={(name, id) =>
                  onOpenArtist(provider, id || '', name, id === artistId ? albumMeta?.artist_avatar : undefined)
                }
              />
              {year > 0 && <span className="v27-hero-year">• {year}</span>}
            </div>
          )}

          <div className="v27-hero-actions">
            <button
              type="button"
              className="v27-listen-pill"
              disabled={!tracks.length}
              onClick={() => tracks.length && onPlayTrack(tracks[0], tracks)}
            >
              <MdIcon name={isAlbumActive ? 'pause' : 'play'} size={20} />
              <span>
                {isAlbumActive ? tr('Пауза', 'Pause', 'Пауза') : tr('Слушать', 'Play', 'Слухати')}
              </span>
            </button>
            <button
              type="button"
              className="v27-ghost-pill"
              disabled={!tracks.length}
              onClick={() => onShuffle(tracks)}
            >
              <MdIcon name="shuffle" size={18} />
              <span>{tr('Вразброс', 'Shuffle', 'Вперемішку')}</span>
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="empty">{tr('Загружаем треки…', 'Loading tracks…', 'Завантажуємо треки…')}</div>
      ) : (
        <div className="v27-num-list">
          {tracks.map((item, idx) => {
            const active = item.uid === currentTrackUid;
            const liked = !!(item.is_liked || likedSet.has(item.uid));
            return (
              <div
                key={item.uid}
                className={`v27-num-row ${active ? 'active' : ''}`}
                onClick={() => onPlayTrack(item, tracks)}
              >
                <div className="v27-num-idx">
                  {active ? <span className="v27-active-dot" /> : <span>{idx + 1}</span>}
                </div>
                <div className="v27-num-main">
                  <span className="v27-num-title">{item.title}</span>
                  {item.explicit && <span className="v27-e-badge">E</span>}
                </div>
                <div className="v27-num-right">
                  <button
                    type="button"
                    className={`v27-heart-btn ${liked ? 'liked' : ''}`}
                    onClick={(e) => onToggleLike(item, e)}
                    aria-label={tr('Нравится', 'Like', 'Подобається')}
                  >
                    <MdIcon name="heart" size={18} />
                  </button>
                  <span className="v27-num-dur">{formatTime(item.duration)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ArtistDetailViewProps {
  name: string;
  avatar: string;
  provider: MusicProvider;
  monthlyListeners?: number;
  tracks: Track[];
  latestRelease?: DiscoverAlbum | null;
  albums?: DiscoverAlbum[];
  loading: boolean;
  currentTrackUid?: string;
  isPlaying: boolean;
  likedSet: Set<string>;
  onBack: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onLaunchArtistWave: (artistName: string) => void;
  onToggleLike: (track: Track, e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenAlbum: (album: DiscoverAlbum) => void;
}

export const ArtistDetailView: React.FC<ArtistDetailViewProps> = ({
  name,
  avatar,
  monthlyListeners,
  tracks,
  latestRelease,
  albums = [],
  loading,
  currentTrackUid,
  isPlaying,
  likedSet,
  onBack,
  onPlayTrack,
  onLaunchArtistWave,
  onToggleLike,
  onOpenAlbum,
}) => {
  const lang = useLang();
  const tr = useTr();
  const singleLabel = tr('Сингл', 'Single', 'Сингл');
  const [showAllTracks, setShowAllTracks] = useState(false);
  const albumsRailRef = useRef<HTMLDivElement | null>(null);
  const scrollAlbums = (dir: -1 | 1) => {
    const el = albumsRailRef.current;
    if (el) el.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };
  const visibleTracks = showAllTracks ? tracks : tracks.slice(0, 5);
  const listenersText = formatListeners(monthlyListeners, lang);

  return (
    <div className="v27-artist-page">
      <div className="v27-detail-topbar">
        <button
          type="button"
          className="v27-back-circle"
          onClick={onBack}
          aria-label={tr('Назад', 'Back', 'Назад')}
        >
          ‹
        </button>
      </div>

      <div className="v27-hero-row">
        <div className="v27-hero-cover round">
          {avatar ? (
            <img src={avatar} alt={name} />
          ) : (
            <div className="v27-art-fallback">
              <MdIcon name="user" size={56} />
            </div>
          )}
        </div>

        <div className="v27-hero-info">
          <div className="v27-hero-kicker">{tr('Исполнитель', 'Artist', 'Виконавець')}</div>
          <h1 className="v27-hero-title">{name}</h1>
          {listenersText && <div className="v27-listeners-line">{listenersText}</div>}

          <div className="v27-hero-actions">
            <button
              type="button"
              className="v27-listen-pill"
              disabled={!tracks.length}
              onClick={() => tracks.length && onPlayTrack(tracks[0], tracks)}
            >
              <MdIcon name="play" size={20} />
              <span>{tr('Слушать', 'Play', 'Слухати')}</span>
            </button>
            <button
              type="button"
              className="v27-ghost-pill"
              onClick={() => onLaunchArtistWave(name)}
            >
              <span>{tr('Волна по артисту', 'Artist Radio', 'Хвиля за артистом')}</span>
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="empty">{tr('Загружаем треки…', 'Loading tracks…', 'Завантажуємо треки…')}</div>
      ) : (
        <>
          <div className="v27-artist-split">
            <div className="v27-artist-tracks-col">
              <button
                type="button"
                className="v27-sub-head-btn"
                onClick={() => setShowAllTracks((v) => !v)}
              >
                <span>{tr('Популярные треки', 'Popular Tracks', 'Популярні треки')}</span>
                <span className="v27-chev">›</span>
              </button>

              <div className="v27-pop-list">
                {visibleTracks.map((item) => {
                  const active = item.uid === currentTrackUid;
                  const liked = !!(item.is_liked || likedSet.has(item.uid));
                  return (
                    <div
                      key={item.uid}
                      className={`v27-pop-row ${active ? 'active' : ''}`}
                      onClick={() => onPlayTrack(item, tracks)}
                    >
                      <div className="v27-pop-art">
                        {item.cover_url ? (
                          <img src={item.cover_url} alt={item.title} />
                        ) : (
                          <MdIcon name="note" size={20} />
                        )}
                      </div>
                      <div className="v27-pop-meta">
                        <div className="v27-pop-title-row">
                          <span className="v27-pop-title">{item.title}</span>
                          {item.explicit && <span className="v27-e-badge">E</span>}
                        </div>
                        <div className="v27-pop-artist">{item.artist}</div>
                      </div>
                      <div className="v27-num-right">
                        <button
                          type="button"
                          className={`v27-heart-btn ${liked ? 'liked' : ''}`}
                          onClick={(e) => onToggleLike(item, e)}
                          aria-label={tr('Нравится', 'Like', 'Подобається')}
                        >
                          <MdIcon name="heart" size={18} />
                        </button>
                        <span className="v27-num-dur">{formatTime(item.duration)}</span>
                      </div>
                      {active && isPlaying && <span className="v27-active-bar" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {latestRelease && (
              <div className="v27-artist-release-col">
                <div className="v27-sub-head-label">{tr('Новый релиз', 'New Release', 'Новий реліз')}</div>
                <motion.div
                  role="button"
                  tabIndex={0}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  className="v27-new-release-card"
                  onClick={() => onOpenAlbum(latestRelease)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenAlbum(latestRelease);
                    }
                  }}
                >
                  <div className="v27-new-release-art">
                    {latestRelease.cover_url ? (
                      <img src={latestRelease.cover_url} alt={latestRelease.title} />
                    ) : (
                      <div className="v27-art-fallback">
                        <MdIcon name="library" size={44} />
                      </div>
                    )}
                  </div>
                  <div className="v27-card-title-row">
                    <span className="v27-card-title">{latestRelease.title}</span>
                    {latestRelease.explicit && <span className="v27-e-badge">E</span>}
                  </div>
                  <div className="v27-card-sub">{latestRelease.artist}</div>
                  {albumSubLabel(latestRelease, singleLabel) && (
                    <div className="v27-card-sub">{albumSubLabel(latestRelease, singleLabel)}</div>
                  )}
                </motion.div>
              </div>
            )}
          </div>

          {albums.length > 0 && (
            <section className="v27-sec" style={{ marginTop: 34 }}>
              <div className="v27-sec-head">
                <h2 className="v27-sec-title">{tr('Популярные альбомы ›', 'Popular Albums ›', 'Популярні альбоми ›')}</h2>
                <div className="v27-arrows">
                  <button
                    type="button"
                    className="v27-arrow-btn"
                    onClick={() => scrollAlbums(-1)}
                    aria-label={tr('Назад', 'Back', 'Назад')}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="v27-arrow-btn"
                    onClick={() => scrollAlbums(1)}
                    aria-label={tr('Вперёд', 'Forward', 'Вперед')}
                  >
                    ›
                  </button>
                </div>
              </div>

              <div ref={albumsRailRef} className="v27-card-rail">
                {albums.map((al) => (
                  <motion.div
                    key={al.id}
                    role="button"
                    tabIndex={0}
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.97 }}
                    className="v27-album-card"
                    onClick={() => onOpenAlbum(al)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenAlbum(al);
                      }
                    }}
                  >
                    <div className="v27-album-art">
                      {al.cover_url ? (
                        <img src={al.cover_url} alt={al.title} loading="lazy" />
                      ) : (
                        <div className="v27-art-fallback">
                          <MdIcon name="library" size={38} />
                        </div>
                      )}
                    </div>
                    <div className="v27-card-title-row">
                      <span className="v27-card-title">{al.title}</span>
                      {al.explicit && <span className="v27-e-badge">E</span>}
                    </div>
                    <div className="v27-card-sub">{al.artist}</div>
                    {albumSubLabel(al, singleLabel) && (
                      <div className="v27-card-sub">{albumSubLabel(al, singleLabel)}</div>
                    )}
                  </motion.div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
