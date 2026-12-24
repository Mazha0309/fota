import { useLang } from '../lib/i18n';

export function TierBadge({ tier, showNick = false }: { tier: string; showNick?: boolean }) {
  const { t } = useLang();
  const key = ['bronze', 'silver', 'gold', 'platinum'].includes(tier) ? tier : 'none';
  return (
    <span className={`tier-badge tier-${key}`}>
      <span className="tier-dot" />
      {t(`tier.${key}`)}
      {showNick && key !== 'none' && <span className="tier-nick">{t(`tier.${key}.nick`)}</span>}
    </span>
  );
}

export function SiteTypeBadge({ type }: { type: string }) {
  const { t } = useLang();
  const key = ['PARK', 'SUMMIT', 'WATER', 'STREET', 'BALCONY'].includes(type) ? type : 'PARK';
  return <span className={`site-badge site-${key.toLowerCase()}`}>{t(`site.${key}`)}</span>;
}

export function Notice({ kind = 'ok', children }: { kind?: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div className={`notice ${kind === 'error' ? 'notice-error' : ''}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="loading-box">
      <span className="spinner" aria-hidden="true" />
      <span>{label ?? '…'}</span>
    </div>
  );
}
