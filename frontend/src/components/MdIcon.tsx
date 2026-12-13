import React from 'react';

export type MdIconName =
  | 'play'
  | 'pause'
  | 'next'
  | 'prev'
  | 'vol'
  | 'mute'
  | 'heart'
  | 'heartoff'
  | 'note'
  | 'wave'
  | 'library'
  | 'search'
  | 'link'
  | 'lyrics'
  | 'sun'
  | 'moon'
  | 'tune'
  | 'shuffle'
  | 'repeat'
  | 'user'
  | 'close'
  | 'back'
  | 'hq'
  | 'fire'
  | 'check'
  | 'trash'
  | 'ext'
  | 'cam'
  | 'expand'
  | 'geminiStar'
  | 'home'
  | 'sync'
  | 'discord'
  | 'download';

const PATHS: Record<
  Exclude<MdIconName, 'sun' | 'heartoff' | 'geminiStar' | 'pause' | 'shuffle' | 'repeat' | 'vol' | 'mute'>,
  string
> = {
  home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  play: 'M7.2 4.55C6.38 4.06 5.35 4.65 5.35 5.61v12.78c0 .96 1.03 1.55 1.85 1.06l10.95-6.39a1.23 1.23 0 0 0 0-2.12L7.2 4.55z',
  next: 'M2.65 6.62c0-.9.99-1.44 1.74-.95l7.65 5.38a1.14 1.14 0 0 1 0 1.9l-7.65 5.38c-.75.49-1.74-.05-1.74-.95V6.62zm9.5 0c0-.9.99-1.44 1.74-.95l7.65 5.38a1.14 1.14 0 0 1 0 1.9l-7.65 5.38c-.75.49-1.74-.05-1.74-.95V6.62z',
  prev: 'M11.85 6.62c0-.9-.99-1.44-1.74-.95L2.46 11.05a1.14 1.14 0 0 0 0 1.9l7.65 5.38c.75.49 1.74-.05 1.74-.95V6.62zm9.5 0c0-.9-.99-1.44-1.74-.95l-7.65 5.38a1.14 1.14 0 0 0 0 1.9l7.65 5.38c.75.49 1.74-.05 1.74-.95V6.62z',
  heart:
    'M12 20.8c-.42 0-.84-.16-1.18-.47C5.6 15.65 2.2 12.5 2.2 8.5 2.2 5.25 4.78 3 7.85 3c1.82 0 3.42.96 4.15 2.38C12.73 3.96 14.33 3 16.15 3 19.22 3 21.8 5.25 21.8 8.5c0 4-3.4 7.15-8.62 11.83-.34.31-.76.47-1.18.47z',
  note: 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z',
  wave: 'M12 3v18h-2V3h2zm-5 4v10H5V7h2zm10 0v10h-2V7h2zm-15 3v4H0v-4h2zm20 0v4h-2v-4h2z',
  library:
    'M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 5h-3v5.5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1 2.5-2.5c.57 0 1.08.19 1.5.51V5h4v2zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z',
  search:
    'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  lyrics:
    'M14 9c0-2.04 1.24-3.79 3-4.57V4c0-1.1-.9-2-2-2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h9c1.1 0 2-.9 2-2v-2.42c-1.76-.78-3-2.53-3-4.58zm-8 5v-2h6v2H6zm0-3V9h6v2H6zm0-3V6h6v2H6zm14-6v6.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V4h2V2h-4z',
  moon: 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z',
  tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  user: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  hq: 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-8 12H9.5v-2h-2v2H6V9h1.5v2.5h2V9H11v6zm7-1c0 .55-.45 1-1 1h-.75v1.5h-1.5V15H14c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v4zm-3.5-.5h2v-3h-2v3z',
  fire: 'M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  ext: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  cam: 'M9 2L7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z',
  expand: 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
  sync: 'M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46A7.93 7.93 0 0 0 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74A7.93 7.93 0 0 0 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z',
  discord: 'M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z',
  download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
};

interface MdIconProps {
  name: MdIconName;
  size?: number;
  className?: string;
}

export const MdIcon: React.FC<MdIconProps> = ({ name, size = 24, className }) => {
  if (name === 'pause') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
        <rect x="5.5" y="4.2" width="4.6" height="15.6" rx="1.8" />
        <rect x="13.9" y="4.2" width="4.6" height="15.6" rx="1.8" />
      </svg>
    );
  }
  if (name === 'shuffle') {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M16 4h4v4" />
        <path d="M4 19 20 4" />
        <path d="M16 20h4v-4" />
        <path d="M14.5 14.5 20 20" />
        <path d="M4 5l5.5 5.5" />
      </svg>
    );
  }
  if (name === 'repeat') {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M17 2l3.5 3.5L17 9" />
        <path d="M3 11V9a3.5 3.5 0 0 1 3.5-3.5h14" />
        <path d="M7 22l-3.5-3.5L7 15" />
        <path d="M21 13v2a3.5 3.5 0 0 1-3.5 3.5h-14" />
      </svg>
    );
  }
  if (name === 'vol') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
        <path d="M3.5 9.2h3.4l4.7-4.3c.65-.6 1.7-.14 1.7.74v12.72c0 .88-1.05 1.34-1.7.74L6.9 14.8H3.5c-.83 0-1.5-.67-1.5-1.5v-2.6c0-.83.67-1.5 1.5-1.5z" />
        <path
          d="M16.2 8.7a4.6 4.6 0 0 1 0 6.6M18.9 6a8.3 8.3 0 0 1 0 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (name === 'mute') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
        <path d="M3.5 9.2h3.4l4.7-4.3c.65-.6 1.7-.14 1.7.74v12.72c0 .88-1.05 1.34-1.7.74L6.9 14.8H3.5c-.83 0-1.5-.67-1.5-1.5v-2.6c0-.83.67-1.5 1.5-1.5z" />
        <path
          d="M16.5 9.5l5 5M21.5 9.5l-5 5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (name === 'geminiStar') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
        <path d="M12 1.5C12.7 8.1 15.9 11.3 22.5 12C15.9 12.7 12.7 15.9 12 22.5C11.3 15.9 8.1 12.7 1.5 12C8.1 11.3 11.3 8.1 12 1.5Z" />
      </svg>
    );
  }
  if (name === 'sun') {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className={className}
      >
        <circle cx="12" cy="12" r="4" fill="currentColor" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (name === 'heartoff') {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
        <path d={PATHS.heart} />
        <path
          d="M3.5 3.5l17 17"
          fill="none"
          strokeLinecap="round"
          style={{ stroke: 'var(--sc)', strokeWidth: 5 }}
        />
        <path
          d="M3.5 3.5l17 17"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
};
