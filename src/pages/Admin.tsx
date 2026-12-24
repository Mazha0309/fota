import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  KeyRound,
  Save,
  ShieldAlert,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { Notice, Spinner } from '../components/Badges';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { AdminUser, RulesDoc } from '../types';

export function AdminPage() {
  const { t, lang } = useLang();
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'rules' | 'users'>('rules');

  // Rules editor
  const [rules, setRules] = useState<RulesDoc | null>(null);
  const [version, setVersion] = useState('');
  const [zh, setZh] = useState('');
  const [en, setEn] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Users management
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');
  const [usersNotice, setUsersNotice] = useState('');
  const [roleBusy, setRoleBusy] = useState<number | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetPw2, setResetPw2] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const data = await api<{ users: AdminUser[] }>('/admin/users');
      setUsers(data.users);
      setUsersError('');
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setUsersLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      setLoading(false);
      setUsersLoading(false);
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
    loadUsers();
  }, [authLoading, user, t, loadUsers]);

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

  const handleRoleToggle = async (target: AdminUser) => {
    setUsersError('');
    setUsersNotice('');
    setRoleBusy(target.id);
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      await api(`/admin/users/${target.id}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)));
      setUsersNotice(t('admin.role_done', { call: target.callsign }));
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setRoleBusy(null);
    }
  };

  const openReset = (target: AdminUser) => {
    setResetTarget(target);
    setResetPw('');
    setResetPw2('');
    setResetError('');
    setUsersError('');
    setUsersNotice('');
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    if (resetPw !== resetPw2) {
      setResetError(t('admin.pw_mismatch'));
      return;
    }
    setResetSubmitting(true);
    try {
      await api(`/admin/users/${resetTarget.id}/password`, {
        method: 'PUT',
        body: JSON.stringify({ new_password: resetPw }),
      });
      const call = resetTarget.callsign;
      const isSelf = resetTarget.id === user?.id;
      setResetTarget(null);
      setResetPw('');
      setResetPw2('');
      if (isSelf) {
        await logout();
        navigate('/login', { replace: true });
        return;
      }
      setUsersNotice(t('admin.reset_done', { call }));
      await loadUsers();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setResetSubmitting(false);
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

        <div className="tabs admin-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`tab-btn ${tab === 'rules' ? 'is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={16} /> {t('admin.tab_rules')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`tab-btn ${tab === 'users' ? 'is-active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={16} /> {t('admin.tab_users')}
            <span className="tab-count">{users.length}</span>
          </button>
        </div>

        {tab === 'rules' ? (
          <>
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
                <p className="page-sub admin-rules-sub">{t('admin.rules_sub')}</p>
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
          </>
        ) : (
          <>
            {usersError && <Notice kind="error">{usersError}</Notice>}
            {usersNotice && <Notice>{usersNotice}</Notice>}

            {resetTarget && (
              <div className="admin-reset card">
                <div className="admin-reset-head">
                  <div>
                    <h2>
                      <KeyRound size={17} /> {t('admin.reset_title', { call: resetTarget.callsign })}
                    </h2>
                    <p>{t('admin.reset_sub')}</p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setResetTarget(null)}
                    aria-label={t('common.cancel')}
                    title={t('common.cancel')}
                  >
                    <X size={16} />
                  </button>
                </div>
                {resetTarget.id === user.id && <Notice>{t('admin.reset_self_note')}</Notice>}
                {resetError && <Notice kind="error">{resetError}</Notice>}
                <form className="admin-reset-form" onSubmit={handleResetPassword}>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="reset-pw">{t('dash.new_password')}</label>
                      <input
                        id="reset-pw"
                        className="input"
                        type="password"
                        value={resetPw}
                        onChange={(e) => setResetPw(e.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="reset-pw2">{t('dash.confirm_password')}</label>
                      <input
                        id="reset-pw2"
                        className="input"
                        type="password"
                        value={resetPw2}
                        onChange={(e) => setResetPw2(e.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </div>
                  </div>
                  <div className="admin-reset-actions">
                    <button type="submit" className="btn btn-pink btn-sm" disabled={resetSubmitting}>
                      <KeyRound size={15} /> {resetSubmitting ? t('common.submitting') : t('admin.reset_btn')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetTarget(null)}>
                      {t('common.cancel')}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="table-card card">
              {usersLoading ? (
                <Spinner label={t('common.loading')} />
              ) : users.length === 0 ? (
                <div className="empty-card card admin-empty">
                  <p>{t('admin.users_empty')}</p>
                </div>
              ) : (
                <>
                  <div className="admin-users-head">
                    <span className="count-pill">
                      <Users size={14} /> {t('admin.users_count', { n: users.length })}
                    </span>
                  </div>
                  <div className="table-scroll">
                    <table className="data-table admin-table">
                      <thead>
                        <tr>
                          <th>{t('admin.col_user')}</th>
                          <th>{t('admin.col_role')}</th>
                          <th>{t('admin.col_joined')}</th>
                          <th className="num">{t('admin.col_stats')}</th>
                          <th>{t('admin.col_actions')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((u) => {
                          const isSelf = u.id === user.id;
                          return (
                            <tr key={u.id} className={isSelf ? 'is-me' : ''}>
                              <td>
                                <strong className="mono-strong">{u.callsign}</strong>
                                <span className="cell-sub">
                                  {u.display_name}
                                  {isSelf && <span className="you-tag">{t('admin.you')}</span>}
                                </span>
                              </td>
                              <td>
                                <span className={`role-pill ${u.role === 'admin' ? 'role-admin' : ''}`}>
                                  {u.role === 'admin' ? t('admin.role_admin') : t('admin.role_user')}
                                </span>
                              </td>
                              <td>
                                <span className="admin-joined">{formatDateTime(u.created_at, lang)}</span>
                              </td>
                              <td className="num">
                                {u.activations} / {u.spots} / {u.hunter_qsos}
                              </td>
                              <td>
                                <div className="admin-row-actions">
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-ghost"
                                      onClick={() => handleRoleToggle(u)}
                                      disabled={roleBusy === u.id}
                                    >
                                      <UserCog size={14} /> {u.role === 'admin' ? t('admin.demote') : t('admin.promote')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-ghost"
                                    onClick={() => openReset(u)}
                                  >
                                    <KeyRound size={14} /> {t('admin.reset_pw')}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
