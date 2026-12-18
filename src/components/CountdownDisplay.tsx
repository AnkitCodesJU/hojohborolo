"use client";

import type { StagePhase } from "@/types/event";
import { StatusDot } from "@/components/ui";

interface CountdownDisplayProps {
  phase: StagePhase;
  remainingMs: number;
  totalDurationMs: number;
  isPaused: boolean;
  size?: "md" | "lg" | "projector";
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const PHASE_LABEL: Record<StagePhase, string> = {
  idle: "Standby",
  presenting: "Presenting",
  voting: "Voting open",
  closed: "Voting closed",
};

const PHASE_HINT: Record<StagePhase, string> = {
  idle: "No team on stage",
  presenting: "3 minute presentation",
  voting: "45 second voting window",
  closed: "Submissions locked",
};

const TIMER_SIZE = {
  md: "text-5xl",
  lg: "text-6xl sm:text-7xl",
  projector: "text-[7rem] md:text-[10rem]",
} as const;

export function CountdownDisplay({
  phase,
  remainingMs,
  totalDurationMs,
  isPaused,
  size = "md",
}: CountdownDisplayProps) {
  const isRunning = phase === "presenting" || phase === "voting";
  const isUrgent =
    phase === "voting" && !isPaused && remainingMs > 0 && remainingMs <= 10_000;
  const pct =
    totalDurationMs > 0
      ? Math.min(100, Math.max(0, (remainingMs / totalDurationMs) * 100))
      : 0;

  const dotTone = isUrgent
    ? "danger"
    : phase === "voting"
    ? "warning"
    : phase === "presenting"
    ? "success"
    : "neutral";

  const isProjector = size === "projector";

  return (
    <div>
      <div
        className={`flex items-center justify-between gap-3 ${
          isProjector ? "text-lg" : "text-[13px]"
        }`}
      >
        <span className="inline-flex items-center gap-2 font-medium text-[#4A4C50]">
          <StatusDot tone={dotTone} pulse={isRunning && !isPaused} />
          {PHASE_LABEL[phase]}
          {isPaused && <span className="text-[#B5491A]">· Paused</span>}
        </span>
        <span className="text-[#8A8C8F]">{PHASE_HINT[phase]}</span>
      </div>

      <div
        className={`mt-3 font-mono font-semibold leading-none tracking-tight tabular-nums ${
          TIMER_SIZE[size]
        } ${
          isUrgent
            ? "text-[#B5491A]"
            : isRunning
            ? "text-[#17181A]"
            : "text-[#C4C5C7]"
        }`}
      >
        {isRunning ? formatClock(remainingMs) : "00:00"}
      </div>

      <div
        className={`mt-5 w-full overflow-hidden rounded-full bg-[#EEECE6] ${
          isProjector ? "h-2" : "h-1"
        }`}
      >
        <div
          className={`h-full transition-[width] duration-150 ease-linear ${
            isUrgent
              ? "bg-[#B5491A]"
              : phase === "voting"
              ? "bg-[#D9A800]"
              : "bg-[#1B5E37]"
          }`}
          style={{ width: `${isRunning ? pct : 0}%` }}
        />
      </div>
    </div>
  );
}
