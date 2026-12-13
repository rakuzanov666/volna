import React from 'react';

export type ServiceIconId =
  | 'yandex'
  | 'soundcloud'
  | 'vk'
  | 'spotify'
  | 'deezer'
  | 'local'
  | 'all'
  | 'sync';

interface ServiceIconProps {
  id: ServiceIconId | string;
  size?: number;
  framed?: boolean;
}

function renderGlyph(id: string, px: number) {
  switch (id) {
    case 'yandex':
      // Crisp, bold Yandex Music asymmetric pulse burst (razor-sharp at 16-24px)
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M13.6 1.5l1.3 6.2 5.4-3.7-2.6 5.9 5.3 1.8-5.5 1.9 3.4 5.3-5.8-2.6-1.9 6.2-1.9-6.3-6.5 2.9 4.2-5.4-6.5-1.5 6.4-2-4.6-4.7 6.3 2.5 3-6.5z" />
        </svg>
      );
    case 'soundcloud':
      // Bold, crisp SoundCloud silhouette (no sub-pixel hairline bars)
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M19.2 11.2c-.5 0-1 .1-1.4.3-.4-2.8-2.8-5-5.7-5-.8 0-1.5.2-2.1.5-.3.1-.5.4-.5.7v9.1c0 .5.4.9.9.9h8.8c2 0 3.6-1.5 3.6-3.3 0-1.8-1.6-3.2-3.6-3.2z" />
          <rect x="6.6" y="9.2" width="1.8" height="8.5" rx="0.9" />
          <rect x="3.8" y="11" width="1.8" height="6.7" rx="0.9" />
          <rect x="1.2" y="13" width="1.7" height="4.4" rx="0.85" />
        </svg>
      );
    case 'vk':
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M13.16 18.1c-6.15 0-9.66-4.22-9.8-11.24h3.08c.1 5.15 2.38 7.33 4.18 7.78V6.86h2.9v4.44c1.78-.19 3.64-2.21 4.27-4.44h2.9c-.48 2.75-2.51 4.77-3.95 5.6 1.44.67 3.74 2.44 4.62 5.64h-3.19c-.69-2.13-2.4-3.79-4.66-4.01v4.01h-.35z" />
        </svg>
      );
    case 'spotify':
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.6 14.42c-.18.3-.56.39-.86.21-2.36-1.44-5.32-1.77-8.82-.97-.34.08-.68-.13-.76-.47-.08-.34.13-.68.47-.76 3.83-.88 7.11-.5 9.76 1.12.3.18.39.57.21.87zm1.23-2.73c-.23.37-.71.49-1.08.26-2.7-1.66-6.81-2.14-10-1.17-.42.13-.86-.11-.99-.52-.13-.42.11-.86.52-.99 3.65-1.11 8.18-.57 11.29 1.34.37.23.49.71.26 1.08zm.11-2.84c-3.23-1.92-8.57-2.1-11.66-1.16-.5.15-1.02-.13-1.17-.62-.15-.5.13-1.02.62-1.17 3.55-1.08 9.45-.87 13.17 1.34.45.27.6.85.33 1.3-.27.45-.85.59-1.29.31z" />
        </svg>
      );
    case 'deezer':
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M12 21c-.45 0-.88-.18-1.2-.5-4.55-4.35-7.8-7.32-7.8-10.96C3 6.66 5.23 4.5 8 4.5c1.62 0 3.1.76 4 1.98.9-1.22 2.38-1.98 4-1.98 2.77 0 5 2.16 5 5.04 0 3.64-3.25 6.61-7.8 10.96-.32.32-.75.5-1.2.5z" />
        </svg>
      );
    case 'sync':
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M17 2l4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="M7 22l-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      );
    case 'all':
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 0 0 18M12 3a13.5 13.5 0 0 1 0 18" />
        </svg>
      );
    default:
      // Volna star
      return (
        <svg
          viewBox="0 0 24 24"
          width={px}
          height={px}
          fill="currentColor"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <path d="M12 2l2.4 7.1L21.5 11.5l-7.1 2.4L12 21l-2.4-7.1-7.1-2.4 7.1-2.4L12 2z" />
        </svg>
      );
  }
}

export const ServiceIcon: React.FC<ServiceIconProps> = ({ id, size = 22, framed = true }) => {
  const themedBg = 'oklch(0.28 calc(0.11 * var(--c, 1)) var(--h, 275) / 0.84)';
  const themedFg = 'oklch(0.94 calc(0.13 * var(--c, 1)) var(--h, 275))';
  const themedBorder = '1px solid oklch(0.86 calc(0.12 * var(--c, 1)) var(--h, 275) / 0.24)';

  if (!framed) {
    return (
      <span
        className="v26-svc-ico-plain"
        style={{
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          color: themedFg,
        }}
      >
        {renderGlyph(id, size)}
      </span>
    );
  }
  const innerSize = Math.max(15, Math.round(size * 0.76));
  return (
    <span
      className="v26-svc-ico-badge"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        background: themedBg,
        border: themedBorder,
        color: themedFg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        transition: 'background 0.6s ease, color 0.6s ease, border-color 0.6s ease',
      }}
    >
      {renderGlyph(id, innerSize)}
    </span>
  );
};
