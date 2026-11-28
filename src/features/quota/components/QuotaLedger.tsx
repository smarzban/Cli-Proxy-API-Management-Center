import { useMemo, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ProviderArtwork } from '@/components/common/ProviderArtwork';
import { IconRefreshCw } from '@/components/ui/icons';
import {
  getAuthFileIcon,
  getThemeSurfaceIconBackground,
  getTypeLabel,
  isThemeSurfaceIconProvider,
  type ResolvedTheme,
} from '@/features/authFiles/constants';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import { useNow } from '@/hooks/useNow';
import type { AccountRoutingInfo } from '../hooks/useTeamRouting';
import {
  extractLedgerWindows,
  formatAccountTitle,
  getProviderAccent,
  resolvePlanBadge,
  toneForPercent,
} from '../ledgerModel';
import type { QuotaFileEntry } from '../logic';
import type { QuotaCardState } from '../providers';
import type { QuotaProviderType } from '../providers/types';
import styles from './QuotaLedger.module.scss';

export interface QuotaLedgerProps {
  entries: QuotaFileEntry[];
  getQuota: (entry: QuotaFileEntry) => QuotaCardState | undefined;
  routingById: Map<string, AccountRoutingInfo>;
  teamRoutingAvailable: boolean;
  resolvedTheme: ResolvedTheme;
  showEmails: boolean;
  canAct: boolean;
  busyKeys: ReadonlySet<string>;
  onRefresh: (entry: QuotaFileEntry) => void;
  onToggleDisabled: (entry: QuotaFileEntry) => void;
  onClearCooldown: (entry: QuotaFileEntry) => void;
  onAdjustPriority: (entry: QuotaFileEntry, nextPriority: number) => void;
}

function hasCooldown(entry: QuotaFileEntry, routing?: AccountRoutingInfo): boolean {
  const cd = entry.file.cooldowns as { records?: unknown[] } | unknown[] | undefined;
  if (Array.isArray(cd) && cd.length > 0) return true;
  if (cd && typeof cd === 'object' && 'records' in cd && Array.isArray(cd.records) && cd.records.length > 0) {
    return true;
  }
  if (entry.file.unavailable === true) return true;
  if (routing?.account.unavailable === true) return true;
  return false;
}

