import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, RefreshCw, Trophy } from 'lucide-react';
import { Notice, Spinner, TierBadge } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import type { LeaderboardRow } from '../types';

export function LeaderboardPage() {
  const { t } = useLang();
  const { user } = useAuth();
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api<{ leaderboard: LeaderboardRow[] }>('/leaderboard')
      .then((data) => setRows(data.leaderboard))
      .catch((err) => setError(err instanceof Error ? err.message : t('common.error')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const top = rows.slice(0, 3);
  const podiumOrder = top.length === 3 ? [top[1], top[0], top[2]] : top;

  return (
    <div className="page">
      <div className="container">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Trophy size={14} /> {t('lb.eyebrow')}
            </span>
            <h1 className="page-title">{t('lb.title')}</h1>
            <p className="page-sub">{t('lb.sub')}</p>
          </div>
          <div className="page-head-meta">
            <button type="button" className="btn btn-sm btn-ghost" onClick={load} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} /> {t('common.refresh')}
            </button>
          </div>
        </header>

        {error && <Notice kind="error">{error}</Notice>}

        {loading ? (
          <Spinner label={t('common.loading')} />
        ) : rows.length === 0 ? (
          <div className="empty-card card">
            <div className="empty-art">
              <Trophy size={30} />
            </div>
            <h3>{t('lb.empty_title')}</h3>
            <p>{t('lb.empty_text')}</p>
            <Link to="/register" className="btn btn-pink btn-sm">
              {t('home.join_cta')}
            </Link>
          </div>
        ) : (
          <>
            <section className="podium" aria-label="Top 3">
              {podiumOrder.map((row) => (
                <article
                  key={row.callsign}
                  className={`podium-card card podium-${row.rank} ${user?.callsign === row.callsign ? 'is-me' : ''}`}
                >
                  <span className="podium-rank">
                    {row.rank === 1 ? <Crown size={22} /> : `#${row.rank}`}
                  </span>
                  <div className="podium-callsign">{row.callsign}</div>
                  <div className="podium-name">
                    {row.display_name}
                    {user?.callsign === row.callsign && <span className="you-tag">{t('lb.you')}</span>}
                  </div>
                  <div className="podium-points">
                    {row.points} <small>{t('common.points')}</small>
                  </div>
                  <TierBadge tier={row.tier} />
                  <div className="podium-stats">
                    <span>
                      {row.activations} {t('lb.activations')}
                    </span>
                    <span>
                      {row.qsos} {t('lb.qsos')}
                    </span>
                  </div>
                </article>
              ))}
            </section>

            <section className="table-card card">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('lb.rank')}</th>
                      <th>{t('lb.operator')}</th>
                      <th>{t('lb.tier')}</th>
                      <th className="num">{t('lb.points')}</th>
                      <th className="num">{t('lb.activations')}</th>
                      <th className="num">{t('lb.qsos')}</th>
                      <th className="num">{t('lb.sites')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.callsign} className={user?.callsign === row.callsign ? 'is-me' : ''}>
                        <td>
                          <span className={`rank-badge rank-${row.rank}`}>{row.rank}</span>
                        </td>
                        <td>
                          <strong className="mono-strong">{row.callsign}</strong>
                          <span className="cell-sub">
                            {row.display_name}
                            {user?.callsign === row.callsign && <span className="you-tag">{t('lb.you')}</span>}
                          </span>
                        </td>
                        <td>
                          <TierBadge tier={row.tier} />
                        </td>
                        <td className="num strong">{row.points}</td>
                        <td className="num">{row.activations}</td>
                        <td className="num">{row.qsos}</td>
                        <td className="num">{row.sites}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
