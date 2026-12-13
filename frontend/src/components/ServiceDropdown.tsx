import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTr } from '../i18n';
import { MdIcon, type MdIconName } from './MdIcon';
import { ServiceIcon } from './ServiceIcon';

export interface ServiceOption<T extends string = string> {
  id: T;
  label: string;
  subtitle?: string;
  connected?: boolean;
}

export interface ServiceDropdownAction {
  id: string;
  label: string;
  icon?: MdIconName;
  onClick: () => void;
}

interface ServiceDropdownProps<T extends string = string> {
  value: T;
  options: Array<ServiceOption<T>>;
  onChange: (next: T) => void;
  footerActions?: ServiceDropdownAction[];
  ariaLabel?: string;
  align?: 'left' | 'right';
  compact?: boolean;
}

export function ServiceDropdown<T extends string = string>({
  value,
  options,
  onChange,
  footerActions,
  ariaLabel,
  align = 'left',
  compact = false,
}: ServiceDropdownProps<T>) {
  const tr = useTr();
  const resolvedAriaLabel = ariaLabel ?? tr('Выбрать сервис', 'Select service', 'Обрати сервіс');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.id === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!selected) return null;

  return (
    <div
      ref={rootRef}
      className={`v26-svc-dropdown ${compact ? 'compact' : ''} ${open ? 'is-open' : ''}`}
    >
      <motion.button
        type="button"
        className="v26-svc-trigger"
        aria-label={resolvedAriaLabel}
        aria-expanded={open}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        onClick={() => setOpen((v) => !v)}
      >
        <ServiceIcon id={selected.id} size={compact ? 22 : 26} />
        <span className="v26-svc-trigger-label">{selected.label}</span>
        <motion.span
          className="v26-svc-chevron"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="svc-menu"
            className={`v26-svc-menu align-${align}`}
            initial={{ opacity: 0, y: -10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            style={{ transformOrigin: align === 'right' ? 'top right' : 'top left' }}
          >
            {options.map((opt, idx) => {
              const active = opt.id === value;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  className={`v26-svc-item ${active ? 'active' : ''}`}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: idx * 0.03,
                    type: 'spring',
                    stiffness: 420,
                    damping: 30,
                  }}
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                >
                  <ServiceIcon id={opt.id} size={26} />
                  <span className="v26-svc-item-text">
                    <span className="v26-svc-item-name">{opt.label}</span>
                    {opt.subtitle && <span className="v26-svc-item-sub">{opt.subtitle}</span>}
                  </span>
                  {opt.connected && (
                    <span className="v26-svc-dot" title={tr('Подключён', 'Connected', 'Підключено')} />
                  )}
                  {active && (
                    <motion.span
                      className="v26-svc-check"
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </motion.span>
                  )}
                </motion.button>
              );
            })}

            {footerActions && footerActions.length > 0 && (
              <>
                <div className="v26-svc-divider" />
                {footerActions.map((act) => (
                  <motion.button
                    key={act.id}
                    type="button"
                    className="v26-svc-item action"
                    whileHover={{ x: 3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setOpen(false);
                      act.onClick();
                    }}
                  >
                    {act.icon && (
                      <span className="v26-svc-action-icon">
                        <MdIcon name={act.icon} size={18} />
                      </span>
                    )}
                    <span className="v26-svc-item-name">{act.label}</span>
                  </motion.button>
                ))}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
