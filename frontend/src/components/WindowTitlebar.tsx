import React, { useEffect, useState } from 'react';
import { useTr } from '../i18n';
import { desktopWindow, isTauriApp } from '../utils/desktopBridge';

export const WindowTitlebar: React.FC = () => {
  const tr = useTr();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriApp()) return;
    let alive = true;
    const syncState = () => {
      desktopWindow.isMaximized().then((res) => {
        if (alive && typeof res === 'boolean') setMaximized(res);
      });
    };
    syncState();
    window.addEventListener('resize', syncState);
    return () => {
      alive = false;
      window.removeEventListener('resize', syncState);
    };
  }, []);

  if (!isTauriApp()) return null;

  const minLabel = tr('Свернуть', 'Minimize', 'Згорнути');
  const maxLabel = maximized
    ? tr('Восстановить', 'Restore', 'Відновити')
    : tr('Развернуть', 'Maximize', 'Розгорнути');
  const closeLabel = tr('Свернуть в трей', 'Minimize to tray', 'Згорнути у трей');

  return (
    <div
      className="v26-titlebar"
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        const target = e.target as HTMLElement;
        if (target.closest('button')) return;
        if (e.detail === 2) {
          desktopWindow.toggleMaximize().then((r) => {
            if (typeof r === 'boolean') setMaximized(r);
          });
        } else {
          void desktopWindow.startDrag();
        }
      }}
    >
      <div className="v26-titlebar-drag" />
      <div className="v26-titlebar-controls">
        <button
          type="button"
          className="v26-win-btn"
          title={minLabel}
          aria-label={minLabel}
          onClick={() => void desktopWindow.minimize()}
        >
          <svg viewBox="0 0 12 12" width="11" height="11" stroke="currentColor" strokeWidth="1.3">
            <line x1="1.5" y1="6" x2="10.5" y2="6" />
          </svg>
        </button>
        <button
          type="button"
          className="v26-win-btn"
          title={maxLabel}
          aria-label={maxLabel}
          onClick={() =>
            desktopWindow.toggleMaximize().then((r) => {
              if (typeof r === 'boolean') setMaximized(r);
            })
          }
        >
          {maximized ? (
            <svg
              viewBox="0 0 12 12"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
            >
              <rect x="2" y="3.5" width="6.5" height="6.5" rx="1" />
              <path d="M4 3.5V2.2a.7.7 0 0 1 .7-.7h5.1a.7.7 0 0 1 .7.7v5.1a.7.7 0 0 1-.7.7H8.5" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 12 12"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
            >
              <rect x="2" y="2" width="8" height="8" rx="1.2" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="v26-win-btn close"
          title={closeLabel}
          aria-label={closeLabel}
          onClick={() => void desktopWindow.closeToTray()}
        >
          <svg
            viewBox="0 0 12 12"
            width="11"
            height="11"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
          >
            <line x1="2.2" y1="2.2" x2="9.8" y2="9.8" />
            <line x1="9.8" y1="2.2" x2="2.2" y2="9.8" />
          </svg>
        </button>
      </div>
    </div>
  );
};
