import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FileText, PencilRuler, RefreshCw } from 'lucide-react';
import { Notice, Spinner } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { RulesDoc } from '../types';

export function RulesPage() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [rules, setRules] = useState<RulesDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api<RulesDoc>('/rules')
      .then((data) => setRules(data))
      .catch((err) => setError(err instanceof Error ? err.message : t('rules.load_error')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markdown = rules ? (lang === 'zh' ? rules.zh_md : rules.en_md) : '';

  return (
    <div className="page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <FileText size={14} /> {t('rules.eyebrow')}
            </span>
            <h1 className="page-title">{t('rules.title')}</h1>
          </div>
          <div className="page-head-meta">
            {rules && (
              <>
                <span className="count-pill">{t('rules.version', { v: rules.version })}</span>
                <span className="auto-note">{t('rules.updated', { date: formatDateTime(rules.updated_at, lang) })}</span>
              </>
            )}
            {user?.role === 'admin' && (
              <Link to="/admin" className="btn btn-sm btn-butter">
                <PencilRuler size={15} /> {t('rules.edit')}
              </Link>
            )}
          </div>
        </header>

        {error && (
          <Notice kind="error">
            {error}{' '}
            <button type="button" className="text-btn" onClick={load}>
              <RefreshCw size={13} /> {t('common.retry')}
            </button>
          </Notice>
        )}

        {loading ? (
          <Spinner label={t('common.loading')} />
        ) : rules ? (
          <div className="rules-shell">
            <div className="rules-stamp" aria-hidden="true">
              <span>FOTA</span>
              <small>v{rules.version}</small>
              <em>RULES</em>
            </div>
            <article className="rules-card card prose">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </article>
          </div>
        ) : null}
      </div>
    </div>
  );
}
