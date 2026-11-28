import type { TFunction } from 'i18next';
import type {
  AntigravityQuotaState,
  AuthFileItem,
  ClaudeQuotaState,
  CodexQuotaState,
  CopilotQuotaState,
  DevinQuotaState,
  KimiQuotaState,
  MetaQuotaState,
  PluginQuotaState,
  XaiQuotaState,
} from '@/types';
import { buildResetDisplay, formatQuotaResetTime, parseIsoToMs } from '@/utils/quota';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import type { AccountRoutingInfo } from './hooks/useTeamRouting';
import type { QuotaFileEntry } from './logic';
import type { QuotaCardState } from './providers';
import type { QuotaProviderType } from './providers/types';

export type QuotaTone = 'high' | 'medium' | 'low' | 'unknown';

const PROVIDER_ACCENTS: Record<string, { dark: string; light: string }> = {
  claude: { dark: '#e07a5f', light: '#c05621' },
  codex: { dark: '#818cf8', light: '#4f46e5' },
  antigravity: { dark: '#22d3ee', light: '#0891b2' },
  kimi: { dark: '#60a5fa', light: '#2563eb' },
  xai: { dark: '#e4e4e7', light: '#18181b' },
  devin: { dark: '#38bdf8', light: '#0284c7' },
  copilot: { dark: '#34d399', light: '#059669' },
  meta: { dark: '#60a5fa', light: '#1d4ed8' },
  gemini: { dark: '#60a5fa', light: '#2563eb' },
  vertex: { dark: '#818cf8', light: '#3b82f6' },
  plugin: { dark: '#c084fc', light: '#9333ea' },
};

export function getProviderAccent(provider: string, resolvedTheme: 'light' | 'dark'): string {
  const key = provider.toLowerCase();
  const entry = PROVIDER_ACCENTS[key];
  if (entry) return resolvedTheme === 'dark' ? entry.dark : entry.light;
  return resolvedTheme === 'dark' ? '#10b981' : '#059669';
}

export interface LedgerWindow {
  id: string;
  label: string;
  remainingPercent: number | null;
  resetAtMs: number | null;
  resetRelative: string | null;
  resetAbsolute: string | null;
  kind: 'fable' | 'five_hour' | 'weekly' | 'other';
  source: 'live' | 'team-routing';
}

export interface ProviderSummarySegment {
  id: string;
  label: string;
  remainingPercent: number | null;
  tone: QuotaTone;
  isNext: boolean;
}

export interface ProviderSummaryCard {
  provider: QuotaProviderType;
  credentialCount: number;
  loadedCount: number;
  headlineLabel: string;
  totalRemainingPercent: number | null;
  maxPercent: number;
  segments: ProviderSummarySegment[];
  soonestResetRelative: string | null;
  soonestResetAbsolute: string | null;
  secondaryLabel: string | null;
  secondaryValue: string | null;
  nextAccountLabel: string | null;
}

export function toneForPercent(percent: number | null): QuotaTone {
  if (percent === null || !Number.isFinite(percent)) return 'unknown';
  if (percent >= 35) return 'high';
  if (percent >= 15) return 'medium';
  return 'low';
}

const ZERO_YEAR_PREFIX = '0001-01-01';

function parseValidResetMs(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith(ZERO_YEAR_PREFIX)) return null;
  return parseIsoToMs(trimmed);
}

function formatResetParts(
  resetAtMs: number | null,
  fallbackLabel: string | null | undefined,
  nowMs: number,
  locale?: string
): { relative: string | null; absolute: string | null } {
  if (resetAtMs !== null && resetAtMs > nowMs) {
    const display = buildResetDisplay(
      fallbackLabel && fallbackLabel !== '-' ? fallbackLabel : formatQuotaResetTime(new Date(resetAtMs).toISOString()),
      resetAtMs,
      nowMs,
      locale
    );
    if (display) {
      return {
        relative: display.relative || null,
        absolute: display.absolute || null,
      };
    }
  }
  if (fallbackLabel && fallbackLabel !== '-' && fallbackLabel !== '0') {
    return { relative: null, absolute: fallbackLabel };
  }
  return { relative: null, absolute: null };
}

