import { useTranslation } from 'react-i18next';
import { IconRefreshCw } from '@/components/ui/icons';
import { useCountUp } from '@/hooks/motion';
import styles from './QuotaHeader.module.scss';

export type QuotaViewMode = 'ledger' | 'cards';

export type QuotaHeaderProps = {
  totalCount: number;
  loadedCount: number;
  attentionCount: number;
  refreshing: boolean;
  disableControls: boolean;
  showEmails: boolean;
  viewMode: QuotaViewMode;
  teamRoutingActive: boolean;
  onToggleShowEmails: () => void;
  onViewModeChange: (mode: QuotaViewMode) => void;
  onRefreshAll: () => void;
};

export function QuotaHeader(props: QuotaHeaderProps) {
  const {
    totalCount,
    loadedCount,
    attentionCount,
    refreshing,
    disableControls,
    showEmails,
    viewMode,
    teamRoutingActive,
    onToggleShowEmails,
    onViewModeChange,
    onRefreshAll,
  } = props;
  const { t } = useTranslation();
  const displayLoadedCount = useCountUp(loadedCount);

  return (
    <header className={styles.header}>
      <div className={styles.copy}>
        <h1 className={styles.title} data-reveal>
          {t('quota_management.title')}
        </h1>
        <p className={styles.meta} data-reveal>
          <span className={styles.metaTotal}>
            {t('quota_management.meta_credentials', { count: totalCount })}
          </span>
          <span className={styles.metaDot} aria-hidden="true">
            ·
          </span>
          <span className={loadedCount > 0 ? styles.metaLoaded : styles.metaMuted}>
            {t('quota_management.meta_loaded', { count: displayLoadedCount })}
          </span>
          {attentionCount > 0 && (
            <>
              <span className={styles.metaDot} aria-hidden="true">
                ·
              </span>
              <span className={styles.metaAttention}>
                {t('quota_management.meta_attention', { count: attentionCount })}
              </span>
            </>
          )}
          {teamRoutingActive && (
            <>
              <span className={styles.metaDot} aria-hidden="true">
                ·
              </span>
              <span className={styles.metaRouting}>team-routing active</span>
            </>
          )}
        </p>
      </div>
      <div className={styles.actions} data-reveal>
        <button
          type="button"
          className={`${styles.secondaryAction} ${showEmails ? styles.secondaryActionActive : ''}`}
          onClick={onToggleShowEmails}
          aria-pressed={showEmails}
        >
          {showEmails ? 'Hide emails' : 'Show emails'}
        </button>

        <div className={styles.modeSwitch} role="group" aria-label="Quota view mode">
          <button
            type="button"
            className={`${styles.modeBtn} ${viewMode === 'ledger' ? styles.modeBtnActive : ''}`}
            onClick={() => onViewModeChange('ledger')}
            aria-pressed={viewMode === 'ledger'}
          >
            Ledger
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${viewMode === 'cards' ? styles.modeBtnActive : ''}`}
            onClick={() => onViewModeChange('cards')}
            aria-pressed={viewMode === 'cards'}
          >
            Cards
          </button>
        </div>

        <button
          type="button"
          className={styles.primaryAction}
          onClick={onRefreshAll}
          disabled={disableControls || refreshing}
        >
          <IconRefreshCw size={14} className={refreshing ? styles.spinning : undefined} />
          {t('quota_management.refresh_all_credentials')}
        </button>
      </div>
    </header>
  );
}
