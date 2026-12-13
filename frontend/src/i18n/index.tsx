import { createContext, useCallback, useContext } from 'react';

export type Lang = 'ru' | 'en' | 'uk';
export type LangPref = 'system' | Lang;

export const LangContext = createContext<Lang>('ru');
export const useLang = () => useContext(LangContext);
export function useTr() {
  const lang = useLang();
  return useCallback(
    (ru: string, en: string, uk: string) => (lang === 'en' ? en : lang === 'uk' ? uk : ru),
    [lang]
  );
}

export function pluralTracksL(n: number, lang: Lang): string {
  if (lang === 'en') {
    return `${n} ${n === 1 ? 'track' : 'tracks'}`;
  }
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (lang === 'uk') {
    if (mod10 === 1 && mod100 !== 11) return `${n} трек`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} треки`;
    return `${n} треків`;
  }
  if (mod10 === 1 && mod100 !== 11) return `${n} трек`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} трека`;
  return `${n} треков`;
}

export function resolveLang(pref: LangPref): Lang {
  if (pref === 'ru' || pref === 'en' || pref === 'uk') return pref;
  if (typeof navigator !== 'undefined') {
    const l = (navigator.language || 'ru').toLowerCase();
    if (l.startsWith('uk')) return 'uk';
    if (l.startsWith('en')) return 'en';
  }
  return 'ru';
}

export const STRINGS: Record<
  Lang,
  {
    navWave: string;
    navLibrary: string;
    navSearch: string;
    navSettings: string;
    greetMorning: string;
    greetDay: string;
    greetEvening: string;
    greetNight: string;
    inStyle: string;
    compilations: string;
    newReleases: string;
    genres: string;
    qMaxShort: string;
    qMaxTitle: string;
    qMaxDesc: string;
    qUncensoredShort: string;
    qUncensoredTitle: string;
    qUncensoredDesc: string;
    qNativeShort: string;
    qNativeTitle: string;
    qNativeDesc: string;
    qServicesLabel: string;
    qHead: string;
    langTitle: string;
    langSystem: string;
    albumBadge: string;
    genreBadge: string;
  }
> = {
  ru: {
    navWave: 'Моя волна',
    navLibrary: 'Коллекция',
    navSearch: 'Поиск',
    navSettings: 'Настройки',
    greetMorning: 'Доброе утро',
    greetDay: 'Добрый день',
    greetEvening: 'Добрый вечер',
    greetNight: 'Доброй ночи',
    inStyle: 'В стиле',
    compilations: 'Подборки и плейлисты',
    newReleases: 'Новые релизы',
    genres: 'Жанры',
    qMaxShort: 'Максимальное',
    qMaxTitle: 'Максимальное',
    qMaxDesc: 'Hi-Res 16-24 bit FLAC (FLAC / Deezer / Яндекс)',
    qUncensoredShort: 'Без цензуры',
    qUncensoredTitle: 'Без цензуры',
    qUncensoredDesc: 'Оригиналы без запикиваний (F_ckCensor)',
    qNativeShort: 'Оригинал',
    qNativeTitle: 'Оригинал',
    qNativeDesc: 'Прямой поток с площадки трека без подмены',
    qServicesLabel: 'Сервисы',
    qHead: 'Качество и источник звука',
    langTitle: 'Язык интерфейса',
    langSystem: 'Системный',
    albumBadge: 'Альбом',
    genreBadge: 'Жанр',
  },
  en: {
    navWave: 'My Vibe',
    navLibrary: 'Collection',
    navSearch: 'Search',
    navSettings: 'Settings',
    greetMorning: 'Good morning',
    greetDay: 'Good afternoon',
    greetEvening: 'Good evening',
    greetNight: 'Good night',
    inStyle: 'In the style of',
    compilations: 'Collections & Playlists',
    newReleases: 'New Releases',
    genres: 'Genres',
    qMaxShort: 'Maximum',
    qMaxTitle: 'Maximum',
    qMaxDesc: 'Hi-Res 16-24 bit FLAC (FLAC / Deezer / Yandex)',
    qUncensoredShort: 'Uncensored',
    qUncensoredTitle: 'Uncensored',
    qUncensoredDesc: 'Explicit originals via F_ckCensor',
    qNativeShort: 'Original',
    qNativeTitle: 'Original',
    qNativeDesc: 'Direct stream from the track’s native source',
    qServicesLabel: 'Services',
    qHead: 'Audio Quality & Source',
    langTitle: 'Interface Language',
    langSystem: 'System',
    albumBadge: 'Album',
    genreBadge: 'Genre',
  },
  uk: {
    navWave: 'Моя хвиля',
    navLibrary: 'Колекція',
    navSearch: 'Пошук',
    navSettings: 'Налаштування',
    greetMorning: 'Доброго ранку',
    greetDay: 'Доброго дня',
    greetEvening: 'Доброго вечора',
    greetNight: 'Доброї ночі',
    inStyle: 'У стилі',
    compilations: 'Добірки та плейлісти',
    newReleases: 'Нові релізи',
    genres: 'Жанри',
    qMaxShort: 'Максимальна',
    qMaxTitle: 'Максимальна',
    qMaxDesc: 'Hi-Res 16-24 bit FLAC (FLAC / Deezer / Яндекс)',
    qUncensoredShort: 'Без цензури',
    qUncensoredTitle: 'Без цензури',
    qUncensoredDesc: 'Оригінали без запикувань (F_ckCensor)',
    qNativeShort: 'Оригінал',
    qNativeTitle: 'Оригінал',
    qNativeDesc: 'Прямий потік із майданчика треку без підміни',
    qServicesLabel: 'Сервіси',
    qHead: 'Якість та джерело звуку',
    langTitle: 'Мова інтерфейсу',
    langSystem: 'Системна',
    albumBadge: 'Альбом',
    genreBadge: 'Жанр',
  },
};
