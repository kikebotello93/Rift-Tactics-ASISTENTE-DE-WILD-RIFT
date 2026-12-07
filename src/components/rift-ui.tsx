import Image from "next/image";
import { useState } from "react";
import championData from "@/data/champions.json";
import type { Champion, DamageType, Lane, MechanicTag } from "@/types/wildrift";

export type ChampionChoice = Pick<Champion, "id" | "name" | "searchName" | "avatarUrl" | "lanes">;
export const championChoices = championData as ChampionChoice[];
const choicesById = new Map(championChoices.map((champion) => [champion.id, champion]));

export function championChoice(id: string | null) {
  return id === null ? undefined : choicesById.get(id);
}

export const lanes = ["top", "jungle", "mid", "adc", "support"] as const satisfies readonly Lane[];
export const laneLabels: Record<Lane, string> = {
  top: "Top", jungle: "Jungle", mid: "Mid", adc: "ADC", support: "Support",
};

export const damageLabels: Record<DamageType, string> = {
  AD: "Daño físico", AP: "Daño mágico", Hybrid: "Daño híbrido", Tank: "Tanque",
};

export const mechanicLabels: Record<MechanicTag, string> = {
  healing: "Curación", shields: "Escudos", high_mobility: "Alta movilidad",
  heavy_cc: "Control de masas", poke: "Desgaste", burst_ap: "Burst mágico",
  burst_ad: "Burst físico", crit: "Crítico", attack_speed: "Velocidad de ataque",
  hp_stacking: "Acumulación de vida", armor_stacking: "Acumulación de armadura", true_damage: "Daño verdadero",
};

export const decimal = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
export const gold = new Intl.NumberFormat("es-CO");

export function percent(value: number | null) {
  return value === null ? "—" : `${decimal.format(value)} %`;
}

const iconPaths = {
  swords: "m4 4 5 1 11 11-4 4L5 9 4 4Zm16 0-5 1-3 3m-3 7-5 5m-1-3 4 4m10-8 4 4m-4 0-2 2",
  draft: "M8 6a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0ZM4 19v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2H4Zm12-15a2.5 2.5 0 0 1 0 5m3 4a4 4 0 0 1 3 4v2",
  items: "m3 8 9-4 9 4-9 4-9-4Zm0 4 9 4 9-4M3 16l9 4 9-4",
  search: "M10.8 17.3a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.7-1.8L20 20",
  plus: "M12 5v14M5 12h14",
  close: "m6 6 12 12M18 6 6 18",
  arrow: "M5 12h14m-5-5 5 5-5 5",
  up: "m6 14 5-5 4 4 5-6m-5 0h5v5",
  down: "m6 10 5 5 4-4 5 6m-5 0h5v-5",
  top: "M4 20V4h16M8 16l8-8m-5 0h5v5",
  jungle: "M12 3v18m0-6-6-6m6 9 6-6M4 5l1 5 5 1m10-3-1 5-5 1",
  mid: "M4 4h16v16H4zm1 15L19 5",
  adc: "M4 20h16V4m-4 4-8 8m0-5v5h5",
  support: "M12 21c5-3 7-6 7-13l-7-4-7 4c0 7 2 10 7 13Zm0-12v7m-3-4h6",
  shield: "m12 3 8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7l8-4Z",
  chart: "M4 20V5m0 15h16M9 15v-3m5 3V8m5 7v-5",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-11v5m0-8v.1",
  warning: "M12 4 2 20h20L12 4Zm0 6v4m0 3v.1",
  reset: "M5 9a8 8 0 1 1 0 6M4 4v6h6",
  gold: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v10m3-8h-4a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9",
  chevron: "m9 6 6 6-6 6",
  check: "m5 12 5 5L19 7",
  grid: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof iconPaths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function Portrait({ src, name, size = 42, eager = false }: {
  src: string; name: string; size?: number; eager?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const initial = name.slice(0, 1);
  return (
    <span className="portrait" style={{ width: size, height: size }} aria-hidden="true">
      {failedSrc === src ? <span className="portrait-fallback">{initial}</span> : (
        <Image src={src} alt="" width={size} height={size} loading={eager ? "eager" : "lazy"}
          onError={() => setFailedSrc(src)} />
      )}
    </span>
  );
}

export function LaneText({ value }: { value: readonly Lane[] }) {
  return <span className="lane-text">{value.map((lane) => laneLabels[lane]).join(" · ")}</span>;
}

export function LaneSelect({ value, onChange }: { value: Lane; onChange: (lane: Lane) => void }) {
  return (
    <label className="lane-select">
      <Icon name={value} />
      <span>Mi carril</span>
      <select value={value} onChange={(event) => onChange(event.target.value as Lane)}>
        {lanes.map((lane) => <option key={lane} value={lane}>{laneLabels[lane]}</option>)}
      </select>
    </label>
  );
}