function extractEmailFromFile(file: AuthFileItem, routing?: AccountRoutingInfo): string | null {
  const candidates = [
    routing?.account.Email,
    typeof file.email === 'string' ? file.email : null,
    typeof file.account === 'string' ? file.account : null,
  ];
  for (const c of candidates) {
    if (c && c.includes('@')) return c.trim();
  }
  const match = file.name.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : null;
}

export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const maskedLocal = `${local.slice(0, Math.min(2, local.length))}****`;
  if (dot <= 0) {
    return `${maskedLocal}@${domain.slice(0, 1)}****`;
  }
  const host = domain.slice(0, dot);
  const tld = domain.slice(dot);
  return `${maskedLocal}@${host.slice(0, Math.min(2, host.length))}****${tld}`;
}

export function formatAccountTitle(
  file: AuthFileItem,
  routing: AccountRoutingInfo | undefined,
  showEmails: boolean
): { primary: string; secondary: string | null; fullLabel: string } {
  const email = extractEmailFromFile(file, routing);
  const fullLabel = email || file.name;
  if (!email) {
    const clean = file.name.replace(/\.json$/i, '');
    return {
      primary: showEmails ? clean : `${clean.slice(0, Math.min(10, clean.length))}****`,
      secondary: null,
      fullLabel,
    };
  }
  return {
    primary: showEmails ? email : maskEmail(email),
    secondary: file.name,
    fullLabel: `${email} (${file.name})`,
  };
}

export function resolvePlanBadge(
  entry: QuotaFileEntry,
  quota: QuotaCardState | undefined
): string | null {
  if (entry.type === 'claude') {
    const pt = (quota as ClaudeQuotaState | undefined)?.planType;
    if (pt) return pt.replace(/^claude_/i, '').replace(/_/g, ' ');
    const org = typeof entry.file.organization_name === 'string' ? entry.file.organization_name : '';
    if (org && !org.toLowerCase().includes("'s organization")) return org;
    return null;
  }
  if (entry.type === 'codex') {
    const pt = (quota as CodexQuotaState | undefined)?.planType;
    if (pt) return pt.replace(/_/g, ' ');
    const match = entry.file.name.match(/-(plus|pro|team|free|prolite|business[^.]*)\.json$/i);
    if (match) return match[1].replace(/-/g, ' ');
    return null;
  }
  if (entry.type === 'antigravity') {
    const sub = (quota as AntigravityQuotaState | undefined)?.subscription;
    return sub?.tierName || sub?.plan || null;
  }
  if (entry.type === 'kimi') {
    return (quota as KimiQuotaState | undefined)?.planName || null;
  }
  if (entry.type === 'xai') {
    return (quota as XaiQuotaState | undefined)?.billing?.planLabel || null;
  }
  return null;
}

function teamRoutingWindows(
  routing: AccountRoutingInfo | undefined,
  nowMs: number,
  locale?: string
): LedgerWindow[] {
  const groups = routing?.account.Snapshot?.Groups;
  if (!groups?.length) return [];

  const result: LedgerWindow[] = [];
  for (const group of groups) {
    const buckets = group.Buckets ?? group.buckets ?? [];
    for (const bucket of buckets) {
      const rawWindow = (bucket.Window ?? bucket.window ?? bucket.displayName ?? bucket.display_name ?? '').trim();
      const lower = rawWindow.toLowerCase();
      const frac = bucket.remainingFraction ?? bucket.remaining_fraction;
      const remainingPercent =
        typeof frac === 'number' && Number.isFinite(frac)
          ? Math.max(0, Math.min(100, Math.round(frac * 100)))
          : null;
      const resetAtMs = parseValidResetMs(bucket.resetTime ?? bucket.reset_time);
      const { relative, absolute } = formatResetParts(resetAtMs, null, nowMs, locale);

      let kind: LedgerWindow['kind'] = 'other';
      let label = rawWindow || group.displayName || 'Quota';

      if (lower.includes('fable') || lower.includes('opus') || lower.includes('7d_oi')) {
        kind = 'fable';
        label = lower.includes('fable') ? '7-day Fable 5' : rawWindow;
      } else if (lower === 'five_hour' || lower === '5h' || lower.includes('five')) {
        kind = 'five_hour';
        label = '5-hour limit';
      } else if (lower === 'seven_day' || lower === 'weekly' || lower === '7d') {
        kind = 'weekly';
        label = lower === 'weekly' ? 'Weekly limit' : '7-day limit';
      }

      result.push({
        id: `tr:${group.displayName ?? ''}:${rawWindow || result.length}`,
        label,
        remainingPercent,
        resetAtMs,
        resetRelative: relative,
        resetAbsolute: absolute,
        kind,
        source: 'team-routing',
      });
    }
  }

  return orderLedgerWindows(result);
}

