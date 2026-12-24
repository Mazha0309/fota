import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Save, ShieldAlert } from 'lucide-react';
import { Notice, Spinner } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { RulesDoc } from '../types';

export function AdminPage() {
  const { t, lang } = useLang();
  const { user, loading: authLoading } = useAuth();
  const [rules, setRules] = useState<RulesDoc | null>(null);
  const [version, setVersion] = useState('');
  const [zh, setZh] = useState('');
  const [en, setEn] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    api<RulesDoc>('/rules')
      .then((data) => {
        setRules(data);
        setVersion(data.version);
        setZh(data.zh_md);
        setEn(data.en_md);
      })
      .catch((err) => setError(err instanceof Error ? err.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [authLoading, user, t]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const data = await api<RulesDoc>('/rules', {
        method: 'PUT',
        body: JSON.stringify({ version, zh_md: zh, en_md: en }),
      });
      setRules(data);
      setNotice(t('admin.saved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  };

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
              <ShieldAlert size={30} />
            </div>
            <h3>{t('admin.login')}</h3>
            <Link to="/login" className="btn btn-pink">
              {t('common.login')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="page">
        <div className="container">
          <div className="empty-card card">
            <div className="empty-art">
              <ShieldAlert size={30} />
            </div>
            <h3>{t('admin.not_admin')}</h3>
            <Link to="/dashboard" className="btn btn-ghost">
              <ArrowLeft size={15} /> {t('admin.back')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <ShieldAlert size={14} /> {t('admin.eyebrow')}
            </span>
            <h1 className="page-title">{t('admin.title')}</h1>
            <p className="page-sub">{t('admin.sub')}</p>
          </div>
          <div className="page-head-meta">
            <Link to="/rules" className="btn btn-sm btn-ghost">
              <ExternalLink size={15} /> {t('admin.preview')}
            </Link>
            <Link to="/dashboard" className="btn btn-sm btn-ghost">
              <ArrowLeft size={15} /> {t('admin.back')}
            </Link>
          </div>
        </header>

        {error && <Notice kind="error">{error}</Notice>}
        {notice && <Notice>{notice}</Notice>}

        {loading ? (
          <Spinner label={t('common.loading')} />
        ) : (
          <form className="admin-form" onSubmit={handleSave}>
            <div className="admin-meta card">
              <div className="field">
                <label htmlFor="admin-version">{t('admin.version')}</label>
                <input
                  id="admin-version"
                  className="input"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  required
                  maxLength={20}
                />
              </div>
              {rules && <span className="auto-note">{t('admin.updated', { date: formatDateTime(rules.updated_at, lang) })}</span>}
              <button type="submit" className="btn btn-pink" disabled={saving}>
                <Save size={16} /> {saving ? t('admin.saving') : t('admin.save')}
              </button>
            </div>
            <div className="admin-editors">
              <div className="admin-editor card">
                <label htmlFor="admin-zh">{t('admin.zh')}</label>
                <textarea
                  id="admin-zh"
                  value={zh}
                  onChange={(e) => setZh(e.target.value)}
                  spellCheck={false}
                  required
                />
              </div>
              <div className="admin-editor card">
                <label htmlFor="admin-en">{t('admin.en')}</label>
                <textarea
                  id="admin-en"
                  value={en}
                  onChange={(e) => setEn(e.target.value)}
                  spellCheck={false}
                  required
                />
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
