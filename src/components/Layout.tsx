import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Languages, LogOut, Menu, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../lib/i18n';
import { Logo } from './Logo';

const NAV = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/spots', key: 'nav.spots' },
  { to: '/sites', key: 'nav.sites' },
  { to: '/rules', key: 'nav.rules' },
  { to: '/leaderboard', key: 'nav.leaderboard' },
];

export function Layout() {
  const { user, loading, logout } = useAuth();
  const { lang, toggle, t } = useLang();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="container nav-wrap">
          <Link to="/" className="brand-link" aria-label="FOTA home">
            <Logo />
          </Link>

          <nav className={`nav-links ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
              >
                {t(item.key)}
              </NavLink>
            ))}
            {user && (
              <NavLink to="/dashboard" className={({ isActive }) => `nav-link nav-link-mobile ${isActive ? 'is-active' : ''}`}>
                {t('nav.dashboard')}
              </NavLink>
            )}
          </nav>

          <div className="nav-actions">
            <button type="button" className="lang-btn" onClick={toggle} aria-label="Switch language">
              <Languages size={15} />
              <span>{lang === 'zh' ? 'EN' : '中文'}</span>
            </button>

            {!loading && user ? (
              <div className="nav-user">
                <Link to="/dashboard" className="user-chip" title={t('nav.dashboard')}>
                  <UserRound size={15} />
                  <span className="user-chip-call">{user.callsign}</span>
                  {user.role === 'admin' && <ShieldCheck size={14} className="admin-mark" />}
                </Link>
                <button type="button" className="icon-btn" onClick={handleLogout} title={t('nav.logout')} aria-label={t('nav.logout')}>
                  <LogOut size={16} />
                </button>
              </div>
            ) : !loading ? (
              <div className="nav-auth">
                <Link to="/login" className="nav-text-link">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn btn-pink btn-sm">
                  {t('nav.register')}
                </Link>
              </div>
            ) : null}

            <button
              type="button"
              className="icon-btn nav-toggle"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <div className="footer-logo">
              <Logo />
            </div>
            <p className="footer-motto">{t('footer.motto')}</p>
            <p className="footer-small">{t('footer.rights')}</p>
          </div>
          <div className="footer-links">
            <Link to="/rules">{t('footer.rules')}</Link>
            <Link to="/spots">{t('footer.spots')}</Link>
            <Link to="/leaderboard">{t('footer.leaderboard')}</Link>
            <Link to="/sites">{t('nav.sites')}</Link>
          </div>
          <div className="footer-cq" aria-hidden="true">
            <span>CQ</span>
            <span>FOTA</span>
            <em>73</em>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} FOTA · Femboys On The Air</span>
          <span className="footer-ticker">CQ FOTA · CQ FOTA · CQ FOTA ·</span>
        </div>
      </footer>
    </div>
  );
}
