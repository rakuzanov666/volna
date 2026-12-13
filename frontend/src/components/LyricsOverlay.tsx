import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTr } from '../i18n';
import type { LyricWord, LyricsData, PlaybackResolution, Track } from '../types';
import {
  DotOpacitySpline,
  DotScaleSpline,
  DotYOffsetSpline,
  GlowSpline,
  LetterScaleSpline,
  LetterYOffsetSpline,
  SP_LETTER_PARAMS,
  SP_WORD_PARAMS,
  SpicySpring,
  WordScaleSpline,
  WordYOffsetSpline,
  sinEaseOut,
} from '../utils/spicyEngine';
import { ArtistLinks } from './ArtistLinks';
import { KawarpCanvas } from './KawarpCanvas';
import { MdIcon } from './MdIcon';

interface WordSpringBundle {
  scale: SpicySpring;
  y: SpicySpring;
  glow: SpicySpring;
  letterSprings?: Array<{ scale: SpicySpring; y: SpicySpring; glow: SpicySpring }>;
}

interface FlatRenderableLine {
  key: string;
  start: number;
  end: number;
  text: string;
  opposite: boolean;
  isBg: boolean;
  isDots: boolean;
  words: LyricWord[];
  seekTime: number;
}

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface LyricsOverlayProps {
  open: boolean;
  showLyrics: boolean;
  track: Track | null;
  resolution: PlaybackResolution | null;
  lyrics: LyricsData | null;
  loading: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  repeatOne: boolean;
  isLiked: boolean;
  audioEl: HTMLAudioElement | null;
  onToggleShowLyrics: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onShuffle: () => void;
  onToggleRepeat: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleLike: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onSelectArtist?: (artistName: string, artistId?: string) => void;
  onClose: () => void;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  open,
  showLyrics,
  track,
  lyrics,
  loading,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  repeatOne,
  isLiked,
  audioEl,
  onToggleShowLyrics,
  onTogglePlay,
  onPrev,
  onNext,
  onShuffle,
  onToggleRepeat,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
  onSelectArtist,
  onClose,
}) => {
  const tr = useTr();
  const [coverRight, setCoverRight] = useState<boolean>(false);
  const [isBrowserFs, setIsBrowserFs] = useState<boolean>(false);
  const [userScrolling, setUserScrolling] = useState<boolean>(false);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lineDomRef = useRef<Map<number, HTMLElement>>(new Map());
  const wordDomRef = useRef<Map<string, HTMLElement>>(new Map());
  const letterDomRef = useRef<Map<string, HTMLElement[]>>(new Map());
  const springsRef = useRef<Map<string, WordSpringBundle>>(new Map());
  const userScrollTimerRef = useRef<number>(0);
  const lastScrolledIdxRef = useRef<number>(-1);
  const sliderPillRef = useRef<HTMLDivElement | null>(null);
  const curTimeRef = useRef<HTMLSpanElement | null>(null);
  const dragSeekRef = useRef<number | null>(null);
  const vvolRef = useRef<HTMLDivElement | null>(null);
  const vvolFillRef = useRef<HTMLDivElement | null>(null);
  const volDraggingRef = useRef<boolean>(false);
  const volDragValRef = useRef<number>(muted ? 0 : volume);
  const latestCurrentTimeRef = useRef<number>(currentTime);
  latestCurrentTimeRef.current = currentTime;

  useEffect(() => {
    if (!open || !track) return;
    let raf = 0;
    const total = duration || track.duration || 1;
    let lastRaw =
      audioEl && !Number.isNaN(audioEl.currentTime)
        ? audioEl.currentTime
        : latestCurrentTimeRef.current;
    let anchorPerf = performance.now();
    let anchorPos = lastRaw;
    let lastUiSec = -1;

    const applyDom = (pos: number) => {
      const clamped = Math.max(0, Math.min(total, pos));
      const ratio = clamped / total;
      if (sliderPillRef.current) {
        sliderPillRef.current.style.setProperty('--sp-prog', ratio.toFixed(5));
      }
      const secInt = Math.floor(clamped);
      if (curTimeRef.current && secInt !== lastUiSec) {
        lastUiSec = secInt;
        curTimeRef.current.textContent = fmt(clamped);
      }
    };

    const tick = (nowPerf: number) => {
      if (dragSeekRef.current !== null) {
        applyDom(dragSeekRef.current);
      } else {
        const raw =
          audioEl && !Number.isNaN(audioEl.currentTime)
            ? audioEl.currentTime
            : latestCurrentTimeRef.current;
        if (Math.abs(raw - lastRaw) > 0.001) {
          lastRaw = raw;
          anchorPos = raw;
          anchorPerf = nowPerf;
        }
        const pos =
          isPlaying && audioEl && !audioEl.paused
            ? anchorPos + Math.max(0, (nowPerf - anchorPerf) / 1000)
            : raw;
        applyDom(pos);
      }
      if (isPlaying || dragSeekRef.current !== null) {
        raf = requestAnimationFrame(tick);
      }
    };

    tick(performance.now());
    if (isPlaying) {
      raf = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(raf);
  }, [open, track?.uid, audioEl, isPlaying, duration, isPlaying ? 0 : currentTime]);

  useEffect(() => {
    const onFs = () => setIsBrowserFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  // Completely reset DOM & spring maps whenever track or lyrics change (prevents stale detached refs!)
  useEffect(() => {
    springsRef.current.clear();
    letterDomRef.current.clear();
    wordDomRef.current.clear();
    lineDomRef.current.clear();
    lastScrolledIdxRef.current = -1;
  }, [lyrics, track?.uid]);

  // Flatten lyrics into SP Lyrics sequence: 3-dot interludes + lead lines + background vocal lines (бэки)
  const flatLines = useMemo<FlatRenderableLine[]>(() => {
    if (!lyrics || !lyrics.lines.length) return [];
    if (!lyrics.synced) {
      return lyrics.lines.map((ln, idx) => ({
        key: `static-${idx}`,
        start: 0,
        end: 0,
        text: ln.text,
        opposite: false,
        isBg: false,
        isDots: false,
        words: [],
        seekTime: 0,
      }));
    }

    const out: FlatRenderableLine[] = [];
    const src = lyrics.lines;

    const makeDots = (s: number, e: number, opp: boolean, tag: string): FlatRenderableLine => {
      const span = Math.max(0.6, e - s - 0.45);
      const third = span / 3;
      return {
        key: `dots-${tag}`,
        start: s,
        end: e,
        text: '•••',
        opposite: opp,
        isBg: false,
        isDots: true,
        seekTime: e,
        words: [
          { text: '•', start: s, end: s + third },
          { text: '•', start: s + third, end: s + third * 2 },
          { text: '•', start: s + third * 2, end: s + span },
        ],
      };
    };

    if (src[0].time >= 3.0) {
      out.push(makeDots(0, src[0].time, !!src[0].opposite, 'intro'));
    }

    for (let i = 0; i < src.length; i++) {
      const ln = src[i];
      const lStart = ln.time;
      const lEnd = ln.end_time ?? (src[i + 1]?.time ?? lStart + 4);
      const opp = !!ln.opposite;

      out.push({
        key: `lead-${i}`,
        start: lStart,
        end: lEnd,
        text: ln.text,
        opposite: opp,
        isBg: false,
        isDots: false,
        words: ln.words || [],
        seekTime: lStart,
      });

      if (ln.background && ln.background.length > 0) {
        ln.background.forEach((bg, bi) => {
          out.push({
            key: `bg-${i}-${bi}`,
            start: bg.time,
            end: bg.end_time,
            text: bg.text,
            opposite: opp,
            isBg: true,
            isDots: false,
            words: bg.words || [],
            seekTime: bg.time,
          });
        });
      }

      const next = src[i + 1];
      const maxEndHere = Math.max(
        lEnd,
        ...(ln.background?.map((b) => b.end_time) || [lEnd])
      );
      if (next && next.time - maxEndHere >= 3.2) {
        out.push(makeDots(maxEndHere, next.time, !!next.opposite, `gap-${i}`));
      }
    }

    return out;
  }, [lyrics]);

  const hasDuet = useMemo(() => flatLines.some((l) => l.opposite), [flatLines]);
  const hasLyricsContent = flatLines.length > 0;
  // Automatically center the player when track has no lyrics!
  const effectiveShowLyrics = showLyrics && (loading || hasLyricsContent);

  // ── 1:1 Authentic SP Lyrics (SpicyRenderer) 60-120fps CubicSpline + Spring + Neighbor-Letter Ripple ──
  useEffect(() => {
    if (!open || !effectiveShowLyrics || !lyrics?.synced || !flatLines.length) return;
    let raf = 0;
    let lastFrame = performance.now();
    // Sub-millisecond interpolated playback clock (eliminates 20-50ms HTMLAudio currentTime stutter!)
    let smoothClock =
      audioEl && !Number.isNaN(audioEl.currentTime) ? audioEl.currentTime : currentTime;
    let lastAudioRaw = smoothClock;

    const getBundle = (key: string, letterCount: number): WordSpringBundle => {
      let b = springsRef.current.get(key);
      if (!b) {
        b = {
          scale: new SpicySpring(WordScaleSpline.at(0), SP_WORD_PARAMS.scaleF, SP_WORD_PARAMS.scaleD),
          y: new SpicySpring(WordYOffsetSpline.at(0), SP_WORD_PARAMS.yF, SP_WORD_PARAMS.yD),
          glow: new SpicySpring(GlowSpline.at(0), SP_WORD_PARAMS.glowF, SP_WORD_PARAMS.glowD),
          letterSprings:
            letterCount > 0
              ? Array.from({ length: letterCount }, () => ({
                  scale: new SpicySpring(
                    LetterScaleSpline.at(0),
                    SP_LETTER_PARAMS.scaleF,
                    SP_LETTER_PARAMS.scaleD
                  ),
                  y: new SpicySpring(
                    LetterYOffsetSpline.at(0),
                    SP_LETTER_PARAMS.yF,
                    SP_LETTER_PARAMS.yD
                  ),
                  glow: new SpicySpring(
                    GlowSpline.at(0),
                    SP_LETTER_PARAMS.glowF,
                    SP_LETTER_PARAMS.glowD
                  ),
                }))
              : undefined,
        };
        springsRef.current.set(key, b);
      }
      return b;
    };

    const tick = (nowPerf: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastFrame) / 1000));
      lastFrame = nowPerf;
      const rawPos =
        audioEl && !Number.isNaN(audioEl.currentTime) ? audioEl.currentTime : currentTime;

      if (isPlaying) {
        // Advance smoothly at full 60-144Hz monitor refresh rate, gently nudging toward audio clock
        if (Math.abs(rawPos - smoothClock) > 0.25) {
          smoothClock = rawPos;
        } else {
          smoothClock += dt;
          if (rawPos !== lastAudioRaw) {
            smoothClock += (rawPos - smoothClock) * 0.28;
          }
        }
      } else {
        smoothClock = rawPos;
      }
      lastAudioRaw = rawPos;
      const pos = isPlaying ? smoothClock + 0.05 : smoothClock;

      // Primary active lead/dot line for blur & smooth centered scrolling
      let focusIdx = -1;
      for (let i = 0; i < flatLines.length; i++) {
        const fl = flatLines[i];
        if (fl.isBg) continue;
        if (pos >= fl.start && pos < fl.end + 0.16) {
          focusIdx = i;
        } else if (pos >= fl.start) {
          if (focusIdx === -1 || !flatLines[focusIdx] || pos >= flatLines[focusIdx].end + 0.16) {
            focusIdx = i;
          }
        }
      }

      if (focusIdx >= 0 && focusIdx !== lastScrolledIdxRef.current && !userScrolling) {
        lastScrolledIdxRef.current = focusIdx;
        const container = scrollRef.current;
        const targetEl = lineDomRef.current.get(focusIdx);
        if (container && targetEl) {
          const top =
            targetEl.offsetTop - container.clientHeight * 0.43 + targetEl.clientHeight * 0.5;
          container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }
      }

      const anchor = focusIdx >= 0 ? focusIdx : 0;

      for (let li = 0; li < flatLines.length; li++) {
        const fl = flatLines[li];
        const lineEl = lineDomRef.current.get(li);
        if (!lineEl) continue;

        const state: 'NotSung' | 'Active' | 'Sung' =
          pos < fl.start ? 'NotSung' : pos >= fl.end ? 'Sung' : 'Active';

        lineEl.classList.toggle('Active', state === 'Active');
        lineEl.classList.toggle('NotSung', state === 'NotSung');
        lineEl.classList.toggle('Sung', state === 'Sung');

        if (fl.isDots) {
          lineEl.classList.toggle(
            'pre-hidden',
            state === 'NotSung' || (state === 'Active' && pos > fl.end - 0.42)
          );
        }

        // Refined SP Lyrics distance blur: immediate ±1 lines stay crisp like reference, blur grows smoothly from ±2
        const dist = fl.isBg ? Math.max(0, Math.abs(li - 1 - anchor)) : Math.abs(li - anchor);
        const blurPx =
          state === 'Active' || dist <= 1 ? 0 : Math.min((dist - 1) * 1.15, 5.6);
        lineEl.style.setProperty('--BlurAmount', `${blurPx.toFixed(2)}px`);

        // Animate every word & letter smoothly on Active + surrounding 3 lines (and enforce monotonic completion!)
        if (Math.abs(li - anchor) <= 3 || state === 'Active') {
          const trackKeyPrefix = track?.uid || 't';
          for (let wi = 0; wi < fl.words.length; wi++) {
            const w = fl.words[wi];
            const wKey = `${trackKeyPrefix}:${fl.key}:${wi}`;
            const wEl = wordDomRef.current.get(wKey);
            if (!wEl) continue;

            // Enforce monotonic completion: if a later word in the same line has already started,
            // this word MUST be considered Sung so no earlier word can ever stay stuck gray!
            const nextWord = fl.words[wi + 1];
            const forcedSung =
              state === 'Sung' || (nextWord && pos >= nextWord.start && pos >= w.start);

            const wState: 'NotSung' | 'Active' | 'Sung' = forcedSung
              ? 'Sung'
              : pos < w.start
              ? 'NotSung'
              : pos >= w.end
              ? 'Sung'
              : 'Active';

            const span = Math.max(0.06, w.end - w.start);
            const prog =
              wState === 'Active'
                ? Math.max(0, Math.min(1, (pos - w.start) / span))
                : wState === 'Sung'
                ? 1
                : 0;

            if (fl.isDots) {
              const bundle = getBundle(wKey, 0);
              const dScale = bundle.scale.step(dt, DotScaleSpline.at(prog));
              const dY = bundle.y.step(dt, DotYOffsetSpline.at(prog));
              const dOp = bundle.glow.step(dt, DotOpacitySpline.at(prog));
              wEl.style.opacity = Math.max(0.22, Math.min(1, dOp)).toFixed(2);
              wEl.style.scale = dScale.toFixed(3);
              wEl.style.transform = `translate3d(0, ${(dY * 44).toFixed(2)}px, 0)`;
              continue;
            }

            const rawLetters = letterDomRef.current.get(wKey);
            const letters = rawLetters ? rawLetters.filter((el) => el && el.isConnected) : null;
            const bundle = getBundle(wKey, letters ? letters.length : 0);

            if (letters && letters.length > 0 && bundle.letterSprings) {
              // ── Velvety Wide Multi-Letter Wave (flows seamlessly across 2-3 letters at once like SP Lyrics!) ──
              const count = letters.length;
              const isSustained = span >= 0.68;
              const ampScale = isSustained ? 1.0 : 0.45;
              const ampY = isSustained ? 1.0 : 0.55;
              const ampGlow = isSustained ? 1.0 : 0.65;

              // Spread the illumination front across ~2.55 letters for ultra-silky gradient flow
              const waveSpread = Math.min(2.55, Math.max(1.65, count * 0.42));
              const cursor = prog * (count + waveSpread * 0.55);
              const activeLetterIdx =
                wState === 'Active' ? Math.max(0, Math.min(count - 1, Math.floor(prog * count))) : -1;
              const activeFrac = activeLetterIdx >= 0 ? prog * count - activeLetterIdx : 0;

              const baseScale = LetterScaleSpline.at(0);
              const baseY = LetterYOffsetSpline.at(0);
              const baseGlow = GlowSpline.at(0);

              for (let o = 0; o < count; o++) {
                const lEl = letters[o];
                const ls = bundle.letterSprings[o];
                if (!ls) continue;

                // Wide overlapping smooth fill per letter [0..1]
                let lFill = 0;
                if (wState === 'Sung') {
                  lFill = 1;
                } else if (wState === 'Active') {
                  const rawFill = (cursor - o + waveSpread * 0.2) / waveSpread;
                  const clamped = Math.max(0, Math.min(1, rawFill));
                  // Smoothstep S-curve for buttery perceptual ease
                  lFill = clamped * clamped * (3 - 2 * clamped);
                }

                let tgtScale = wState === 'Sung' ? LetterScaleSpline.at(1) : baseScale;
                let tgtY = wState === 'Sung' ? LetterYOffsetSpline.at(1) : baseY;
                let tgtGlow = wState === 'Sung' ? GlowSpline.at(1) : baseGlow;

                if (wState === 'Active') {
                  const peakScale = 1 + (LetterScaleSpline.at(sinEaseOut(activeFrac)) - 1) * ampScale;
                  const peakY = LetterYOffsetSpline.at(activeFrac) * ampY;
                  const peakGlow = GlowSpline.at(activeFrac) * ampGlow;

                  const lDist = Math.abs(o - (prog * count - 0.25));
                  const mWave = Math.max(0, 1 / (1 + Math.pow(lDist, 2.2)));
                  const hWave = Math.max(0, 1 / (1 + lDist * 0.78));

                  tgtScale = baseScale + (peakScale - baseScale) * mWave;
                  tgtY = baseY + (peakY - baseY) * mWave;
                  tgtGlow = baseGlow + (peakGlow - baseGlow) * hWave;
                }

                const sVal = ls.scale.step(dt, tgtScale);
                const yVal = ls.y.step(dt, tgtY);
                const gVal = ls.glow.step(dt, tgtGlow);

                // Wide velvety gradient sweep (-44% -> 118%) matching 54% CSS feather band
                const gp =
                  wState === 'NotSung'
                    ? -44
                    : wState === 'Sung'
                    ? 118
                    : -44 + 162 * lFill;

                lEl.style.setProperty('--gradient-position', `${gp.toFixed(1)}%`);
                lEl.style.scale = sVal.toFixed(3);
                lEl.style.transform = `translate3d(0, calc(var(--DefaultLyricsSize) * ${yVal.toFixed(4)}), 0)`;
                // Balanced luminous glow
                const baseSungGlow = wState === 'Sung' ? 0.38 : 0;
                const effGlow = Math.max(baseSungGlow, gVal * 1.12);
                lEl.style.setProperty('--ts-blur', `${(6 + 16 * effGlow).toFixed(1)}px`);
                lEl.style.setProperty('--ts-op', `${Math.min(88, effGlow * 94).toFixed(1)}%`);
              }

              wEl.style.scale = '1';
              wEl.style.transform = 'none';
            } else {
              // Single-character words / fallback
              const targetScale = WordScaleSpline.at(prog);
              const targetY = WordYOffsetSpline.at(prog);
              const targetGlow = wState === 'Active' ? GlowSpline.at(prog) : 0;

              const curScale = bundle.scale.step(dt, targetScale);
              const curY = bundle.y.step(dt, targetY);
              const curGlow = bundle.glow.step(dt, targetGlow);

              const gp =
                wState === 'NotSung' ? -44 : wState === 'Sung' ? 118 : -44 + 162 * prog;

              wEl.style.scale = curScale.toFixed(3);
              wEl.style.transform = `translate3d(0, calc(var(--DefaultLyricsSize) * ${curY.toFixed(4)}), 0)`;
              wEl.style.setProperty('--gradient-position', `${gp.toFixed(1)}%`);
              const effWordGlow = Math.max(wState === 'Sung' ? 0.36 : 0, curGlow * 1.12);
              wEl.style.setProperty('--ts-blur', `${(6 + 15 * effWordGlow).toFixed(1)}px`);
              wEl.style.setProperty('--ts-op', `${Math.min(86, effWordGlow * 92).toFixed(1)}%`);
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, effectiveShowLyrics, lyrics, flatLines, audioEl, currentTime, isPlaying, userScrolling, track?.uid]);

  const handleManualScroll = () => {
    setUserScrolling(true);
    window.clearTimeout(userScrollTimerRef.current);
    userScrollTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 1500);
  };

  const toggleBrowserFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      hostRef.current?.requestFullscreen().catch(() => {});
    }
  };

  const safeDur = duration || track?.duration || 1;
  const seekRatio = Math.max(0, Math.min(1, currentTime / safeDur));
  const volRatio = muted ? 0 : volume;

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          ref={hostRef}
          key="sp-overlay-host"
          initial={{ opacity: 0, y: 42, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 36, scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 290, damping: 30, mass: 0.9 }}
          className={`sp-host ${effectiveShowLyrics ? 'with-lyrics' : 'cinema-only'} ${
            coverRight ? 'cover-right' : 'cover-left'
          }`}
          role="dialog"
          aria-label={tr('Полноэкранный плеер Volna', 'Volna Fullscreen Player', 'Повноекранний плеєр Volna')}
        >
          {/* Real Kawarp WebGL Multi-Pass Fluid Shader Background */}
          <KawarpCanvas coverUrl={track.cover_url} isPlaying={isPlaying} />

          {/* Top-Right Liquid Glass ViewControls */}
          <motion.div
            className="sp-view-controls"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, duration: 0.3 }}
          >
            <motion.button
              type="button"
              whileHover={hasLyricsContent ? { scale: 1.07 } : undefined}
              whileTap={hasLyricsContent ? { scale: 0.92 } : undefined}
              disabled={!loading && !hasLyricsContent}
              className={`sp-vctrl ${effectiveShowLyrics ? 'active' : ''}`}
              onClick={onToggleShowLyrics}
              title={
                !loading && !hasLyricsContent
                  ? tr('У этого трека нет текста', 'No lyrics for this track', 'У цього треку немає тексту')
                  : effectiveShowLyrics
                  ? tr('Скрыть текст (только обложка)', 'Hide lyrics (artwork only)', 'Приховати текст (лише обкладинка)')
                  : tr('Показать текст песни', 'Show lyrics', 'Показати текст пісні')
              }
            >
              <MdIcon name="lyrics" size={19} />
            </motion.button>

            <AnimatePresence>
              {effectiveShowLyrics && (
                <motion.button
                  key="swap-side"
                  type="button"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.92 }}
                  className="sp-vctrl sp-desktop-only"
                  onClick={() => setCoverRight((v) => !v)}
                  title={tr(
                    'Поменять сторону обложки и текста',
                    'Swap cover and lyrics side',
                    'Поміняти місцями обкладинку і текст'
                  )}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="19"
                    height="19"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <rect x={coverRight ? '13' : '6'} y="9" width="5" height="6" rx="1.2" />
                    <path d="M11 12h2" />
                  </svg>
                </motion.button>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.92 }}
              className="sp-vctrl sp-desktop-only"
              onClick={toggleBrowserFullscreen}
              title={
                isBrowserFs
                  ? tr('Выйти из полного экрана', 'Exit fullscreen', 'Вийти з повного екрана')
                  : tr('На весь экран (F11)', 'Fullscreen (F11)', 'На весь екран (F11)')
              }
            >
              <svg
                viewBox="0 0 24 24"
                width="19"
                height="19"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {isBrowserFs ? (
                  <>
                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                  </>
                ) : (
                  <>
                    <path d="M3 8V5a2 2 0 0 1 2-2h3" />
                    <path d="M16 3h3a2 2 0 0 1 2 2v3" />
                    <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
                    <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
                  </>
                )}
              </svg>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.92 }}
              className="sp-vctrl"
              onClick={onClose}
              title={tr('Свернуть (Esc)', 'Minimize (Esc)', 'Згорнути (Esc)')}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </motion.button>
          </motion.div>

          {/* Balanced Centered Split Stage — Silk-smooth glide between Lyrics & Centered Cinema! */}
          <div className="sp-content-box">
            <motion.div
              layout
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="sp-nowbar"
            >
              <motion.div
                layout
                className={`sp-artwork-box ${isPlaying ? 'playing' : 'paused'}`}
                animate={{ scale: isPlaying ? 1 : 0.92 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              >
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={track.uid}
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    className="sp-artwork-inner"
                  >
                    {track.cover_url ? (
                      <img src={track.cover_url} alt={track.title} />
                    ) : (
                      <MdIcon name="note" size={76} />
                    )}
                  </motion.div>
                </AnimatePresence>

                {/* Authentic SP Lyrics Hover Overlay directly inside Artwork! */}
                <div className="sp-art-overlay">
                  {/* Top-Right Like & Repeat/Shuffle quick pills */}
                  <div className="sp-art-top">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className={`sp-art-pill ${isLiked ? 'liked' : ''}`}
                      onClick={onToggleLike}
                      title={tr('Мне нравится', 'Like', 'Мені подобається')}
                    >
                      <MdIcon name="heart" size={18} />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className={`sp-art-pill ${repeatOne ? 'liked' : ''}`}
                      onClick={onToggleRepeat}
                      title={tr('Повтор трека', 'Repeat track', 'Повтор треку')}
                    >
                      <MdIcon name="repeat" size={18} />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className="sp-art-pill"
                      onClick={onShuffle}
                      title={tr('Перемешать', 'Shuffle', 'Перемішати')}
                    >
                      <MdIcon name="shuffle" size={18} />
                    </motion.button>
                  </div>

                  {/* Right-side Vertical Glass Volume Pill (GPU 120fps pointer drag) */}
                  <div
                    ref={vvolRef}
                    className="sp-art-vvol"
                    title={tr(
                      'Громкость (двойной клик — без звука)',
                      'Volume (double-click to mute)',
                      'Гучність (подвійний клік — без звуку)'
                    )}
                    onDoubleClick={onToggleMute}
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === 'mouse') return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      volDraggingRef.current = true;
                      const r = e.currentTarget.getBoundingClientRect();
                      const pct = r.height > 0 ? Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) : volRatio;
                      volDragValRef.current = pct;
                      vvolFillRef.current?.style.setProperty('--sp-vol', pct.toFixed(4));
                      if (audioEl) {
                        audioEl.muted = false;
                        audioEl.volume = pct;
                      }
                    }}
                    onPointerMove={(e) => {
                      if (!volDraggingRef.current) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      if (r.height <= 0) return;
                      const pct = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
                      volDragValRef.current = pct;
                      vvolFillRef.current?.style.setProperty('--sp-vol', pct.toFixed(4));
                      if (audioEl) {
                        audioEl.muted = false;
                        audioEl.volume = pct;
                      }
                    }}
                    onPointerUp={(e) => {
                      if (!volDraggingRef.current) return;
                      volDraggingRef.current = false;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      onVolumeChange(volDragValRef.current);
                    }}
                    onPointerCancel={() => {
                      volDraggingRef.current = false;
                    }}
                  >
                    <div
                      ref={vvolFillRef}
                      className="sp-art-vvol-fill"
                      style={{ '--sp-vol': volRatio.toFixed(4) } as React.CSSProperties}
                    />
                  </div>

                  {/* Bottom Center Transport: Prev / Play-Pause / Next */}
                  <div className="sp-art-transport">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className="sp-art-btn"
                      onClick={onPrev}
                      title={tr('Предыдущий', 'Previous', 'Попередній')}
                    >
                      <MdIcon name="prev" size={32} />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className="sp-art-btn play"
                      onClick={onTogglePlay}
                      title={
                        isPlaying
                          ? tr('Пауза', 'Pause', 'Пауза')
                          : tr('Воспроизвести', 'Play', 'Відтворити')
                      }
                    >
                      <MdIcon name={isPlaying ? 'pause' : 'play'} size={42} />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.88 }}
                      className="sp-art-btn"
                      onClick={onNext}
                      title={tr('Следующий', 'Next', 'Наступний')}
                    >
                      <MdIcon name="next" size={32} />
                    </motion.button>
                  </div>
                </div>
              </motion.div>

              {/* Liquid Glass Pill Timeline — Right Under Artwork (GPU 120fps pointer drag) */}
              <div className="sp-timeline">
                <span ref={curTimeRef} className="sp-time">{fmt(currentTime)}</span>
                <div
                  ref={sliderPillRef}
                  className="sp-slider-pill"
                  role="slider"
                  tabIndex={0}
                  aria-label={tr('Позиция трека', 'Track position', 'Позиція треку')}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(safeDur)}
                  aria-valuenow={Math.round(currentTime)}
                  style={{ '--sp-prog': seekRatio.toFixed(5) } as React.CSSProperties}
                  onPointerDown={(e) => {
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    e.currentTarget.classList.add('dragging');
                    const r = e.currentTarget.getBoundingClientRect();
                    const pct = r.width > 0 ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : 0;
                    const sec = pct * safeDur;
                    dragSeekRef.current = sec;
                    e.currentTarget.style.setProperty('--sp-prog', pct.toFixed(5));
                    if (curTimeRef.current) curTimeRef.current.textContent = fmt(sec);
                  }}
                  onPointerMove={(e) => {
                    if (dragSeekRef.current === null) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    if (r.width <= 0) return;
                    const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                    const sec = pct * safeDur;
                    dragSeekRef.current = sec;
                    e.currentTarget.style.setProperty('--sp-prog', pct.toFixed(5));
                    if (curTimeRef.current) curTimeRef.current.textContent = fmt(sec);
                  }}
                  onPointerUp={(e) => {
                    if (dragSeekRef.current === null) return;
                    const finalSec = dragSeekRef.current;
                    dragSeekRef.current = null;
                    e.currentTarget.classList.remove('dragging');
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    onSeek(finalSec);
                  }}
                  onPointerCancel={(e) => {
                    dragSeekRef.current = null;
                    e.currentTarget.classList.remove('dragging');
                  }}
                />
                <span className="sp-time">{fmt(safeDur)}</span>
              </div>

              {/* Centered Track Title & Artist */}
              <div className="sp-meta-block centered">
                <div className="sp-song-title" title={track.title}>
                  {track.title}
                </div>
                <div className="sp-song-artist centered">
                  <ArtistLinks
                    artist={track.artist}
                    artistId={track.artist_id}
                    extraArtists={track.extra?.artists}
                    linkClassName={onSelectArtist ? 'clickable' : ''}
                    onSelectArtist={
                      onSelectArtist
                        ? (name, id) => {
                            onClose();
                            onSelectArtist(name, id);
                          }
                        : undefined
                    }
                  />
                </div>
              </div>

              <button
                type="button"
                className="sp-mobile-miniplay"
                onClick={onTogglePlay}
                aria-label={
                  isPlaying
                    ? tr('Пауза', 'Pause', 'Пауза')
                    : tr('Воспроизвести', 'Play', 'Відтворити')
                }
              >
                <MdIcon name={isPlaying ? 'pause' : 'play'} size={20} />
              </button>

              <div className="sp-mobile-controls">
                <button
                  type="button"
                  className="sp-mob-btn sm"
                  onClick={onShuffle}
                  aria-label={tr('Перемешать', 'Shuffle', 'Перемішати')}
                >
                  <MdIcon name="shuffle" size={20} />
                </button>
                <button
                  type="button"
                  className="sp-mob-btn"
                  onClick={onPrev}
                  aria-label={tr('Предыдущий', 'Previous', 'Попередній')}
                >
                  <MdIcon name="prev" size={28} />
                </button>
                <button
                  type="button"
                  className="sp-mob-play"
                  onClick={onTogglePlay}
                  aria-label={
                    isPlaying
                      ? tr('Пауза', 'Pause', 'Пауза')
                      : tr('Воспроизвести', 'Play', 'Відтворити')
                  }
                >
                  <MdIcon name={isPlaying ? 'pause' : 'play'} size={30} />
                </button>
                <button
                  type="button"
                  className="sp-mob-btn"
                  onClick={onNext}
                  aria-label={tr('Следующий', 'Next', 'Наступний')}
                >
                  <MdIcon name="next" size={28} />
                </button>
                <button
                  type="button"
                  className={`sp-mob-btn sm ${isLiked ? 'liked' : ''}`}
                  onClick={onToggleLike}
                  aria-label={tr('Мне нравится', 'Like', 'Мені подобається')}
                >
                  <MdIcon name="heart" size={22} />
                </button>
              </div>
            </motion.div>

            {/* SP Lyrics Stage — popLayout exits smoothly out of flex flow so NowBar glides effortlessly to center! */}
            <AnimatePresence mode="popLayout">
              {effectiveShowLyrics && (
                <motion.div
                  key="sp-lyrics-col"
                  layout
                  initial={{ opacity: 0, x: coverRight ? -42 : 42, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: coverRight ? -42 : 42, scale: 0.97 }}
                  transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                  className="sp-lyrics-stage"
                >
                  <div
                    ref={scrollRef}
                    className={`sp-lyrics-scroll ${userScrolling ? 'HideLineBlur' : ''} ${
                      hasDuet ? 'HasDuetLines' : ''
                    }`}
                    onWheel={handleManualScroll}
                    onTouchMove={handleManualScroll}
                  >
                    {loading ? (
                      <div className="sp-loader-box">
                        <div className="sp-dot-loader" />
                      </div>
                    ) : !flatLines.length ? (
                      <div className="sp-notice">
                        <div className="sp-notice-title">
                          {tr('Текст не найден', 'Lyrics not found', 'Текст не знайдено')}
                        </div>
                        <div className="sp-notice-sub">
                          {tr(
                            'Проверили Spicy Lyrics, Яндекс Музыку и LRCLIB — можно переключиться в чистый полноэкранный режим кнопкой сверху.',
                            'Checked Spicy Lyrics, Yandex Music, and LRCLIB — you can switch to pure artwork mode with the button above.',
                            'Перевірили Spicy Lyrics, Яндекс Музику та LRCLIB — можна переключитися в повноекранний режим обкладинки кнопкою зверху.'
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="sp-scroll-pad">
                        {flatLines.map((fl, li) => {
                          if (!lyrics?.synced) {
                            return (
                              <div key={fl.key} className="sp-line static">
                                {fl.text}
                              </div>
                            );
                          }

                          if (fl.isDots) {
                            return (
                              <div
                                key={fl.key}
                                ref={(el) => {
                                  if (el) lineDomRef.current.set(li, el);
                                  else lineDomRef.current.delete(li);
                                }}
                                className={`sp-line musical-line ${
                                  fl.opposite ? 'OppositeAligned' : ''
                                }`}
                                onClick={() => onSeek(fl.seekTime)}
                              >
                                <div className="sp-dot-group">
                                  {fl.words.map((_dw, wi) => (
                                    <span
                                      key={wi}
                                      ref={(el) => {
                                        const k = `${track.uid}:${fl.key}:${wi}`;
                                        if (el) wordDomRef.current.set(k, el);
                                        else wordDomRef.current.delete(k);
                                      }}
                                      className="sp-word dot"
                                    >
                                      •
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={`${track.uid}-${fl.key}`}
                              ref={(el) => {
                                if (el) lineDomRef.current.set(li, el);
                                else lineDomRef.current.delete(li);
                              }}
                              className={`sp-line ${fl.isBg ? 'bg-line' : ''} ${
                                fl.opposite ? 'OppositeAligned' : ''
                              }`}
                              onClick={() => {
                                setUserScrolling(false);
                                onSeek(Math.max(0, fl.seekTime - 0.12));
                              }}
                            >
                              {fl.words.map((w, wi) => {
                                const wKey = `${track.uid}:${fl.key}:${wi}`;
                                // Letter-by-letter silky wave for EVERY multi-character word!
                                const graphemes =
                                  w.text.length >= 2 && w.text.length <= 24
                                    ? splitGraphemes(w.text)
                                    : null;
                                const nextWordObj = fl.words[wi + 1];
                                const needTrailingSpace =
                                  wi < fl.words.length - 1 &&
                                  (!w.part ||
                                    (!!nextWordObj &&
                                      nextWordObj.text.startsWith("'") &&
                                      !w.text.endsWith("'")));

                                return (
                                  <React.Fragment key={wi}>
                                    {graphemes ? (
                                      <span
                                        ref={(el) => {
                                          if (el) {
                                            wordDomRef.current.set(wKey, el);
                                          } else {
                                            wordDomRef.current.delete(wKey);
                                            letterDomRef.current.delete(wKey);
                                          }
                                        }}
                                        className={`sp-letter-group ${
                                          needTrailingSpace ? 'space-after' : ''
                                        }`}
                                      >
                                        {graphemes.map((ch, ci) => (
                                          <span
                                            key={ci}
                                            ref={(el) => {
                                              if (el) {
                                                const arr = letterDomRef.current.get(wKey) || [];
                                                arr[ci] = el;
                                                letterDomRef.current.set(wKey, arr);
                                              }
                                            }}
                                            className="sp-letter"
                                          >
                                            {ch}
                                          </span>
                                        ))}
                                      </span>
                                    ) : (
                                      <span
                                        ref={(el) => {
                                          if (el) wordDomRef.current.set(wKey, el);
                                          else wordDomRef.current.delete(wKey);
                                        }}
                                        className={`sp-word ${
                                          needTrailingSpace ? 'space-after' : ''
                                        }`}
                                      >
                                        {w.text}
                                      </span>
                                    )}
                                  </React.Fragment>
                                );
                              })}
                            </div>
                          );
                        })}

                        {lyrics?.source && (
                          <div className="sp-provider-footer">
                            {tr('Текст:', 'Lyrics:', 'Текст:')} {lyrics.source}
                            {lyrics.word_synced ? ' • Word-by-Word' : ''}
                            {hasDuet ? ` • ${tr('Дуэт', 'Duet', 'Дует')}` : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
