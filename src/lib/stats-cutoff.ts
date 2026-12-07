import championData from "../data/champions.json";

export const statsCutoff = championData
  .flatMap(({ stats, statsByLane }) => [stats?.snapshotDate, ...Object.values(statsByLane ?? {}).map((sample) => sample?.snapshotDate)])
  .reduce<string | null>((latest, date) => date && (!latest || date > latest) ? date : latest, null);
