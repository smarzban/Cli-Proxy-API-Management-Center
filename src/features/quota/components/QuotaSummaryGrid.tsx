import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ProviderArtwork } from '@/components/common/ProviderArtwork';
import {
  getAuthFileIcon,
  getThemeSurfaceIconBackground,
  getTypeLabel,
  isThemeSurfaceIconProvider,
  type ResolvedTheme,
} from '@/features/authFiles/constants';
import { getProviderAccent, type ProviderSummaryCard } from '../ledgerModel';
import type { QuotaTabId } from '../constants';
import styles from './QuotaSummaryGrid.module.scss';

export interface QuotaSummaryGridProps {
  cards: ProviderSummaryCard[];
  activeTab: QuotaTabId;
  resolvedTheme: ResolvedTheme;
  onSelectProvider: (tab: QuotaTabId) => void;
}

export function QuotaSummaryGrid({
  cards,
  activeTab,
  resolvedTheme,
  onSelectProvider,
}: QuotaSummaryGridProps) {
  const { t } = useTranslation();
  if (cards.length === 0) return null;

  return (
    <div className={styles.grid}>
      {cards.map((card) => {
        const isSelected = activeTab === card.provider;
        const label = getTypeLabel(t, card.provider);
        const iconSrc = getAuthFileIcon(card.provider, resolvedTheme);
        const accent = getProviderAccent(card.provider, resolvedTheme);
        const headlineValue =
          card.totalRemainingPercent !== null ? `${card.totalRemainingPercent}%` : '--';

        return (
          <button
            key={card.provider}
            type="button"
            className={`${styles.card} ${isSelected ? styles.cardActive : ''}`}
            style={{ '--provider-accent': accent } as CSSProperties}
            onClick={() => onSelectProvider(isSelected ? 'all' : card.provider)}
            aria-pressed={isSelected}
          >
            <div className={styles.cardTop}>
              <span className={styles.providerTitle}>
                <span
                  className={styles.iconWrap}
                  style={
                    isThemeSurfaceIconProvider(card.provider)
                      ? { background: getThemeSurfaceIconBackground(resolvedTheme) }
                      : undefined
                  }
                >
                  <ProviderArtwork provider={card.provider} src={iconSrc} className={styles.icon}>
                    <span className={styles.iconFallback}>{label.slice(0, 1).toUpperCase()}</span>
                  </ProviderArtwork>
                </span>
                <span className={styles.providerName}>{label}</span>
              </span>
              <span className={styles.credCount}>
                {card.credentialCount}{' '}
                {card.credentialCount === 1 ? 'credential' : 'credentials'}
              </span>
            </div>

            <div className={styles.metricBlock}>
              <div className={styles.headlineLabel}>{card.headlineLabel}</div>
              <div className={styles.headlineRow}>
                <span className={styles.headlineValue}>{headlineValue}</span>
                <span className={styles.headlineMax}>of {card.maxPercent}%</span>
              </div>
            </div>

            <div className={styles.segmentTrack} aria-label={`${label} credential quota bars`}>
              {card.segments.map((seg) => {
                const fillPct =
                  seg.remainingPercent === null
                    ? 0
                    : Math.max(0, Math.min(100, seg.remainingPercent));
                const tooltip = `${seg.label}: ${
                  seg.remainingPercent === null ? '--' : `${seg.remainingPercent}%`
                }${seg.isNext ? ' (Next pick)' : ''}`;
                return (
                  <span
                    key={seg.id}
                    className={`${styles.segmentSlot} ${seg.isNext ? styles.segmentNext : ''}`}
                    title={tooltip}
                  >
                    <span
                      className={`${styles.segmentFill} ${styles[`tone_${seg.tone}`]}`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </span>
                );
              })}
            </div>

            <div className={styles.resetLine}>
              {card.soonestResetRelative ? (
                <>
                  <span className={styles.resetRel}>{card.soonestResetRelative}</span>
                  {card.soonestResetAbsolute && (
                    <span className={styles.resetAbs}>{card.soonestResetAbsolute}</span>
                  )}
                </>
              ) : (
                <span className={styles.resetMuted}>No reset pending</span>
              )}
            </div>

            {(card.secondaryLabel || card.nextAccountLabel) && (
              <div className={styles.footer}>
                {card.secondaryLabel && card.secondaryValue ? (
                  <span className={styles.secondaryMetric}>
                    <span className={styles.secondaryLabel}>{card.secondaryLabel}</span>
                    <span className={styles.secondaryValue}>{card.secondaryValue}</span>
                  </span>
                ) : (
                  <span />
                )}
                {card.nextAccountLabel && (
                  <span className={styles.nextBadge} title={`Next pick: ${card.nextAccountLabel}`}>
                    <span className={styles.nextDot} aria-hidden="true" />
                    <span className={styles.nextText}>{card.nextAccountLabel}</span>
                  </span>
                )}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
