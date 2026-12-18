"use client";

import { PEERS_PER_TEAM, TOTAL_ADMINS } from "@/config/event";
import type { VoteProgressDTO } from "@/types/event";

interface VoteCounterBarProps {
  progress?: VoteProgressDTO | null;
  large?: boolean;
}

export function VoteCounterBar({ progress, large = false }: VoteCounterBarProps) {
  const peerCount = progress?.peerVotesCount ?? 0;
  const adminCount = progress?.adminVotesCount ?? 0;
  const totalExpected = PEERS_PER_TEAM + TOTAL_ADMINS;
  const pct = Math.min(
    100,
    Math.round(((peerCount + adminCount) / totalExpected) * 100)
  );

  const valueClass = large ? "text-4xl" : "text-xl";
  const labelClass = large ? "text-base" : "text-xs";

  return (
    <div>
      <div className="grid grid-cols-3 gap-4">
        <Stat
          label="Peer votes"
          value={peerCount}
          total={PEERS_PER_TEAM}
          valueClass={valueClass}
          labelClass={labelClass}
        />
        <Stat
          label="Judge scores"
          value={adminCount}
          total={TOTAL_ADMINS}
          valueClass={valueClass}
          labelClass={labelClass}
        />
        <div>
          <p className={`${labelClass} text-[#6B6D70]`}>Completion</p>
          <p
            className={`mt-1 font-mono font-semibold tabular-nums text-[#17181A] ${valueClass}`}
          >
            {pct}%
          </p>
        </div>
      </div>
      <div
        className={`mt-4 w-full overflow-hidden rounded-full bg-[#EEECE6] ${
          large ? "h-2" : "h-1"
        }`}
      >
        <div
          className="h-full bg-[#1B5E37] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  total,
  valueClass,
  labelClass,
}: {
  label: string;
  value: number;
  total: number;
  valueClass: string;
  labelClass: string;
}) {
  return (
    <div>
      <p className={`${labelClass} text-[#6B6D70]`}>{label}</p>
      <p
        className={`mt-1 font-mono font-semibold tabular-nums text-[#17181A] ${valueClass}`}
      >
        {value}
        <span className="text-[0.6em] font-normal text-[#A3A5A8]">/{total}</span>
      </p>
    </div>
  );
}
