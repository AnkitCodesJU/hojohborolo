"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { computeRemainingMs, getEffectivePhase } from "@/lib/scoring";
import { getSupabaseBrowserClient } from "@/lib/supabaseClient";
import type { LiveStateResponse, StagePhase } from "@/types/event";

export type ConnectionMode = "realtime" | "polling" | "reconnecting";

export interface UseLiveEventResult {
  state: LiveStateResponse | null;
  remainingMs: number;
  effectivePhase: StagePhase;
  connectionMode: ConnectionMode;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useLiveEvent(options?: {
  onStateUpdate?: (next: LiveStateResponse) => void;
}): UseLiveEventResult {
  const [state, setState] = useState<LiveStateResponse | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [effectivePhase, setEffectivePhase] = useState<StagePhase>("idle");
  const [connectionMode, setConnectionMode] =
    useState<ConnectionMode>("polling");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const clockOffsetRef = useRef<number>(0);
  const requestSeqRef = useRef<number>(0);
  const stateRef = useRef<LiveStateResponse | null>(null);
  const onUpdateRef = useRef(options?.onStateUpdate);
  onUpdateRef.current = options?.onStateUpdate;

  const fetchLatest = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    const t0 = Date.now();
    try {
      const res = await fetch("/api/state", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await res.json();
      const t1 = Date.now();

      // Discard stale responses that resolved out of order
      if (seq !== requestSeqRef.current) {
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error || "Unable to fetch live stage state.");
      }

      const live = data as LiveStateResponse;
      clockOffsetRef.current = live.serverNow - Math.round((t0 + t1) / 2);
      stateRef.current = live;
      setState(live);
      setRemainingMs(computeRemainingMs(live.stageState, live.serverNow));
      setEffectivePhase(getEffectivePhase(live.stageState, live.serverNow));
      setError(null);
      setLoading(false);
      onUpdateRef.current?.(live);
    } catch (err) {
      if (seq !== requestSeqRef.current) {
        return;
      }
      setError(
        err instanceof Error ? err.message : "Network error syncing state."
      );
      setLoading(false);
    }
  }, []);

  // Initial fetch + window focus/online resync
  useEffect(() => {
    void fetchLatest();

    const handleFocusOrOnline = () => {
      void fetchLatest();
    };

    window.addEventListener("focus", handleFocusOrOnline);
    window.addEventListener("online", handleFocusOrOnline);
    return () => {
      window.removeEventListener("focus", handleFocusOrOnline);
      window.removeEventListener("online", handleFocusOrOnline);
    };
  }, [fetchLatest]);

  // Smooth server-synced countdown tick (150ms)
  useEffect(() => {
    const interval = setInterval(() => {
      const current = stateRef.current;
      if (!current) return;
      const syncedNow = Date.now() + clockOffsetRef.current;
      setRemainingMs(computeRemainingMs(current.stageState, syncedNow));
      setEffectivePhase(getEffectivePhase(current.stageState, syncedNow));
    }, 150);
    return () => clearInterval(interval);
  }, []);

  // Supabase Realtime (when configured) OR 2s polling (for standalone self-hosting)
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      setConnectionMode("polling");
      const pollId = setInterval(() => {
        void fetchLatest();
      }, 2000);
      return () => clearInterval(pollId);
    }

    setConnectionMode("reconnecting");
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSync = (delayMs: number) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void fetchLatest();
      }, delayMs);
    };

    const channel = supabase
      .channel("hojohborolo-live-stage")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stage_state" },
        () => {
          // Stage transitions are immediate priority
          scheduleSync(50);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_vote_progress" },
        () => {
          // Coalesce burst vote progress updates to prevent thundering herd
          scheduleSync(350);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "teams" },
        () => {
          scheduleSync(150);
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectionMode("realtime");
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setConnectionMode("reconnecting");
        }
      });

    // Safety net resync every 15s even on Realtime
    const backupPollId = setInterval(() => {
      void fetchLatest();
    }, 15_000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(backupPollId);
      void supabase.removeChannel(channel);
    };
  }, [fetchLatest]);

  return {
    state,
    remainingMs,
    effectivePhase,
    connectionMode,
    loading,
    error,
    refresh: fetchLatest,
  };
}
