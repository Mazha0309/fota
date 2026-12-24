import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { LangProvider, useLang } from './lib/i18n';
import { AdminPage } from './pages/Admin';
import { ForgotPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/Dashboard';
import { HomePage } from './pages/Home';
import { LeaderboardPage } from './pages/Leaderboard';
import { RulesPage } from './pages/Rules';
import { SitesPage } from './pages/Sites';
import { SpotsPage } from './pages/Spots';

function NotFoundPage() {
  const { t } = useLang();
  return (
    <div className="page">
      <div className="container">
        <div className="empty-card card not-found">
          <div className="empty-art">
            <Compass size={30} />
          </div>
          <h3>404 · QRT?</h3>
          <p>{t('common.error')}</p>
          <Link to="/" className="btn btn-pink btn-sm">
            {t('nav.home')}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LangProvider>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/spots" element={<SpotsPage />} />
              <Route path="/sites" element={<SitesPage />} />
              <Route path="/rules" element={<RulesPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot" element={<ForgotPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  );
}
