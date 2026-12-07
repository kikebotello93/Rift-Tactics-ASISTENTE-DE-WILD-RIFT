import { getTierListByLane } from "@/lib/wildrift-engine";
import type { Lane, TierRank } from "@/types/wildrift";
import { laneLabels, lanes } from "./rift-ui";

export const tierByLane = new Map(lanes.map((lane) => [
  lane, new Map(getTierListByLane(lane).map((entry) => [entry.championId, entry])),
]));

export function TierBadge({ tier, lane, compact = false }: { tier: TierRank; lane: Lane; compact?: boolean }) {
  const text = tier === "Unranked" ? "Sin tier" : `Tier ${tier}`;
  const label = `${text} en ${laneLabels[lane]}`;
  return (
    <span className="tier-badge" data-tier={tier} title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{compact ? (tier === "Unranked" ? "—" : tier) : text}</span>
    </span>
  );
}
