import type { Champion } from "../src/types/wildrift";

type RosterEntry = Pick<Champion, "heroId" | "id" | "name" | "title" | "lanes" | "damageType" | "splashUrl">;

// Released champions confirmed in Tencent's hero list whose ry2x records still lack a Tencent ID.
// Keep the identities and lanes available when the remote catalog is temporarily inaccessible.
export const rosterAdditions: RosterEntry[] = [
  { heroId: 10080, id: "Zilean", name: "Zilean", title: "The Chronokeeper", lanes: ["support"], damageType: "AP" },
  { heroId: 10084, id: "Nidalee", name: "Nidalee", title: "The Bestial Huntress", lanes: ["jungle", "top"], damageType: "AP" },
  { heroId: 10085, id: "Aurora", name: "Aurora", title: "The Witch Between Worlds", lanes: ["top", "mid"], damageType: "AP" },
  { heroId: 10088, id: "Chogath", name: "Cho'Gath", title: "The Terror of the Void", lanes: ["top", "jungle"], damageType: "Tank" },
  { heroId: 10105, id: "Bard", name: "Bard", title: "The Wandering Caretaker", lanes: ["support"], damageType: "AP" },
  { heroId: 10110, id: "KogMaw", name: "Kog'Maw", title: "The Mouth of the Abyss", lanes: ["adc"], damageType: "Hybrid" },
  { heroId: 10116, id: "Rell", name: "Rell", title: "The Iron Maiden", lanes: ["support"], damageType: "Tank" },
  { heroId: 10117, id: "Skarner", name: "Skarner", title: "The Primordial Sovereign", lanes: ["top", "jungle"], damageType: "Tank" },
  { heroId: 10120, id: "Sylas", name: "Sylas", title: "The Unshackled", lanes: ["mid", "jungle", "top"], damageType: "AP" },
  { heroId: 10129, id: "Velkoz", name: "Vel'Koz", title: "The Eye of the Void", lanes: ["mid", "support"], damageType: "AP" },
  { heroId: 10138, id: "Smolder", name: "Smolder", title: "The Fiery Fledgling", lanes: ["adc"], damageType: "AD" },
  { heroId: 10139, id: "Mel", name: "Mel", title: "The Soul's Reflection", lanes: ["mid"], damageType: "AP" },
  { heroId: 10145, id: "RekSai", name: "Rek'Sai", title: "The Void Burrower", lanes: ["jungle", "top"], damageType: "AD" },
  { heroId: 10146, id: "Taliyah", name: "Taliyah", title: "The Stoneweaver", lanes: ["mid", "jungle"], damageType: "AP" },
  { heroId: 10147, id: "Hwei", name: "Hwei", title: "The Visionary", lanes: ["mid", "support"], damageType: "AP" },
  { heroId: 10148, id: "Yunara", name: "Yunara", title: "The Unbroken Faith", lanes: ["adc"], damageType: "AD" },
  { heroId: 10151, id: "Nocturne", name: "Nocturne", title: "The Eternal Nightmare", lanes: ["jungle"], damageType: "AD" },
  { heroId: 10152, id: "KSante", name: "K'Sante", title: "The Pride of Nazumah", lanes: ["top"], damageType: "Tank" },
  {
    heroId: 10166, id: "Norra", name: "Norra", title: "The Portal Mistress", lanes: ["mid"], damageType: "AP",
    splashUrl: "https://game.gtimg.cn/images/lgamem/act/lrlib/img/Posters/Norra_0.jpg",
  },
];
