import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, setStoredToken } from '../api';
import type {
  LinkableProvider,
  ServicesMap,
  UserProfile,
} from '../types';
import type { LangPref } from '../i18n';
import { useTr } from '../i18n';
import type { SpotifyBridgeStatus } from '../utils/spotifyPresenceBridge';
import { MdIcon } from './MdIcon';
import { ServiceIcon } from './ServiceIcon';
import { DEFAULT_DISCORD_APP_ID, isTauriApp } from '../utils/desktopBridge';

interface AccountModalProps {
  open: boolean;
  user: UserProfile | null;
  onClose: () => void;
  onAuthSuccess: (user: UserProfile, token: string, services?: ServicesMap) => void;
  onLogout: () => void;
}

const PRESET_AVATARS = [
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="%236750A4"/><circle cx="60" cy="46" r="20" fill="%23EADDFF"/><path d="M26 104c8-20 60-20 68 0" fill="%23EADDFF"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="%23006A6A"/><circle cx="60" cy="46" r="20" fill="%239CF1F0"/><path d="M26 104c8-20 60-20 68 0" fill="%239CF1F0"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="60" fill="%238C4A60"/><circle cx="60" cy="46" r="20" fill="%23FFD9E2"/><path d="M26 104c8-20 60-20 68 0" fill="%23FFD9E2"/></svg>',
];

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  onClose,
  onAuthSuccess,
  onLogout,
}) => {
  const tr = useTr();
  const [tab, setTab] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [bindEmailVal, setBindEmailVal] = useState<string>('');
  const [pendingToken, setPendingToken] = useState<string>('');
  const [twoFaChallenge, setTwoFaChallenge] = useState<{
    emailMasked: string;
    challengeToken: string;
  } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState<string>('');
  const [availMsg, setAvailMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string>('');

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setDisplayName(user.display_name);
      setBindEmailVal(user.email || '');
    } else {
      setUsername('');
      setDisplayName('');
      setEmail('');
      setPassword('');
    }
    setPendingToken('');
    setTwoFaChallenge(null);
    setTwoFaCode('');
    setError('');
    setSavedNotice('');
  }, [user, open]);

  useEffect(() => {
    if (!open) return;
    if (!user && tab === 'login') {
      setAvailMsg(null);
      return;
    }
    const clean = username.trim().replace(/^@/, '');
    if (clean.length < 3) {
      setAvailMsg(null);
      return;
    }
    if (user && clean.toLowerCase() === user.username.toLowerCase()) {
      setAvailMsg({
        ok: true,
        text: `${tr('Твой ник', 'Your handle', 'Твій нік')} @${user.username}`,
      });
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.checkUsername(clean);
        if (res.available) {
          setAvailMsg({
            ok: true,
            text: `@${res.username} ${tr('свободен', 'is available', 'вільний')}`,
          });
        } else {
          setAvailMsg({
            ok: false,
            text: res.reason || tr('Ник занят', 'Handle is taken', 'Нік зайнятий'),
          });
        }
      } catch {
        setAvailMsg(null);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [username, tab, user, open, tr]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    setBusy(true);
    try {
      if (twoFaChallenge) {
        const res = await api.verify2FA(twoFaChallenge.challengeToken, twoFaCode);
        setStoredToken(res.token);
        setTwoFaChallenge(null);
        setTwoFaCode('');
        onAuthSuccess(res.user, res.token, res.services);
        onClose();
        return;
      }
      if (tab === 'register') {
        const res = await api.register(username, email, password, displayName);
        if (res.status === 'verify_email' && res.pending_token) {
          setPendingToken(res.pending_token);
          setSavedNotice(
            tr(
              `Письмо со ссылкой отправлено на ${res.email || email}`,
              `Verification link sent to ${res.email || email}`,
              `Лист із посиланням надіслано на ${res.email || email}`
            )
          );
        } else if (res.token && res.user) {
          setStoredToken(res.token);
          onAuthSuccess(res.user, res.token, res.services);
          onClose();
        }
      } else {
        const res = await api.login(username, password);
        if (res.status === 'verify_email' && res.pending_token) {
          setPendingToken(res.pending_token);
          setSavedNotice(
            tr(
              `Подтверди почту — ссылка отправлена на ${res.email || ''}`,
              `Verify your email — link sent to ${res.email || ''}`,
              `Підтвердь пошту — посилання надіслано на ${res.email || ''}`
            )
          );
        } else if (res.status === '2fa_required' && res.challenge_token) {
          setTwoFaChallenge({
            emailMasked: res.email_masked || '',
            challengeToken: res.challenge_token,
          });
        } else if (res.token && res.user) {
          setStoredToken(res.token);
          onAuthSuccess(res.user, res.token, res.services);
          onClose();
        }
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : tr('Ошибка авторизации', 'Sign in error', 'Помилка авторизації')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBindEmail = async () => {
    if (!user || !bindEmailVal.trim()) return;
    setError('');
    setSavedNotice('');
    setBusy(true);
    try {
      const res = await api.bindEmail(bindEmailVal.trim());
      setPendingToken(res.pending_token);
      onAuthSuccess(res.user, localStorage.getItem('pulsewave_jwt') || '');
      setSavedNotice(
        tr('Ссылка подтверждения отправлена на почту', 'Verification link sent', 'Посилання підтвердження надіслано')
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr('Не удалось привязать почту', 'Failed to bind email', 'Помилка привʼязки пошти'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle2FA = async () => {
    if (!user) return;
    setError('');
    setSavedNotice('');
    setBusy(true);
    try {
      const nextEnabled = !user.two_factor_enabled;
      const res = await api.toggle2FA(nextEnabled);
      onAuthSuccess(res.user, localStorage.getItem('pulsewave_jwt') || '');
      setSavedNotice(
        nextEnabled
          ? tr('2FA по почте включена', 'Email 2FA enabled', '2FA поштою увімкнено')
          : tr('2FA выключена', '2FA disabled', '2FA вимкнено')
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr('Ошибка 2FA', '2FA error', 'Помилка 2FA'));
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    setSavedNotice('');
    setBusy(true);
    try {
      const res = await api.updateProfile({
        username,
        display_name: displayName,
      });
      setStoredToken(res.token);
      onAuthSuccess(res.user, res.token);
      setSavedNotice(tr('Сохранено', 'Saved', 'Збережено'));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : tr('Не удалось сохранить', 'Could not save', 'Не вдалося зберегти')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setError('');
    setBusy(true);
    try {
      const { avatar_url } = await api.uploadAvatar(file);
      onAuthSuccess({ ...user, avatar_url }, localStorage.getItem('pulsewave_jwt') || '');
      setSavedNotice(tr('Аватарка обновлена', 'Avatar updated', 'Аватарку оновлено'));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : tr('Ошибка загрузки', 'Upload failed', 'Помилка завантаження')
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePresetAvatar = async (presetUrl: string) => {
    if (!user) return;
    setBusy(true);
    try {
      const res = await api.updateProfile({ avatar_url: presetUrl });
      onAuthSuccess(res.user, res.token);
      setSavedNotice(tr('Аватарка обновлена', 'Avatar updated', 'Аватарку оновлено'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr('Ошибка', 'Error', 'Помилка'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="account-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="m3-scrim"
          onClick={onClose}
        >
          <motion.div
            key="account-dlg"
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="m3-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dlg-top">
              <h2>
                {user
                  ? tr('Профиль Volna', 'Volna Profile', 'Профіль Volna')
                  : tr('Аккаунт Volna', 'Volna Account', 'Акаунт Volna')}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={onClose}
                aria-label={tr('Закрыть', 'Close', 'Закрити')}
              >
                <MdIcon name="close" size={22} />
              </button>
            </div>

            {!user ? (
              <>
                <div className="m3-seg">
                  <button
                    type="button"
                    className={tab === 'register' ? 'on' : ''}
                    onClick={() => {
                      setTab('register');
                      setError('');
                    }}
                  >
                    {tr('Занять @ник', 'Claim @handle', 'Зайняти @нік')}
                  </button>
                  <button
                    type="button"
                    className={tab === 'login' ? 'on' : ''}
                    onClick={() => {
                      setTab('login');
                      setError('');
                    }}
                  >
                    {tr('Войти', 'Sign In', 'Увійти')}
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="m3-form">
                  {twoFaChallenge ? (
                    <>
                      <p className="m3-caption" style={{ margin: 0 }}>
                        {tr(
                          `Код входа отправлен на ${twoFaChallenge.emailMasked}`,
                          `Sign-in code sent to ${twoFaChallenge.emailMasked}`,
                          `Код входу надіслано на ${twoFaChallenge.emailMasked}`
                        )}
                      </p>
                      <label className="m3-field">
                        <span>{tr('6-значный код', '6-digit code', '6-значний код')}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={twoFaCode}
                          onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ''))}
                          required
                          autoFocus
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="m3-field">
                        <span>
                          {tab === 'register'
                            ? tr('Уникальный @ник', 'Unique @handle', 'Унікальний @нік')
                            : tr('@ник или почта', '@handle or email', '@нік або пошта')}
                        </span>
                        <input
                          type="text"
                          placeholder="@username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          required
                          autoFocus
                        />
                        {availMsg && (
                          <small className={availMsg.ok ? 'msg-ok' : 'msg-err'}>{availMsg.text}</small>
                        )}
                      </label>

                      {tab === 'register' && (
                        <>
                          <label className="m3-field">
                            <span>{tr('Почта', 'Email', 'Пошта')}</span>
                            <input
                              type="email"
                              placeholder="name@example.com"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              required
                            />
                          </label>
                          <label className="m3-field">
                            <span>{tr('Имя', 'Name', "Ім'я")}</span>
                            <input
                              type="text"
                              placeholder={tr('Отображаемое имя', 'Display name', "Відображуване ім'я")}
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
                    </>
                  )}

                  {error && <div className="m3-banner err">{error}</div>}
                  {savedNotice && <div className="m3-banner ok">{savedNotice}</div>}

                  <div className="acts">
                    <button type="button" className="tbtn" onClick={onClose}>
                      {tr('Отмена', 'Cancel', 'Скасувати')}
                    </button>
                    {pendingToken && (
                      <button
                        type="button"
                        className="tbtn"
                        onClick={() => api.resendVerification(pendingToken, email).catch(() => {})}
                      >
                        {tr('Повторить письмо', 'Resend email', 'Повторити лист')}
                      </button>
                    )}
                    <button type="submit" className="fbtn" disabled={busy}>
                      {busy
                        ? tr('Подождите…', 'Please wait…', 'Зачекай…')
                        : twoFaChallenge
                          ? tr('Подтвердить', 'Verify', 'Підтвердити')
                          : tab === 'register'
                            ? tr('Создать', 'Create', 'Створити')
                            : tr('Войти', 'Sign In', 'Увійти')}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="m3-profile">
                <div className="m3-avatar-row">
                  <div className="m3-avatar-lg">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={user.username} />
                    ) : (
                      <span>{user.display_name.slice(0, 1).toUpperCase()}</span>
                    )}
                    <label
                      className="m3-cam-badge"
                      title={tr('Загрузить фото', 'Upload photo', 'Завантажити фото')}
                    >
                      <MdIcon name="cam" size={16} />
                      <input type="file" accept="image/*" onChange={handleAvatarFile} hidden />
                    </label>
                  </div>
                  <div className="m3-presets">
                    <span className="m3-caption">
                      {tr('Загрузи фото или выбери стиль:', 'Upload a photo or pick a style:', 'Завантаж фото або обери стиль:')}
                    </span>
                    <div className="m3-preset-list">
                      {PRESET_AVATARS.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="m3-preset-btn"
                          onClick={() => handlePresetAvatar(url)}
                        >
                          <img src={url} alt="" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleProfileSave} className="m3-form">
                  <label className="m3-field">
                    <span>{tr('@ник', '@handle', '@нік')}</span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                    {availMsg && (
                      <small className={availMsg.ok ? 'msg-ok' : 'msg-err'}>{availMsg.text}</small>
                    )}
                  </label>

                  <label className="m3-field">
                    <span>{tr('Имя', 'Name', "Ім'я")}</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </label>

                  <div className="m3-sec-box">
                    <div className="m3-sec-row">
                      <div>
                        <div className="m3-sec-label">{tr('Почта', 'Email', 'Пошта')}</div>
                        {user.email ? (
                          <div className="m3-sec-val">
                            {user.email}{' '}
                            <span className={user.email_verified ? 'msg-ok' : 'msg-err'}>
                              {user.email_verified
                                ? tr('• Подтверждена', '• Verified', '• Підтверджена')
                                : tr('• Ожидает подтверждения', '• Pending verification', '• Очікує підтвердження')}
                            </span>
                          </div>
                        ) : (
                          <div className="m3-sec-val">{tr('Не привязана', 'Not linked', 'Не привʼязана')}</div>
                        )}
                      </div>
                    </div>

                    <div className="m3-bind-row">
                      <input
                        type="email"
                        placeholder="name@example.com"
                        value={bindEmailVal}
                        onChange={(e) => setBindEmailVal(e.target.value)}
                      />
                      <button
                        type="button"
                        className="m3-chip sm"
                        disabled={busy || !bindEmailVal.trim()}
                        onClick={handleBindEmail}
                      >
                        {user.email
                          ? tr('Сменить', 'Update', 'Змінити')
                          : tr('Привязать', 'Link', 'Привʼязати')}
                      </button>
                    </div>

                    {user.email && user.email_verified && (
                      <div className="m3-sec-row" style={{ marginTop: 10 }}>
                        <div>
                          <div className="m3-sec-label">
                            {tr('2FA вход по почте', 'Email 2FA Sign-In', '2FA вхід поштою')}
                          </div>
                          <div className="m3-caption">
                            {tr('Код из 6 цифр при каждом входе', '6-digit code on every sign-in', '6-значний код при кожному вході')}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`m3-chip sm ${user.two_factor_enabled ? 'on' : ''}`}
                          disabled={busy}
                          onClick={handleToggle2FA}
                        >
                          {user.two_factor_enabled
                            ? tr('Включена', 'Enabled', 'Увімкнено')
                            : tr('Включить', 'Enable', 'Увімкнути')}
                        </button>
                      </div>
                    )}
                  </div>

                  {error && <div className="m3-banner err">{error}</div>}
                  {savedNotice && <div className="m3-banner ok">{savedNotice}</div>}

                  <div className="acts split">
                    <button
                      type="button"
                      className="tbtn danger"
                      onClick={() => {
                        onLogout();
                        onClose();
                      }}
                    >
                      {tr('Выйти', 'Log Out', 'Вийти')}
                    </button>
                    <button type="submit" className="fbtn" disabled={busy}>
                      {busy
                        ? tr('Сохранение…', 'Saving…', 'Збереження…')
                        : tr('Сохранить', 'Save', 'Зберегти')}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export type ServicesHubTab = LinkableProvider | 'sync';

interface ServicesModalProps {
  open: boolean;
  mode?: 'settings' | 'services';
  initialTab?: ServicesHubTab;
  user: UserProfile | null;
  services: ServicesMap;
  spotifyBridgeStatus: SpotifyBridgeStatus;
  coverBackdrop?: boolean;
  onToggleCoverBackdrop?: () => void;
  discordRpcEnabled?: boolean;
  onToggleDiscordRpc?: () => void;
  discordAppId?: string;
  onChangeDiscordAppId?: (next: string) => void;
  langPref?: LangPref;
  onChangeLangPref?: (next: LangPref) => void;
  onClose: () => void;
  onServicesUpdated: (next: ServicesMap) => void;
  onRequireAuth: () => void;
  onSnack: (msg: string) => void;
}

const YANDEX_OAUTH_URL =
  'https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d';
const VK_KATE_OAUTH_URL =
  'https://oauth.vk.com/authorize?client_id=2685278&scope=1073737727&redirect_uri=https://oauth.vk.com/blank.html&display=page&response_type=token&revoke=1';
const SPOTIFY_DASHBOARD_URL = 'https://developer.spotify.com/dashboard';
const SPOTIFY_DEV_TOKEN_URL =
  'https://developer.spotify.com/documentation/web-api/reference/get-current-users-profile';

export const ServicesModal: React.FC<ServicesModalProps> = ({
  open,
  mode = 'services',
  initialTab = 'yandex',
  user,
  services,
  spotifyBridgeStatus,
  coverBackdrop = true,
  onToggleCoverBackdrop,
  discordRpcEnabled = true,
  onToggleDiscordRpc,
  langPref = 'system',
  onChangeLangPref,
  onClose,
  onServicesUpdated,
  onRequireAuth,
  onSnack,
}) => {
  const tr = useTr();
  const [activeTab, setActiveTab] = useState<ServicesHubTab>(initialTab);
  const [scMode, setScMode] = useState<'profile' | 'token'>('profile');
  const [spMode, setSpMode] = useState<'client_id' | 'token'>('client_id');
  const [spClientId, setSpClientId] = useState<string>('');
  const [spRedirectUri, setSpRedirectUri] = useState<string>(
    () => `${window.location.origin}/api/services/spotify/callback`
  );
  const [deezerSharedMode, setDeezerSharedMode] = useState<boolean>(false);
  const [inputVal, setInputVal] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [okMsg, setOkMsg] = useState<string>('');

  // Cross-Service Sync state
  const [syncSrc, setSyncSrc] = useState<string>('yandex');
  const [syncDst, setSyncDst] = useState<string>('local');
  const [syncPlaylistName, setSyncPlaylistName] = useState<string>('');
  const [hotkeysOpen, setHotkeysOpen] = useState<boolean>(false);

  useEffect(() => {
    setActiveTab(initialTab);
    setInputVal('');
    setError('');
    setOkMsg('');
  }, [initialTab, open]);

  // Load saved Spotify Client ID & exact Redirect URI when Spotify tab is open
  useEffect(() => {
    if (!open || activeTab !== 'spotify') return;
    let alive = true;
    api
      .getSpotifyOAuthConfig()
      .then((cfg) => {
        if (!alive) return;
        if (cfg.client_id) setSpClientId(cfg.client_id);
        if (cfg.redirect_uri) setSpRedirectUri(cfg.redirect_uri);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, activeTab]);

  // Listen for OAuth popup completion from /api/services/spotify/callback
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const d = ev.data as {
        type?: string;
        ok?: boolean;
        message?: string;
        username?: string;
      } | null;
      if (!d || d.type !== 'volna-spotify-oauth') return;
      if (d.ok) {
        setError('');
        setOkMsg(
          `Spotify ${tr('подключён', 'connected', 'підключено')} (${d.username || 'OK'}) • ${tr(
            'автопродление активно',
            'auto-refresh active',
            'автопродовження активне'
          )}`
        );
        onSnack(
          `Spotify ${tr('подключён', 'connected', 'підключено')}${
            d.username ? `: ${d.username}` : ''
          }`
        );
        api
          .me()
          .then((me) => onServicesUpdated(me.services))
          .catch(() => {});
      } else {
        setError(
          d.message ||
            tr(
              'Не удалось завершить вход в Spotify',
              'Failed to complete Spotify sign in',
              'Не вдалося завершити вхід у Spotify'
            )
        );
      }
      setBusy(false);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onServicesUpdated, onSnack, tr]);

  const isProviderTab = (t: ServicesHubTab): t is LinkableProvider =>
    t === 'soundcloud' || t === 'yandex' || t === 'vk' || t === 'spotify' || t === 'deezer';

  const currentInfo = isProviderTab(activeTab) ? services[activeTab] : null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isProviderTab(activeTab)) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setOkMsg('');
    setBusy(true);
    try {
      if (activeTab === 'spotify' && spMode === 'client_id') {
        const res = await api.startSpotifyOAuth(spClientId.trim(), true);
        if (res.redirect_uri) setSpRedirectUri(res.redirect_uri);
        const w = 540;
        const h = 720;
        const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
        const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
        const popup = window.open(
          res.auth_url,
          'volna_spotify_oauth',
          `width=${w},height=${h},left=${left},top=${top},noopener=no`
        );
        if (!popup) {
          // Popup blocked — fallback to full-page redirect
          window.location.href = res.auth_url;
          return;
        }
        setOkMsg(
          tr(
            'Подтверди доступ в открывшемся окне Spotify…',
            'Confirm access in the opened Spotify window…',
            'Підтвердь доступ у відкритому вікні Spotify…'
          )
        );
        // Clear busy state if user manually closes popup without finishing
        const poll = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(poll);
            setBusy(false);
          }
        }, 600);
        return;
      }
      if (activeTab === 'deezer' && deezerSharedMode) {
        const r = await api.saveSharedDeezerArl(inputVal);
        setOkMsg(
          `${tr(
            'Общий серверный Deezer ARL сохранён',
            'Shared server Deezer ARL saved',
            'Спільний серверний Deezer ARL збережено'
          )} (${r.username || 'OK'}${r.can_lossless ? ' • HiFi FLAC' : ''})`
        );
        onServicesUpdated({ ...services, deezer_shared_available: r.configured });
        setInputVal('');
      } else {
        const mode = activeTab === 'soundcloud' ? scMode : 'token';
        const res = await api.connectService(activeTab, inputVal, mode);
        onServicesUpdated(res.services);
        setOkMsg(tr('Сервис подключён!', 'Service connected!', 'Сервіс підключено!'));
        setInputVal('');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Ошибка подключения', 'Connection error', 'Помилка підключення')
      );
      setBusy(false);
    } finally {
      if (!(activeTab === 'spotify' && spMode === 'client_id')) {
        setBusy(false);
      }
    }
  };

  const handleDisconnect = async () => {
    if (!isProviderTab(activeTab)) return;
    setBusy(true);
    setError('');
    setOkMsg('');
    try {
      const res = await api.disconnectService(activeTab);
      onServicesUpdated(res.services);
      setOkMsg(tr('Отключено', 'Disconnected', 'Відключено'));
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Ошибка отключения', 'Disconnect failed', 'Помилка відключення')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSyncTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setError('');
    setOkMsg('');
    try {
      const res = await api.syncTransfer({
        source_provider: syncSrc,
        target_provider: syncDst,
        create_playlist_name: syncPlaylistName.trim(),
        limit: 40,
      });
      setOkMsg(res.message);
      onSnack(res.message);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Ошибка синхронизации', 'Sync error', 'Помилка синхронізації')
      );
    } finally {
      setBusy(false);
    }
  };

  const TABS: Array<{ id: ServicesHubTab; label: string; dot?: boolean }> = [
    { id: 'yandex', label: tr('Яндекс', 'Yandex', 'Яндекс'), dot: services.yandex?.connected },
    { id: 'soundcloud', label: 'SC', dot: services.soundcloud?.connected },
    { id: 'spotify', label: 'Spotify', dot: services.spotify?.connected },
    { id: 'vk', label: tr('ВК', 'VK', 'ВК'), dot: services.vk?.connected },
    {
      id: 'deezer',
      label: 'Deezer FLAC',
      dot: services.deezer?.connected || services.deezer_shared_available,
    },
    { id: 'sync', label: tr('Синхронизация', 'Sync', 'Синхронізація') },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="services-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="m3-scrim"
          onClick={onClose}
        >
          <motion.div
            key="services-dlg"
            initial={{ opacity: 0, scale: 0.9, y: 22 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.93, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="m3-dialog wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dlg-top">
              <h2>
                {mode === 'settings'
                  ? tr('Настройки', 'Settings', 'Налаштування')
                  : tr('Сервисы', 'Services', 'Сервіси')}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={onClose}
                aria-label={tr('Закрыть', 'Close', 'Закрити')}
              >
                <MdIcon name="close" size={22} />
              </button>
            </div>

            {mode === 'settings' ? (
              <>
                {onChangeLangPref && (
                  <div className="v23-pref-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div className="v23-pref-text">
                      <span className="v23-pref-title">Язык / Language / Мова</span>
                    </div>
                    <div className="chips-wrap" style={{ margin: 0 }}>
                      {(
                        [
                          ['system', 'Auto'],
                          ['ru', 'Русский'],
                          ['en', 'English'],
                          ['uk', 'Українська'],
                        ] as Array<[LangPref, string]>
                      ).map(([code, lbl]) => (
                        <button
                          key={code}
                          type="button"
                          className={`m3-chip sm ${langPref === code ? 'on' : ''}`}
                          onClick={() => onChangeLangPref(code)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {onToggleCoverBackdrop && (
                  <div className="v23-pref-row">
                    <div className="v23-pref-text">
                      <span className="v23-pref-title">
                        {tr(
                          'Размытая обложка на фоне',
                          'Blurred cover backdrop',
                          'Розмита обкладинка на фоні'
                        )}
                      </span>
                      <span className="v23-pref-sub">
                        {tr(
                          'Мягко окрашивает интерфейс под текущий трек',
                          'Softly tints the interface to match the playing track',
                          "М'яко забарвлює інтерфейс під поточний трек"
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={coverBackdrop}
                      className={`v23-switch ${coverBackdrop ? 'on' : ''}`}
                      onClick={onToggleCoverBackdrop}
                      aria-label={tr(
                        'Размытая обложка на фоне',
                        'Blurred cover backdrop',
                        'Розмита обкладинка на фоні'
                      )}
                    >
                      <span className="v23-switch-thumb" />
                    </button>
                  </div>
                )}

                {onToggleDiscordRpc && (
                  <div className="v23-pref-row">
                    <div className="v23-pref-text">
                      <span className="v23-pref-title">
                        Discord Rich Presence
                        {!isTauriApp() && (
                          <span className="v26-badge-pill">
                            {tr('ПК-приложение', 'Desktop App', 'ПК-додаток')}
                          </span>
                        )}
                      </span>
                      <span className="v23-pref-sub">
                        {tr(
                          'Показывает «Слушает Volna», обложку и прогресс трека в Discord',
                          'Shows "Listening to Volna", cover art and track progress in Discord',
                          'Показує «Слухає Volna», обкладинку та прогрес треку в Discord'
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={discordRpcEnabled}
                      className={`v23-switch ${discordRpcEnabled ? 'on' : ''}`}
                      onClick={onToggleDiscordRpc}
                      aria-label="Discord Rich Presence"
                    >
                      <span className="v23-switch-thumb" />
                    </button>
                  </div>
                )}

                {/* Collapsible Yandex-Style Hotkeys Cheatsheet */}
                <div className="v26-hotkeys-box">
                  <button
                    type="button"
                    className={`v26-hotkeys-toggle ${hotkeysOpen ? 'open' : ''}`}
                    onClick={() => setHotkeysOpen((v) => !v)}
                  >
                    <span>
                      {tr(
                        'Горячие клавиши (EN / RU)',
                        'Keyboard Shortcuts',
                        'Гарячі клавіші (EN / UK)'
                      )}
                    </span>
                    <motion.span
                      animate={{ rotate: hotkeysOpen ? 180 : 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      style={{ display: 'inline-flex' }}
                    >
                      ▾
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {hotkeysOpen && (
                      <motion.div
                        key="hotkeys-body"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                        style={{ overflow: 'hidden' }}
                      >
                        <div className="v26-hotkeys-grid">
                          <div><kbd>Space</kbd> / <kbd>K</kbd><span>{tr('Плей / Пауза', 'Play / Pause', 'Плей / Пауза')}</span></div>
                          <div><kbd>N</kbd> / <kbd>P</kbd><span>{tr('След. / Пред. трек', 'Next / Prev track', 'Наст. / Попер. трек')}</span></div>
                          <div><kbd>J</kbd> / <kbd>L</kbd> / <kbd>←→</kbd><span>{tr('±10 сек', '±10 sec', '±10 сек')}</span></div>
                          <div><kbd>M</kbd><span>{tr('Выключить звук', 'Mute', 'Вимкнути звук')}</span></div>
                          <div><kbd>+</kbd> / <kbd>−</kbd> / <kbd>↑↓</kbd><span>{tr('Громкость', 'Volume', 'Гучність')}</span></div>
                          <div><kbd>F</kbd> / <kbd>D</kbd><span>{tr('Лайк / Дизлайк', 'Like / Skip', 'Лайк / Дизлайк')}</span></div>
                          <div><kbd>R</kbd> / <kbd>T</kbd><span>{tr('Повтор / Текст', 'Repeat / Lyrics', 'Повтор / Текст')}</span></div>
                          <div><kbd>/</kbd> / <kbd>Ctrl+K</kbd><span>{tr('Поиск', 'Search', 'Пошук')}</span></div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <>
                {/* Animated Service Pill Tabs with Themed Icons */}
                <div className="chips-wrap v26-service-tabs" style={{ marginBottom: 16 }}>
              {TABS.map((t) => (
                <motion.button
                  key={t.id}
                  type="button"
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className={`m3-chip sm v26-svc-tab ${activeTab === t.id ? 'on' : ''}`}
                  onClick={() => {
                    setActiveTab(t.id);
                    setError('');
                    setOkMsg('');
                    setInputVal('');
                  }}
                >
                  <ServiceIcon id={t.id} size={20} />
                  <span>{t.label}</span>
                  {t.dot && <span className="v26-svc-dot" />}
                </motion.button>
              ))}
            </div>

            {!user && (
              <div className="m3-banner">
                {tr(
                  'Войди в аккаунт или займи @ник, чтобы сохранить привязанные сервисы, телеметрию и синхронизацию.',
                  'Sign in or claim your @handle to save linked services, telemetry, and sync.',
                  'Увійди в акаунт або займи @нік, щоб зберегти прив’язані сервіси, телеметрію та синхронізацію.'
                )}{' '}
                <button type="button" className="tbtn inline" onClick={onRequireAuth}>
                  {tr('Войти →', 'Sign In →', 'Увійти →')}
                </button>
              </div>
            )}

            {/* ── SYNC TAB ── */}
            {activeTab === 'sync' ? (
              <form onSubmit={handleSyncTransfer} className="m3-form">
                <p className="dlg-help">
                  {tr(
                    'Переноси «Мне нравится» между сервисами в один клик — Volna автоматически найдёт точные совпадения треков и сохранит их в целевой аккаунт или новый плейлист.',
                    'Transfer Liked Songs between services in one click — Volna automatically matches tracks and saves them to the target account or a new playlist.',
                    'Перенось «Мені подобається» між сервісами в один клік — Volna автоматично знайде точні збіги треків і збереже їх у цільовий акаунт або новий плейліст.'
                  )}
                </p>

                <div className="sync-grid">
                  <label className="m3-field">
                    <span>{tr('Откуда забрать треки', 'Source', 'Звідки забрати треки')}</span>
                    <select value={syncSrc} onChange={(e) => setSyncSrc(e.target.value)}>
                      <option value="yandex">
                        {tr('Яндекс Музыка (Мне нравится)', 'Yandex Music (Liked Songs)', 'Яндекс Музика (Мені подобається)')}
                      </option>
                      <option value="spotify">Spotify (Liked Songs)</option>
                      <option value="soundcloud">SoundCloud (Likes)</option>
                      <option value="vk">
                        {tr('ВК Музыка (Аудио)', 'VK Music (Audio)', 'ВК Музика (Аудіо)')}
                      </option>
                      <option value="local">
                        {tr('Volna • Избранное', 'Volna • Favorites', 'Volna • Вибране')}
                      </option>
                    </select>
                  </label>

                  <label className="m3-field">
                    <span>{tr('Куда перенести', 'Destination', 'Куди перенести')}</span>
                    <select value={syncDst} onChange={(e) => setSyncDst(e.target.value)}>
                      <option value="local">
                        {tr('Volna • Избранное', 'Volna • Favorites', 'Volna • Вибране')}
                      </option>
                      <option value="yandex">{tr('Яндекс Музыка', 'Yandex Music', 'Яндекс Музика')}</option>
                      <option value="spotify">Spotify</option>
                    </select>
                  </label>
                </div>

                {syncDst !== 'local' && (
                  <label className="m3-field">
                    <span>
                      {tr(
                        'Имя нового плейлиста (оставь пустым для «Мне нравится»)',
                        'New playlist name (leave blank for Liked Songs)',
                        'Назва нового плейліста (залиш порожньою для «Мені подобається»)'
                      )}
                    </span>
                    <input
                      type="text"
                      placeholder={tr(
                        'Например: Перенесено через Volna',
                        'Example: Imported via Volna',
                        'Наприклад: Перенесено через Volna'
                      )}
                      value={syncPlaylistName}
                      onChange={(e) => setSyncPlaylistName(e.target.value)}
                    />
                  </label>
                )}

                {error && <div className="m3-banner err">{error}</div>}
                {okMsg && <div className="m3-banner ok">{okMsg}</div>}

                <div className="acts">
                  <button type="button" className="tbtn" onClick={onClose}>
                    {tr('Закрыть', 'Close', 'Закрити')}
                  </button>
                  <button type="submit" className="fbtn" disabled={busy}>
                    {busy
                      ? tr('Переносим треки…', 'Transferring tracks…', 'Переносимо треки…')
                      : tr('Синхронизировать', 'Sync', 'Синхронізувати')}
                  </button>
                </div>
              </form>
            ) : (
              /* ── EXTERNAL SERVICE CONNECTION TABS ── */
              <>
                {currentInfo?.connected && (
                  <div className="m3-connected-tile">
                    <div className="m3-conn-info">
                      <div className="av sm">
                        {currentInfo.external_avatar ? (
                          <img src={currentInfo.external_avatar} alt="" />
                        ) : (
                          <MdIcon name="check" size={20} />
                        )}
                      </div>
                      <div>
                        <div className="tile-name">{currentInfo.external_username}</div>
                        <div className="tile-caption">
                          {currentInfo.auth_type === 'profile'
                            ? tr('По ссылке на профиль', 'By profile URL', 'За посиланням на профіль')
                            : currentInfo.auth_type === 'arl'
                            ? `Deezer ARL${currentInfo.extra?.can_lossless ? ' • HiFi FLAC' : ''}`
                            : currentInfo.auth_type === 'oauth_pkce'
                            ? `Client ID (OAuth PKCE • ${tr('автопродление', 'auto-refresh', 'автопродовження')})`
                            : tr('OAuth-токен', 'OAuth token', 'OAuth-токен')}
                          {currentInfo.extra?.has_plus
                            ? ` • ${tr('Плюс активен', 'Plus active', 'Плюс активний')}`
                            : ''}
                          {activeTab === 'yandex' ? ' • Ynison Volna' : ''}
                          {activeTab === 'spotify'
                            ? spotifyBridgeStatus === 'ready'
                              ? ` • ${tr('Connect Volna активен', 'Connect Volna active', 'Connect Volna активний')}`
                              : spotifyBridgeStatus === 'connecting'
                              ? ` • ${tr('Подключение Connect…', 'Connecting Connect…', 'Підключення Connect…')}`
                              : ''
                            : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="tbtn danger"
                      onClick={handleDisconnect}
                      disabled={busy}
                    >
                      {tr('Отключить', 'Disconnect', 'Відключити')}
                    </button>
                  </div>
                )}

                <form onSubmit={handleConnect} className="m3-form">
                  {activeTab === 'yandex' && (
                    <>
                      <p className="dlg-help">
                        {tr(
                          'Подключает настоящую «Мою волну» Яндекса, коллекцию, Lossless FLAC и живую телеметрию (',
                          'Connects native Yandex My Vibe, collection, Lossless FLAC, and live telemetry (',
                          'Підключає справжню «Мою хвилю» Яндекса, колекцію, Lossless FLAC і живу телеметрію ('
                        )}
                        <code>/play-audio</code> + Rotor +{' '}
                        {tr(
                          'постоянная сессия',
                          'persistent session',
                          'постійна сесія'
                        )}{' '}
                        <b>Ynison «Volna»</b> —{' '}
                        {tr(
                          'Яндекс Музыка видит, что ты слушаешь трек прямо сейчас, даже если звук идёт в Deezer FLAC или SC без цензуры).',
                          'Yandex Music sees what you are listening to right now, even when audio streams from Deezer FLAC or uncensored SC).',
                          'Яндекс Музика бачить, що ти слухаєш трек просто зараз, навіть якщо звук іде через Deezer FLAC або SC без цензури).'
                        )}
                      </p>
                      <a
                        href={YANDEX_OAUTH_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="tonal-btn-link"
                      >
                        <MdIcon name="ext" size={18} />
                        <span>
                          {tr(
                            '1. Открыть авторизацию Яндекса',
                            '1. Open Yandex authorization',
                            '1. Відкрити авторизацію Яндекса'
                          )}
                        </span>
                      </a>
                      <label className="m3-field">
                        <span>
                          {tr(
                            '2. Ссылка с #access_token=... или токен',
                            '2. Link with #access_token=... or token',
                            '2. Посилання з #access_token=... або токен'
                          )}
                        </span>
                        <input
                          type="text"
                          placeholder="https://music.yandex.ru/#access_token=y0_..."
                          value={inputVal}
                          onChange={(e) => setInputVal(e.target.value)}
                          required
                        />
                      </label>
                    </>
                  )}

                  {activeTab === 'soundcloud' && (
                    <>
                      <div className="chips-wrap">
                        <button
                          type="button"
                          className={`m3-chip sm ${scMode === 'profile' ? 'on' : ''}`}
                          onClick={() => setScMode('profile')}
                        >
                          {tr('По ссылке / нику', 'By link / handle', 'За посиланням / ніком')}
                        </button>
                        <button
                          type="button"
                          className={`m3-chip sm ${scMode === 'token' ? 'on' : ''}`}
                          onClick={() => setScMode('token')}
                        >
                          {tr('По oauth_token', 'By oauth_token', 'За oauth_token')}
                        </button>
                      </div>
                      <p className="dlg-help">
                        {scMode === 'profile'
                          ? tr(
                              'Вставь ссылку soundcloud.com/твой_ник или ник — подтянутся лайки, плейлисты и подписки.',
                              'Paste soundcloud.com/your_handle or handle to pull your likes, playlists, and following.',
                              'Встав посилання soundcloud.com/твій_нік або нік — підтягнуться лайки, плейлісти та підписки.'
                            )
                          : tr(
                              'Скопируй значение куки oauth_token с soundcloud.com (DevTools → Application → Cookies).',
                              'Copy the oauth_token cookie value from soundcloud.com (DevTools → Application → Cookies).',
                              'Скопіюй значення кукі oauth_token із soundcloud.com (DevTools → Application → Cookies).'
                            )}
                      </p>
                      <label className="m3-field">
                        <span>
                          {scMode === 'profile'
                            ? tr('Профиль SoundCloud', 'SoundCloud Profile', 'Профіль SoundCloud')
                            : 'oauth_token'}
                        </span>
                        <input
                          type="text"
                          placeholder={
                            scMode === 'profile'
                              ? 'https://soundcloud.com/username'
                              : '2-298472-123456789-xxxxxxxxxxxx'
                          }
                          value={inputVal}
                          onChange={(e) => setInputVal(e.target.value)}
                          required
                        />
                      </label>
                    </>
                  )}

                  {activeTab === 'spotify' && (
                    <>
                      {services.spotify?.connected && (
                        <div className="m3-banner ok">
                          {tr(
                            'Устройство «Volna» в Spotify Connect:',
                            'Spotify Connect device "Volna":',
                            'Пристрій «Volna» у Spotify Connect:'
                          )}{' '}
                          <b>
                            {spotifyBridgeStatus === 'ready'
                              ? tr(
                                  'Активно (Spotify и Discord видят прослушивания)',
                                  'Active (Spotify & Discord see playback)',
                                  'Активний (Spotify і Discord бачать прослуховування)'
                                )
                              : spotifyBridgeStatus === 'connecting'
                              ? tr(
                                  'Подключаемся к Web Playback SDK…',
                                  'Connecting to Web Playback SDK…',
                                  'Підключаємось до Web Playback SDK…'
                                )
                              : tr(
                                  'Нужен Spotify Premium для Web Playback SDK (девайса Volna)',
                                  'Spotify Premium required for Web Playback SDK (Volna device)',
                                  'Потрібен Spotify Premium для Web Playback SDK (девайсу Volna)'
                                )}
                          </b>
                        </div>
                      )}

                      <div className="sp-mode-grid">
                        <button
                          type="button"
                          className={`sp-mode-card ${spMode === 'client_id' ? 'active' : ''}`}
                          onClick={() => {
                            setSpMode('client_id');
                            setError('');
                            setOkMsg('');
                          }}
                        >
                          <div className="sp-mode-head">
                            <span className="sp-radio" />
                            <b>{tr('Свой Client ID', 'Own Client ID', 'Власний Client ID')}</b>
                          </div>
                          <p>
                            {tr(
                              'Официальный OAuth PKCE без client_secret. Один раз входишь — токен продлевается автоматически, а девайс Volna работает постоянно.',
                              'Official OAuth PKCE without client_secret. Sign in once — token auto-refreshes and the Volna device stays active.',
                              'Офіційний OAuth PKCE без client_secret. Один раз входиш — токен оновлюється автоматично, а девайс Volna працює постійно.'
                            )}
                          </p>
                          <div className="sp-badges">
                            <span className="sp-badge ok">{tr('Официально', 'Official', 'Офіційно')}</span>
                            <span className="sp-badge">{tr('Автопродление', 'Auto-refresh', 'Автопродовження')}</span>
                            <span className="sp-badge">{tr('≈ 2 мин', '≈ 2 min', '≈ 2 хв')}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className={`sp-mode-card ${spMode === 'token' ? 'active' : ''}`}
                          onClick={() => {
                            setSpMode('token');
                            setError('');
                            setOkMsg('');
                          }}
                        >
                          <div className="sp-mode-head">
                            <span className="sp-radio" />
                            <b>{tr('Токен вручную', 'Manual token', 'Токен вручну')}</b>
                          </div>
                          <p>
                            {tr(
                              'Вставить готовый Bearer access_token напрямую. Живёт 1 час, потом нужно обновлять вручную.',
                              'Paste a Bearer access_token directly. Valid for 1 hour, then must be renewed manually.',
                              'Вставити готовий Bearer access_token напряму. Діє 1 годину, потім потрібно оновлювати вручну.'
                            )}
                          </p>
                          <div className="sp-badges">
                            <span className="sp-badge">{tr('Без приложения', 'No app needed', 'Без додатка')}</span>
                            <span className="sp-badge">{tr('1 час', '1 hour', '1 година')}</span>
                          </div>
                        </button>
                      </div>

                      {spMode === 'client_id' ? (
                        <>
                          <div className="sp-step-box">
                            <div className="sp-step-title">
                              {tr(
                                '1. Создай приложение в Spotify Developer Dashboard и добавь Redirect URI:',
                                '1. Create an app in Spotify Developer Dashboard and add this Redirect URI:',
                                '1. Створи додаток у Spotify Developer Dashboard і додай Redirect URI:'
                              )}
                            </div>
                            <div className="sp-copy-row">
                              <code>{spRedirectUri}</code>
                              <button
                                type="button"
                                className="m3-chip sm"
                                onClick={() => {
                                  navigator.clipboard?.writeText(spRedirectUri).catch(() => {});
                                  onSnack(tr('Redirect URI скопирован', 'Redirect URI copied', 'Redirect URI скопійовано'));
                                }}
                              >
                                {tr('Копировать', 'Copy', 'Копіювати')}
                              </button>
                            </div>
                            <a
                              href={SPOTIFY_DASHBOARD_URL}
                              target="_blank"
                              rel="noreferrer"
                              className="tonal-btn-link"
                              style={{ marginTop: 8 }}
                            >
                              <MdIcon name="ext" size={18} />
                              <span>
                                {tr(
                                  'Открыть Spotify Developer Dashboard',
                                  'Open Spotify Developer Dashboard',
                                  'Відкрити Spotify Developer Dashboard'
                                )}
                              </span>
                            </a>
                          </div>

                          <label className="m3-field">
                            <span>
                              {tr(
                                '2. Spotify Client ID (из настроек приложения)',
                                '2. Spotify Client ID (from app settings)',
                                '2. Spotify Client ID (із налаштувань додатка)'
                              )}
                            </span>
                            <input
                              type="text"
                              placeholder={tr(
                                'Например: 8a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d',
                                'Example: 8a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d',
                                'Наприклад: 8a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d'
                              )}
                              value={spClientId}
                              onChange={(e) => setSpClientId(e.target.value)}
                              required
                            />
                          </label>
                        </>
                      ) : (
                        <>
                          <a
                            href={SPOTIFY_DEV_TOKEN_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="tonal-btn-link"
                          >
                            <MdIcon name="ext" size={18} />
                            <span>
                              {tr('Открыть Spotify API / OAuth', 'Open Spotify API / OAuth', 'Відкрити Spotify API / OAuth')}
                            </span>
                          </a>
                          <label className="m3-field">
                            <span>Spotify Bearer access_token</span>
                            <input
                              type="text"
                              placeholder="BQA..."
                              value={inputVal}
                              onChange={(e) => setInputVal(e.target.value)}
                              required
                            />
                          </label>
                        </>
                      )}
                    </>
                  )}

                  {activeTab === 'vk' && (
                    <>
                      <p className="dlg-help">
                        {tr(
                          'Для доступа к VK Миксу, аудиозаписям и плейлистам ВК открой страницу токена (Kate Mobile), нажми «Разрешить» и вставь адресную строку целиком:',
                          'For access to VK Mix, audio tracks and playlists, open the token page (Kate Mobile), tap "Allow" and paste the full address bar URL:',
                          'Для доступу до VK Міксу, аудіозаписів і плейлістів ВК відкрий сторінку токена (Kate Mobile), натисни «Дозволити» і встав увесь адресний рядок:'
                        )}
                      </p>
                      <a
                        href={VK_KATE_OAUTH_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="tonal-btn-link"
                      >
                        <MdIcon name="ext" size={18} />
                        <span>
                          {tr(
                            '1. Получить аудио-токен ВК',
                            '1. Get VK audio token',
                            '1. Отримати аудіо-токен ВК'
                          )}
                        </span>
                      </a>
                      <label className="m3-field">
                        <span>
                          {tr(
                            '2. Ссылка blank.html#access_token=... или токен',
                            '2. Link blank.html#access_token=... or token',
                            '2. Посилання blank.html#access_token=... або токен'
                          )}
                        </span>
                        <input
                          type="text"
                          placeholder="https://oauth.vk.com/blank.html#access_token=vk1.a..."
                          value={inputVal}
                          onChange={(e) => setInputVal(e.target.value)}
                          required
                        />
                      </label>
                    </>
                  )}

                  {activeTab === 'deezer' && (
                    <>
                      <p className="dlg-help">
                        {tr(
                          'Один HiFi ARL-токен Deezer позволяет стягивать настоящий 1411 kbps FLAC для любого трека из Яндекс Волны, Spotify, SoundCloud или ВК (с сохранением телеметрии Яндекса!).',
                          'A single Deezer HiFi ARL token unlocks true 1411 kbps FLAC for any track across Yandex Vibe, Spotify, SoundCloud, or VK (keeping Yandex telemetry intact!).',
                          'Один HiFi ARL-токен Deezer дозволяє отримувати справжній 1411 kbps FLAC для будь-якого треку з Яндекс Хвилі, Spotify, SoundCloud або ВК (зі збереженням телеметрії Яндекса!).'
                        )}
                      </p>
                      <div className="chips-wrap">
                        <button
                          type="button"
                          className={`m3-chip sm ${!deezerSharedMode ? 'on' : ''}`}
                          onClick={() => setDeezerSharedMode(false)}
                        >
                          {tr('Личный ARL', 'Personal ARL', 'Особистий ARL')}
                        </button>
                        <button
                          type="button"
                          className={`m3-chip sm ${deezerSharedMode ? 'on' : ''}`}
                          onClick={() => setDeezerSharedMode(true)}
                        >
                          {tr('Общий серверный ARL', 'Shared server ARL', 'Спільний серверний ARL')}{' '}
                          {services.deezer_shared_available ? '✓' : ''}
                        </button>
                      </div>
                      <label className="m3-field">
                        <span>
                          {deezerSharedMode
                            ? tr(
                                'Общий Deezer ARL для всех пользователей сервера',
                                'Shared Deezer ARL for all server users',
                                'Спільний Deezer ARL для всіх користувачів сервера'
                              )
                            : tr(
                                'Твой Deezer cookie arl (192 символа)',
                                'Your Deezer arl cookie (192 chars)',
                                'Твій Deezer cookie arl (192 символи)'
                              )}
                        </span>
                        <input
                          type="text"
                          placeholder={tr(
                            'Вставь значение cookie arl из deezer.com…',
                            'Paste the arl cookie value from deezer.com…',
                            'Встав значення cookie arl із deezer.com…'
                          )}
                          value={inputVal}
                          onChange={(e) => setInputVal(e.target.value)}
                          required
                        />
                      </label>
                    </>
                  )}

                  {error && <div className="m3-banner err">{error}</div>}
                  {okMsg && <div className="m3-banner ok">{okMsg}</div>}

                  <div className="acts">
                    <button type="button" className="tbtn" onClick={onClose}>
                      {tr('Закрыть', 'Close', 'Закрити')}
                    </button>
                    <button type="submit" className="fbtn" disabled={busy}>
                      {busy
                        ? activeTab === 'spotify' && spMode === 'client_id'
                          ? tr('Ожидаем вход…', 'Waiting for login…', 'Очікуємо вхід…')
                          : tr('Проверка…', 'Checking…', 'Перевірка…')
                        : activeTab === 'spotify' && spMode === 'client_id'
                        ? tr('Войти через Spotify', 'Sign in with Spotify', 'Увійти через Spotify')
                        : tr('Сохранить', 'Save', 'Зберегти')}
                    </button>
                  </div>
                </form>
              </>
            )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
