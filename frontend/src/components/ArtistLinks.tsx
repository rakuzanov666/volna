import React from 'react';
import type { TrackArtistRef } from '../types';

export function extractTrackArtists(
  artist: string,
  artistId?: string,
  extraArtists?: unknown
): TrackArtistRef[] {
  if (Array.isArray(extraArtists) && extraArtists.length > 0) {
    const parsed = extraArtists
      .map((item): TrackArtistRef | null => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const name = String(rec.name ?? '').trim();
        if (!name) return null;
        const id = String(rec.id ?? '').trim();
        return id ? { id, name } : { name };
      })
      .filter((x): x is TrackArtistRef => x !== null);
    if (parsed.length > 0) return parsed;
  }

  const raw = (artist || '').trim();
  if (!raw) return [];

  let parts = raw
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 1) {
    parts = raw
      .split(/\s+(?:feat\.?|ft\.?)\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const cleanId = artistId?.trim() || undefined;
  return parts.map((name, idx) =>
    idx === 0 && cleanId ? { id: cleanId, name } : { name }
  );
}

interface ArtistLinksProps {
  artist: string;
  artistId?: string;
  extraArtists?: unknown;
  linkClassName?: string;
  stopPropagation?: boolean;
  onSelectArtist?: (name: string, id?: string) => void;
}

export const ArtistLinks: React.FC<ArtistLinksProps> = ({
  artist,
  artistId,
  extraArtists,
  linkClassName = 'm3-artist-link',
  stopPropagation = false,
  onSelectArtist,
}) => {
  const items = extractTrackArtists(artist, artistId, extraArtists);
  if (!items.length) return <>{artist}</>;

  const trigger = (e: React.SyntheticEvent, item: TrackArtistRef) => {
    if (!onSelectArtist) return;
    if (stopPropagation) e.stopPropagation();
    onSelectArtist(item.name, item.id);
  };

  return (
    <>
      {items.map((item, idx) => (
        <React.Fragment key={`${item.id || item.name}-${idx}`}>
          {idx > 0 && <span className="artist-sep">, </span>}
          {onSelectArtist ? (
            <span
              role="button"
              tabIndex={0}
              className={linkClassName}
              onClick={(e) => trigger(e, item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  trigger(e, item);
                }
              }}
            >
              {item.name}
            </span>
          ) : (
            <span>{item.name}</span>
          )}
        </React.Fragment>
      ))}
    </>
  );
};
