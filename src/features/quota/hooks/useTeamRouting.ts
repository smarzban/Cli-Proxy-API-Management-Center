import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  teamRoutingApi,
  type TeamRoutingAccount,
  type TeamRoutingState,
} from '@/services/api/teamRouting';

export interface AccountRoutingInfo {
  account: TeamRoutingAccount;
  /** 1-based rank among eligible accounts within the same provider; null if ineligible/disabled. */
  rank: number | null;
  isNext: boolean;
  eligible: boolean;
  priority: number;
  score: number | null;
  reason: string;
  activeRequests: number;
  statusText: string;
}

const POLL_INTERVAL_MS = 30_000;

function isAccountEligible(account: TeamRoutingAccount): boolean {
  if (account.Disabled || account.unavailable) return false;
  const status = (account.decision?.status ?? account.Eligibility ?? '').toLowerCase();
  return status === 'eligible';
}

export function useTeamRouting(connected: boolean) {
  const [state, setState] = useState<TeamRoutingState | null>(null);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  const fetchState = useCallback(async () => {
    if (!connected) {
      setState(null);
      return;
    }
    const reqId = ++requestRef.current;
    setLoading(true);
    try {
      const next = await teamRoutingApi.getState();
      if (reqId === requestRef.current) {
        setState(next);
      }
    } finally {
      if (reqId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [connected]);

  useEffect(() => {
    void fetchState();
    if (!connected) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchState();
      }
    }, POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      requestRef.current += 1;
    };
  }, [connected, fetchState]);

  const refresh = useCallback(async () => {
    if (!connected) return;
    await teamRoutingApi.refresh();
    await fetchState();
  }, [connected, fetchState]);

  const setAccountPriority = useCallback(
    async (accountId: string, priority: number) => {
      if (!connected) return false;
      const updated = await teamRoutingApi.setAccountPriority(accountId, priority);
      if (updated) {
        setState(updated);
        return true;
      }
      return false;
    },
    [connected]
  );

  const byAccountId = useMemo(() => {
    const map = new Map<string, AccountRoutingInfo>();
    if (!state?.accounts?.length) return map;

    const priorities = state.policy?.account_priority ?? {};
    const grouped = new Map<string, TeamRoutingAccount[]>();

    for (const acc of state.accounts) {
      const providerKey = (acc.Provider || 'unknown').toLowerCase();
      const list = grouped.get(providerKey) ?? [];
      list.push(acc);
      grouped.set(providerKey, list);
    }

    for (const accounts of grouped.values()) {
      const eligibleAccounts = accounts
        .filter(isAccountEligible)
        .sort((a, b) => {
          const pA = priorities[a.ID] ?? 0;
          const pB = priorities[b.ID] ?? 0;
          if (pA !== pB) return pB - pA;
          const activeA = a.ActiveRequests ?? a.Deadline?.ActiveRequests ?? 0;
          const activeB = b.ActiveRequests ?? b.Deadline?.ActiveRequests ?? 0;
          if (activeA !== activeB) return activeA - activeB;
          const scoreA = a.Deadline?.Score ?? -Infinity;
          const scoreB = b.Deadline?.Score ?? -Infinity;
          if (scoreA !== scoreB) return scoreB - scoreA;
          return a.ID.localeCompare(b.ID);
        });

      const rankById = new Map<string, number>();
      eligibleAccounts.forEach((acc, idx) => {
        rankById.set(acc.ID, idx + 1);
      });

      for (const acc of accounts) {
        const rank = rankById.get(acc.ID) ?? null;
        const eligible = rank !== null;
        const info: AccountRoutingInfo = {
          account: acc,
          rank,
          isNext: rank === 1,
          eligible,
          priority: priorities[acc.ID] ?? 0,
          score: typeof acc.Deadline?.Score === 'number' ? acc.Deadline.Score : null,
          reason: acc.Deadline?.Reason || acc.decision?.detail || acc.Eligibility || '',
          activeRequests: acc.ActiveRequests ?? acc.Deadline?.ActiveRequests ?? 0,
          statusText: acc.decision?.detail || acc.Eligibility || (eligible ? 'Eligible' : 'Paused'),
        };
        map.set(acc.ID, info);
        if (acc.Name && acc.Name !== acc.ID) {
          map.set(acc.Name, info);
        }
      }
    }

    return map;
  }, [state]);

  return {
    available: state !== null,
    version: state?.version ?? null,
    state,
    loading,
    byAccountId,
    fetchState,
    refresh,
    setAccountPriority,
  };
}
