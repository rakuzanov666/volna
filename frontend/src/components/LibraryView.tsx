import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { pluralTracksL, useLang, useTr } from '../i18n';
import type { Artist, CollectionProvider, MusicProvider, Playlist, Track } from '../types';
import { MdIcon } from './MdIcon';
import { ServiceDropdown } from './ServiceDropdown';
import { ArtistGrid, PlaylistGrid, SearchableTrackSection, TwoColumnTrackGrid } from './TrackList';

interface CollProviderItem {
  id: CollectionProvider;
  label: string;
  code: string;
}

interface LibraryViewProps {
  userLoggedIn: boolean;
  collProvider: CollectionProvider;
  availableCollProviders: CollProviderItem[];
  providerConnected: boolean;
  loading: boolean;
  likes: Track[];
  playlists: Playlist[];
  artists: Artist[];
  currentTrackUid?: string;
  isPlaying: boolean;
  likedSet: Set<string>;
  onChangeProvider: (next: CollectionProvider) => void;
  onOpenConnect: (tab?: 'yandex' | 'soundcloud' | 'spotify' | 'vk' | 'sync') => void;
  onRequireAuth: () => void;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onShufflePlay: (tracks: Track[]) => void;
  onToggleLike: (track: Track, e?: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenPlaylist: (pl: Playlist) => void;
  onOpenArtist: (provider: MusicProvider, artistId: string, name?: string, cover?: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  userLoggedIn,
  collProvider,
  availableCollProviders,
  providerConnected,
  loading,
  likes,
  playlists,
  artists,
  currentTrackUid,
  isPlaying,
  likedSet,
  onChangeProvider,
  onOpenConnect,
  onRequireAuth,
  onSelectTrack,
  onShufflePlay,
  onToggleLike,
  onOpenPlaylist,
  onOpenArtist,
}) => {
  const lang = useLang();
  const tr = useTr();
  const [subView, setSubView] = useState<'overview' | 'likes' | 'playlists' | 'artists'>('overview');
  const playlistsScrollRef = useRef<HTMLDivElement | null>(null);
  const artistsScrollRef = useRef<HTMLDivElement | null>(null);

  const openSubView = (next: 'overview' | 'likes' | 'playlists' | 'artists') => {
    setSubView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const collTitle = tr('Коллекция', 'Collection', 'Колекція');
  const likedTitle = tr('Мне нравится', 'Liked Songs', 'Мені подобається');
  const myPlaylistsTitle = tr('Мои плейлисты', 'My Playlists', 'Мої плейлісти');
  const favArtistsTitle = tr('Любимые исполнители', 'Favorite Artists', 'Улюблені виконавці');
  const backCollLabel = `← ${collTitle}`;

  const activeProviderLabel =
    availableCollProviders.find((p) => p.id === collProvider)?.label || collTitle;

  const scrollRow = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(420, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  const renderHeader = () => (
    <div className="v27-lib-header">
      <div className="v27-lib-heading">
        <h1 className="v27-lib-title">{collTitle}</h1>
      </div>

      <div className="v27-lib-tools">
        <ServiceDropdown<CollectionProvider>
          value={collProvider}
          align="right"
          ariaLabel={tr('Выбрать сервис коллекции', 'Select collection service', 'Обрати сервіс колекції')}
          options={availableCollProviders.map((s) => ({
            id: s.id,
            label: s.label,
            connected: s.id !== 'local',
          }))}
          footerActions={[
            {
              id: 'sync',
              label: tr('Перенести треки', 'Transfer Tracks', 'Перенести треки'),
              icon: 'sync',
              onClick: () => onOpenConnect('sync'),
            },
            {
              id: 'connect',
              label: tr('+ Подключить сервис', '+ Connect Service', '+ Підключити сервіс'),
              onClick: () => onOpenConnect('yandex'),
            },
          ]}
          onChange={(next) => {
            openSubView('overview');
            onChangeProvider(next);
          }}
        />
      </div>
    </div>
  );

  if (!userLoggedIn) {
    return (
      <div className="v27-lib-root">
        {renderHeader()}
        <div className="empty" style={{ marginTop: 18 }}>
          {tr(
            'Войди или займи свой @ник, чтобы синхронизировать коллекции Spotify, Яндекс Музыки, SoundCloud и ВК.',
            'Sign in or claim your @handle to sync your Spotify, Yandex Music, SoundCloud, and VK libraries.',
            'Увійди або займи свій @нік, щоб синхронізувати колекції Spotify, Яндекс Музики, SoundCloud і ВК.'
          )}
          <div style={{ marginTop: 14 }}>
            <button type="button" className="fbtn" onClick={onRequireAuth}>
              {tr('Занять @ник', 'Claim @handle', 'Зайняти @нік')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (collProvider !== 'local' && !providerConnected) {
    return (
      <div className="v27-lib-root">
        {renderHeader()}
        <div className="empty" style={{ marginTop: 18 }}>
          {tr('Подключи', 'Connect', 'Підключи')} <b>{activeProviderLabel}</b>
          {tr(
            ', чтобы открыть «Мне нравится», плейлисты и исполнителей.',
            ' to view your Liked Songs, playlists, and artists.',
            ', щоб відкрити «Мені подобається», плейлісти та виконавців.'
          )}
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="fbtn"
              onClick={() => onOpenConnect(collProvider)}
            >
              {tr('Подключить сервис', 'Connect Service', 'Підключити сервіс')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !likes.length && !playlists.length && !artists.length) {
    return (
      <div className="v27-lib-root">
        {renderHeader()}
        <div className="empty" style={{ marginTop: 24 }}>
          {tr('Загружаем коллекцию…', 'Loading collection…', 'Завантажуємо колекцію…')}
        </div>
      </div>
    );
  }

  const previewLikes = likes.slice(0, 8);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {subView === 'likes' ? (
        <motion.div
          key="likes"
          className="v27-lib-root"
          initial={{ opacity: 0, y: 24, scale: 0.965, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: 20, scale: 0.97, filter: 'blur(4px)' }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="v27-sub-top">
            <button
              type="button"
              className="m3-chip sm"
              onClick={() => openSubView('overview')}
            >
              {backCollLabel}
            </button>
          </div>
          <SearchableTrackSection
            title={likedTitle}
            tracks={likes}
            currentTrackUid={currentTrackUid}
            isPlaying={isPlaying}
            onSelectTrack={(t, q) => onSelectTrack(t, q)}
            onToggleLike={onToggleLike}
            onSelectArtist={(p, id, name) => onOpenArtist(p, id, name)}
            renderHero={(filtered) => (
              <motion.div
                className="v27-likes-hero"
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.32, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="v27-heart-tile lg" aria-hidden="true">
                  <MdIcon name="heart" size={38} />
                </div>
                <div className="v27-likes-hero-info">
                  <h2 className="v27-likes-hero-title">{likedTitle}</h2>
                  <span className="v27-likes-hero-count">{pluralTracksL(filtered.length, lang)}</span>
                  {filtered.length > 0 && (
                    <div className="chips-wrap" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="fbtn"
                        onClick={() => onSelectTrack(filtered[0], filtered)}
                      >
                        {tr('Слушать', 'Play', 'Слухати')}
                      </button>
                      <button
                        type="button"
                        className="m3-chip"
                        onClick={() => onShufflePlay(filtered)}
                      >
                        {tr('Вразброс', 'Shuffle', 'Вперемішку')}
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          />
        </motion.div>
      ) : subView === 'playlists' ? (
        <motion.div
          key="playlists"
          className="v27-lib-root"
          initial={{ opacity: 0, y: 24, scale: 0.965, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: 20, scale: 0.97, filter: 'blur(4px)' }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="v27-sub-top">
            <button
              type="button"
              className="m3-chip sm"
              onClick={() => openSubView('overview')}
            >
              {backCollLabel}
            </button>
            <h2 className="v27-sub-title">{myPlaylistsTitle}</h2>
          </div>
          <PlaylistGrid playlists={playlists} onOpenPlaylist={onOpenPlaylist} />
        </motion.div>
      ) : subView === 'artists' ? (
        <motion.div
          key="artists"
          className="v27-lib-root"
          initial={{ opacity: 0, y: 24, scale: 0.965, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: 20, scale: 0.97, filter: 'blur(4px)' }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="v27-sub-top">
            <button
              type="button"
              className="m3-chip sm"
              onClick={() => openSubView('overview')}
            >
              {backCollLabel}
            </button>
            <h2 className="v27-sub-title">{favArtistsTitle}</h2>
          </div>
          <ArtistGrid
            artists={artists}
            onOpenArtist={(ar) => onOpenArtist(ar.provider, ar.id, ar.name, ar.avatar_url)}
          />
        </motion.div>
      ) : (
        <motion.div
          key="overview"
          className="v27-lib-root"
          initial={{ opacity: 0, y: -14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.975 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {renderHeader()}

          {/* Section 1: Мне нравится › + 2x4 Track Grid */}
          <section className="v27-lib-section">
            <div className="v27-likes-head-row">
              <button
                type="button"
                className="v27-likes-head-btn"
                onClick={() => openSubView('likes')}
              >
                <span className="v27-heart-tile" aria-hidden="true">
                  <MdIcon name="heart" size={26} />
                </span>
                <span className="v27-likes-head-meta">
                  <span className="v27-sec-title-inline">
                    {likedTitle}
                    <span className="v27-chev-r" aria-hidden="true">›</span>
                  </span>
                  <span className="v27-likes-sub">{pluralTracksL(likes.length, lang)}</span>
                </span>
              </button>

              {likes.length > 0 && (
                <div className="v27-likes-quick-acts">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    className="v27-round-act play"
                    title={tr('Слушать «Мне нравится»', 'Play Liked Songs', 'Слухати «Мені подобається»')}
                    onClick={() => onSelectTrack(likes[0], likes)}
                  >
                    <MdIcon name="play" size={18} />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    className="v27-round-act"
                    title={tr('Вразброс', 'Shuffle', 'Вперемішку')}
                    onClick={() => onShufflePlay(likes)}
                  >
                    <MdIcon name="shuffle" size={17} />
                  </motion.button>
                </div>
              )}
            </div>

            {previewLikes.length === 0 ? (
              <div className="empty">
                {tr(
                  'Пока нет любимых треков в этом источнике',
                  'No liked tracks in this source yet',
                  'Поки немає улюблених треків у цьому джерелі'
                )}
              </div>
            ) : (
              <TwoColumnTrackGrid
                tracks={previewLikes}
                queueOverride={likes}
                currentTrackUid={currentTrackUid}
                isPlaying={isPlaying}
                likedSet={likedSet}
                onSelectTrack={(t, q) => onSelectTrack(t, q)}
                onToggleLike={onToggleLike}
                onSelectArtist={(p, id, name) => onOpenArtist(p, id, name)}
              />
            )}
          </section>

          {/* Section 2: Мои плейлисты › (Carousel with ‹ › arrows) */}
          {collProvider !== 'local' && (
            <section className="v27-lib-section">
              <div className="v27-sec-head">
                <button
                  type="button"
                  className="v27-sec-title-btn"
                  onClick={() => openSubView('playlists')}
                >
                  <span>{myPlaylistsTitle}</span>
                  <span className="v27-chev-r" aria-hidden="true">›</span>
                </button>

                {playlists.length > 0 && (
                  <div className="v27-carousel-nav">
                    <button
                      type="button"
                      className="v27-nav-circle"
                      aria-label={tr('Листать влево', 'Scroll left', 'Гортати ліворуч')}
                      onClick={() => scrollRow(playlistsScrollRef, -1)}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="v27-nav-circle"
                      aria-label={tr('Листать вправо', 'Scroll right', 'Гортати праворуч')}
                      onClick={() => scrollRow(playlistsScrollRef, 1)}
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>

              {playlists.length === 0 ? (
                <div className="empty">{tr('Плейлисты не найдены', 'No playlists found', 'Плейлісти не знайдено')}</div>
              ) : (
                <div ref={playlistsScrollRef} className="v27-pl-carousel">
                  {playlists.map((pl) => (
                    <motion.button
                      key={`${pl.provider}:${pl.id}`}
                      type="button"
                      whileHover={{ y: -4 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                      className="v27-pl-card"
                      onClick={() => onOpenPlaylist(pl)}
                    >
                      <div className="v27-pl-art">
                        {pl.cover_url ? (
                          <img src={pl.cover_url} alt="" loading="lazy" />
                        ) : (
                          <div className="v27-pl-art-ph">
                            <MdIcon name="note" size={40} />
                          </div>
                        )}
                        <span className="v27-pl-play-fab" aria-hidden="true">
                          <MdIcon name="play" size={20} />
                        </span>
                      </div>
                      <div className="v27-pl-name">{pl.title}</div>
                      {typeof pl.track_count === 'number' && pl.track_count > 0 && (
                        <div className="v27-pl-count">{pluralTracksL(pl.track_count, lang)}</div>
                      )}
                    </motion.button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Section 3: Любимые исполнители › */}
          {collProvider !== 'local' && artists.length > 0 && (
            <section className="v27-lib-section">
              <div className="v27-sec-head">
                <button
                  type="button"
                  className="v27-sec-title-btn"
                  onClick={() => openSubView('artists')}
                >
                  <span>{favArtistsTitle}</span>
                  <span className="v27-chev-r" aria-hidden="true">›</span>
                </button>

                <div className="v27-carousel-nav">
                  <button
                    type="button"
                    className="v27-nav-circle"
                    aria-label={tr('Листать влево', 'Scroll left', 'Гортати ліворуч')}
                    onClick={() => scrollRow(artistsScrollRef, -1)}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="v27-nav-circle"
                    aria-label={tr('Листать вправо', 'Scroll right', 'Гортати праворуч')}
                    onClick={() => scrollRow(artistsScrollRef, 1)}
                  >
                    ›
                  </button>
                </div>
              </div>

              <div ref={artistsScrollRef} className="v27-pl-carousel">
                {artists.map((ar) => (
                  <motion.button
                    key={`${ar.provider}:${ar.id}`}
                    type="button"
                    whileHover={{ y: -4 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="v27-ar-card"
                    onClick={() => onOpenArtist(ar.provider, ar.id, ar.name, ar.avatar_url)}
                  >
                    <div className="v27-ar-art">
                      {ar.avatar_url ? (
                        <img src={ar.avatar_url} alt="" loading="lazy" />
                      ) : (
                        <div className="v27-pl-art-ph">
                          <MdIcon name="user" size={38} />
                        </div>
                      )}
                    </div>
                    <div className="v27-ar-name">{ar.name}</div>
                  </motion.button>
                ))}
              </div>
            </section>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
