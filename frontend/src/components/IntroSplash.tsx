import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, setStoredToken } from '../api';
import { type Lang, useLang, useTr } from '../i18n';
import type { OnboardingArtist, ServicesMap, UserProfile } from '../types';
import { MdIcon } from './MdIcon';

const PHRASES_BY_LANG: Record<Lang, string[]> = {
  ru: [
    'Ловим твою идеальную волну…',
    'Разогреваем сабвуферы…',
    'Собираем твою коллекцию треков…',
    'Подбираем правильный ритм…',
    'Проверяем свежие релизы…',
    'Синхронизируем любимую музыку…',
    'Полируем каждую ноту во FLAC…',
    'Заряжаем атмосферу…',
    'Настраиваем кристальный звук…',
    'Подтягиваем тексты песен…',
    'Подключаем бесконечный поток…',
    'Ищем те самые скрытые хиты…',
    'Смешиваем жанры по настроению…',
    'Убираем лишний шум…',
    'Греем ламповое звучание…',
    'Готовим персональный микс…',
    'Подкручиваем частоту вайба…',
    'Загружаем любимых артистов…',
    'Склеиваем плавные переходы…',
    'Находим треки под твой момент…',
    'Открываем музыкальную вселенную…',
    'Разгоняем плеер на полную…',
    'Запоминаем твои музыкальные вкусы…',
    'Выводим звук на максимум…',
  ],
  en: [
    'Catching your perfect wave…',
    'Warming up the subwoofers…',
    'Gathering your music collection…',
    'Dialing in the right rhythm…',
    'Checking fresh new releases…',
    'Syncing your favorite tracks…',
    'Polishing every note in FLAC…',
    'Charging the atmosphere…',
    'Tuning crystal-clear sound…',
    'Preloading synced lyrics…',
    'Connecting the endless stream…',
    'Hunting down hidden gems…',
    'Blending genres for your mood…',
    'Clearing out the static…',
    'Warming up the soundstage…',
    'Mixing your personal soundtrack…',
    'Locking into your frequency…',
    'Fetching your top artists…',
    'Smoothing every transition…',
    'Finding tracks for your moment…',
    'Opening your music universe…',
    'Spinning the engine up…',
    'Learning your taste profile…',
    'Turning quality up to max…',
  ],
  uk: [
    'Ловимо твою ідеальну хвилю…',
    'Розігріваємо сабвуфери…',
    'Збираємо твою колекцію треків…',
    'Підбираємо правильний ритм…',
    'Перевіряємо свіжі релізи…',
    'Синхронізуємо улюблену музику…',
    'Поліруємо кожну ноту у FLAC…',
    'Заряджаємо атмосферу…',
    'Налаштовуємо кришталевий звук…',
    'Підтягуємо тексти пісень…',
    'Підключаємо нескінченний потік…',
    'Шукаємо ті самі приховані хіти…',
    'Змішуємо жанри під настрій…',
    'Прибираємо зайвий шум…',
    'Гріємо тепле звучання…',
    'Готуємо персональний мікс…',
    'Підкручуємо частоту вайбу…',
    'Завантажуємо улюблених виконавців…',
    'Згладжуємо всі переходи…',
    'Знаходимо треки під твій момент…',
    'Відкриваємо музичний всесвіт…',
    'Розганяємо плеєр на повну…',
    'Запамʼятовуємо твої смаки…',
    'Виводимо якість на максимум…',
  ],
};

