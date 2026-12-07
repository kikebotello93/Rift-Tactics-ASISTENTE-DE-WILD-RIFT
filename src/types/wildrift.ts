export type Lane = "top" | "jungle" | "mid" | "adc" | "support";
export type TierRank = "S+" | "S" | "A" | "B" | "C" | "Unranked";

export type DamageType = "AD" | "AP" | "Hybrid" | "Tank";

export type MechanicTag =
  | "healing"
  | "shields"
  | "high_mobility"
  | "heavy_cc"
  | "poke"
  | "burst_ap"
  | "burst_ad"
  | "crit"
  | "attack_speed"
  | "hp_stacking"
  | "armor_stacking"
  | "true_damage";

export interface LaneMatchupEntry {
  championId: string;
  /** Heuristic relevance for this side of the matchup, not a win rate. Zero means inconclusive. */
  score: number;
  tip: string;
}

export interface LaneMatchupRanking {
  strongAgainst: LaneMatchupEntry[];
  weakAgainst: LaneMatchupEntry[];
}

export interface ChampionStats {
  // Percentages on a 0–100 scale.
  winRate: number | null;
  pickRate: number | null;
  banRate: number | null;
  tier: string | null;
  snapshotDate: string | null;
  rankBracket?: "diamond" | "master" | "challenger" | "legendary";
}

export interface Champion {
  id: string;
  heroId: number;
  name: string;
  searchName: string;
  slug: string;
  title: string;
  avatarUrl: string;
  splashUrl?: string;
  lanes: Lane[];
  damageType: DamageType;
  tags: MechanicTag[];
  stats: ChampionStats | null;
  /** Per-position samples from Tencent. rankBracket identifies a division fallback. */
  statsByLane?: Partial<Record<Lane, ChampionStats>>;
  counters: {
    strongAgainst: string[];
    weakAgainst: string[];
    tips: Record<string, string>;
  };
  byLane?: Partial<Record<Lane, LaneMatchupRanking>>;
}

export interface Item {
  id: string;
  name: string;
  iconUrl: string;
  price: number;
  category: "physical" | "magic" | "defense" | "support" | "boots";
  statsSummary: string;
  countersTags: MechanicTag[];
  description: string;
  recommendedFor: DamageType[];
  isBoots: boolean;
  isCore: boolean;
}