function orderLedgerWindows(windows: LedgerWindow[]): LedgerWindow[] {
  const rank = (kind: LedgerWindow['kind']) => {
    if (kind === 'fable') return 0;
    if (kind === 'five_hour') return 1;
    if (kind === 'weekly') return 2;
    return 3;
  };
  return [...windows].sort((a, b) => rank(a.kind) - rank(b.kind));
}

export function extractLedgerWindows(
  entry: QuotaFileEntry,
  quota: QuotaCardState | undefined,
  routing: AccountRoutingInfo | undefined,
  t: TFunction,
  nowMs: number,
  locale?: string
): LedgerWindow[] {
  if (quota?.status === 'success') {
    if (entry.type === 'claude') {
      const cq = quota as ClaudeQuotaState;
      const mapped: LedgerWindow[] = (cq.windows ?? []).map((w) => {
        const remaining =
          w.usedPercent === null ? null : Math.max(0, Math.min(100, Math.round(100 - w.usedPercent)));
        const resetAtMs = parseValidResetMs(w.resetAtMs);
        const { relative, absolute } = formatResetParts(resetAtMs, w.resetLabel, nowMs, locale);
        const idLower = w.id.toLowerCase();
        const label = w.labelKey ? t(w.labelKey) : w.label;
        let kind: LedgerWindow['kind'] = 'other';
        if (idLower.includes('fable')) kind = 'fable';
        else if (idLower.includes('five')) kind = 'five_hour';
        else if (idLower === 'seven-day' || idLower === 'seven_day') kind = 'weekly';
        return {
          id: w.id,
          label,
          remainingPercent: remaining,
          resetAtMs,
          resetRelative: relative,
          resetAbsolute: absolute,
          kind,
          source: 'live',
        };
      });
      if (mapped.length > 0) return orderLedgerWindows(mapped);
    }

    if (entry.type === 'codex') {
      const xq = quota as CodexQuotaState;
      const mapped: LedgerWindow[] = (xq.windows ?? []).map((w) => {
        const remaining =
          w.usedPercent === null ? null : Math.max(0, Math.min(100, Math.round(100 - w.usedPercent)));
        const resetAtMs = parseValidResetMs(w.resetAtMs);
        const { relative, absolute } = formatResetParts(resetAtMs, w.resetLabel, nowMs, locale);
        const label = w.labelKey
          ? t(w.labelKey, w.labelParams as Record<string, string | number>)
          : w.label;
        const idLower = w.id.toLowerCase();
        let kind: LedgerWindow['kind'] = 'other';
        if (idLower === 'five-hour') kind = 'five_hour';
        else if (idLower === 'weekly' || idLower === 'monthly') kind = 'weekly';
        return {
          id: w.id,
          label,
          remainingPercent: remaining,
          resetAtMs,
          resetRelative: relative,
          resetAbsolute: absolute,
          kind,
          source: 'live',
        };
      });
      if (mapped.length > 0) return orderLedgerWindows(mapped);
    }

    if (entry.type === 'antigravity' || entry.type === 'plugin') {
      const aq = quota as AntigravityQuotaState | PluginQuotaState;
      const mapped: LedgerWindow[] = [];
      for (const group of aq.groups ?? []) {
        for (const bucket of group.buckets ?? []) {
          const resetAtMs = parseValidResetMs(bucket.resetAtMs ?? bucket.resetTime);
          const { relative, absolute } = formatResetParts(resetAtMs, null, nowMs, locale);
          mapped.push({
            id: `${group.id}:${bucket.id}`,
            label: bucket.label || group.label,
            remainingPercent: Math.max(0, Math.min(100, Math.round(bucket.remainingFraction * 100))),
            resetAtMs,
            resetRelative: relative,
            resetAbsolute: absolute,
            kind: 'other',
            source: 'live',
          });
        }
      }
      if (mapped.length > 0) return mapped.slice(0, 4);
    }

    if (entry.type === 'kimi') {
      const kq = quota as KimiQuotaState;
      return (kq.rows ?? []).slice(0, 3).map((row) => {
        const remaining =
          row.limit > 0 ? Math.max(0, Math.min(100, Math.round(((row.limit - row.used) / row.limit) * 100))) : null;
        const resetAtMs = parseValidResetMs(row.resetAtMs);
        const { relative, absolute } = formatResetParts(resetAtMs, row.resetHint, nowMs, locale);
        return {
          id: row.id,
          label: row.labelKey ? t(row.labelKey, row.labelParams) : row.label || row.id,
          remainingPercent: remaining,
          resetAtMs,
          resetRelative: relative,
          resetAbsolute: absolute,
          kind: row.id.includes('week') ? 'weekly' : 'other',
          source: 'live',
        };
      });
    }

    if (entry.type === 'xai') {
      const xq = quota as XaiQuotaState;
      if (xq.billing) {
        const remaining =
          xq.billing.usedPercent === null
            ? null
            : Math.max(0, Math.min(100, Math.round(100 - xq.billing.usedPercent)));
        const resetAtMs = parseValidResetMs(xq.billing.resetAtMs);
        const { relative, absolute } = formatResetParts(resetAtMs, null, nowMs, locale);
        return [
          {
            id: 'xai-period',
            label: xq.billing.periodType === 'weekly' ? 'Weekly limit' : 'Billing period',
            remainingPercent: remaining,
            resetAtMs,
            resetRelative: relative,
            resetAbsolute: absolute,
            kind: 'weekly',
            source: 'live',
          },
        ];
      }
    }

    if (entry.type === 'devin') {
      const dq = quota as DevinQuotaState;
      return (dq.windows ?? []).map((w) => {
        const resetAtMs = parseValidResetMs(w.resetAtMs);
        const { relative, absolute } = formatResetParts(resetAtMs, null, nowMs, locale);
        return {
          id: w.id,
          label: w.label || (w.id === 'weekly' ? 'Weekly limit' : 'Daily limit'),
          remainingPercent: w.remainingPercent === null ? null : Math.round(w.remainingPercent),
          resetAtMs,
          resetRelative: relative,
          resetAbsolute: absolute,
          kind: w.id === 'weekly' ? 'weekly' : 'other',
          source: 'live',
        };
      });
    }

    if (entry.type === 'copilot') {
      const cp = quota as CopilotQuotaState;
      if (cp.data) {
        return [
          {
            id: 'copilot-premium',
            label: 'Premium requests',
            remainingPercent: Math.round(cp.data.percentRemaining),
            resetAtMs: null,
            resetRelative: null,
            resetAbsolute: null,
            kind: 'weekly',
            source: 'live',
          },
        ];
      }
    }

    if (entry.type === 'meta') {
      const mq = quota as MetaQuotaState;
      return (mq.data?.windows ?? []).map((w) => {
        const resetAtMs = parseValidResetMs(w.resetAt);
        const { relative, absolute } = formatResetParts(resetAtMs, null, nowMs, locale);
        return {
          id: w.id,
          label: w.id === 'weekly' ? 'Weekly limit' : 'Rolling window',
          remainingPercent: w.usedPercent === null ? null : Math.round(100 - w.usedPercent),
          resetAtMs,
          resetRelative: relative,
          resetAbsolute: absolute,
          kind: w.id === 'weekly' ? 'weekly' : 'five_hour',
          source: 'live',
        };
      });
    }
  }

  // Fallback: auto-hydrate from team-routing live cache immediately on page open!
  return teamRoutingWindows(routing, nowMs, locale);
}

