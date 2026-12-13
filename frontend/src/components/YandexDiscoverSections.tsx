import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { pluralTracksL, useLang, useTr } from '../i18n';
import type {
  DiscoverAlbum,
  DiscoverGenre,
  Playlist,
  YandexDiscoverResponse,
} from '../types';
import { MdIcon } from './MdIcon';

interface YandexDiscoverSectionsProps {
  discover: YandexDiscoverResponse;
  labels: {
    inStyle: string;
    compilations: string;
    newReleases: string;
    genres: string;
  };
  onOpenAlbum: (album: DiscoverAlbum) => void;
  onOpenPlaylist: (playlist: Playlist) => void;
  onOpenGenre: (genre: DiscoverGenre) => void;
}

export const YandexDiscoverSections: React.FC<YandexDiscoverSectionsProps> = ({
  discover,
  labels,
  onOpenAlbum,
  onOpenPlaylist,
  onOpenGenre,
}) => {
  const lang = useLang();
  const tr = useTr();
  const backLabel = tr('Назад', 'Back', 'Назад');
  const fwdLabel = tr('Вперёд', 'Forward', 'Вперед');
  const [styleIdx, setStyleIdx] = useState(0);
  const styleRailRef = useRef<HTMLDivElement | null>(null);
  const playlistsRailRef = useRef<HTMLDivElement | null>(null);
  const releasesRailRef = useRef<HTMLDivElement | null>(null);
  const genresRailRef = useRef<HTMLDivElement | null>(null);

  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(320, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  const inStyle = discover.in_style || [];
  const activeStyleGroup = inStyle[Math.min(styleIdx, Math.max(0, inStyle.length - 1))];
  const allPlaylists = [...(discover.personal_playlists || []), ...(discover.editorial_playlists || [])].filter(
    (p, i, arr) => arr.findIndex((x) => x.uid === p.uid) === i
  );
  const newReleases = discover.new_releases || [];
  const genres = discover.genres || [];

  if (!inStyle.length && !allPlaylists.length && !newReleases.length && !genres.length) {
    return null;
  }

  return (
    <div className="v27-discover-root">
      {/* 1. «В стиле» — exact match to reference screenshot */}
      {inStyle.length > 0 && activeStyleGroup && (
        <section className="v27-sec">
          <div className="v27-sec-head">
            <h2 className="v27-sec-title">{labels.inStyle}</h2>
            <div className="v27-arrows">
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(styleRailRef, -1)}
                aria-label={backLabel}
              >
                ‹
              </button>
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(styleRailRef, 1)}
                aria-label={fwdLabel}
              >
                ›
              </button>
            </div>
          </div>

          <div className="v27-style-pills" role="tablist">
            {inStyle.map((grp, idx) => {
              const active = idx === styleIdx;
              return (
                <button
                  key={grp.artist.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`v27-style-pill ${active ? 'active' : ''}`}
                  onClick={() => {
                    setStyleIdx(idx);
                    styleRailRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                >
                  {grp.artist.avatar_url ? (
                    <img src={grp.artist.avatar_url} alt={grp.artist.name} />
                  ) : (
                    <span className="v27-pill-dot" />
                  )}
                  <span>{grp.artist.name}</span>
                </button>
              );
            })}
          </div>

          <div ref={styleRailRef} className="v27-card-rail">
            {activeStyleGroup.albums.map((al) => (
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
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* 2. Подборки и плейлисты */}
      {allPlaylists.length > 0 && (
        <section className="v27-sec">
          <div className="v27-sec-head">
            <h2 className="v27-sec-title">{labels.compilations}</h2>
            <div className="v27-arrows">
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(playlistsRailRef, -1)}
                aria-label={backLabel}
              >
                ‹
              </button>
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(playlistsRailRef, 1)}
                aria-label={fwdLabel}
              >
                ›
              </button>
            </div>
          </div>

          <div ref={playlistsRailRef} className="v27-card-rail">
            {allPlaylists.map((pl) => (
              <motion.div
                key={pl.uid}
                role="button"
                tabIndex={0}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.97 }}
                className="v27-album-card"
                onClick={() => onOpenPlaylist(pl)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenPlaylist(pl);
                  }
                }}
              >
                <div className="v27-album-art">
                  {pl.cover_url ? (
                    <img src={pl.cover_url} alt={pl.title} loading="lazy" />
                  ) : (
                    <div className="v27-art-fallback">
                      <MdIcon name="library" size={38} />
                    </div>
                  )}
                </div>
                <div className="v27-card-title-row">
                  <span className="v27-card-title">{pl.title}</span>
                </div>
                <div className="v27-card-sub">
                  {pl.description ||
                    (pl.track_count
                      ? pluralTracksL(pl.track_count, lang)
                      : tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика'))}
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Новые релизы */}
      {newReleases.length > 0 && (
        <section className="v27-sec">
          <div className="v27-sec-head">
            <h2 className="v27-sec-title">{labels.newReleases}</h2>
            <div className="v27-arrows">
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(releasesRailRef, -1)}
                aria-label={backLabel}
              >
                ‹
              </button>
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(releasesRailRef, 1)}
                aria-label={fwdLabel}
              >
                ›
              </button>
            </div>
          </div>

          <div ref={releasesRailRef} className="v27-card-rail">
            {newReleases.map((al) => (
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
                <div className="v27-card-sub">
                  {al.year ? `${al.artist} • ${al.year}` : al.artist}
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Жанры */}
      {genres.length > 0 && (
        <section className="v27-sec">
          <div className="v27-sec-head">
            <h2 className="v27-sec-title">{labels.genres}</h2>
            <div className="v27-arrows">
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(genresRailRef, -1)}
                aria-label={backLabel}
              >
                ‹
              </button>
              <button
                type="button"
                className="v27-arrow-btn"
                onClick={() => scrollRail(genresRailRef, 1)}
                aria-label={fwdLabel}
              >
                ›
              </button>
            </div>
          </div>

          <div ref={genresRailRef} className="v27-genres-rail">
            {genres.map((g) => (
              <motion.button
                key={g.id}
                type="button"
                whileHover={{ y: -3, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="v27-genre-tile"
                style={{
                  background: `linear-gradient(135deg, ${g.color}e6 0%, ${g.color}66 100%)`,
                }}
                onClick={() => onOpenGenre(g)}
              >
                <span>{g.title}</span>
              </motion.button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
