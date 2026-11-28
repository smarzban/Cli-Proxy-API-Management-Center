/**
 * Team Routing plugin API client (/v0/management/plugins/team-routing/*).
 * Uses absolute origin URLs so apiClient still attaches the Bearer management key
 * without prepending the /v8/management base prefix.
 */

import { apiClient } from './client';
import { useAuthStore } from '@/stores';
import { detectApiBaseFromLocation, normalizeApiBase } from '@/utils/connection';

export interface TeamRoutingBucket {
  Window?: string;
  window?: string;
  displayName?: string;
  display_name?: string;
  remainingFraction?: number;
  remaining_fraction?: number;
  resetTime?: string;
  reset_time?: string;
}

export interface TeamRoutingGroup {
  displayName?: string;
  display_name?: string;
  Buckets?: TeamRoutingBucket[];
  buckets?: TeamRoutingBucket[];
}

export interface TeamRoutingDeadline {
  ActiveRequests?: number;
  ID?: string;
  Score?: number;
  Remaining?: number;
  Known?: boolean;
  Owned?: boolean;
  Expiring?: boolean;
  WeeklyPressure?: number;
  WeeklyUnits?: number;
  SpendableWeeklyUnits?: number;
  Opportunities?: number;
  WeeklyReset?: string;
  PacingDeadline?: string;
  FiveHourWaste?: number;
  Reason?: string;
  QuotaAgeSeconds?: number;
  FiveHourReported?: number;
  FiveHourProjected?: number;
  FiveHourFloor?: number;
  FiveHourReset?: string;
}

export interface TeamRoutingAccount {
  ID: string;
  Name?: string;
  Email?: string;
  Provider: string;
  Disabled?: boolean;
  Owned?: boolean;
  ActiveRequests?: number;
  Preferred?: boolean;
  Eligibility?: string;
  unavailable?: boolean;
  next_retry_after?: string;
  decision?: {
    status?: string;
    detail?: string;
  };
  Cache?: {
    state?: string;
    last_success?: string;
    next_refresh?: string;
    failures?: number;
    message?: string;
  };
  Snapshot?: {
    At?: string;
    requested_at?: string;
    Groups?: TeamRoutingGroup[];
    extra_usage?: {
      is_enabled?: boolean;
      currency?: string;
      user_disabled?: boolean;
    };
  };
  Deadline?: TeamRoutingDeadline;
  models?: string[];
  reserves?: {
    enabled?: boolean;
    five_hour_remaining_floor?: number;
    weekly_remaining_floor?: number;
    source?: string;
  };
}

export interface TeamRoutingPolicy {
  revision?: string;
  account_priority?: Record<string, number>;
  account_ownership?: Record<string, boolean>;
  [key: string]: unknown;
}

export interface TeamRoutingState {
  version?: string;
  now?: string;
  policy?: TeamRoutingPolicy;
  accounts?: TeamRoutingAccount[];
  [key: string]: unknown;
}

function getOriginBase(): string {
  const configured = useAuthStore.getState().apiBase;
  return normalizeApiBase(configured) || detectApiBaseFromLocation();
}

function pluginUrl(path: string): string {
  return `${getOriginBase()}/v0/management/plugins/team-routing${path}`;
}

export const teamRoutingApi = {
  async getState(): Promise<TeamRoutingState | null> {
    try {
      const data = await apiClient.get<TeamRoutingState>(pluginUrl('/state'));
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch {
      return null;
    }
  },

  async refresh(): Promise<boolean> {
    try {
      await apiClient.post(pluginUrl('/refresh'), {});
      return true;
    } catch {
      return false;
    }
  },

  async setAccountPriority(accountId: string, priority: number): Promise<TeamRoutingState | null> {
    const latest = await teamRoutingApi.getState();
    if (!latest?.policy) return null;

    const currentPriorities: Record<string, number> = {
      ...(latest.policy.account_priority ?? {}),
    };

    if (priority === 0) {
      delete currentPriorities[accountId];
    } else {
      currentPriorities[accountId] = Math.trunc(priority);
    }

    const nextPolicy: TeamRoutingPolicy = {
      ...latest.policy,
      account_priority: currentPriorities,
    };

    await apiClient.put(pluginUrl('/policy'), nextPolicy);
    return teamRoutingApi.getState();
  },
};