export function QuotaLedger({
  entries,
  getQuota,
  routingById,
  teamRoutingAvailable,
  resolvedTheme,
  showEmails,
  canAct,
  busyKeys,
  onRefresh,
  onToggleDisabled,
  onClearCooldown,
  onAdjustPriority,
}: QuotaLedgerProps) {
  const { t, i18n } = useTranslation();
  const now = useNow(true);
  const locale = i18n.resolvedLanguage;

  const groups = useMemo(() => {
    const grouped = new Map<QuotaProviderType, QuotaFileEntry[]>();
    for (const entry of entries) {
      const list = grouped.get(entry.type) ?? [];
      list.push(entry);
      grouped.set(entry.type, list);
    }

    return Array.from(grouped.entries()).map(([provider, items]) => {
      const sorted = [...items].sort((a, b) => {
        const rA = routingById.get(a.file.name) ?? routingById.get(getQuotaCacheKey(a.file));
        const rB = routingById.get(b.file.name) ?? routingById.get(getQuotaCacheKey(b.file));
        const rankA = rA?.rank ?? Number.POSITIVE_INFINITY;
        const rankB = rB?.rank ?? Number.POSITIVE_INFINITY;
        if (rankA !== rankB) return rankA - rankB;
        const disA = a.file.disabled ? 1 : 0;
        const disB = b.file.disabled ? 1 : 0;
        if (disA !== disB) return disA - disB;
        return a.file.name.localeCompare(b.file.name);
      });
      return { provider, items: sorted };
    });
  }, [entries, routingById]);

  return (
    <div className={styles.ledger}>
      {groups.map(({ provider, items }) => {
        const providerLabel = getTypeLabel(t, provider);
        const accent = getProviderAccent(provider, resolvedTheme);
        const iconSrc = getAuthFileIcon(provider, resolvedTheme);
        return (
          <section
            key={provider}
            className={styles.group}
            style={{ '--provider-accent': accent } as CSSProperties}
          >
            <div className={styles.groupHeader}>
              <span className={styles.groupAccentBar} aria-hidden="true" />
              <span
                className={styles.groupIconWrap}
                style={
                  isThemeSurfaceIconProvider(provider)
                    ? { background: getThemeSurfaceIconBackground(resolvedTheme) }
                    : undefined
                }
              >
                <ProviderArtwork provider={provider} src={iconSrc} className={styles.groupIcon}>
                  <span className={styles.groupIconFallback}>
                    {providerLabel.slice(0, 1).toUpperCase()}
                  </span>
                </ProviderArtwork>
              </span>
              <span className={styles.groupName}>{providerLabel}</span>
              <span className={styles.groupCount}>{items.length}</span>
            </div>

            <div className={styles.rows}>
              {items.map((entry) => {
                const cacheKey = getQuotaCacheKey(entry.file);
                const quota = getQuota(entry);
                const routing = routingById.get(entry.file.name) ?? routingById.get(cacheKey);
                const windows = extractLedgerWindows(entry, quota, routing, t, now, locale);
                const title = formatAccountTitle(entry.file, routing, showEmails);
                const planBadge = resolvePlanBadge(entry, quota);
                const isDisabled = entry.file.disabled === true;
                const inCooldown = hasCooldown(entry, routing);
                const isLoading = quota?.status === 'loading';
                const isBusy = busyKeys.has(entry.file.name);
                const effectivePriority = teamRoutingAvailable
                  ? (routing?.priority ?? 0)
                  : (typeof entry.file.priority === 'number' ? entry.file.priority : 0);
                const authIndex =
                  typeof entry.file.auth_index === 'string'
                    ? entry.file.auth_index
                    : typeof entry.file.authIndex === 'string'
                      ? entry.file.authIndex
                      : '';

                return (
                  <div
                    key={`${entry.type}:${cacheKey}`}
                    className={`${styles.row} ${routing?.isNext && !isDisabled ? styles.rowNext : ''} ${isDisabled ? styles.rowDisabled : ''}`}
                  >
                    {/* Left: Account identity + live routing rank */}
                    <div className={styles.identity}>
                      <div className={styles.identityTop}>
                        <span className={styles.accountName} title={title.fullLabel}>
                          {title.primary}
                        </span>
                        {isDisabled ? (
                          <span className={`${styles.statusPill} ${styles.statusDisabled}`}>
                            Disabled
                          </span>
                        ) : inCooldown ? (
                          <span className={`${styles.statusPill} ${styles.statusCooldown}`}>
                            Cooldown
                          </span>
                        ) : routing?.isNext ? (
                          <span
                            className={`${styles.statusPill} ${styles.statusNext}`}
                            title={routing.reason}
                          >
                            #1 NEXT
                          </span>
                        ) : routing?.rank ? (
                          <span
                            className={`${styles.statusPill} ${styles.statusRank}`}
                            title={routing.reason}
                          >
                            #{routing.rank}
                          </span>
                        ) : null}
                        {routing && routing.activeRequests > 0 && (
                          <span className={styles.activePill}>
                            {routing.activeRequests} active
                          </span>
                        )}
                      </div>

                      <div className={styles.identityMeta}>
                        {planBadge && <span className={styles.planLabel}>{planBadge}</span>}
                        {routing?.score !== null && routing?.score !== undefined && !isDisabled && (
                          <span className={styles.scoreText} title={routing.reason}>
                            score {routing.score.toFixed(2)}
                          </span>
                        )}
                        {routing?.reason && !isDisabled && (
                          <span className={styles.reasonText} title={routing.reason}>
                            {routing.reason}
                          </span>
                        )}
                        {quota?.status === 'error' && quota.error && (
                          <span className={styles.errorText} title={quota.error}>
                            {quota.error}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle: Quota window bars */}
                    <div className={styles.windows}>
                      {windows.length > 0 ? (
                        windows.slice(0, 3).map((win) => {
                          const tone = toneForPercent(win.remainingPercent);
                          const fillPct =
                            win.remainingPercent === null
                              ? 0
                              : Math.max(0, Math.min(100, win.remainingPercent));
                          return (
                            <div key={win.id} className={styles.windowCell}>
                              <div className={styles.windowHeader}>
                                <span className={styles.windowLabel}>{win.label}</span>
                                <span
                                  className={`${styles.windowPct} ${styles[`pct_${tone}`]}`}
                                >
                                  {win.remainingPercent === null
                                    ? '--'
                                    : `${win.remainingPercent}%`}
                                </span>
                              </div>
                              <div className={styles.barTrack}>
                                <div
                                  className={`${styles.barFill} ${styles[`fill_${tone}`]}`}
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                              <div className={styles.windowReset}>
                                {win.resetRelative ? (
                                  <>
                                    <span className={styles.resetRel}>{win.resetRelative}</span>
                                    {win.resetAbsolute && (
                                      <span className={styles.resetAbs}>{win.resetAbsolute}</span>
                                    )}
                                  </>
                                ) : (
                                  <span className={styles.resetMuted}>No reset pending</span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className={styles.emptyWindows}>
                          {isLoading ? 'Loading quota…' : 'No quota loaded yet — click Refresh'}
                        </div>
                      )}
                    </div>

                    {/* Right: Inline quick controls */}
                    <div className={styles.actions}>
                      <div
                        className={styles.priorityControl}
                        title={
                          teamRoutingAvailable
                            ? 'Team Routing priority (higher = preferred tier)'
                            : 'Credential priority (higher = preferred)'
                        }
                      >
                        <button
                          type="button"
                          className={styles.priorityStep}
                          disabled={!canAct || isBusy}
                          onClick={() => onAdjustPriority(entry, effectivePriority - 5)}
                          aria-label="Decrease priority"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          className={`${styles.priorityValue} ${
                            effectivePriority > 0
                              ? styles.priorityPos
                              : effectivePriority < 0
                                ? styles.priorityNeg
                                : ''
                          }`}
                          disabled={!canAct || isBusy || effectivePriority === 0}
                          onClick={() => onAdjustPriority(entry, 0)}
                          title={effectivePriority !== 0 ? 'Click to reset priority to 0' : 'Default priority (0)'}
                        >
                          P{effectivePriority > 0 ? `+${effectivePriority}` : effectivePriority}
                        </button>
                        <button
                          type="button"
                          className={styles.priorityStep}
                          disabled={!canAct || isBusy}
                          onClick={() => onAdjustPriority(entry, effectivePriority + 5)}
                          aria-label="Increase priority"
                        >
                          +
                        </button>
                      </div>

                      {inCooldown && authIndex && (
                        <button
                          type="button"
                          className={`${styles.actionBtn} ${styles.cooldownBtn}`}
                          disabled={!canAct || isBusy}
                          onClick={() => onClearCooldown(entry)}
                          title="Clear active cooldown"
                        >
                          Clear CD
                        </button>
                      )}

                      <button
                        type="button"
                        className={`${styles.actionBtn} ${isDisabled ? styles.enableBtn : ''}`}
                        disabled={!canAct || isBusy}
                        onClick={() => onToggleDisabled(entry)}
                        title={isDisabled ? 'Enable account' : 'Disable account'}
                      >
                        {isDisabled ? 'Enable' : 'Pause'}
                      </button>

                      <button
                        type="button"
                        className={styles.refreshBtn}
                        disabled={!canAct || isDisabled || isLoading}
                        onClick={() => onRefresh(entry)}
                        title="Refresh live quota"
                      >
                        <IconRefreshCw
                          size={13}
                          className={isLoading ? styles.spinning : undefined}
                        />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
