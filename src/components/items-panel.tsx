import { useMemo, useState } from "react";
import { recommendItems, type ItemMode, type ItemRecommendation } from "@/lib/wildrift-engine";
import type { Item } from "@/types/wildrift";
import { ChampionDialog } from "./champion-picker";
import { championChoice, gold, Icon, LaneText, Portrait, type ChampionChoice } from "./rift-ui";

const slotLabels: Record<ItemRecommendation["slot"], string> = { boots: "Botas", core: "Core", situational: "Situacional" };
const categoryLabels: Record<Item["category"], string> = {
  physical: "Físico", magic: "Mágico", defense: "Defensa", support: "Soporte", boots: "Botas",
};

function ChampionField({ champion, label, onPick, onClear }: {
  champion?: ChampionChoice; label: string; onPick: () => void; onClear?: () => void;
}) {
  return (
    <div className="champion-field">
      <button type="button" className="champion-field-picker" onClick={onPick}
        aria-label={champion ? `Cambiar a ${champion.name}` : label}>
        {champion ? <>
          <Portrait src={champion.avatarUrl} name={champion.name} size={37} />
          <span><strong>{champion.name}</strong><LaneText value={champion.lanes} /></span>
          <Icon name="chevron" size={16} />
        </> : <><Icon name="plus" size={18} /><span>{label}</span></>}
      </button>
      {champion && onClear && <button className="icon-button" type="button" aria-label={`Quitar a ${champion.name}`} onClick={onClear}>
        <Icon name="close" size={17} />
      </button>}
    </div>
  );
}

export function ItemsPanel() {
  const [mode, setMode] = useState<ItemMode>("1v1");
  const [championId, setChampionId] = useState<string | null>(null);
  const [enemies, setEnemies] = useState<(string | null)[]>([null, null, null, null, null]);
  const [selector, setSelector] = useState<"me" | number | null>(null);
  const enemyCount = mode === "1v1" ? 1 : 5;
  const visibleEnemies = enemies.slice(0, enemyCount);
  const picked = visibleEnemies.filter((id) => id !== null);
  const build = useMemo(() => {
    const rivals = enemies.slice(0, mode === "1v1" ? 1 : 5).filter((id) => id !== null);
    return championId ? recommendItems(championId, rivals, mode) : null;
  }, [championId, enemies, mode]);

  function updateEnemy(index: number, id: string | null) {
    setEnemies((current) => current.map((value, position) => {
      if (position === index) return id;
      return id && value === id ? current[index] : value;
    }));
  }

  const isOwnSelector = selector === "me";
  const excludedIds = [championId, ...(isOwnSelector ? enemies : visibleEnemies)].filter((id) => id !== null);
  const isBaseBuild = build && !build.enemies.length;

  return (
    <div className="items-layout">
      <div className="items-setup">
        <section className="panel item-setup-panel">
          <div className="section-heading"><span className="section-symbol"><Icon name="shield" /></span><h2>Mi campeón</h2></div>
          <ChampionField champion={championChoice(championId)} label="Elegir mi campeón" onPick={() => setSelector("me")}
            onClear={() => setChampionId(null)} />
          <fieldset className="mode-controls">
            <legend>Modo</legend>
            {(["1v1", "5v5"] as const).map((value) => (
              <label key={value}>
                <input type="radio" name="items-mode" value={value} checked={mode === value} onChange={() => setMode(value)} />
                <span><strong>{value}</strong>{value === "1v1" ? "Rival de línea" : "Equipo enemigo"}</span>
              </label>
            ))}
          </fieldset>
        </section>
        <section className="panel item-setup-panel team-enemy">
          <div className="section-heading"><span className="section-symbol"><Icon name="swords" /></span>
            <h2>{mode === "1v1" ? "Rival de línea" : "Equipo enemigo"}</h2>
            <span className="panel-count">{picked.length}/{enemyCount}</span>
          </div>
          <div className="enemy-fields">
            {visibleEnemies.map((id, index) => (
              <ChampionField key={index} champion={championChoice(id)}
                label={mode === "1v1" ? "Elegir rival de línea" : `Elegir enemigo ${index + 1}`}
                onPick={() => setSelector(index)} onClear={() => updateEnemy(index, null)} />
            ))}
          </div>
          {mode === "5v5" && picked.length > 1 && (
            <button type="button" className="secondary-button clear-rivals" onClick={() => setEnemies(Array<string | null>(5).fill(null))}>
              <Icon name="reset" size={15} /> Limpiar rivales
            </button>
          )}
        </section>
      </div>
      <section className="panel build-panel">
        <div className="section-heading">
          <span className="section-symbol"><Icon name="items" /></span>
          <h2>{isBaseBuild ? "Build base" : mode === "1v1" ? "Build para la línea" : "Build contra el equipo enemigo"}</h2>
          {build && <span className="selection-chip">{build.build.length} ítems</span>}
        </div>
        {build && (isBaseBuild ? (
          <p className="build-guide"><Icon name="info" size={17} />
            {mode === "1v1" ? "Elige un rival de línea para adaptar la build." : "Elige hasta cinco enemigos para adaptar la build a su composición."}
          </p>
        ) : (
          <div className="build-threat-summary">
            <h3>{mode === "1v1" ? "Amenazas del rival" : "Amenazas del equipo enemigo"}</h3>
            <ul className="mechanic-list threat-list">
              {build.threats.map(({ key, label, enemyNames }) => (
                <li key={key}>
                  <span>{label}</span>
                  <span>{enemyNames.join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {build ? (
          <ol className="build-list">
            {build.build.map(({ item, slot, reason, matchedThreats }) => (
              <li key={item.id}>
                <Portrait src={item.iconUrl} name={item.name} size={48} />
                <div className="item-details">
                  <div className="item-name">
                    <strong>{item.name}</strong><span className="item-slot">{slotLabels[slot]}</span>
                    {!item.isBoots && <span className="item-category">{categoryLabels[item.category]}</span>}
                  </div>
                  <p>{reason}</p>
                  {matchedThreats.length > 0 && <ul className="mechanic-list threat-list" aria-label="Amenazas cubiertas">
                    {matchedThreats.map(({ key, label }) => <li key={key}>{label}</li>)}
                  </ul>}
                </div>
                <span className="item-price"><Icon name="gold" size={15} />{gold.format(item.price)}<span className="sr-only"> de oro</span></span>
              </li>
            ))}
          </ol>
        ) : <div className="build-empty">
          <Icon name="items" size={32} />
          <p>Elige tu campeón para empezar.</p>
        </div>}
      </section>
      {selector !== null && <ChampionDialog
        title={isOwnSelector ? "Elegir mi campeón" : mode === "1v1" ? "Elegir rival de línea" : `Elegir enemigo ${selector + 1}`}
        excludedIds={excludedIds} onClose={() => setSelector(null)} onPick={(id) => {
          if (selector === "me") setChampionId(id);
          else updateEnemy(selector, id);
          setSelector(null);
        }} />}
    </div>
  );
}
