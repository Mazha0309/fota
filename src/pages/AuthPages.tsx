import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { Notice } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../lib/i18n';

function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="page auth-page">
      <div className="container auth-wrap">
        <div className="auth-card card">
          <div className="auth-art" aria-hidden="true">
            <div className="auth-art-rings" />
            <span className="auth-art-badge">CQ FOTA</span>
            <div className="auth-art-logo">
              <svg viewBox="0 0 64 64" width="64" height="64">
                <circle cx="32" cy="25" r="6.5" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" />
                <path d="M32 31.5 L24.5 52 H39.5 Z" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" strokeLinejoin="round" />
                <path d="M18 16 C10.5 23.5 10.5 31.5 18 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
                <path d="M46 16 C53.5 23.5 53.5 31.5 46 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
                <path d="M13 10 C2.5 21 2.5 33.5 13 44.5" fill="none" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
                <path d="M51 10 C61.5 21 61.5 33.5 51 44.5" fill="none" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>
            <h2>{t('auth.art_title')}</h2>
            <p>{t('auth.art_text')}</p>
            <span className="auth-art-sticker">73!</span>
          </div>
          <div className="auth-form">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { t } = useLang();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [callsign, setCallsign] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ callsign, password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <span className="eyebrow">
        <LogIn size={14} /> {t('nav.login')}
      </span>
      <h1>{t('auth.login_title')}</h1>
      <p className="auth-sub">{t('auth.login_sub')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="login-callsign">{t('common.callsign')}</label>
          <input
            id="login-callsign"
            className="input"
            value={callsign}
            onChange={(e) => setCallsign(e.target.value.toUpperCase())}
            placeholder={t('auth.callsign_placeholder')}
            autoComplete="username"
            required
          />
        </div>
        <div className="field">
          <div className="label-row">
            <label htmlFor="login-password">{t('common.password')}</label>
            <Link to="/forgot" className="forgot-link">
              {t('auth.forgot')}
            </Link>
          </div>
          <input
            id="login-password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <button type="submit" className="btn btn-pink btn-block" disabled={submitting}>
          <LogIn size={16} /> {submitting ? t('common.submitting') : t('auth.login_btn')}
        </button>
      </form>
      <p className="auth-switch">
        {t('auth.no_account')}{' '}
        <Link to="/register" className="text-link">
          {t('auth.to_register')} <ArrowRight size={14} />
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { t } = useLang();
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [callsign, setCallsign] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== password2) {
      setError(t('auth.password_mismatch'));
      return;
    }
    setSubmitting(true);
    try {
      await register({ callsign, display_name: displayName, email, password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <span className="eyebrow">
        <UserPlus size={14} /> {t('nav.register')}
      </span>
      <h1>{t('auth.register_title')}</h1>
      <p className="auth-sub">{t('auth.register_sub')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="reg-callsign">{t('common.callsign')}</label>
            <input
              id="reg-callsign"
              className="input"
              value={callsign}
              onChange={(e) => setCallsign(e.target.value.toUpperCase())}
              placeholder={t('auth.callsign_placeholder')}
              autoComplete="username"
              required
              maxLength={12}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-name">{t('common.display_name')}</label>
            <input
              id="reg-name"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('auth.display_placeholder')}
              required
              maxLength={40}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="reg-email">{t('common.email')}</label>
          <input
            id="reg-email"
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>
        <div className="field">
          <label htmlFor="reg-password">{t('common.password')}</label>
          <input
            id="reg-password"
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <span className="field-hint">{t('auth.password_hint')}</span>
        </div>
        <div className="field">
          <label htmlFor="reg-password2">{t('auth.confirm_password')}</label>
          <input
            id="reg-password2"
            className="input"
            type="password"
            value={password2}
            onChange={(e) => setPassword2(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        <button type="submit" className="btn btn-pink btn-block" disabled={submitting}>
          <UserPlus size={16} /> {submitting ? t('common.submitting') : t('auth.register_btn')}
        </button>
      </form>
      <p className="auth-switch">
        {t('auth.has_account')}{' '}
        <Link to="/login" className="text-link">
          {t('auth.to_login')} <ArrowRight size={14} />
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPage() {
  const { t } = useLang();
  return (
    <AuthShell>
      <span className="eyebrow">
        <KeyRound size={14} /> {t('auth.forgot_title')}
      </span>
      <h1>{t('auth.forgot_title')}</h1>
      <p className="auth-sub">{t('auth.forgot_text')}</p>
      <Link to="/login" className="btn btn-pink btn-block">
        <ArrowLeft size={16} /> {t('auth.back_login')}
      </Link>
    </AuthShell>
  );
}
