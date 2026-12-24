import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, LogIn, Radio, RefreshCw, Send, Signal, Trash2 } from 'lucide-react';
import { Notice, SiteTypeBadge, Spinner } from '../components/Badges';
import { SpotCard } from '../components/SpotCard';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { Schedule, Site, Spot } from '../types';
import { MODES } from '../../shared/scoring';

export function SpotsPage() {
  const { t, lang } = useLang();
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
  const [duration, setDuration] = useState('30');
  const [comment, setComment] = useState('');
  const [color, setColor] = useState('');
  const pollRef = useRef<number | null>(null);

  // Scheduled activations
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [schedRef, setSchedRef] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [schedDuration, setSchedDuration] = useState('120');
  const [schedBand, setSchedBand] = useState('');
  const [schedMode, setSchedMode] = useState('SSB');
  const [schedComment, setSchedComment] = useState('');
  const [schedNotice, setSchedNotice] = useState('');
  const [schedError, setSchedError] = useState('');
  const [schedSubmitting, setSchedSubmitting] = useState(false);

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

  const loadSchedules = useCallback(async () => {
    try {
      const data = await api<{ schedules: Schedule[] }>('/schedules');
      setSchedules(data.schedules);
    } catch {
      // schedule list is best-effort; ignore transient errors
    }
  }, []);

  useEffect(() => {
    loadSpots(false);
    loadSchedules();
    api<{ sites: Site[] }>('/sites')
      .then((data) => {
        setSites(data.sites);
        setRef((prev) => prev || data.sites[0]?.ref || '');
        setSchedRef((prev) => prev || data.sites[0]?.ref || '');
      })
      .catch(() => undefined);
    pollRef.current = window.setInterval(() => {
      loadSpots(true);
      loadSchedules();
    }, 30_000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [loadSpots, loadSchedules]);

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
    if (!window.confirm(t('spots.qrt_confirm'))) return;
    try {
      await api(`/spots/${spot.id}`, { method: 'DELETE' });
      setSpots((prev) => prev.filter((s) => s.id !== spot.id));
      setNotice(t('spots.deleted'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const handleRespot = async (spot: Spot) => {
    setError('');
    try {
      const data = await api<{ spot: Spot }>(`/spots/${spot.id}/respot`, { method: 'POST' });
      setSpots((prev) =>
        [data.spot, ...prev.filter((s) => s.id !== spot.id)].sort((a, b) => b.spotted_at - a.spotted_at),
      );
      setNotice(t('spots.respot_done'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSchedError('');
    setSchedNotice('');
    if (!schedRef) {
      setSchedError(t('sched.no_sites'));
      return;
    }
    const startsAt = new Date(schedTime).getTime();
    if (!schedTime || !Number.isFinite(startsAt)) {
      setSchedError(t('common.error'));
      return;
    }
    setSchedSubmitting(true);
    try {
      const data = await api<{ schedule: Schedule }>('/schedules', {
        method: 'POST',
        body: JSON.stringify({
          site_ref: schedRef,
          starts_at: startsAt,
          duration_minutes: Number(schedDuration),
          band: schedBand,
          mode: schedMode,
          comment: schedComment,
        }),
      });
      setSchedules((prev) => [...prev, data.schedule].sort((a, b) => a.starts_at - b.starts_at));
      setSchedNotice(t('sched.posted'));
      setSchedTime('');
      setSchedBand('');
      setSchedComment('');
      await loadSchedules();
    } catch (err) {
      setSchedError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSchedSubmitting(false);
    }
  };

  const handleScheduleDelete = async (sc: Schedule) => {
    if (!window.confirm(t('sched.delete_confirm'))) return;
    try {
      await api(`/schedules/${sc.id}`, { method: 'DELETE' });
      setSchedules((prev) => prev.filter((x) => x.id !== sc.id));
      setSchedNotice(t('sched.deleted'));
    } catch (err) {
      setSchedError(err instanceof Error ? err.message : t('common.error'));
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
                    onRespot={user ? handleRespot : undefined}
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

        <section className="schedule-section">
          <div className="section-head">
            <div>
              <span className="section-kicker">
                <CalendarClock size={14} /> {t('sched.title')}
              </span>
              <h2 className="section-title">{t('sched.title')}</h2>
            </div>
            <p className="section-note">{t('sched.sub')}</p>
          </div>
          <div className="schedule-layout">
            <div className="schedule-list">
              {schedules.length === 0 ? (
                <div className="empty-card card">
                  <div className="empty-art">
                    <CalendarClock size={28} />
                  </div>
                  <p>{t('sched.empty')}</p>
                </div>
              ) : (
                schedules.map((sc) => {
                  const now = Date.now();
                  const end = sc.starts_at + sc.duration_minutes * 60000;
                  const onNow = now >= sc.starts_at - 15 * 60000 && now <= end;
                  return (
                    <article key={sc.id} className="schedule-item card">
                      <div className="schedule-main">
                        <div className="spot-topline">
                          <span className="spot-callsign">{sc.callsign}</span>
                          <span className="ref-tag">{sc.site_ref}</span>
                          {onNow ? (
                            <span className="mode-pill live-pill">{t('sched.on_now')}</span>
                          ) : (
                            <span className="schedule-chip">{t('sched.upcoming')}</span>
                          )}
                        </div>
                        <div className="schedule-when">
                          <CalendarClock size={14} /> {formatDateTime(sc.starts_at, lang)} · {t('sched.duration_n', { n: sc.duration_minutes })}
                        </div>
                        <div className="schedule-site">
                          {sc.site_name || sc.site_ref}
                          {sc.site_type && <SiteTypeBadge type={sc.site_type} />}
                          {sc.band && <span className="schedule-chip">{sc.band}</span>}
                          {sc.mode && <span className="schedule-chip">{sc.mode}</span>}
                        </div>
                        {sc.comment && <p className="spot-comment">{sc.comment}</p>}
                      </div>
                      {user && (sc.user_id === user.id || user.role === 'admin') && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => handleScheduleDelete(sc)}
                          title={t('common.delete')}
                          aria-label={t('common.delete')}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </article>
                  );
                })
              )}
            </div>
            <aside className="schedule-aside">
              <div className="form-card card">
                <div className="form-card-head">
                  <span className="card-tape" />
                  <h2>{t('sched.form_title')}</h2>
                  <p>{t('sched.form_sub')}</p>
                </div>
                {schedNotice && <Notice>{schedNotice}</Notice>}
                {schedError && <Notice kind="error">{schedError}</Notice>}
                {!user ? (
                  <div className="login-prompt">
                    <p>
                      <LogIn size={16} /> {t('sched.login_prompt')}
                    </p>
                    <Link to="/login" className="btn btn-pink btn-block">
                      {t('common.login')}
                    </Link>
                  </div>
                ) : sites.length === 0 ? (
                  <p className="field-hint">{t('sched.no_sites')}</p>
                ) : (
                  <form className="form-stack" onSubmit={handleScheduleSubmit}>
                    <div className="field">
                      <label htmlFor="sched-site">{t('sched.site')}</label>
                      <select id="sched-site" className="input" value={schedRef} onChange={(e) => setSchedRef(e.target.value)} required>
                        {sites.map((site) => (
                          <option key={site.ref} value={site.ref}>
                            {site.ref} · {site.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="sched-time">{t('sched.time')}</label>
                        <input
                          id="sched-time"
                          className="input"
                          type="datetime-local"
                          value={schedTime}
                          onChange={(e) => setSchedTime(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="sched-duration">{t('sched.duration')}</label>
                        <select id="sched-duration" className="input" value={schedDuration} onChange={(e) => setSchedDuration(e.target.value)}>
                          {[60, 120, 180, 240, 360].map((n) => (
                            <option key={n} value={n}>
                              {t('sched.duration_n', { n })}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="sched-band">{t('sched.band')}</label>
                        <input
                          id="sched-band"
                          className="input"
                          value={schedBand}
                          onChange={(e) => setSchedBand(e.target.value)}
                          placeholder="20m"
                          maxLength={12}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="sched-mode">{t('sched.mode')}</label>
                        <select id="sched-mode" className="input" value={schedMode} onChange={(e) => setSchedMode(e.target.value)}>
                          {MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="sched-comment">{t('sched.comment')}</label>
                      <input
                        id="sched-comment"
                        className="input"
                        value={schedComment}
                        onChange={(e) => setSchedComment(e.target.value)}
                        placeholder={t('sched.comment_placeholder')}
                        maxLength={240}
                      />
                    </div>
                    <button type="submit" className="btn btn-mint btn-block" disabled={schedSubmitting}>
                      <CalendarClock size={16} /> {schedSubmitting ? t('common.submitting') : t('sched.submit')}
                    </button>
                  </form>
                )}
              </div>
            </aside>
          </div>
        </section>
      </div>
    </div>
  );
}