function pickShuffledPhrases(lang: Lang): string[] {
  const arr = [...PHRASES_BY_LANG[lang]];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export type SplashMode = 'loading' | 'auth' | 'verify_email' | 'onboarding';

interface IntroSplashProps {
  visible: boolean;
  mode: SplashMode;
  readyToFinish: boolean;
  initialPendingEmail?: { email: string; pendingToken: string } | null;
  onFinish: () => void;
  onAuthComplete: (user: UserProfile, token: string, services?: ServicesMap) => void;
  onOnboardingDone: (artists: OnboardingArtist[]) => Promise<void> | void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({
  visible,
  mode,
  readyToFinish,
  initialPendingEmail,
  onFinish,
  onAuthComplete,
  onOnboardingDone,
}) => {
  const lang = useLang();
  const tr = useTr();
  const [phase, setPhase] = useState<0 | 1 | 2>(0);
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const phrases = useMemo(() => pickShuffledPhrases(lang), [visible, lang]);

  // Auth / Verify / 2FA state inside Splash
  const [authTab, setAuthTab] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [availMsg, setAvailMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const [pendingVerify, setPendingVerify] = useState<{
    email: string;
    pendingToken: string;
  } | null>(null);
  const [twoFaChallenge, setTwoFaChallenge] = useState<{
    emailMasked: string;
    challengeToken: string;
  } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');

  // Spotify-style Artist Picker state
  const [artistQuery, setArtistQuery] = useState('');
  const [artistsList, setArtistsList] = useState<OnboardingArtist[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<OnboardingArtist[]>([]);
  const [loadingArtists, setLoadingArtists] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  useEffect(() => {
    if (initialPendingEmail) {
      setPendingVerify(initialPendingEmail);
    }
  }, [initialPendingEmail]);

  useEffect(() => {
    if (!visible) return;
    setPhase(0);
    setMinDelayDone(false);
    setPhraseIdx(Math.floor(Math.random() * phrases.length));
    const t1 = window.setTimeout(() => setPhase(1), 480);
    const t2 = window.setTimeout(() => setPhase(2), 950);
    const tMin = window.setTimeout(() => setMinDelayDone(true), 1650);
    const rot = window.setInterval(() => {
      setPhraseIdx((prev) => {
        if (phrases.length <= 1) return 0;
        let next = Math.floor(Math.random() * phrases.length);
        if (next === prev) next = (prev + 1) % phrases.length;
        return next;
      });
    }, 1150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tMin);
      window.clearInterval(rot);
    };
  }, [visible, phrases.length]);

  // Finish loading splash ONLY when real preloading is ready AND intro minimum time elapsed
  useEffect(() => {
    if (visible && mode === 'loading' && minDelayDone && readyToFinish) {
      onFinishRef.current();
    }
  }, [visible, mode, minDelayDone, readyToFinish]);

  // Live @username availability check on registration
  useEffect(() => {
    if (!visible || mode !== 'auth' || authTab !== 'register') {
      setAvailMsg(null);
      return;
    }
    const clean = username.trim().replace(/^@/, '');
    if (clean.length < 3) {
      setAvailMsg(null);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const res = await api.checkUsername(clean);
        setAvailMsg({
          ok: res.available,
          text: res.available
            ? `@${res.username} ${tr('свободен', 'is available', 'вільний')}`
            : res.reason || tr('Ник занят', 'Handle is taken', 'Нік зайнятий'),
        });
      } catch {
        setAvailMsg(null);
      }
    }, 260);
    return () => window.clearTimeout(t);
  }, [visible, mode, authTab, username, tr]);

  // Poll email verification link click while waiting
  useEffect(() => {
    if (!visible || !pendingVerify) return;
    const id = window.setInterval(async () => {
      try {
        const res = await api.checkVerificationStatus(pendingVerify.pendingToken);
        if (res.verified && res.token && res.user) {
          setStoredToken(res.token);
          setPendingVerify(null);
          onAuthComplete(res.user, res.token, res.services);
        }
      } catch {
        // ignore transient errors
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [visible, pendingVerify, onAuthComplete]);

  // Load initial / searched artists when entering onboarding mode
  useEffect(() => {
    if (!visible || mode !== 'onboarding') return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      setLoadingArtists(true);
      try {
        const res = await api.getOnboardingArtists(artistQuery);
        if (!cancelled) {
          setArtistsList((prev) => {
            if (artistQuery.trim()) return res.artists;
            const seen = new Set(prev.map((a) => a.id));
            return prev.length ? [...prev, ...res.artists.filter((a) => !seen.has(a.id))] : res.artists;
          });
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingArtists(false);
      }
    }, artistQuery.trim() ? 240 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [visible, mode, artistQuery]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setAuthBusy(true);
    try {
      if (twoFaChallenge) {
        const res = await api.verify2FA(twoFaChallenge.challengeToken, twoFaCode);
        setStoredToken(res.token);
        setTwoFaChallenge(null);
        setTwoFaCode('');
        onAuthComplete(res.user, res.token, res.services);
        return;
      }

      if (authTab === 'register') {
        const res = await api.register(username, email, password, displayName);
        if (res.status === 'verify_email' && res.pending_token) {
          setPendingVerify({ email: res.email || email, pendingToken: res.pending_token });
        } else if (res.token && res.user) {
          setStoredToken(res.token);
          onAuthComplete(res.user, res.token, res.services);
        }
      } else {
        const res = await api.login(username, password);
        if (res.status === 'verify_email' && res.pending_token) {
          setPendingVerify({ email: res.email || '', pendingToken: res.pending_token });
        } else if (res.status === '2fa_required' && res.challenge_token) {
          setTwoFaChallenge({
            emailMasked: res.email_masked || '',
            challengeToken: res.challenge_token,
          });
        } else if (res.token && res.user) {
          setStoredToken(res.token);
          onAuthComplete(res.user, res.token, res.services);
        }
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : tr('Ошибка авторизации', 'Sign in error', 'Помилка авторизації')
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendVerify = async () => {
    if (!pendingVerify) return;
    setAuthError('');
    setAuthNotice('');
    try {
      const res = await api.resendVerification(pendingVerify.pendingToken, pendingVerify.email);
      if (res.already_verified) {
        const st = await api.checkVerificationStatus(pendingVerify.pendingToken);
        if (st.verified && st.token && st.user) {
          setStoredToken(st.token);
          setPendingVerify(null);
          onAuthComplete(st.user, st.token, st.services);
          return;
        }
      }
      setAuthNotice(tr('Письмо отправлено повторно', 'Verification email resent', 'Лист надіслано повторно'));
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : tr('Не удалось отправить письмо', 'Failed to resend', 'Не вдалося надіслати'));
    }
  };

  const handleResend2FA = async () => {
    if (!twoFaChallenge) return;
    setAuthError('');
    setAuthNotice('');
    try {
      await api.resend2FA(twoFaChallenge.challengeToken);
      setAuthNotice(tr('Новый код отправлен на почту', 'New code sent to your email', 'Новий код надіслано на пошту'));
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : tr('Ошибка', 'Error', 'Помилка'));
    }
  };

  const handleToggleArtist = async (ar: OnboardingArtist) => {
    const exists = selectedArtists.some((x) => x.id === ar.id);
    if (exists) {
      setSelectedArtists((prev) => prev.filter((x) => x.id !== ar.id));
      return;
    }
    setSelectedArtists((prev) => [...prev, ar]);
    try {
      const rel = await api.getRelatedOnboardingArtists(ar.id);
      if (rel.artists.length) {
        setArtistsList((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const fresh = rel.artists.filter((x) => !seen.has(x.id));
          if (!fresh.length) return prev;
          const idx = prev.findIndex((x) => x.id === ar.id);
          if (idx < 0) return [...prev, ...fresh];
          const copy = [...prev];
          copy.splice(idx + 1, 0, ...fresh.slice(0, 6));
          return copy;
        });
      }
    } catch {
      // ignore related lookup failures
    }
  };

  const handleFinishOnboarding = async (skip = false) => {
    setSavingOnboarding(true);
    try {
      await onOnboardingDone(skip ? [] : selectedArtists);
    } finally {
      setSavingOnboarding(false);
    }
  };

  const showAuthCard = mode === 'auth' || mode === 'verify_email' || Boolean(pendingVerify);
  const showOnboardingCard = mode === 'onboarding' && !pendingVerify;
  const compactLogo = showAuthCard || showOnboardingCard;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="volna-splash-overlay"
          initial={{ opacity: 1, scale: 1 }}
          exit={{
            opacity: 0,
            scale: 1.03,
            transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
          }}
        >
          <style>{`
            @keyframes volnaIntroSpin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>

          {/* Logo Header */}
          <motion.div
            animate={compactLogo ? { scale: 0.78, y: -4 } : { scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            style={{
              position: 'relative',
              height: compactLogo ? 64 : 92,
              width: 260,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <motion.svg
              width="52"
              height="52"
              viewBox="0 0 64 64"
              initial={{ y: 200, scale: 1.7, x: 0, rotate: 0 }}
              animate={
                phase === 0 && !compactLogo
                  ? { y: 0, scale: 1.7, x: 0, rotate: 0 }
                  : { y: 0, scale: 1, x: -74, rotate: -360 }
              }
              transition={
                phase === 0 && !compactLogo
                  ? { type: 'spring', stiffness: 130, damping: 14 }
                  : { duration: 0.62, ease: [0.4, 0, 0.2, 1] }
              }
              style={{ position: 'absolute' }}
            >
              <defs>
                <linearGradient id="volnaIntroStar" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="50%" stopColor="#d0bcff" />
                  <stop offset="100%" stopColor="#efb8c8" />
                </linearGradient>
              </defs>
              <path
                d="M32 2 C34 22 42 30 62 32 C42 34 34 42 32 62 C30 42 22 34 2 32 C22 30 30 22 32 2 Z"
                fill="url(#volnaIntroStar)"
              />
            </motion.svg>

            <motion.span
              initial={{ opacity: 0, x: 46 }}
              animate={phase >= 1 || compactLogo ? { opacity: 1, x: 28 } : { opacity: 0, x: 46 }}
              transition={{ duration: 0.45, delay: compactLogo ? 0 : 0.12, ease: [0.22, 1, 0.36, 1] }}
              style={{
                fontSize: 44,
                fontWeight: 800,
                letterSpacing: '-0.04em',
                color: '#f3edf7',
                fontFamily: "'Google Sans', system-ui, sans-serif",
              }}
            >
              Volna
            </motion.span>
          </motion.div>

          <AnimatePresence mode="wait">
            {mode === 'loading' && !pendingVerify ? (
              <motion.div
                key="splash-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: phase >= 2 ? 1 : 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 16,
                  width: 320,
                  textAlign: 'center',
                }}
              >
                <svg
                  width="34"
                  height="34"
                  viewBox="0 0 36 36"
                  style={{ animation: 'volnaIntroSpin 1s linear infinite', willChange: 'transform' }}
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="volnaSpinnerGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#ffffff" />
                      <stop offset="55%" stopColor="#d0bcff" />
                      <stop offset="100%" stopColor="#efb8c8" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.12)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    stroke="url(#volnaSpinnerGrad)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray="60 32"
                  />
                </svg>

                <div style={{ height: 24, overflow: 'hidden', display: 'flex', alignItems: 'center' }}>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={`${phraseIdx}-${phrases[phraseIdx]}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: 'easeOut' }}
                      style={{
                        fontSize: 15,
                        color: 'rgba(243, 237, 247, 0.80)',
                        fontWeight: 500,
                      }}
                    >
                      {phrases[phraseIdx]}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </motion.div>
            ) : pendingVerify ? (
              <motion.div
                key="splash-verify"
                initial={{ opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                className="splash-auth-card"
              >
                <div className="splash-card-title">
                  {tr('Подтверди почту', 'Verify your email', 'Підтвердь пошту')}
                </div>
                <p className="splash-card-sub">
                  {tr(
                    `Мы отправили письмо со ссылкой на ${pendingVerify.email}. Перейди по ссылке из письма — окно откроется автоматически.`,
                    `We sent a verification link to ${pendingVerify.email}. Open the link in your inbox and this screen will continue automatically.`,
                    `Ми надіслали лист із посиланням на ${pendingVerify.email}. Перейди за посиланням — вікно відкриється автоматично.`
                  )}
                </p>

                {authError && <div className="m3-banner err">{authError}</div>}
                {authNotice && <div className="m3-banner ok">{authNotice}</div>}

                <div className="splash-card-acts">
                  <button
                    type="button"
                    className="fbtn"
                    onClick={handleResendVerify}
                  >
                    {tr('Отправить повторно', 'Resend link', 'Надіслати повторно')}
                  </button>
                  <button
                    type="button"
                    className="tbtn"
                    onClick={() => {
                      setPendingVerify(null);
                      setAuthError('');
                      setAuthNotice('');
                    }}
                  >
                    {tr('Назад ко входу', 'Back to sign in', 'Назад до входу')}
                  </button>
                </div>
              </motion.div>
            ) : showAuthCard ? (
              <motion.div
                key="splash-auth"
                initial={{ opacity: 0, y: 22, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                className="splash-auth-card"
              >
                {twoFaChallenge ? (
                  <form onSubmit={handleAuthSubmit} className="m3-form">
                    <div className="splash-card-title">
                      {tr('Двухфакторная проверка', 'Two-factor check', 'Двофакторна перевірка')}
                    </div>
                    <p className="splash-card-sub">
                      {tr(
                        `Введи 6-значный код, отправленный на ${twoFaChallenge.emailMasked}`,
                        `Enter the 6-digit code sent to ${twoFaChallenge.emailMasked}`,
                        `Введи 6-значний код, надісланий на ${twoFaChallenge.emailMasked}`
                      )}
                    </p>
                    <label className="m3-field">
                      <span>{tr('Код из письма', 'Email code', 'Код із листа')}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="000000"
                        value={twoFaCode}
                        onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ''))}
                        required
                        autoFocus
                      />
                    </label>
                    {authError && <div className="m3-banner err">{authError}</div>}
                    {authNotice && <div className="m3-banner ok">{authNotice}</div>}
                    <div className="splash-card-acts">
                      <button type="submit" className="fbtn" disabled={authBusy || twoFaCode.length < 6}>
                        {authBusy
                          ? tr('Проверка…', 'Verifying…', 'Перевірка…')
                          : tr('Войти', 'Verify & Sign In', 'Увійти')}
                      </button>
                      <button type="button" className="tbtn" onClick={handleResend2FA}>
                        {tr('Отправить код заново', 'Resend code', 'Надіслати код знову')}
                      </button>
                      <button
                        type="button"
                        className="tbtn"
                        onClick={() => {
                          setTwoFaChallenge(null);
                          setTwoFaCode('');
                          setAuthError('');
                        }}
                      >
                        {tr('Назад', 'Back', 'Назад')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="m3-seg" style={{ marginBottom: 14 }}>
                      <button
                        type="button"
                        className={authTab === 'register' ? 'on' : ''}
                        onClick={() => {
                          setAuthTab('register');
                          setAuthError('');
                        }}
                      >
                        {tr('Регистрация', 'Sign Up', 'Реєстрація')}
                      </button>
                      <button
                        type="button"
                        className={authTab === 'login' ? 'on' : ''}
                        onClick={() => {
                          setAuthTab('login');
                          setAuthError('');
                        }}
                      >
                        {tr('Вход', 'Sign In', 'Вхід')}
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="m3-form">
                      <label className="m3-field">
                        <span>
                          {authTab === 'register'
                            ? tr('Уникальный @ник', 'Unique @handle', 'Унікальний @нік')
                            : tr('@ник или почта', '@handle or email', '@нік або пошта')}
                        </span>
                        <input
                          type="text"
                          placeholder={authTab === 'register' ? '@username' : '@username / mail@example.com'}
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          required
                          autoFocus
                        />
                        {availMsg && (
                          <small className={availMsg.ok ? 'msg-ok' : 'msg-err'}>{availMsg.text}</small>
                        )}
                      </label>

                      {authTab === 'register' && (
                        <>
                          <label className="m3-field">
                            <span>{tr('Почта (для подтверждения и 2FA)', 'Email (verification & 2FA)', 'Пошта (підтвердження та 2FA)')}</span>
                            <input
                              type="email"
                              placeholder="name@example.com"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              required
                            />
                          </label>
                          <label className="m3-field">
                            <span>{tr('Имя (по желанию)', 'Display name (optional)', "Ім'я (за бажанням)")}</span>
                            <input
                              type="text"
                              placeholder={tr('Как тебя называть', 'Your name', 'Як тебе називати')}
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                            />
                          </label>
                        </>
                      )}

                      <label className="m3-field">
                        <span>{tr('Пароль', 'Password', 'Пароль')}</span>
                        <input
                          type="password"
                          placeholder={tr('Минимум 4 символа', 'At least 4 characters', 'Щонайменше 4 символи')}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                      </label>

                      {authError && <div className="m3-banner err">{authError}</div>}

                      <button type="submit" className="fbtn splash-submit-btn" disabled={authBusy}>
                        {authBusy
                          ? tr('Подождите…', 'Please wait…', 'Зачекай…')
                          : authTab === 'register'
                            ? tr('Создать аккаунт', 'Create Account', 'Створити акаунт')
                            : tr('Войти в Volna', 'Sign In', 'Увійти в Volna')}
                      </button>
                    </form>
                  </>
                )}
              </motion.div>
            ) : showOnboardingCard ? (
              <motion.div
                key="splash-onboarding"
                initial={{ opacity: 0, y: 22, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                className="splash-onboarding-card"
              >
                <div className="onb-head">
                  <div>
                    <div className="splash-card-title">
                      {tr('Кого ты слушаешь?', 'Who do you listen to?', 'Кого ти слухаєш?')}
                    </div>
                    <p className="splash-card-sub" style={{ marginBottom: 0 }}>
                      {tr(
                        'Выбери хотя бы 1 артиста — похожие появятся сразу, и мы соберём твою первую волну.',
                        'Pick at least 1 artist — similar ones will appear right away to build your first wave.',
                        'Обери хоча б 1 виконавця — схожі зʼявляться одразу, і ми зберемо твою першу хвилю.'
                      )}
                    </p>
                  </div>
                  <div className="pl-search-box compact">
                    <MdIcon name="search" size={15} />
                    <input
                      type="text"
                      value={artistQuery}
                      onChange={(e) => setArtistQuery(e.target.value)}
                      placeholder={tr('Найти артиста…', 'Find artist…', 'Знайти виконавця…')}
                    />
                    {artistQuery && (
                      <button
                        type="button"
                        className="pl-search-clear"
                        onClick={() => setArtistQuery('')}
                      >
                        <MdIcon name="close" size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="onb-artist-grid">
                  {loadingArtists && artistsList.length === 0 ? (
                    <div className="empty" style={{ gridColumn: '1 / -1' }}>
                      {tr('Загружаем артистов…', 'Loading artists…', 'Завантажуємо виконавців…')}
                    </div>
                  ) : (
                    artistsList.slice(0, 36).map((ar) => {
                      const picked = selectedArtists.some((x) => x.id === ar.id);
                      return (
                        <motion.button
                          key={ar.id}
                          type="button"
                          layout
                          initial={{ opacity: 0, scale: 0.88 }}
                          animate={{ opacity: 1, scale: 1 }}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.94 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                          className={`onb-artist-tile ${picked ? 'selected' : ''}`}
                          onClick={() => handleToggleArtist(ar)}
                        >
                          <span className="onb-artist-avatar">
                            {ar.avatar_url ? (
                              <img src={ar.avatar_url} alt={ar.name} loading="lazy" />
                            ) : (
                              <span>{ar.name.slice(0, 1).toUpperCase()}</span>
                            )}
                            {picked && (
                              <span className="onb-artist-check">
                                <MdIcon name="check" size={14} />
                              </span>
                            )}
                          </span>
                          <span className="onb-artist-name">{ar.name}</span>
                        </motion.button>
                      );
                    })
                  )}
                </div>

                <div className="onb-footer">
                  <span className="onb-count">
                    {tr(
                      `Выбрано: ${selectedArtists.length}`,
                      `Selected: ${selectedArtists.length}`,
                      `Вибрано: ${selectedArtists.length}`
                    )}
                  </span>
                  <div className="onb-footer-acts">
                    <button
                      type="button"
                      className="tbtn"
                      disabled={savingOnboarding}
                      onClick={() => handleFinishOnboarding(true)}
                    >
                      {tr('Пропустить', 'Skip', 'Пропустити')}
                    </button>
                    <button
                      type="button"
                      className="fbtn"
                      disabled={savingOnboarding || selectedArtists.length < 1}
                      onClick={() => handleFinishOnboarding(false)}
                    >
                      {savingOnboarding
                        ? tr('Собираем волну…', 'Building wave…', 'Збираємо хвилю…')
                        : tr('Готово', 'Done', 'Готово')}
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
