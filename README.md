<div align="center">

<br />

# Volna

**Лёгкий и быстрый десктопный музыкальный плеер с «Моей волной», пословными текстами Spicy Lyrics и Lossless FLAC.**

[![Version](https://img.shields.io/badge/version-v2.8.16-a78bfa?style=for-the-badge)](https://github.com/rakuzanov666/volna/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-x64-38bdf8?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/rakuzanov666/volna/releases/latest)
[![Tauri](https://img.shields.io/badge/Tauri-v2-FFC131?style=for-the-badge&logo=tauri&logoColor=black)](https://v2.tauri.app/)
[![React](https://img.shields.io/badge/React-19%20%2B%20TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Rust](https://img.shields.io/badge/Rust-Backend%20Core-f97316?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![License](https://img.shields.io/badge/License-MIT-34d399?style=for-the-badge)](./LICENSE)

<br />

[**Скачать для Windows (v2.8.16)**](https://github.com/rakuzanov666/volna/releases/latest) &nbsp;·&nbsp; [**Веб-версия**](https://volna.faketraffic.ru) &nbsp;·&nbsp; [**Возможности**](#-возможности) &nbsp;·&nbsp; [**Сборка из исходников**](#-сборка-из-исходников)

<br />

<img src="docs/assets/hero-showcase.jpg" alt="Volna — Моя волна и главный экран" width="100%" />

</div>

---

## О проекте

**Volna** — минималистичный кросс-сервисный музыкальный клиент на базе **Tauri v2 + Rust + React + TypeScript**. Приложение создано ради плавных анимаций (60+ FPS, Framer Motion), минимального потребления памяти по сравнению с Electron и чистого стеклянного интерфейса в стиле Apple Music / Spotify, который автоматически подстраивает цветовую палитру под обложку текущего трека.

> **Важно:** В этом репозитории опубликован открытый исходный код клиентского приложения (`frontend` + `desktop`). Серверный бэкенд и база данных работают отдельно и не входят в публичный репозиторий.

---

## Возможности

| Функция | Описание |
| :--- | :--- |
| **Моя волна** | Умный бесконечный поток с настройкой настроения, характера, языка, выбором источника (Яндекс, SoundCloud, VK) и фильтром **«Без лайкнутых»** |
| **Единая коллекция** | Все лайки, плейлисты и любимые артисты из **Яндекс Музыки**, **SoundCloud**, **VK Музыки** и **Spotify** в одном окне |
| **Lossless FLAC / Без цензуры** | Приоритетный выбор чистого оригинала, Hi-Res FLAC и обход цензурированных версий треков |
| **Spicy Lyrics** | Полноэкранный режим текста песен с пословной (слово-в-слово) и дуэтной синхронизацией на фоне динамического градиента обложки |
| **Адаптивная OKLCH-тема** | Живые оттенки интерфейса, кнопки волны и плитки «Мне нравится» плавно перестраиваются под цвета активного трека |
| **Онбординг и персонализация** | Выбор любимых артистов при первом входе (с автоподбором похожих) для мгновенного старта персональной волны |
| **Аккаунт и защита** | Регистрация с подтверждением почты по ссылке и 6-значная **2FA** на email |
| **Десктоп-интеграция** | Нативный заголовок окна, мини-плеер, **Discord Rich Presence**, глобальные мультимедиа-клавиши и встроенные **OTA-обновления** |

---

## Скриншоты

<div align="center">

### Полноэкранный режим Spicy Lyrics
<img src="docs/assets/lyrics-showcase.jpg" alt="Volna — Spicy Lyrics" width="92%" />

<br /><br />

### Коллекция «Мне нравится» и переключатель сервисов
<img src="docs/assets/collection-showcase.jpg" alt="Volna — Единая коллекция" width="92%" />

</div>

---

## Установка

### Готовый установщик (Windows x64)
1. Перейдите в [**GitHub Releases**](https://github.com/rakuzanov666/volna/releases/latest).
2. Скачайте `Volna_2.8.16_x64-setup.exe` и запустите установку.
3. Дальнейшие обновления приходят автоматически внутри приложения через встроенный OTA-апдейтер.

---

## Технологический стек

- **Desktop Shell:** [Tauri v2](https://v2.tauri.app/) (Rust) — системный трей, одиночный инстанс, глобальные горячие клавиши, Discord RPC (`discord-rich-presence`), Window Vibrancy
- **UI & Анимации:** React 19, TypeScript, Framer Motion, кастомный адаптивный CSS-движок на `OKLCH`
- **Сборка:** Vite 6 + Cargo + NSIS

---

## Структура репозитория

```text
volna/
├── docs/assets/          # Промо-материалы и скриншоты для README
├── frontend/             # Исходный код интерфейса (React + TypeScript + Vite)
│   └── src/
│       ├── components/   # Плеер, Моя волна, Коллекция, Spicy Lyrics, Онбординг
│       ├── styles/       # Адаптивная тема OKLCH и анимации
│       ├── api.ts        # Клиентский API-слой
│       └── i18n.ts       # Локализация (RU / EN / UK)
├── desktop/              # Десктопная обёртка на Tauri v2 + Rust
│   └── src-tauri/
│       ├── src/          # Rust-команды, Discord RPC, глобальные хоткеи
│       ├── tauri.conf.json
│       └── Cargo.toml
├── LICENSE
└── README.md
```

---

## Сборка из исходников

### Требования
- **Node.js** 20+ и npm
- **Rust** toolchain (`rustup`, `cargo`)
- Для Windows: WebView2 Runtime и C/C++ тулчейн (MSVC или MinGW-w64)

### Команды сборки

```bash
# 1. Установка зависимостей и сборка фронтенда
cd frontend
npm install
npm run build

# 2. Установка зависимостей Tauri CLI и сборка десктопного инсталлятора
cd ../desktop
npm install
npm run build
```

Готовый установщик появится в `desktop/src-tauri/target/release/bundle/nsis/`.

---

## Лицензия

Проект распространяется под лицензией [MIT](./LICENSE).
