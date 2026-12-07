import { useEffect, useRef, useState } from "react";
import type { Lane } from "@/types/wildrift";
import { championChoices, Icon, laneLabels, lanes, LaneText, Portrait } from "./rift-ui";
import { TierBadge, tierByLane } from "./tier-badge";

type LaneFilter = Lane | "all";

export function ChampionPicker({
  onPick, selectedId, excludedIds = [], initialLane = "all",
}: {
  onPick: (id: string) => void;
  selectedId?: string;
  excludedIds?: readonly string[];
  initialLane?: LaneFilter;
}) {
  const [query, setQuery] = useState("");
  const [lane, setLane] = useState<LaneFilter>(initialLane);
  const [sort, setSort] = useState("name");
  const searchRef = useRef<HTMLInputElement>(null);
  const search = query.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const excluded = new Set(excludedIds);
  const results = championChoices.filter((champion) =>
    !excluded.has(champion.id) && (lane === "all" || champion.lanes.includes(lane)) &&
    champion.searchName.includes(search),
  ).map((champion) => {
    const tierLane = lane === "all" ? champion.lanes[0] : lane;
    return { champion, tierLane, rank: tierByLane.get(tierLane)?.get(champion.id) };
  }).sort((a, b) => {
    const byName = a.champion.name.localeCompare(b.champion.name, "es");
    if (sort === "name") return byName;
    const unrankedA = !a.rank || a.rank.tier === "Unranked";
    const unrankedB = !b.rank || b.rank.tier === "Unranked";
    if (unrankedA || unrankedB) return Number(unrankedA) - Number(unrankedB) || byName;
    if (sort === "win") return (b.rank?.stats?.winRate ?? -1) - (a.rank?.stats?.winRate ?? -1) || byName;
    if (sort === "tier") {
      const tiers = ["S+", "S", "A", "B", "C", "Unranked"];
      return tiers.indexOf(a.rank?.tier ?? "Unranked") - tiers.indexOf(b.rank?.tier ?? "Unranked") ||
        (b.rank?.score ?? -1) - (a.rank?.score ?? -1) || byName;
    }
    return byName;
  });

  return (
    <div className="picker">
      <form role="search" className="search-field" onSubmit={(event) => {
        event.preventDefault();
        if (results[0]) onPick(results[0].champion.id);
      }}>
        <Icon name="search" />
        <input ref={searchRef} type="search" aria-label="Buscar campeón" placeholder="Buscar campeón…"
          autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
        {query && <button className="icon-button" type="button" aria-label="Borrar búsqueda" onClick={() => {
          setQuery("");
          searchRef.current?.focus();
        }}><Icon name="close" size={16} /></button>}
      </form>

      <div className="lane-filters" role="group" aria-label="Filtrar por carril">
        <button type="button" aria-pressed={lane === "all"} onClick={() => setLane("all")}>Todos</button>
        {lanes.map((value) => (
          <button type="button" key={value} aria-pressed={lane === value} onClick={() => setLane(value)}>
            <Icon name={value} size={13} />{laneLabels[value]}
          </button>
        ))}
      </div>

      <div className="picker-summary">
        <p className="result-count" aria-live="polite">
          {results.length} {results.length === 1 ? "campeón" : "campeones"}
        </p>
        <select aria-label="Ordenar campeones" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="name">Alfabético</option>
          <option value="tier">Tier</option>
          <option value="win">Win rate</option>
        </select>
      </div>

      {results.length ? <ul className="champion-list" aria-label="Resultados de campeones">
        {results.map(({ champion, rank, tierLane }) => (
          <li key={champion.id}>
            <button className="champion-option" type="button"
              aria-pressed={selectedId === undefined ? undefined : selectedId === champion.id}
              onClick={() => onPick(champion.id)}>
              <Portrait src={champion.avatarUrl} name={champion.name} size={41} />
              <span className="champion-option-label"><strong>{champion.name}</strong><LaneText value={champion.lanes} /></span>
              <TierBadge lane={tierLane} tier={rank?.tier ?? "Unranked"} compact />
              <Icon name={selectedId === champion.id ? "check" : "chevron"} size={15} />
            </button>
          </li>
        ))}
      </ul> : <p className="empty-state">No hay campeones que coincidan con los filtros.</p>}
    </div>
  );
}

export function ChampionDialog({
  title, onClose, onPick, excludedIds, initialLane,
}: {
  title: string;
  onClose: () => void;
  onPick: (id: string) => void;
  excludedIds: readonly string[];
  initialLane?: LaneFilter;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
      element.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    }
    return () => { if (element?.open) element.close(); };
  }, []);

  return (
    <dialog className="champion-dialog" ref={dialog} aria-labelledby="champion-dialog-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="dialog-content">
        <div className="section-heading">
          <h2 id="champion-dialog-title">{title}</h2>
          <button type="button" className="icon-button" aria-label="Cerrar selector" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <ChampionPicker onPick={onPick} excludedIds={excludedIds} initialLane={initialLane} />
      </div>
    </dialog>
  );
}
