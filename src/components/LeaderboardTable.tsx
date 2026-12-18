"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  MAX_ADMIN_SCORE,
  MAX_GRAND_TOTAL,
  MAX_OC_TOTAL,
  MAX_PEER_SCORE,
  MAX_PEER_TOTAL,
  PEERS_PER_TEAM,
  TOTAL_ADMINS,
} from "@/config/event";
import type { DetailedVoteRow, LeaderboardEntry } from "@/types/event";
import { Badge, Card } from "@/components/ui";

interface LeaderboardTableProps {
  entries: LeaderboardEntry[];
  highlightTeamId?: string | null;
  detailedVotes?: DetailedVoteRow[];
  size?: "md" | "lg";
}

const MEDAL_STYLES: Record<number, string> = {
  1: "bg-[#F3DE85] text-[#5C4600]",
  2: "bg-[#E4E5E7] text-[#45474A]",
  3: "bg-[#EBD3BC] text-[#6E4520]",
};

function RankMarker({ rank, large }: { rank: number; large: boolean }) {
  const medal = MEDAL_STYLES[rank];
  if (medal) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full font-mono font-semibold tabular-nums ${medal} ${
          large ? "h-9 w-9 text-base" : "h-6 w-6 text-xs"
        }`}
      >
        {rank}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex justify-center font-mono tabular-nums text-[#8A8C8F] ${
        large ? "w-9" : "w-6 text-xs"
      }`}
    >
      {rank}
    </span>
  );
}

export function LeaderboardTable({
  entries,
  highlightTeamId,
  detailedVotes,
  size = "md",
}: LeaderboardTableProps) {
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const large = size === "lg";
  const hasAudit = Boolean(detailedVotes);

  if (entries.length === 0) {
    return (
      <Card className="px-6 py-10 text-center text-sm text-[#6B6D70]">
        No standings yet.
      </Card>
    );
  }

  const votesByTarget = new Map<string, DetailedVoteRow[]>();
  for (const v of detailedVotes ?? []) {
    const list = votesByTarget.get(v.targetTeamId) ?? [];
    list.push(v);
    votesByTarget.set(v.targetTeamId, list);
  }

  const cellPad = large ? "px-6 py-4" : "px-5 py-3";
  const headPad = large ? "px-6 py-3" : "px-5 py-2.5";

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className={`w-full text-left ${large ? "text-lg" : "text-sm"}`}>
          <thead>
            <tr
              className={`border-b border-[#E6E4DE] bg-[#FAFAF8] font-medium uppercase tracking-wider text-[#6B6D70] ${
                large ? "text-sm" : "text-[11px]"
              }`}
            >
              <th className={`${headPad} w-16 font-medium`}>Rank</th>
              <th className={`${headPad} font-medium`}>Team</th>
              <th className={`${headPad} text-right font-medium`}>
                OC <span className="normal-case text-[#A3A5A8]">/{MAX_OC_TOTAL}</span>
              </th>
              <th className={`${headPad} text-right font-medium`}>
                Peer{" "}
                <span className="normal-case text-[#A3A5A8]">/{MAX_PEER_TOTAL}</span>
              </th>
              <th className={`${headPad} text-right font-medium`}>
                Total{" "}
                <span className="normal-case text-[#A3A5A8]">/{MAX_GRAND_TOTAL}</span>
              </th>
              {hasAudit && <th className="w-12" aria-label="Details" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEECE6]">
            {entries.map((entry) => {
              const isMine = highlightTeamId === entry.teamId;
              const isExpanded = expandedTeamId === entry.teamId;
              const rowVotes = votesByTarget.get(entry.teamId) ?? [];

              return (
                <Fragment key={entry.teamId}>
                  <tr className={isMine ? "bg-[#F3F8F5]" : "bg-white"}>
                    <td className={cellPad}>
                      <RankMarker rank={entry.rank} large={large} />
                    </td>
                    <td className={cellPad}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#17181A]">
                          {entry.teamName}
                        </span>
                        {isMine && <Badge tone="success">Your team</Badge>}
                        {!entry.hasPresented && !large && (
                          <span className="text-xs text-[#A3A5A8]">
                            Not presented
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className={`${cellPad} text-right font-mono tabular-nums text-[#4A4C50]`}
                    >
                      {entry.ocScore}
                      {!large && (
                        <span className="ml-1.5 text-xs text-[#A3A5A8]">
                          {entry.adminVotesCount}/{TOTAL_ADMINS}
                        </span>
                      )}
                    </td>
                    <td
                      className={`${cellPad} text-right font-mono tabular-nums text-[#4A4C50]`}
                    >
                      {entry.peerScore}
                      {!large && (
                        <span className="ml-1.5 text-xs text-[#A3A5A8]">
                          {entry.peerVotesCount}/{PEERS_PER_TEAM}
                        </span>
                      )}
                    </td>
                    <td
                      className={`${cellPad} text-right font-mono font-semibold tabular-nums text-[#17181A]`}
                    >
                      {entry.totalScore}
                    </td>
                    {hasAudit && (
                      <td className="pr-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTeamId(isExpanded ? null : entry.teamId)
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Show individual scores for ${entry.teamName}`}
                          className="rounded-md p-1.5 text-[#8A8C8F] transition-colors hover:bg-[#F1F0EC] hover:text-[#17181A]"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    )}
                  </tr>

                  {hasAudit && isExpanded && (
                    <tr>
                      <td colSpan={6} className="bg-[#FAFAF8] px-5 py-4">
                        {rowVotes.length === 0 ? (
                          <p className="text-[13px] text-[#8A8C8F]">
                            No scores recorded for this team yet.
                          </p>
                        ) : (
                          <div className="grid gap-x-10 sm:grid-cols-2">
                            {rowVotes.map((v) => (
                              <div
                                key={`${v.targetTeamId}-${v.voterEmail}`}
                                className="flex items-center justify-between gap-3 border-b border-dashed border-[#E6E4DE] py-1.5 text-[13px]"
                              >
                                <span className="min-w-0 truncate">
                                  <span className="text-[#17181A]">
                                    {v.voterLabel}
                                  </span>
                                  <span className="ml-2 text-xs text-[#8A8C8F]">
                                    {v.voterRole === "admin" ? "Judge" : "Peer"}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono font-medium tabular-nums text-[#17181A]">
                                  {v.score}
                                  <span className="text-[#A3A5A8]">
                                    /
                                    {v.voterRole === "admin"
                                      ? MAX_ADMIN_SCORE
                                      : MAX_PEER_SCORE}
                                  </span>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
