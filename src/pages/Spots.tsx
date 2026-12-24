import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw, Send, Signal, Radio, LogIn } from 'lucide-react';
import { Notice, Spinner } from '../components/Badges';
import { SpotCard } from '../components/SpotCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import type { Site, Spot } from '../types';
import { MODES } from '../../shared/scoring';

export function SpotsPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [spots, setSpots] = useState<Spot[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [callsign, setCallsign] = useState(user?.callsign ?? '');
  const [ref, setRef] = useState(searchParams.get('ref')?.toUpperCase() ?? '');
  const [freq, setFreq] = useState('');
  const [mode, setMode] = useState('SSB');
  const [duration, setDuration] = useState('120');
  const [comment, setComment] = useState('');
  const [color, setColor] = useState('');
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    if (user) setCallsign((prev) => prev || user.callsign);
  }, [user]);

  const loadSpots = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const data = await api<{ spots: Spot[] }>('/spots?limit=60');
      setSpots(data.spots);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadSpots(false);
    api<{ sites: Site[] }>('/sites')
      .then((data) => {
        setSites(data.sites);
        setRef((prev) => {
          if (prev) return prev;
          return data.sites[0]?.ref ?? '';
        });
      })
      .catch(() => undefined);
    pollRef.current = window.setInterval(() => loadSpots(true), 30_000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [loadSpots]);

  useEffect(() => {
    const fromQuery = searchParams.get('ref')?.toUpperCase();
    if (fromQuery) setRef(fromQuery);
  }, [searchParams]);

  const sortedModes = useMemo(() => MODES, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    if (!ref) {
      setFormError(t('spots.form.no_sites'));
      return;
    }
    setSubmitting(true);
    try {
      const data = await api<{ spot: Spot }>('/spots', {
        method: 'POST',
        body: JSON.stringify({
          callsign,
          ref,
          freq_khz: Number(freq),
          mode,
          duration_minutes: Number(duration),
          comment,
          outfit_color: color,
        }),
      });
      setNotice(t('spots.posted'));
      setComment('');
      setColor('');
      setFreq('');
      setSpots((prev) => [data.spot, ...prev].filter((s, i, arr) => arr.findIndex((x) => x.id === s.id) === i));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (spot: Spot) => {
    if (!window.confirm(t('dash.delete_confirm'))) return;
    try {
      await api(`/spots/${spot.id}`, { method: 'DELETE' });
      setSpots((prev) => prev.filter((s) => s.id !== spot.id));
      setNotice(t('spots.deleted'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  return (
    <div className="page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <span className="live-dot" /> {t('spots.eyebrow')}
            </span>
            <h1 className="page-title">{t('spots.title')}</h1>
            <p className="page-sub">{t('spots.sub')}</p>
          </div>
          <div className="page-head-meta">
            <span className="count-pill">
              <Signal size={14} /> {t('spots.count', { n: spots.length })}
            </span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => loadSpots(false)} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} /> {t('common.refresh')}
            </button>
            <span className="auto-note">{t('common.auto_refresh')}</span>
          </div>
        </header>

        {error && <Notice kind="error">{error}</Notice>}

        <div className="spots-layout">
          <section className="spots-feed" aria-label={t('spots.feed_title')}>
            <div className="feed-head">
              <h2>
                <Radio size={18} /> {t('spots.feed_title')}
              </h2>
              <span className="mono-note">{t('home.live_footer')}</span>
            </div>
            {loading ? (
              <Spinner label={t('common.loading')} />
            ) : spots.length === 0 ? (
              <div className="empty-card card">
                <div className="empty-art">
                  <Radio size={30} />
                </div>
                <h3>{t('spots.feed_empty_title')}</h3>
                <p>{t('spots.feed_empty_text')}</p>
              </div>
            ) : (
              <div className="spot-list">
                {spots.map((spot) => (
                  <SpotCard
                    key={spot.id}
                    spot={spot}
                    canDelete={!!user && (spot.mine || user.role === 'admin')}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </section>

          <aside className="spots-aside">
            <div className="form-card card">
              <div className="form-card-head">
                <span className="card-tape" />
                <h2>{t('spots.post_title')}</h2>
                <p>{t('spots.post_sub')}</p>
              </div>
              {notice && <Notice>{notice}</Notice>}
              {formError && <Notice kind="error">{formError}</Notice>}
              {!user ? (
                <div className="login-prompt">
                  <p>
                    <LogIn size={16} /> {t('spots.login_prompt')}
                  </p>
                  <Link to="/login" className="btn btn-pink btn-block">
                    {t('common.login')}
                  </Link>
                </div>
              ) : (
                <form className="form-stack" onSubmit={handleSubmit}>
                  <div className="field">
                    <label htmlFor="spot-callsign">{t('spots.form.callsign')}</label>
                    <input
                      id="spot-callsign"
                      className="input"
                      value={callsign}
                      onChange={(e) => setCallsign(e.target.value.toUpperCase())}
                      required
                      maxLength={12}
                      placeholder={t('auth.callsign_placeholder')}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="spot-ref">{t('spots.form.ref')}</label>
                    {sites.length === 0 ? (
                      <p className="field-hint">
                        <Link to="/sites" className="text-link">
                          {t('spots.form.no_sites')}
                        </Link>
                      </p>
                    ) : (
                      <select id="spot-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} required>
                        <option value="">{t('spots.form.ref_placeholder')}</option>
                        {sites.map((site) => (
                          <option key={site.ref} value={site.ref}>
                            {site.ref} · {site.name} ({t(`site.${site.type}`)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="spot-freq">{t('spots.form.freq')}</label>
                      <input
                        id="spot-freq"
                        className="input"
                        type="number"
                        min={1}
                        max={1300000}
                        step={1}
                        value={freq}
                        onChange={(e) => setFreq(e.target.value)}
                        placeholder={t('spots.form.freq_placeholder')}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="spot-mode">{t('spots.form.mode')}</label>
                      <select id="spot-mode" className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
                        {sortedModes.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="spot-duration">{t('spots.form.duration')}</label>
                      <select id="spot-duration" className="input" value={duration} onChange={(e) => setDuration(e.target.value)}>
                        <option value="30">{t('spots.form.duration_30')}</option>
                        <option value="60">{t('spots.form.duration_60')}</option>
                        <option value="120">{t('spots.form.duration_120')}</option>
                        <option value="240">{t('spots.form.duration_240')}</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="spot-color">{t('spots.form.color')}</label>
                      <input
                        id="spot-color"
                        className="input"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        placeholder={t('spots.form.color_placeholder')}
                        maxLength={30}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="spot-comment">{t('spots.form.comment')}</label>
                    <input
                      id="spot-comment"
                      className="input"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={t('spots.form.comment_placeholder')}
                      maxLength={240}
                    />
                  </div>
                  <button type="submit" className="btn btn-pink btn-block" disabled={submitting}>
                    <Send size={16} /> {submitting ? t('common.submitting') : t('spots.form.submit')}
                  </button>
                </form>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