export function buildProviderSummaries(
  entries: QuotaFileEntry[],
  getQuota: (entry: QuotaFileEntry) => QuotaCardState | undefined,
  routingById: Map<string, AccountRoutingInfo>,
  t: TFunction,
  nowMs: number,
  locale: string | undefined,
  showEmails: boolean
): ProviderSummaryCard[] {
  const byProvider = new Map<QuotaProviderType, QuotaFileEntry[]>();
  for (const entry of entries) {
    const list = byProvider.get(entry.type) ?? [];
    list.push(entry);
    byProvider.set(entry.type, list);
  }

  const cards: ProviderSummaryCard[] = [];

  for (const [provider, providerEntries] of byProvider.entries()) {
    const rows = providerEntries.map((entry) => {
      const cacheKey = getQuotaCacheKey(entry.file);
      const routing = routingById.get(entry.file.name) ?? routingById.get(cacheKey);
      const windows = extractLedgerWindows(entry, getQuota(entry), routing, t, nowMs, locale);
      const title = formatAccountTitle(entry.file, routing, showEmails);
      return { entry, routing, windows, title };
    });

    const hasFable = provider === 'claude' && rows.some((r) => r.windows.some((w) => w.kind === 'fable'));
    const primaryKind: LedgerWindow['kind'] = hasFable ? 'fable' : 'weekly';
    const headlineLabel =
      provider === 'claude'
        ? hasFable
          ? '7-day Fable 5'
          : '7-day limit'
        : provider === 'codex'
          ? 'Weekly limit'
          : 'Pool quota';

    let loadedCount = 0;
    let totalRemaining = 0;
    let totalFiveHour = 0;
    let fiveHourCount = 0;
    let totalWeekly = 0;
    let weeklyCount = 0;
    let soonestResetMs: number | null = null;
    let nextAccountLabel: string | null = null;

    const segments: ProviderSummarySegment[] = rows.map(({ entry, routing, windows, title }) => {
      if (routing?.isNext) {
        nextAccountLabel = title.primary;
      }

      const primaryWin =
        windows.find((w) => w.kind === primaryKind) ??
        windows.find((w) => w.kind === 'weekly') ??
        windows[0];

      const fiveHourWin = windows.find((w) => w.kind === 'five_hour');
      const weeklyWin = windows.find((w) => w.kind === 'weekly');

      if (fiveHourWin?.remainingPercent !== null && fiveHourWin?.remainingPercent !== undefined) {
        totalFiveHour += fiveHourWin.remainingPercent;
        fiveHourCount += 1;
      }
      if (weeklyWin?.remainingPercent !== null && weeklyWin?.remainingPercent !== undefined) {
        totalWeekly += weeklyWin.remainingPercent;
        weeklyCount += 1;
      }

      if (primaryWin && primaryWin.remainingPercent !== null) {
        loadedCount += 1;
        totalRemaining += primaryWin.remainingPercent;
        if (
          primaryWin.resetAtMs !== null &&
          primaryWin.resetAtMs > nowMs &&
          (soonestResetMs === null || primaryWin.resetAtMs < soonestResetMs)
        ) {
          soonestResetMs = primaryWin.resetAtMs;
        }
      }

      return {
        id: entry.file.name,
        label: title.primary,
        remainingPercent: primaryWin?.remainingPercent ?? null,
        tone: toneForPercent(primaryWin?.remainingPercent ?? null),
        isNext: Boolean(routing?.isNext),
      };
    });

    const resetParts = formatResetParts(soonestResetMs, null, nowMs, locale);

    let secondaryLabel: string | null = null;
    let secondaryValue: string | null = null;
    if (hasFable && weeklyCount > 0) {
      secondaryLabel = '7-day limit';
      secondaryValue = `${Math.round(totalWeekly)}%`;
    } else if (fiveHourCount > 0) {
      secondaryLabel = '5-hour pool';
      secondaryValue = `${Math.round(totalFiveHour)}%`;
    }

    cards.push({
      provider,
      credentialCount: providerEntries.length,
      loadedCount,
      headlineLabel,
      totalRemainingPercent: loadedCount > 0 ? Math.round(totalRemaining) : null,
      maxPercent: providerEntries.length * 100,
      segments,
      soonestResetRelative: resetParts.relative,
      soonestResetAbsolute: resetParts.absolute,
      secondaryLabel,
      secondaryValue,
      nextAccountLabel,
    });
  }

  return cards;
}
