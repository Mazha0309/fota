import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  FileText,
  MapPin,
  Megaphone,
  Radio,
  Send,
  Signal,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { SpotCard } from '../components/SpotCard';
import { TIERS } from '../../shared/scoring';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import type { OverviewStats, Spot } from '../types';

const FEATURES = [
  { n: '01', title: 'home.how_1_t', desc: 'home.how_1_d', icon: MapPin, tone: 'pink' },
  { n: '02', title: 'home.how_2_t', desc: 'home.how_2_d', icon: Radio, tone: 'mint' },
  { n: '03', title: 'home.how_3_t', desc: 'home.how_3_d', icon: Megaphone, tone: 'butter' },
  { n: '04', title: 'home.how_4_t', desc: 'home.how_4_d', icon: ClipboardCheck, tone: 'lilac' },
];

export function HomePage() {
  const { t } = useLang();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api<OverviewStats>('/stats'), api<{ spots: Spot[] }>('/spots?limit=3')])
      .then(([statsRes, spotsRes]) => {
        if (!alive) return;
        if (statsRes.status === 'fulfilled') setStats(statsRes.value);
        if (spotsRes.status === 'fulfilled') setSpots(spotsRes.value.spots.slice(0, 3));
      })
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="page home-page">
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow fade-up">
              <span className="live-dot" /> {t('home.eyebrow')}
            </span>
            <h1 className="hero-title fade-up delay-1">
              <span className="hero-title-line">{t('home.title1')}</span>
              <span className="hero-title-line hl">{t('home.title2')}</span>
              <span className="hero-mini-sticker">CQ!</span>
            </h1>
            <p className="hero-tagline fade-up delay-2">
              {t('home.tagline1')}
              <span className="tagline-mark">{t('home.tagline2')}</span>
            </p>
            <p className="lede fade-up delay-2">{t('home.lede')}</p>
            <div className="hero-actions fade-up delay-3">
              <Link to="/spots" className="btn btn-pink">
                <Signal size={17} /> {t('home.cta_spots')}
              </Link>
              <Link to="/rules" className="btn btn-ghost">
                <FileText size={17} /> {t('home.cta_rules')}
              </Link>
            </div>
            <div className="hero-stats fade-up delay-4">
              <div className="stat-mini">
                <strong>{stats?.operators ?? '—'}</strong>
                <span>{t('home.stat_operators')}</span>
              </div>
              <div className="stat-mini">
                <strong className="pink">{stats?.active_spots ?? '—'}</strong>
                <span>{t('home.stat_active_spots')}</span>
              </div>
              <div className="stat-mini">
                <strong>{stats?.sites ?? '—'}</strong>
                <span>{t('home.stat_sites')}</span>
              </div>
              <div className="stat-mini">
                <strong>{stats?.qsos ?? '—'}</strong>
                <span>{t('home.stat_qsos')}</span>
              </div>
            </div>
          </div>

          <div className="hero-art fade-up delay-2" aria-hidden="true">
            <div className="radio-scene">
              <div className="orbit orbit-a" />
              <div className="orbit orbit-b" />
              <div className="orbit orbit-c" />
              <div className="radio-unit">
                <div className="radio-topline">
                  <span className="radio-led" />
                  <span>CQ FOTA</span>
                  <span>ON AIR</span>
                </div>
                <div className="radio-disc-wrap">
                  <div className="radio-ticks" />
                  <div className="radio-disc">
                    <div className="radio-disc-logo">
                      <svg viewBox="0 0 64 64" width="46" height="46">
                        <circle cx="32" cy="25" r="6.5" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" />
                        <path d="M32 31.5 L24.5 52 H39.5 Z" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" strokeLinejoin="round" />
                        <path d="M18 16 C10.5 23.5 10.5 31.5 18 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
                        <path d="M46 16 C53.5 23.5 53.5 31.5 46 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                    </div>
                    <div className="radio-cq">
                      CQ<span>FOTA</span>
                    </div>
                    <div className="radio-sub">FEMBOYS ON THE AIR</div>
                  </div>
                </div>
                <div className="radio-bottom">
                  <div className="vu-bars">
                    {[8, 15, 11, 19, 14, 22, 10, 17, 12, 20].map((h, i) => (
                      <span key={i} style={{ height: `${h}px`, animationDelay: `${i * 0.09}s` }} />
                    ))}
                  </div>
                  <span className="radio-readout">14.250.000</span>
                </div>
              </div>
              <span className="sticker sticker-1">73!</span>
              <span className="sticker sticker-2">CQ CQ</span>
              <span className="sticker sticker-3">
                <Sparkles size={13} /> FRIENDLY
              </span>
              <span className="tape tape-1" />
              <span className="tape tape-2" />
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="section-kicker">
                <Signal size={14} /> {t('home.live_title_sub')}
              </span>
              <h2 className="section-title">{t('home.live_title')}</h2>
            </div>
            <Link to="/spots" className="text-link">
              {t('common.view_all')} <ArrowRight size={15} />
            </Link>
          </div>
          {loaded && spots.length === 0 ? (
            <div className="empty-card card">
              <div className="empty-art">
                <Radio size={28} />
              </div>
              <p>{t('home.live_empty')}</p>
              <Link to="/spots" className="btn btn-sm btn-mint">
                <Send size={15} /> {t('spots.post_title')}
              </Link>
            </div>
          ) : (
            <div className="spot-preview-grid">
              {spots.map((spot) => (
                <SpotCard key={spot.id} spot={spot} compact />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section-tint">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="section-kicker">01 — 04</span>
              <h2 className="section-title">{t('home.how_title')}</h2>
            </div>
            <span className="section-note">{t('home.how_title_sub')}</span>
          </div>
          <div className="feature-grid">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <article key={f.n} className={`feature-card card tone-${f.tone}`}>
                  <div className="feature-top">
                    <span className="feature-icon">
                      <Icon size={22} />
                    </span>
                    <span className="feature-num">{f.n}</span>
                  </div>
                  <h3>{t(f.title)}</h3>
                  <p>{t(f.desc)}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="section-kicker">
                <Trophy size={14} /> {t('home.awards_title_sub')}
              </span>
              <h2 className="section-title">{t('home.awards_title')}</h2>
            </div>
            <p className="section-note">{t('home.awards_sub')}</p>
          </div>
          <div className="tier-grid">
            {TIERS.map((tier) => (
              <article key={tier.key} className={`tier-card tier-card-${tier.key}`}>
                <div className="tier-card-top">
                  <span className="tier-card-name">{t(`tier.${tier.key}`)}</span>
                  <span className="tier-card-nick">{t(`tier.${tier.key}.nick`)}</span>
                </div>
                <div className="tier-card-req">
                  <strong>{t('home.pts', { n: tier.minPoints })}</strong>
                  {tier.minSites > 0 && <span>{t('home.site_req', { n: tier.minSites })}</span>}
                  {tier.minSummits > 0 && <span>{t('home.summit_water_req')}</span>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-banner">
            <div className="cta-copy">
              <span className="section-kicker light">CQ FOTA · CQ FOTA</span>
              <h2>{t('home.join_title')}</h2>
              <p>{t('home.join_text')}</p>
            </div>
            <div className="cta-actions">
              <Link to="/register" className="btn btn-butter">
                <Users size={17} /> {t('home.join_cta')}
              </Link>
              <div className="cta-sticker">
                <span>73!</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
