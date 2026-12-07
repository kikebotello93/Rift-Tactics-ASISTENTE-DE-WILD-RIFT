import Image from "next/image";
import { useMemo, useState } from "react";
import { getLaneMatchups, type LaneChampionMatchup } from "@/lib/wildrift-engine";
import type { Champion, Lane } from "@/types/wildrift";
import { ChampionPicker } from "./champion-picker";
import { championChoice, damageLabels, Icon, laneLabels, LaneText, mechanicLabels, percent, Portrait } from "./rift-ui";
import { TierBadge, tierByLane } from "./tier-badge";

const snapshotFormatter = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });
const bracketLabels = { diamond: "Diamante", master: "Maestro", challenger: "Retador", legendary: "Legendario" };

function ChampionProfile({ champion, lane }: { champion: Champion; lane: Lane }) {
  const rank = tierByLane.get(lane)?.get(champion.id);
  const stats = rank?.stats;
  return (
    <article className="profile-panel">
      <div className="profile-art" aria-hidden="true">
        <Image src={champion.splashUrl ?? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion.id}_0.jpg`}
          alt="" fill sizes="(max-width: 760px) 100vw, 820px" loading="eager" />
      </div>
      <div className="profile-main">
        <div className="profile-identity">
          <Portrait src={champion.avatarUrl} name={champion.name} size={68} eager />
          <div>
            <h2>{champion.name}</h2>
            <div className="profile-roles">
              {champion.lanes.map((lane) => <span key={lane}><Icon name={lane} size={14} />{laneLabels[lane]}</span>)}
              <span className="damage-type">{damageLabels[champion.damageType]}</span>
            </div>
          </div>
        </div>
        <ul className="mechanic-list" aria-label="Mecánicas del campeón">
          {champion.tags.map((tag) => <li key={tag}>{mechanicLabels[tag]}</li>)}
        </ul>
      </div>
      <dl className="profile-stats">
        <div><dt>Win rate</dt><dd className="stat-win">{percent(stats?.winRate ?? null)}</dd></div>
        <div><dt>Pick rate</dt><dd>{percent(stats?.pickRate ?? null)}</dd></div>
        <div><dt>Ban rate</dt><dd>{percent(stats?.banRate ?? null)}</dd></div>
        <div className="profile-tier">
          <dt>{laneLabels[lane]}</dt>
          <dd><TierBadge lane={lane} tier={rank?.tier ?? "Unranked"} /></dd>
        </div>
      </dl>
    </article>
  );
}

function MatchupColumn({ variants, lane, favorable, onPick }: {
  variants: LaneChampionMatchup[]; lane: Lane; favorable: boolean; onPick: (id: string) => void;
}) {
  return (
    <section className={`panel matchup-panel ${favorable ? "favorable" : "unfavorable"}`}>
      <div className="section-heading">
        <span className="section-symbol"><Icon name={favorable ? "up" : "down"} size={19} /></span>
        <h2>Top 4 {favorable ? "Fuerte contra" : "Débil contra"} <span>(en {laneLabels[lane]})</span></h2>
      </div>
      <ul className="matchup-list">
        {variants.map(({ champion, tip, score, opponentLane }) => (
          <li key={champion.id}>
            <button type="button" className="matchup-target" onClick={() => onPick(champion.id)}
              aria-label={`Ver counters de ${champion.name}`}>
              <Portrait src={champion.avatarUrl} name={champion.name} size={40} eager />
              <span><strong>{champion.name}</strong><LaneText value={[opponentLane]} /></span>
              <span className="matchup-score">
                {lane !== opponentLane ? "Alternativa" : score === 0 ? "Situacional" : `${score} pts`}
              </span>
              <Icon name="chevron" size={15} />
            </button>
            <p>{tip}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CountersPanel() {
  const [championId, setChampionId] = useState("Ahri");
  const [selectedLane, setSelectedLane] = useState<Lane>();
  const lane = selectedLane ?? championChoice(championId)?.lanes[0];
  const matchup = useMemo(() => lane ? getLaneMatchups(championId, lane) : null, [championId, lane]);
  if (!matchup) return null;
  const rank = tierByLane.get(matchup.lane)?.get(championId);
  const sample = rank?.stats;
  const snapshot = sample?.snapshotDate;

  function pickChampion(id: string) {
    setChampionId(id);
    setSelectedLane(undefined);
  }

  return (
    <div className="counters-layout">
      <aside className="panel roster-panel" aria-label="Selector de campeón">
        <div className="section-heading">
          <span className="section-symbol"><Icon name="grid" size={17} /></span>
          <h2>Campeones</h2>
        </div>
        <ChampionPicker selectedId={championId} onPick={pickChampion} />
      </aside>
      <div className="counters-main">
        <ChampionProfile champion={matchup.champion} lane={matchup.lane} />
        <fieldset className="panel matchup-lanes">
          <legend>Jugar en línea:</legend>
          <div>
            {matchup.champion.lanes.map((value) => (
              <label key={value}>
                <input type="radio" name="counter-lane" value={value} checked={value === matchup.lane}
                  onChange={() => setSelectedLane(value)} />
                <span><Icon name={value} size={16} />{laneLabels[value]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="pair-grid">
          <MatchupColumn variants={matchup.strongAgainst} lane={matchup.lane} favorable onPick={pickChampion} />
          <MatchupColumn variants={matchup.weakAgainst} lane={matchup.lane} favorable={false} onPick={pickChampion} />
        </div>
        <p className="data-note"><Icon name="info" size={15} />
          <span>
            {rank?.tier === "Unranked" ? (
              sample?.winRate != null && sample.pickRate && sample.pickRate > 0
                ? "Sin tier para el corte actual. Las tasas visibles corresponden a un corte anterior de Tencent."
                : "Tencent no reporta una muestra utilizable para este campeón en el carril seleccionado."
            ) : (
              <>
                {sample?.rankBracket
                  ? `Muestra de ${bracketLabels[sample.rankBracket]} (China). El tier del carril puede incluir muestras de distintas divisiones.`
                  : "Muestra general de Tencent (China) para el carril seleccionado."}
              </>
            )}
            {snapshot && <> Datos del <time dateTime={snapshot}>{snapshotFormatter.format(new Date(snapshot))}</time>.</>}
          </span>
        </p>
      </div>
    </div>
  );
}
