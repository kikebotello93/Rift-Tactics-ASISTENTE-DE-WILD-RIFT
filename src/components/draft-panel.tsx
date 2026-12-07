import { useMemo, useState } from "react";
import { analyzeDraft, type DamageDistribution } from "@/lib/wildrift-engine";
import type { Lane } from "@/types/wildrift";
import { ChampionDialog } from "./champion-picker";
import { championChoice, Icon, laneLabels, lanes, LaneSelect, LaneText, percent, Portrait } from "./rift-ui";

type Side = "ally" | "enemy";
type Team = Record<Lane, string | null>;
const emptyTeam: Team = { top: null, jungle: null, mid: null, adc: null, support: null };
const sideLabels = { ally: "Equipo aliado", enemy: "Equipo enemigo" };

function TeamPanel({ side, team, onOpen, onClear }: {
  side: Side; team: Team; onOpen: (lane: Lane) => void; onClear: (lane: Lane) => void;
}) {
  return (
    <section className={`panel team-panel team-${side}`}>
      <div className="section-heading">
        <span className="section-symbol"><Icon name={side === "ally" ? "shield" : "swords"} /></span>
        <h2>{sideLabels[side]}</h2>
        <span className="panel-count">{Object.values(team).filter(Boolean).length}/5</span>
      </div>
      <ul className="slot-list">
        {lanes.map((lane) => {
          const champion = championChoice(team[lane]);
          return (
            <li className={`team-slot ${champion ? "slot-filled" : ""}`} key={lane}>
              <span className="slot-lane"><Icon name={lane} size={17} />{laneLabels[lane]}</span>
              {champion ? <>
                <Portrait src={champion.avatarUrl} name={champion.name} size={35} />
                <strong>{champion.name}</strong>
                <button type="button" className="icon-button" aria-label={`Quitar a ${champion.name} del ${sideLabels[side].toLowerCase()}`}
                  onClick={() => onClear(lane)}><Icon name="close" size={16} /></button>
              </> : (
                <button type="button" className="empty-slot-action"
                  aria-label={`Añadir campeón a ${sideLabels[side].toLowerCase()} en ${laneLabels[lane]}`}
                  onClick={() => onOpen(lane)}>
                  <Icon name="plus" size={17} /> Añadir campeón
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const damageKeys = [
  { key: "ad", label: "AD" },
  { key: "ap", label: "AP" },
  { key: "tankUtility", label: "Tanque / Utilidad" },
] as const;

function DamageBar({ title, damage }: { title: string; damage: DamageDistribution }) {
  const hasPicks = Object.values(damage).some(Boolean);
  return (
    <div className="damage-row">
      <h3>{title}</h3>
      <div className="damage-bar" aria-hidden="true">
        {damageKeys.map(({ key }) => <span key={key} className={`damage-${key}`} style={{ width: `${damage[key]}%` }} />)}
      </div>
      <ul className="damage-legend">
        {damageKeys.map(({ key, label }) => (
          <li key={key}><span className={`damage-${key}`} />{label} <strong>{hasPicks ? percent(damage[key]) : "—"}</strong></li>
        ))}
      </ul>
    </div>
  );
}

export function DraftPanel() {
  const [teams, setTeams] = useState<Record<Side, Team>>({ ally: emptyTeam, enemy: emptyTeam });
  const [lane, setLane] = useState<Lane>("mid");
  const [slot, setSlot] = useState<{ side: Side; lane: Lane } | null>(null);
  const allyIds = Object.values(teams.ally).filter((id) => id !== null);
  const enemyIds = Object.values(teams.enemy).filter((id) => id !== null);
  const picked = [...allyIds, ...enemyIds];
  const analysis = useMemo(() => analyzeDraft(
    Object.values(teams.ally).filter((id) => id !== null),
    Object.values(teams.enemy).filter((id) => id !== null),
    lane,
  ), [teams, lane]);

  function updateSlot(side: Side, target: Lane, id: string | null) {
    setTeams((current) => {
      if (id && Object.values(current).some((team) => Object.values(team).includes(id))) return current;
      return { ...current, [side]: { ...current[side], [target]: id } };
    });
  }

  return (
    <div className="draft-layout">
      <div className="module-toolbar">
        <LaneSelect value={lane} onChange={setLane} />
        <button type="button" className="secondary-button" disabled={!picked.length}
          onClick={() => setTeams({ ally: emptyTeam, enemy: emptyTeam })}>
          <Icon name="reset" size={17} /> Reiniciar draft
        </button>
      </div>
      <div className="pair-grid">
        {(["ally", "enemy"] as const).map((side) => (
          <TeamPanel key={side} side={side} team={teams[side]} onOpen={(target) => setSlot({ side, lane: target })}
            onClear={(target) => updateSlot(side, target, null)} />
        ))}
      </div>
      <div className="pair-grid">
        <section className="panel report-panel">
          <div className="section-heading"><span className="section-symbol"><Icon name="chart" /></span><h2>Distribución de daño</h2></div>
          <DamageBar title="Equipo aliado" damage={analysis.allyDamage} />
          <DamageBar title="Equipo enemigo" damage={analysis.enemyDamage} />
        </section>
        <section className="panel report-panel">
          <div className="section-heading"><span className="section-symbol"><Icon name="warning" /></span><h2>Alertas de composición</h2></div>
          {analysis.alerts.length ? <ul className="draft-alerts">
            {analysis.alerts.map((alert) => <li key={alert}><Icon name="warning" size={16} />{alert}</li>)}
          </ul> : <p className="empty-state">
            {allyIds.length ? "Sin alertas para las selecciones actuales." : "Añade un campeón aliado para analizar la composición."}
          </p>}
        </section>
      </div>
      <section className="panel recommendations-panel">
        <div className="section-heading">
          <span className="section-symbol"><Icon name="up" /></span>
          <h2>Top 5 picks recomendados</h2>
          <span className="selection-chip"><Icon name={lane} size={15} />{laneLabels[lane]}</span>
        </div>
        <ul className="recommendation-list">
          {analysis.recommendations.map(({ champion, reasons }) => (
            <li key={champion.id}>
              <Portrait src={champion.avatarUrl} name={champion.name} size={44} />
              <div className="recommendation-details">
                <strong>{champion.name}</strong>
                <LaneText value={champion.lanes} />
                <p>{reasons.join(" ") || `Disponible para jugar en ${laneLabels[lane]}.`}</p>
              </div>
              <button type="button" className="secondary-button" onClick={() => updateSlot("ally", lane, champion.id)}
                aria-label={`${teams.ally[lane] ? "Reemplazar en" : "Asignar a"} ${laneLabels[lane]} con ${champion.name}`}>
                <Icon name={teams.ally[lane] ? "reset" : "plus"} size={17} />
                {teams.ally[lane] ? "Reemplazar" : "Asignar"}
              </button>
            </li>
          ))}
        </ul>
      </section>
      {slot && <ChampionDialog title={`${sideLabels[slot.side]} · ${laneLabels[slot.lane]}`} initialLane={slot.lane}
        excludedIds={picked} onClose={() => setSlot(null)} onPick={(id) => {
          updateSlot(slot.side, slot.lane, id);
          setSlot(null);
        }} />}
    </div>
  );
}
