import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTr } from '../i18n';
import type { ServicesMap, Track, WaveSettings } from '../types';
import { MdIcon } from './MdIcon';
import { ServiceDropdown } from './ServiceDropdown';

type WaveProviderChoice = 'soundcloud' | 'yandex' | 'vk';

interface WaveOrbHeroProps {
  isPlaying: boolean;
  isWaveActive: boolean;
  isLoadingWave: boolean;
  currentTrack: Track | null;
  waveSettings: WaveSettings;
  services: ServicesMap;
  onToggleWave: () => void;
  onRefreshWave: () => void;
  onUpdateSettings: (next: WaveSettings) => void;
  onOpenConnectModal: (provider: WaveProviderChoice) => void;
}

const WAVE_SOURCES: Array<{ id: WaveProviderChoice; label: string }> = [
  { id: 'soundcloud', label: 'SoundCloud' },
  { id: 'yandex', label: 'Яндекс' },
  { id: 'vk', label: 'ВК' },
];

export const WaveOrbHero: React.FC<WaveOrbHeroProps> = ({
  isPlaying,
  isWaveActive,
  isLoadingWave,
  currentTrack,
  waveSettings,
  services,
  onToggleWave,
  onRefreshWave,
  onUpdateSettings,
  onOpenConnectModal,
}) => {
  const tr = useTr();
  const [tuneOpen, setTuneOpen] = useState<boolean>(false);

  const CHARACTER_OPTIONS: Array<{ id: WaveSettings['character']; label: string }> = [
    { id: 'default', label: tr('По умолчанию', 'Default', 'За замовчуванням') },
    { id: 'favorite', label: tr('Любимое', 'Favorites', 'Улюблене') },
    { id: 'discover', label: tr('Незнакомое', 'Discover', 'Нове') },
    { id: 'popular', label: tr('Популярное', 'Popular', 'Популярне') },
  ];

  const MOOD_OPTIONS: Array<{ id: WaveSettings['mood']; label: string }> = [
    { id: 'all', label: tr('Любое', 'Any', 'Будь-який') },
    { id: 'active', label: tr('Бодрое', 'Energetic', 'Бадьорий') },
    { id: 'fun', label: tr('Весёлое', 'Upbeat', 'Веселий') },
    { id: 'calm', label: tr('Спокойное', 'Calm', 'Спокійний') },
    { id: 'sad', label: tr('Грустное', 'Sad', 'Сумний') },
  ];

  const LANG_OPTIONS: Array<{ id: WaveSettings['language']; label: string }> = [
    { id: 'any', label: tr('Любой язык', 'Any language', 'Будь-яка мова') },
    { id: 'russian', label: tr('Русский', 'Russian', 'Російська') },
    { id: 'not-russian', label: tr('Иностранный', 'Foreign', 'Іноземна') },
    { id: 'without-words', label: tr('Без слов', 'Instrumental', 'Без слів') },
  ];

  const availableSources = WAVE_SOURCES.filter((src) => {
    if (src.id === 'soundcloud') return true;
    if (src.id === 'yandex') return !!services.yandex?.connected;
    if (src.id === 'vk') return !!services.vk?.connected;
    return false;
  });

  const activeWaveService: WaveProviderChoice =
    waveSettings.provider === 'auto'
      ? services.yandex?.connected
        ? 'yandex'
        : services.vk?.connected
        ? 'vk'
        : 'soundcloud'
      : availableSources.some((s) => s.id === waveSettings.provider)
      ? waveSettings.provider
      : 'soundcloud';

  const selectService = (prov: WaveProviderChoice) => {
    if (prov === 'yandex' && !services.yandex?.connected) {
      onOpenConnectModal('yandex');
      return;
    }
    if (prov === 'vk' && !services.vk?.connected) {
      onOpenConnectModal('vk');
      return;
    }
    onUpdateSettings({ ...waveSettings, provider: prov });
  };

  const wavePlaying = isPlaying && isWaveActive;
  const serviceLabel =
    activeWaveService === 'yandex'
      ? tr('Яндекс Музыка • Бесконечный поток', 'Yandex Music • Endless stream', 'Яндекс Музика • Нескінченний потік')
      : activeWaveService === 'vk'
      ? tr('VK Микс • Рекомендации', 'VK Mix • Recommendations', 'VK Мікс • Рекомендації')
      : tr('SoundCloud • Поток', 'SoundCloud • Stream', 'SoundCloud • Потік');

  const connectWord = tr('Подключить', 'Connect', 'Підключити');

  return (
    <div className="v22-wave-stage">
      {/* Fluid Layered OKLCH Aurora glow floating cleanly on dark stage (no circle outline!) */}
      <div className={`v22-aurora-field ${wavePlaying ? 'is-playing' : ''}`} aria-hidden="true">
        <div className="v22-aurora-ring r1" />
        <div className="v22-aurora-ring r2" />
      </div>

      {/* Sleek Centerpiece: Magnetic ▶ Моя волна Pill/Trigger + Subtitle */}
      <div className="v22-wave-center">
        <motion.button
          type="button"
          className={`v22-wave-trigger ${wavePlaying ? 'is-playing' : ''}`}
          onClick={onToggleWave}
          whileHover={{ scale: 1.035, y: -2 }}
          whileTap={{ scale: 0.955 }}
          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        >
          <span className="v22-wave-play-badge">
            {isLoadingWave ? (
              <span className="v22-wave-spinner" />
            ) : (
              <MdIcon name={wavePlaying ? 'pause' : 'play'} size={24} />
            )}
          </span>
          <span className="v22-wave-btn-title">{tr('Моя волна', 'My Vibe', 'Моя хвиля')}</span>
          {wavePlaying && (
            <span className="v22-wave-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          )}
        </motion.button>

        <AnimatePresence mode="wait">
          <motion.div
            key={
              isLoadingWave
                ? 'loading'
                : wavePlaying && currentTrack
                ? `playing-${currentTrack.uid}`
                : `idle-${activeWaveService}`
            }
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="v22-wave-subtitle"
          >
            {isLoadingWave
              ? tr('Собираем свежий поток…', 'Mixing a fresh stream…', 'Збираємо свіжий потік…')
              : wavePlaying && currentTrack
              ? `${currentTrack.title} — ${currentTrack.artist}`
              : serviceLabel}
          </motion.div>
        </AnimatePresence>

        {/* Source Dropdown with Brand Icons & Spring Reveal + Clean «Настроить» Trigger */}
        <div className="v22-wave-actions">
          <ServiceDropdown<WaveProviderChoice>
            compact
            value={activeWaveService}
            ariaLabel={tr('Выбрать источник волны', 'Select wave source', 'Обрати джерело хвилі')}
            options={[
              {
                id: 'soundcloud',
                label: 'SoundCloud',
                subtitle: tr('Открытый поток', 'Open stream', 'Відкритий потік'),
                connected: true,
              },
              {
                id: 'yandex',
                label: tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика'),
                subtitle: services.yandex?.connected
                  ? tr('Моя волна', 'My Vibe', 'Моя хвиля')
                  : connectWord,
                connected: !!services.yandex?.connected,
              },
              {
                id: 'vk',
                label: tr('VK Музыка', 'VK Music', 'VK Музика'),
                subtitle: services.vk?.connected
                  ? tr('VK Микс', 'VK Mix', 'VK Мікс')
                  : connectWord,
                connected: !!services.vk?.connected,
              },
            ]}
            onChange={(prov) => selectService(prov)}
          />

          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            className={`v22-tune-pill ${tuneOpen ? 'open' : ''}`}
            onClick={() => setTuneOpen((v) => !v)}
          >
            <MdIcon name="tune" size={18} />
            <span>{tr('Настроить', 'Tune', 'Налаштувати')}</span>
          </motion.button>
        </div>
      </div>

      {/* Smooth Spring Accordion for Wave Tuning */}
      <AnimatePresence initial={false}>
        {tuneOpen && (
          <motion.div
            key="wave-tune-drawer"
            initial={{ opacity: 0, height: 0, y: -10 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            style={{ overflow: 'hidden', width: '100%', maxWidth: 680, zIndex: 2 }}
          >
            <div className="v22-tune-card">
              <div className="tune-row">
                <span className="tune-label">{tr('Настроение', 'Mood', 'Настрій')}</span>
                <div className="chips-wrap">
                  {MOOD_OPTIONS.map((m, idx) => (
                    <motion.button
                      key={m.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.025, duration: 0.2 }}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      className={`m3-chip sm ${waveSettings.mood === m.id ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ ...waveSettings, mood: m.id })}
                    >
                      {m.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div className="tune-row">
                <span className="tune-label">{tr('Характер', 'Character', 'Характер')}</span>
                <div className="chips-wrap">
                  {CHARACTER_OPTIONS.map((c, idx) => (
                    <motion.button
                      key={c.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.025, duration: 0.2 }}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      className={`m3-chip sm ${waveSettings.character === c.id ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ ...waveSettings, character: c.id })}
                    >
                      {c.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div className="tune-row">
                <span className="tune-label">{tr('Язык', 'Language', 'Мова')}</span>
                <div className="chips-wrap">
                  {LANG_OPTIONS.map((l, idx) => (
                    <motion.button
                      key={l.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.025, duration: 0.2 }}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      className={`m3-chip sm ${waveSettings.language === l.id ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ ...waveSettings, language: l.id })}
                    >
                      {l.label}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div className="tune-row">
                <span className="tune-label">{tr('Фильтр', 'Filter', 'Фільтр')}</span>
                <div className="chips-wrap">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.94 }}
                    className={`m3-chip sm ${waveSettings.excludeLiked ? 'on' : ''}`}
                    onClick={() =>
                      onUpdateSettings({
                        ...waveSettings,
                        excludeLiked: !waveSettings.excludeLiked,
                      })
                    }
                  >
                    {tr('Без лайкнутых', 'Skip liked', 'Без лайкнутих')}
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.94 }}
                    className="m3-chip sm tonal-action"
                    onClick={onRefreshWave}
                  >
                    {tr('Обновить поток', 'Refresh Stream', 'Оновити потік')}
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
