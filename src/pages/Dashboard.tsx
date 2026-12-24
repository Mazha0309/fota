import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Compass,
  Download,
  FileText,
  Lock,
  MapPin,
  PencilRuler,
  Radio,
  Repeat,
  Send,
  Signal,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { Notice, SiteTypeBadge, Spinner, TierBadge } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDateTime, todayISO } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { AchievementItem, Activation, DashboardData, HunterQso, Site } from '../types';
import { parseLogText } from '../../shared/logparser';
import {
  MODES,
  TIERS,
  computeActivationPoints,
  type SiteType,
} from '../../shared/scoring';

export function DashboardPage() {
  const { t, lang } = useLang();
  const { user, loading: authLoading } = useAuth();

  const [dash, setDash] = useState<DashboardData | null>(null);
  const [activations, setActivations] = useState<Activation[]>([]);
  const [hunterQsos, setHunterQsos] = useState<HunterQso[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<'activations' | 'hunter'>('activations');

  // Activation form
  const [actSite, setActSite] = useState('');
  const [actDate, setActDate] = useState(todayISO());
  const [qsoCount, setQsoCount] = useState('0');
  const [parseStatus, setParseStatus] = useState<'idle' | 'parsing' | 'ok' | 'error'>('idle');
  const [parseMsg, setParseMsg] = useState('');
  const [colorQsos, setColorQsos] = useState('0');
  const [band, setBand] = useState('');
  const [mode, setMode] = useState('SSB');
  const [powered, setPowered] = useState<'portable' | 'mains'>('portable');
  const [attire, setAttire] = useState<'casual' | 'non_everyday'>('casual');
  const [antenna, setAntenna] = useState<'commercial' | 'homebrew'>('commercial');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [actNotice, setActNotice] = useState('');
  const [actError, setActError] = useState('');
  const [actSubmitting, setActSubmitting] = useState(false);

  // Hunter form
  const [huntRef, setHuntRef] = useState('');
  const [activator, setActivator] = useState('');
  const [huntDate, setHuntDate] = useState(todayISO());
  const [huntBand, setHuntBand] = useState('');
  const [huntMode, setHuntMode] = useState('SSB');
  const [huntColor, setHuntColor] = useState('');
  const [huntP2p, setHuntP2p] = useState(false);
  const [huntP2pRef, setHuntP2pRef] = useState('');
  const [huntFile, setHuntFile] = useState<File | null>(null);
  const huntFileRef = useRef<HTMLInputElement | null>(null);
  const [huntNotice, setHuntNotice] = useState('');
  const [huntError, setHuntError] = useState('');
  const [huntSubmitting, setHuntSubmitting] = useState(false);

  // Change password form
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwNotice, setPwNotice] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const [dashRes, actsRes, huntRes, sitesRes] = await Promise.all([
        api<DashboardData>('/dashboard'),
        api<{ activations: Activation[] }>('/activations/mine'),
        api<{ qsos: HunterQso[] }>('/hunter-qsos/mine'),
        api<{ sites: Site[] }>('/sites'),
      ]);
      setDash(dashRes);
      setActivations(actsRes.activations);
      setHunterQsos(huntRes.qsos);
      setSites(sitesRes.sites);
      setActSite((prev) => prev || sitesRes.sites[0]?.ref || '');
      setHuntRef((prev) => prev || sitesRes.sites[0]?.ref || '');
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    if (!authLoading) loadData();
  }, [authLoading, loadData]);

  const selectedSite = useMemo(() => sites.find((s) => s.ref === actSite), [sites, actSite]);

  const preview = useMemo(() => {
    if (!selectedSite) return null;
    const count = Math.max(0, Math.floor(Number(qsoCount) || 0));
    const colorCount = Math.max(0, Math.min(count, Math.floor(Number(colorQsos) || 0)));
    return computeActivationPoints({
      siteType: selectedSite.type as SiteType,
      qsoCount: count,
      colorQsos: colorCount,
      attire,
      powered,
      antenna,
    });
  }, [selectedSite, qsoCount, colorQsos, attire, powered, antenna]);

  if (authLoading) {
    return (
      <div className="page">
        <div className="container">
          <Spinner label={t('common.loading')} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page">
        <div className="container">
          <div className="empty-card card">
            <div className="empty-art">
              <Trophy size={30} />
            </div>
            <h3>{t('dash.login_title')}</h3>
            <p>{t('dash.login_text')}</p>
            <Link to="/login" className="btn btn-pink">
              {t('common.login')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const nextTier = dash?.tier.next ? TIERS.find((x) => x.key === dash.tier.next) ?? null : null;

  const handleActFileChange = async (picked: File | null) => {
    setFile(picked);
    setActNotice('');
    setActError('');
    if (!picked) {
      setQsoCount('0');
      setParseStatus('idle');
      setParseMsg('');
      return;
    }
    setParseStatus('parsing');
    setParseMsg(t('dash.act.parse_parsing'));
    try {
      const text = await picked.text();
      const result = parseLogText(picked.name, text);
      if (result.issues.length > 0) {
        const first = result.issues[0];
        setQsoCount('0');
        setParseStatus('error');
        setParseMsg(t('dash.act.parse_error', { msg: first.row > 0 ? `#${first.row} ${first.message}` : first.message }));
        return;
      }
      setQsoCount(String(result.qsoCount));
      setColorQsos((prev) => String(Math.min(Number(prev) || 0, result.qsoCount)));
      if (result.dates.length === 1) setActDate(result.dates[0]);
      setParseStatus('ok');
      setParseMsg(t('dash.act.parse_ok', { n: result.qsoCount, d: result.duplicates }));
    } catch {
      setQsoCount('0');
      setParseStatus('error');
      setParseMsg(t('dash.act.parse_error', { msg: 'read error' }));
    }
  };

  const submitActivation = async (e: FormEvent) => {
    e.preventDefault();
    setActNotice('');
    setActError('');
    if (!file) {
      setActError(t('dash.act.log_required'));
      return;
    }
    if (parseStatus === 'error') {
      setActError(parseMsg);
      return;
    }
    setActSubmitting(true);
    try {
      const form = new FormData();
      form.set('site_ref', actSite);
      form.set('activated_at', actDate);
      form.set('color_qsos', String(Math.max(0, Math.floor(Number(colorQsos) || 0))));
      form.set('band', band);
      form.set('mode', mode);
      form.set('powered', powered);
      form.set('attire', attire);
      form.set('antenna', antenna);
      form.set('notes', notes);
      if (file) form.set('log_file', file);
      const res = await api<{ activation: Activation; auto_credited?: number }>('/activations', { method: 'POST', body: form });
      const extra = res.auto_credited ? ` · ${t('dash.act.auto_credited', { n: res.auto_credited })}` : '';
      setActNotice(t('dash.act.submitted', { pts: res.activation.total_points }) + extra);
      setQsoCount('0');
      setColorQsos('0');
      setBand('');
      setNotes('');
      setFile(null);
      setParseStatus('idle');
      setParseMsg('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadData();
    } catch (err) {
      setActError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setActSubmitting(false);
    }
  };

  const deleteActivation = async (a: Activation) => {
    if (!window.confirm(t('dash.delete_confirm'))) return;
    try {
      await api(`/activations/${a.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setActError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const submitHunter = async (e: FormEvent) => {
    e.preventDefault();
    setHuntNotice('');
    setHuntError('');
    if (huntP2p && !huntP2pRef) {
      setHuntError(t('dash.hunt.p2p_required'));
      return;
    }
    setHuntSubmitting(true);
    try {
      const form = new FormData();
      form.set('site_ref', huntRef);
      form.set('activator_callsign', activator);
      form.set('band', huntBand);
      form.set('mode', huntMode);
      form.set('qso_date', huntDate);
      form.set('outfit_color', huntColor);
      form.set('p2p', huntP2p ? '1' : '0');
      if (huntP2p) form.set('p2p_ref', huntP2pRef);
      if (huntFile) form.set('log_file', huntFile);
      const res = await api<{ qso: HunterQso; upgraded?: boolean }>('/hunter-qsos', {
        method: 'POST',
        body: form,
      });
      setHuntNotice(
        res.upgraded
          ? t('dash.hunt.upgraded', { pts: res.qso.points })
          : t('dash.hunt.submitted', { pts: res.qso.points }),
      );
      setActivator('');
      setHuntBand('');
      setHuntColor('');
      setHuntP2p(false);
      setHuntP2pRef('');
      setHuntFile(null);
      if (huntFileRef.current) huntFileRef.current.value = '';
      await loadData();
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setHuntSubmitting(false);
    }
  };

  const deleteHunter = async (qso: HunterQso) => {
    if (!window.confirm(t('dash.delete_confirm'))) return;
    try {
      await api(`/hunter-qsos/${qso.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const submitChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwNotice('');
    setPwError('');
    if (newPw !== newPw2) {
      setPwError(t('dash.pw_mismatch'));
      return;
    }
    setPwSubmitting(true);
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      });
      setCurPw('');
      setNewPw('');
      setNewPw2('');
      setPwNotice(t('dash.pw_changed'));
    } catch (err) {
      setPwError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setPwSubmitting(false);
    }
  };

  const stats = dash?.stats;

  return (
    <div className="page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Sparkles size={14} /> {t('dash.eyebrow')}
            </span>
            <h1 className="page-title">{t('dash.title', { name: user.display_name })}</h1>
            <p className="page-sub">{t('dash.sub', { call: user.callsign })}</p>
          </div>
          <div className="page-head-meta">
            {user.role === 'admin' && (
              <Link to="/admin" className="btn btn-sm btn-butter">
                <PencilRuler size={15} /> {t('dash.admin_link')}
              </Link>
            )}
          </div>
        </header>

        {loadError && <Notice kind="error">{loadError}</Notice>}

        {loading || !stats || !dash ? (
          <Spinner label={t('common.loading')} />
        ) : (
          <>
            <section className="stat-grid">
              <div className="stat-card card stat-pink">
                <Trophy size={20} />
                <strong>{stats.points}</strong>
                <span>{t('dash.stat_points')}</span>
              </div>
              <div className="stat-card card stat-mint">
                <Radio size={20} />
                <strong>{stats.activations}</strong>
                <span>{t('dash.stat_activations')}</span>
              </div>
              <div className="stat-card card stat-butter">
                <Signal size={20} />
                <strong>{stats.qsos}</strong>
                <span>{t('dash.stat_qsos')}</span>
              </div>
              <div className="stat-card card stat-lilac">
                <MapPin size={20} />
                <strong>{stats.sites}</strong>
                <span>{t('dash.stat_sites')}</span>
              </div>
              <div className="stat-card card stat-cream">
                <Sparkles size={20} />
                <strong>{stats.dressedActivations}</strong>
                <span>{t('dash.stat_dressed')}</span>
              </div>
            </section>

            <section className="tier-progress card">
              <div className="tier-progress-head">
                <div>
                  <span className="section-kicker">{t('dash.tier_title')}</span>
                  <div className="tier-current-row">
                    <span className="tier-label">{t('dash.tier_current')}</span>
                    <TierBadge tier={dash.tier.current} showNick />
                  </div>
                </div>
                <div className="tier-next-box">
                  {nextTier ? (
                    <>
                      <span className="tier-label">{t('dash.tier_next')}</span>
                      <TierBadge tier={nextTier.key} showNick />
                    </>
                  ) : (
                    <span className="tier-max">{t('dash.tier_max')}</span>
                  )}
                </div>
              </div>
              {nextTier && (
                <div className="progress-list">
                  <ProgressRow
                    label={t('dash.progress_points', { cur: stats.points, target: nextTier.minPoints })}
                    cur={stats.points}
                    target={nextTier.minPoints}
                    tone="pink"
                  />
                  {nextTier.minSites > 0 && (
                    <ProgressRow
                      label={t('dash.progress_sites', { cur: stats.sites, target: nextTier.minSites })}
                      cur={stats.sites}
                      target={nextTier.minSites}
                      tone="mint"
                    />
                  )}
                  {nextTier.minSummits > 0 && (
                    <ProgressRow
                      label={t('dash.progress_summits', { cur: stats.summits, target: nextTier.minSummits })}
                      cur={stats.summits}
                      target={nextTier.minSummits}
                      tone="lilac"
                    />
                  )}
                  {nextTier.minWaters > 0 && (
                    <ProgressRow
                      label={t('dash.progress_waters', { cur: stats.waters, target: nextTier.minWaters })}
                      cur={stats.waters}
                      target={nextTier.minWaters}
                      tone="butter"
                    />
                  )}
                </div>
              )}
            </section>

            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'activations'}
                className={`tab-btn ${tab === 'activations' ? 'is-active' : ''}`}
                onClick={() => setTab('activations')}
              >
                <Radio size={16} /> {t('dash.tab_activations')}
                <span className="tab-count">{activations.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'hunter'}
                className={`tab-btn ${tab === 'hunter' ? 'is-active' : ''}`}
                onClick={() => setTab('hunter')}
              >
                <Signal size={16} /> {t('dash.tab_hunter')}
                <span className="tab-count">{hunterQsos.length}</span>
              </button>
            </div>

            {tab === 'activations' ? (
              <div className="dash-layout">
                <aside className="dash-form">
                  <div className="form-card card">
                    <div className="form-card-head">
                      <span className="card-tape" />
                      <h2>{t('dash.act_form_title')}</h2>
                      <p>{t('dash.act_form_sub')}</p>
                    </div>
                    {actNotice && <Notice>{actNotice}</Notice>}
                    {actError && <Notice kind="error">{actError}</Notice>}
                    <form className="form-stack" onSubmit={submitActivation}>
                      <div className="field-row">
                        <div className="field">
                          <label htmlFor="act-site">{t('dash.act.site')}</label>
                          {sites.length === 0 ? (
                            <span className="field-hint">
                              <Link to="/sites" className="text-link">
                                {t('spots.form.no_sites')}
                              </Link>
                            </span>
                          ) : (
                            <select id="act-site" className="input" value={actSite} onChange={(e) => setActSite(e.target.value)} required>
                              <option value="">{t('dash.act.site_placeholder')}</option>
                              {sites.map((s) => (
                                <option key={s.ref} value={s.ref}>
                                  {s.ref} · {s.name} ({t(`site.${s.type}`)})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className="field">
                          <label htmlFor="act-date">{t('dash.act.date')}</label>
                          <input id="act-date" className="input" type="date" value={actDate} onChange={(e) => setActDate(e.target.value)} required />
                        </div>
                      </div>

                      <div className="field-row">
                        <div className="field">
                          <label htmlFor="act-qso">{t('dash.act.qso_count')}</label>
                          <input
                            id="act-qso"
                            className="input input-readonly"
                            type="text"
                            value={qsoCount}
                            readOnly
                            aria-label={t('dash.act.qso_count')}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="act-color-qsos">{t('dash.act.color_qsos')}</label>
                          <input
                            id="act-color-qsos"
                            className="input"
                            type="number"
                            min={0}
                            max={5000}
                            value={colorQsos}
                            onChange={(e) => setColorQsos(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="field-row">
                        <div className="field">
                          <label htmlFor="act-band">{t('dash.act.band')}</label>
                          <input
                            id="act-band"
                            className="input"
                            value={band}
                            onChange={(e) => setBand(e.target.value)}
                            placeholder={t('dash.act.band_placeholder')}
                            maxLength={12}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="act-mode">{t('dash.act.mode')}</label>
                          <select id="act-mode" className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
                            {MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="field">
                        <label>{t('dash.act.powered')}</label>
                        <div className="segmented">
                          <button type="button" className={powered === 'portable' ? 'is-active' : ''} onClick={() => setPowered('portable')}>
                            {t('dash.act.portable')}
                          </button>
                          <button type="button" className={powered === 'mains' ? 'is-active' : ''} onClick={() => setPowered('mains')}>
                            {t('dash.act.mains')}
                          </button>
                        </div>
                      </div>

                      <div className="field">
                        <label>{t('dash.act.attire')}</label>
                        <div className="segmented">
                          <button type="button" className={attire === 'casual' ? 'is-active' : ''} onClick={() => setAttire('casual')}>
                            {t('dash.act.casual')}
                          </button>
                          <button
                            type="button"
                            className={attire === 'non_everyday' ? 'is-active' : ''}
                            onClick={() => setAttire('non_everyday')}
                          >
                            {t('dash.act.non_everyday')}
                          </button>
                        </div>
                      </div>

                      <div className="field">
                        <label>{t('dash.act.antenna')}</label>
                        <div className="segmented">
                          <button type="button" className={antenna === 'commercial' ? 'is-active' : ''} onClick={() => setAntenna('commercial')}>
                            {t('dash.act.commercial')}
                          </button>
                          <button type="button" className={antenna === 'homebrew' ? 'is-active' : ''} onClick={() => setAntenna('homebrew')}>
                            {t('dash.act.homebrew')}
                          </button>
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="act-file">{t('dash.act.logfile')}</label>
                        <label className="file-drop" htmlFor="act-file">
                          <Upload size={17} />
                          <span>{file ? file.name : t('dash.act.logfile')}</span>
                          <input
                            id="act-file"
                            ref={fileInputRef}
                            type="file"
                            accept=".adi,.adif,.csv,.txt"
                            onChange={(e) => handleActFileChange(e.target.files?.[0] ?? null)}
                          />
                        </label>
                        <span className={`log-parse log-parse-${parseStatus}`}>
                          {parseStatus === 'idle' ? t('dash.act.parse_hint') : parseMsg}
                        </span>
                      </div>

                      <div className="field">
                        <label htmlFor="act-notes">{t('dash.act.notes')}</label>
                        <input
                          id="act-notes"
                          className="input"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder={t('dash.act.notes_placeholder')}
                          maxLength={500}
                        />
                      </div>

                      <div className="score-preview">
                        <span className="score-label">{t('dash.act.preview')}</span>
                        {preview && selectedSite ? (
                          <>
                            <strong className="score-total">
                              +{preview.total} <small>{t('common.points')}</small>
                            </strong>
                            <span className="score-breakdown">
                              {t('dash.act.preview_base')} {preview.base} · {t('dash.act.preview_bonus')} +{preview.bonus}
                              {selectedSite.type === 'BALCONY' && ` · ${t('dash.act.balcony_note')}`}
                            </span>
                            <span className="score-site">
                              <SiteTypeBadge type={selectedSite.type} />
                            </span>
                          </>
                        ) : (
                          <span className="score-hint">{t('dash.act.preview_select_site')}</span>
                        )}
                      </div>

                      <button type="submit" className="btn btn-pink btn-block" disabled={actSubmitting}>
                        <Send size={16} /> {actSubmitting ? t('common.submitting') : t('dash.act.submit')}
                      </button>
                    </form>
                  </div>
                </aside>

                <section className="log-list-col">
                  <div className="list-head">
                    <h2>
                      <FileText size={18} /> {t('dash.tab_activations')}
                    </h2>
                    <span className="mono-note">{activations.length}</span>
                  </div>
                  {activations.length === 0 ? (
                    <div className="empty-card card">
                      <div className="empty-art">
                        <Radio size={28} />
                      </div>
                      <p>{t('dash.act.empty')}</p>
                    </div>
                  ) : (
                    <div className="log-list">
                      {activations.map((a) => (
                        <article key={a.id} className="log-item card">
                          <div className="log-item-main">
                            <div className="log-item-top">
                              <span className="ref-tag">{a.site_ref}</span>
                              <SiteTypeBadge type={a.site_type} />
                              <span className="log-date">{a.activated_at}</span>
                              <span className="points-pill">
                                +{a.total_points} {t('common.points')}
                              </span>
                            </div>
                            <div className="log-tags">
                              <span>
                                {a.qso_count} QSO
                              </span>
                              {a.color_qsos > 0 && <span>{t('dash.act.field_color_qsos', { n: a.color_qsos })}</span>}
                              {a.band && <span>{a.band}</span>}
                              {a.mode && <span>{a.mode}</span>}
                              {a.powered === 'portable' && <span>Portable</span>}
                              {a.attire === 'non_everyday' && <span>Vibe</span>}
                              {a.antenna === 'homebrew' && <span>Homebrew</span>}
                            </div>
                            <div className="log-breakdown">
                              {t('dash.act.preview_base')} {a.base_points} + {t('dash.act.preview_bonus')} {a.bonus_points} ={' '}
                              <strong>{a.total_points}</strong>
                              {a.notes && <span className="log-notes"> · {a.notes}</span>}
                            </div>
                            <div className="log-meta">
                              <span>{formatDateTime(a.created_at, lang)}</span>
                              {a.log_file_name && (
                                <a className="text-link" href={`/api/activations/${a.id}/log`} target="_blank" rel="noreferrer">
                                  <Download size={13} /> {t('dash.act.download')} ({a.log_file_name})
                                </a>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => deleteActivation(a)}
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                          >
                            <Trash2 size={16} />
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : (
              <div className="dash-layout">
                <aside className="dash-form">
                  <div className="form-card card">
                    <div className="form-card-head">
                      <span className="card-tape" />
                      <h2>{t('dash.hunt_form_title')}</h2>
                      <p>{t('dash.hunt_form_sub')}</p>
                    </div>
                    {huntNotice && <Notice>{huntNotice}</Notice>}
                    {huntError && <Notice kind="error">{huntError}</Notice>}
                    <form className="form-stack" onSubmit={submitHunter}>
                      <div className="field">
                        <label htmlFor="hunt-ref">{t('dash.hunt.ref')}</label>
                        {sites.length === 0 ? (
                          <span className="field-hint">
                            <Link to="/sites" className="text-link">
                              {t('spots.form.no_sites')}
                            </Link>
                          </span>
                        ) : (
                          <select id="hunt-ref" className="input" value={huntRef} onChange={(e) => setHuntRef(e.target.value)} required>
                            <option value="">{t('spots.form.ref_placeholder')}</option>
                            {sites.map((s) => (
                              <option key={s.ref} value={s.ref}>
                                {s.ref} · {s.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="field-row">
                        <div className="field">
                          <label htmlFor="hunt-activator">{t('dash.hunt.activator')}</label>
                          <input
                            id="hunt-activator"
                            className="input"
                            value={activator}
                            onChange={(e) => setActivator(e.target.value.toUpperCase())}
                            placeholder={t('auth.callsign_placeholder')}
                            required
                            maxLength={12}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="hunt-date">{t('dash.hunt.date')}</label>
                          <input id="hunt-date" className="input" type="date" value={huntDate} onChange={(e) => setHuntDate(e.target.value)} required />
                        </div>
                      </div>
                      <div className="field-row">
                        <div className="field">
                          <label htmlFor="hunt-band">{t('dash.hunt.band')}</label>
                          <input
                            id="hunt-band"
                            className="input"
                            value={huntBand}
                            onChange={(e) => setHuntBand(e.target.value)}
                            placeholder={t('dash.act.band_placeholder')}
                            maxLength={12}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="hunt-mode">{t('dash.hunt.mode')}</label>
                          <select id="hunt-mode" className="input" value={huntMode} onChange={(e) => setHuntMode(e.target.value)}>
                            {MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="hunt-color">{t('dash.hunt.color')}</label>
                        <input
                          id="hunt-color"
                          className="input"
                          value={huntColor}
                          onChange={(e) => setHuntColor(e.target.value)}
                          placeholder={t('dash.hunt.color_placeholder')}
                          maxLength={30}
                        />
                      </div>
                      <div className="field">
                        <label className="check-line" htmlFor="hunt-p2p">
                          <input
                            id="hunt-p2p"
                            type="checkbox"
                            checked={huntP2p}
                            onChange={(e) => {
                              setHuntP2p(e.target.checked);
                              if (!e.target.checked) setHuntP2pRef('');
                            }}
                          />
                          <span>{t('dash.hunt.p2p')}</span>
                        </label>
                      </div>
                      {huntP2p && (
                        <div className="field">
                          <label htmlFor="hunt-p2p-ref">{t('dash.hunt.p2p_ref')}</label>
                          <select
                            id="hunt-p2p-ref"
                            className="input"
                            value={huntP2pRef}
                            onChange={(e) => setHuntP2pRef(e.target.value)}
                            required
                          >
                            <option value="">{t('dash.hunt.p2p_placeholder')}</option>
                            {sites
                              .filter((s) => s.ref !== huntRef)
                              .map((s) => (
                                <option key={s.ref} value={s.ref}>
                                  {s.ref} · {s.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                      <div className="field">
                        <label htmlFor="hunt-file">{t('dash.hunt.logfile')}</label>
                        <label className="file-drop" htmlFor="hunt-file">
                          <Upload size={17} />
                          <span>{huntFile ? huntFile.name : t('dash.hunt.logfile')}</span>
                          <input
                            id="hunt-file"
                            ref={huntFileRef}
                            type="file"
                            accept=".adi,.adif,.csv,.txt"
                            onChange={(e) => setHuntFile(e.target.files?.[0] ?? null)}
                          />
                        </label>
                      </div>
                      <button type="submit" className="btn btn-mint btn-block" disabled={huntSubmitting}>
                        <Send size={16} /> {huntSubmitting ? t('common.submitting') : t('dash.hunt.submit')}
                      </button>
                    </form>
                  </div>
                </aside>

                <section className="log-list-col">
                  <div className="list-head">
                    <h2>
                      <Signal size={18} /> {t('dash.tab_hunter')}
                    </h2>
                    <span className="mono-note">{hunterQsos.length}</span>
                  </div>
                  {hunterQsos.length === 0 ? (
                    <div className="empty-card card">
                      <div className="empty-art">
                        <Signal size={28} />
                      </div>
                      <p>{t('dash.hunt.empty')}</p>
                    </div>
                  ) : (
                    <div className="log-list">
                      {hunterQsos.map((q) => (
                        <article key={q.id} className="log-item card">
                          <div className="log-item-main">
                            <div className="log-item-top">
                              <span className="ref-tag">{q.site_ref}</span>
                              <span className="log-activator">{q.activator_callsign}</span>
                              <span className="log-date">{q.qso_date}</span>
                              <span className="points-pill points-mint">
                                +{q.points} {t('common.points')}
                              </span>
                            </div>
                            <div className="log-tags">
                              {q.band && <span>{q.band}</span>}
                              {q.mode && <span>{q.mode}</span>}
                              {q.outfit_color && (
                                <span>
                                  {t('dash.color_label')}: {q.outfit_color}
                                </span>
                              )}
                              {q.p2p === 1 && <span className="tag-p2p">P2P{q.p2p_ref ? ` · ${q.p2p_ref}` : ''}</span>}
                              <span className={q.source === 'activator_log' ? 'tag-auto' : 'tag-self'}>
                                {q.source === 'activator_log' ? t('dash.hunt.source_log') : t('dash.hunt.source_self')}
                              </span>
                            </div>
                            <div className="log-meta">
                              <span>{formatDateTime(q.created_at, lang)}</span>
                              {q.log_file_name && (
                                <a className="text-link" href={`/api/hunter-qsos/${q.id}/log`} target="_blank" rel="noreferrer">
                                  <Download size={13} /> {t('dash.act.download')} ({q.log_file_name})
                                </a>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => deleteHunter(q)}
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                          >
                            <Trash2 size={16} />
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {dash.achievements && <AchievementBoard achievements={dash.achievements} />}

            <section className="account-card card">
              <div className="account-head">
                <div>
                  <span className="section-kicker">
                    <Lock size={13} /> {t('dash.account_title')}
                  </span>
                  <h2>{t('dash.account_title')}</h2>
                  <p>{t('dash.account_sub')}</p>
                </div>
                <div className="account-meta">
                  <span className="ref-tag">{user.callsign}</span>
                  <span className={`role-pill ${user.role === 'admin' ? 'role-admin' : ''}`}>
                    {user.role === 'admin' ? t('dash.role_admin') : t('dash.role_user')}
                  </span>
                </div>
              </div>
              {pwNotice && <Notice>{pwNotice}</Notice>}
              {pwError && <Notice kind="error">{pwError}</Notice>}
              <form className="account-form" onSubmit={submitChangePassword}>
                <div className="field">
                  <label htmlFor="cur-pw">{t('dash.current_password')}</label>
                  <input
                    id="cur-pw"
                    className="input"
                    type="password"
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-pw">{t('dash.new_password')}</label>
                  <input
                    id="new-pw"
                    className="input"
                    type="password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-pw2">{t('dash.confirm_password')}</label>
                  <input
                    id="new-pw2"
                    className="input"
                    type="password"
                    value={newPw2}
                    onChange={(e) => setNewPw2(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-ghost account-submit" disabled={pwSubmitting}>
                  <Lock size={15} /> {pwSubmitting ? t('common.submitting') : t('dash.change_pw_btn')}
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function ProgressRow({
  label,
  cur,
  target,
  tone,
}: {
  label: string;
  cur: number;
  target: number;
  tone: string;
}) {
  const pct = Math.min(100, Math.round((cur / target) * 100));
  return (
    <div className="progress-row">
      <span className="progress-label">{label}</span>
      <div className="progress-track">
        <span className={`progress-fill fill-${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const ACH_ICONS: Record<AchievementItem['group'], typeof MapPin> = {
  act: MapPin,
  hunt: Signal,
  p2p: Users,
  rover: Compass,
  repeat: Repeat,
};

const ACH_GROUPS: AchievementItem['group'][] = ['act', 'hunt', 'p2p', 'rover', 'repeat'];

function achTitle(key: string, t: (k: string) => string): string {
  const [group, tier] = key.split('.');
  if (group === 'act' || group === 'hunt') return t(`ach.tier.${tier}`);
  return t(`ach.${group}.${tier}`);
}

function AchievementBoard({ achievements }: { achievements: AchievementItem[] }) {
  const { t } = useLang();
  const earnedCount = achievements.filter((a) => a.earned).length;
  return (
    <section className="achievements-card card">
      <div className="achievements-head">
        <div>
          <span className="section-kicker">
            <Award size={13} /> {t('ach.title')}
          </span>
          <h2>{t('ach.title')}</h2>
          <p>{t('ach.sub')}</p>
        </div>
        <span className="count-pill">
          <Award size={14} /> {earnedCount} / {achievements.length}
        </span>
      </div>
      <div className="ach-groups">
        {ACH_GROUPS.map((group) => {
          const items = achievements.filter((a) => a.group === group);
          if (items.length === 0) return null;
          const Icon = ACH_ICONS[group];
          return (
            <div key={group} className="ach-group">
              <div className="ach-group-title">
                <Icon size={14} /> {t(`ach.group.${group}`)}
              </div>
              <div className="ach-grid">
                {items.map((item) => {
                  const pct = Math.min(100, Math.round((item.current / item.target) * 100));
                  return (
                    <article
                      key={item.key}
                      className={`ach-badge ${item.earned ? 'is-earned' : 'is-locked'}`}
                      title={t(`ach.${item.group}.desc`, { n: item.target })}
                    >
                      <div className="ach-badge-top">
                        <span className="ach-badge-icon">
                          <Icon size={15} />
                        </span>
                        {item.earned ? <span className="ach-earned-tag">{t('ach.earned')}</span> : <span className="ach-progress-num">{item.current}/{item.target}</span>}
                      </div>
                      <strong className="ach-badge-name">{achTitle(item.key, t)}</strong>
                      <span className="ach-badge-desc">{t(`ach.${item.group}.desc`, { n: item.target })}</span>
                      <div className="ach-bar">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
