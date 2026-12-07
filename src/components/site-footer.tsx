import { statsCutoff } from "@/lib/stats-cutoff";

const dateLabel = statsCutoff
  ? new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(statsCutoff))
  : null;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <p className="footer-cutoff">
          {statsCutoff && dateLabel
            ? <>Corte de estadísticas de Tencent <time dateTime={statsCutoff}>{dateLabel}</time></>
            : "Sin fecha de corte disponible"}
        </p>
        <p>Rift Tactics es un proyecto no oficial de la comunidad, sin afiliación ni patrocinio de Riot Games.</p>
      </div>
    </footer>
  );
}
