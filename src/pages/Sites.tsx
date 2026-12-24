import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, MapPin, Plus, Search, Signal, Trash2 } from 'lucide-react';
import { Notice, SiteTypeBadge, Spinner } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import type { Site } from '../types';
import { SITE_TYPES, type SiteType } from '../../shared/scoring';

export function SitesPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  const [type, setType] = useState<SiteType>('PARK');
  const [name, setName] = useState('');
  const [country, setCountry] = useState('CN');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSites = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (typeFilter) params.set('type', typeFilter);
      const query = params.toString();
      const data = await api<{ sites: Site[] }>(`/sites${query ? `?${query}` : ''}`);
      setSites(data.sites);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, t]);

  useEffect(() => {
    const timer = window.setTimeout(loadSites, 220);
    return () => window.clearTimeout(timer);
  }, [loadSites]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    setSubmitting(true);
    try {
      const data = await api<{ site: Site }>('/sites', {
        method: 'POST',
        body: JSON.stringify({
          type,
          name,
          country,
          lat: lat.trim() === '' ? null : Number(lat),
          lng: lng.trim() === '' ? null : Number(lng),
          notes,
        }),
      });
      setNotice(t('sites.created', { ref: data.site.ref }));
      setName('');
      setLat('');
      setLng('');
      setNotes('');
      await loadSites();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (site: Site) => {
    if (!window.confirm(t('sites.delete_confirm'))) return;
    try {
      await api(`/sites/${site.ref}`, { method: 'DELETE' });
      setNotice(t('sites.deleted'));
      await loadSites();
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
              <MapPin size={14} /> {t('sites.eyebrow')}
            </span>
            <h1 className="page-title">{t('sites.title')}</h1>
            <p className="page-sub">{t('sites.sub')}</p>
          </div>
          <div className="page-head-meta">
            <span className="count-pill">
              <Signal size={14} /> {t('sites.count', { n: sites.length })}
            </span>
          </div>
        </header>

        {error && <Notice kind="error">{error}</Notice>}

        <div className="sites-layout">
          <section>
            <div className="toolbar">
              <div className="search-box">
                <Search size={17} />
                <input
                  className="search-input"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('sites.search_placeholder')}
                  aria-label={t('sites.search_placeholder')}
                />
              </div>
              <div className="chip-row" role="tablist" aria-label="Site type filter">
                <button
                  type="button"
                  className={`chip ${typeFilter === '' ? 'is-active' : ''}`}
                  onClick={() => setTypeFilter('')}
                >
                  {t('common.all')}
                </button>
                {SITE_TYPES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`chip chip-${st.toLowerCase()} ${typeFilter === st ? 'is-active' : ''}`}
                    onClick={() => setTypeFilter(st)}
                  >
                    {t(`site.${st}`)}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <Spinner label={t('common.loading')} />
            ) : sites.length === 0 ? (
              <div className="empty-card card">
                <div className="empty-art">
                  <MapPin size={30} />
                </div>
                <h3>{t('sites.empty_title')}</h3>
                <p>{t('sites.empty_text')}</p>
              </div>
            ) : (
              <div className="site-grid">
                {sites.map((site) => (
                  <article key={site.ref} className="site-card card">
                    <div className="site-card-top">
                      <span className="ref-tag">{site.ref}</span>
                      <SiteTypeBadge type={site.type} />
                      {user?.role === 'admin' && (
                        <button
                          type="button"
                          className="icon-btn site-delete"
                          onClick={() => handleDelete(site)}
                          title={t('common.delete')}
                          aria-label={t('common.delete')}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <h3>{site.name}</h3>
                    {site.lat !== null && site.lng !== null && (
                      <p className="site-coords">
                        <MapPin size={13} /> {site.lat.toFixed(4)}, {site.lng.toFixed(4)}
                      </p>
                    )}
                    {site.notes && <p className="site-notes">{site.notes}</p>}
                    <div className="site-card-footer">
                      <span className="site-creator">
                        {site.creator_callsign ? t('sites.by', { name: site.creator_callsign }) : site.country}
                      </span>
                      <Link to={`/spots?ref=${site.ref}`} className="text-link">
                        {t('sites.spot_this')} →
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <aside className="sites-aside">
            <div className="form-card card">
              <div className="form-card-head">
                <span className="card-tape" />
                <h2>{t('sites.register_title')}</h2>
                <p>{t('sites.register_sub')}</p>
              </div>
              {notice && <Notice>{notice}</Notice>}
              {formError && <Notice kind="error">{formError}</Notice>}
              {!user ? (
                <div className="login-prompt">
                  <p>
                    <LogIn size={16} /> {t('sites.form.login')}
                  </p>
                  <Link to="/login" className="btn btn-pink btn-block">
                    {t('common.login')}
                  </Link>
                </div>
              ) : (
                <form className="form-stack" onSubmit={handleSubmit}>
                  <div className="field">
                    <label>{t('sites.form.type')}</label>
                    <div className="type-picker">
                      {SITE_TYPES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`chip chip-${st.toLowerCase()} ${type === st ? 'is-active' : ''}`}
                          onClick={() => setType(st)}
                        >
                          {t(`site.${st}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="site-name">{t('sites.form.name')}</label>
                    <input
                      id="site-name"
                      className="input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t('sites.form.name_placeholder')}
                      required
                      maxLength={80}
                    />
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="site-country">{t('sites.form.country')}</label>
                      <input
                        id="site-country"
                        className="input"
                        value={country}
                        onChange={(e) => setCountry(e.target.value.toUpperCase())}
                        required
                        maxLength={3}
                        placeholder="CN"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="site-lat">{t('sites.form.lat')}</label>
                      <input
                        id="site-lat"
                        className="input"
                        type="number"
                        step="any"
                        value={lat}
                        onChange={(e) => setLat(e.target.value)}
                        placeholder="30.2590"
                      />
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="site-lng">{t('sites.form.lng')}</label>
                      <input
                        id="site-lng"
                        className="input"
                        type="number"
                        step="any"
                        value={lng}
                        onChange={(e) => setLng(e.target.value)}
                        placeholder="120.1300"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="site-notes">{t('sites.form.notes')}</label>
                      <input
                        id="site-notes"
                        className="input"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={t('sites.form.notes_placeholder')}
                        maxLength={500}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-mint btn-block" disabled={submitting}>
                    <Plus size={16} /> {submitting ? t('common.submitting') : t('sites.form.submit')}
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
