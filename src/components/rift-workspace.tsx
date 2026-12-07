"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { CountersPanel } from "./counters-panel";
import { DraftPanel } from "./draft-panel";
import { ItemsPanel } from "./items-panel";
import { Icon } from "./rift-ui";

const modules = [
  { id: "counters", title: "Counters y Meta", icon: "swords", description: "Explora enfrentamientos, estadísticas y consejos para ganar tu carril." },
  { id: "draft", title: "Draft 5v5", icon: "draft", description: "Arma ambos equipos, detecta carencias y encuentra el pick que completa tu composición." },
  { id: "items", title: "Ítems vs 1 / vs 5", icon: "items", description: "Adapta tu build a las amenazas de tu rival de línea o de todo el equipo enemigo." },
] as const;

const shortDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export function RiftWorkspace({ statsDate }: { statsDate: string | null }) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = modules[active];

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <Image src="/rift-mark.svg" width={43} height={43} alt="" loading="eager" />
            <div><strong>Rift<span> Tactics</span></strong><span>ASISTENTE DE WILD RIFT</span></div>
          </div>
          <nav className="app-tabs" aria-label="Módulos de Rift Tactics">
            <div role="tablist" aria-label="Módulos" onKeyDown={(event) => {
              const moves: Record<string, number> = {
                ArrowLeft: (active + modules.length - 1) % modules.length,
                ArrowRight: (active + 1) % modules.length,
                Home: 0,
                End: modules.length - 1,
              };
              const next = moves[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setActive(next);
              tabRefs.current[next]?.focus();
            }}>
              {modules.map(({ id, title, icon }, index) => (
                <button type="button" role="tab" key={id} id={`tab-${id}`} aria-controls={`module-${id}`}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  aria-selected={index === active} tabIndex={index === active ? 0 : -1}
                  onClick={() => setActive(index)}>
                  <Icon name={icon} size={18} /><span>{title}</span>
                </button>
              ))}
            </div>
          </nav>
          {statsDate && <div className="source-status"><span aria-hidden="true" /> Estadísticas del <time dateTime={statsDate}>{shortDate.format(new Date(statsDate))}</time></div>}
        </div>
      </header>

      <main className="workspace">
        <div className="page-heading">
          <h1>{current.title}</h1>
          <p>{current.description}</p>
        </div>
        <div role="tabpanel" hidden={active !== 0} id="module-counters" aria-labelledby="tab-counters"><CountersPanel /></div>
        <div role="tabpanel" hidden={active !== 1} id="module-draft" aria-labelledby="tab-draft"><DraftPanel /></div>
        <div role="tabpanel" hidden={active !== 2} id="module-items" aria-labelledby="tab-items"><ItemsPanel /></div>
      </main>
    </>
  );
}
