import { Clock, MapPin, Radio, RefreshCw, Trash2 } from 'lucide-react';
import { colorToCss, formatFrequency, timeAgo } from '../lib/format';
import { useLang } from '../lib/i18n';
import type { Spot } from '../types';

interface Props {
  spot: Spot;
  canDelete?: boolean;
  onDelete?: (spot: Spot) => void;
  onRespot?: (spot: Spot) => void;
  compact?: boolean;
}

export function SpotCard({ spot, canDelete, onDelete, onRespot, compact = false }: Props) {
  const { t } = useLang();
  const swatch = colorToCss(spot.outfit_color);
  const remaining = Math.max(1, Math.round((spot.expires_at - Date.now()) / 60000));

  return (
    <article className={`spot-card card ${compact ? 'spot-card-compact' : ''}`}>
      <div className="spot-main">
        <div className="spot-topline">
          <span className="spot-callsign">{spot.callsign}</span>
          <span className="mode-pill">
            <Radio size={13} /> {spot.mode}
          </span>
        </div>
        <div className="spot-meta">
          <span className="ref-tag">
            <MapPin size={13} /> {spot.ref}
          </span>
          <span className="spot-freq">{formatFrequency(spot.freq_khz)}</span>
        </div>
        {spot.comment && <p className="spot-comment">{spot.comment}</p>}
        <div className="spot-footer">
          <span className="spot-time">
            <Clock size={13} /> {timeAgo(spot.spotted_at, t)} · {t('spots.expires_in', { n: remaining })}
          </span>
          {spot.outfit_color && (
            <span className="spot-color">
              {swatch && <span className="color-dot" style={{ background: swatch }} />}
              {t('spots.color_label')}: {spot.outfit_color}
            </span>
          )}
        </div>
      </div>
      {(onRespot || (canDelete && onDelete)) && (
        <div className="spot-actions">
          {onRespot && (
            <button
              type="button"
              className="icon-btn spot-respot"
              onClick={() => onRespot(spot)}
              aria-label={t('spots.respot')}
              title={t('spots.respot')}
            >
              <RefreshCw size={16} />
            </button>
          )}
          {canDelete && onDelete && (
            <button
              type="button"
              className="icon-btn spot-delete"
              onClick={() => onDelete(spot)}
              aria-label={t('spots.qrt')}
              title={t('spots.qrt')}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
