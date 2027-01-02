/**
 * Camucia com'è davvero, messo a mano guardando le foto: viale Regina Elena, la rotatoria, piazza Sergardi, la stazione, la chiesa.
 * Le posizioni vengono dalla foto dall'alto e, per la piazza nuova, da una foto del drone raddrizzata; i colori e gli infissi dalle
 * foto dei giornali e di Wikimedia Commons; la rotatoria, l'imbocco del viale e viale Gramsci anche da quelle di massic80 su Mapillary
 * (12 agosto 2025, CC BY-SA 4.0). Delle case che in nessuna foto si vedono è vero solo il tetto: il resto è verosimile.
 */
import type { Flat } from "../arena";

const { hypot, atan2, PI, abs, floor } = Math;

// --- Com'è fatta una casa ---
export type Wall = "ghiaia" | "sabbia" | "cipria" | "cenere" | "nocciola" | "cemento" | "crema" | "ocra" | "rosa" | "bianco" | "mattone" | "pannelli" | "pietra";
/** Il tetto visto dall'alto: tegole arancioni, rosse, coppi vecchi, coppi bruni, piano grigio, piano chiaro, falde grigio scuro. */
export type Roof = "a" | "r" | "v" | "b" | "p" | "w" | "n";
export interface Look {
  wall: Wall; /** Un altro intonaco per certi lati, contati come nella pianta. */ walls?: Record<number, Wall>; roof: Roof;
  /** Tapparelle, o persiane verdi o marroni. */ panes: "tapparelle" | "verdi" | "brune";
  /** I balconi: nessuno, uno per finestra, o da un capo all'altro del piano. */ ledge: "no" | "singoli" | "lunghi";
  floors?: number; /** Le finestrelle quadre sotto la gronda. */ attic?: true; /** La ringhiera attorno al tetto piano. */ terrace?: true;
}
const SEEN: readonly { at: Flat; look: Partial<Look>; high?: number }[] = [
  // La rotatoria: la villa gialla con l'altana, la sua terrazza, la farmacia bianca, la casa di pietra d'angolo, l'ExtraBar.
  { at: [-589.8, -36.3], look: { wall: "ocra", panes: "verdi", ledge: "no", roof: "a", floors: 3 } }, { at: [-583.3, -40.6], look: { wall: "ocra", panes: "verdi", ledge: "no", roof: "p", terrace: true } }, { at: [-594.5, -51.8], look: { wall: "sabbia", panes: "verdi", ledge: "no" } },
  { at: [-554.9, -39.1], look: { wall: "bianco", panes: "tapparelle", ledge: "singoli", roof: "a", floors: 2 } }, { at: [-557.9, -44.5], look: { wall: "bianco", panes: "tapparelle", ledge: "no", roof: "w" } }, { at: [-559.5, -48.6], look: { wall: "bianco", panes: "tapparelle", ledge: "no", roof: "w" } }, { at: [-551.2, -50.4], look: { wall: "bianco", panes: "tapparelle", ledge: "no", roof: "p" } },
  { at: [-566.6, -57.6], look: { wall: "crema", panes: "tapparelle", ledge: "singoli" } }, { at: [-576.7, -78.9], look: { wall: "pannelli", panes: "tapparelle", ledge: "lunghi", roof: "v" } },
  { at: [-550.5, -1.6], look: { wall: "crema", walls: { 0: "pietra", 1: "pietra", 2: "pietra" }, panes: "verdi", ledge: "no", roof: "a", floors: 2 } }, { at: [-576.4, 8.7], look: { wall: "sabbia", panes: "verdi", ledge: "no", roof: "v", floors: 3, attic: true } }, { at: [-588.4, 15.5], look: { wall: "sabbia", panes: "verdi", ledge: "no" } },
  // Dietro all'edicola: la casa gialla con le persiane verdi, e il palazzo alto di piazza Sergardi.
  { at: [-608.4, -0.9], look: { wall: "ocra", panes: "verdi", ledge: "no", roof: "v", floors: 3 } }, { at: [-602.7, 23.8], look: { wall: "pannelli", panes: "tapparelle", ledge: "lunghi", roof: "a" } },
  // Il viale, dopo Intesa Sanpaolo: la casa bianca con il portone ad arco, e quella rosata con i balconcini.
  { at: [-626.2, 0.4], look: { wall: "bianco", panes: "brune", ledge: "no" } }, { at: [-640.4, 1.9], look: { wall: "sabbia", panes: "verdi", ledge: "singoli" } },
  // Viale Gramsci, davanti alla piazza: la Banca Popolare, la casa bassa, il pezzo con la terrazza, e il palazzo bianco con la sede di Cautha, dove prima c'era il Bar Centrale.
  { at: [-543.1, 12.5], look: { wall: "crema", panes: "verdi", ledge: "no", floors: 3 } }, { at: [-539.5, 6.6], look: { wall: "crema", panes: "verdi", ledge: "no" } }, { at: [-527, 24.7], look: { wall: "crema", panes: "verdi", ledge: "no", roof: "v", floors: 2 } }, { at: [-535.4, 23.9], look: { wall: "crema", panes: "verdi", ledge: "no", roof: "p", terrace: true } }, { at: [-527.9, 34.8], look: { wall: "bianco", panes: "verdi", ledge: "no", roof: "v", floors: 3 } },
  // La farmacia comunale: mattoni, e i balconi di cemento da un capo all'altro.
  { at: [-670, 208], look: { wall: "mattone", panes: "tapparelle", ledge: "lunghi" } },
  // La stazione, il magazzino rosso e quello di fronte, la sala d'aspetto di mattoni, il bar.
  { at: [-953.7, 23.2], look: { wall: "bianco", panes: "brune", ledge: "no", roof: "b", floors: 2 } }, { at: [-978.4, -22.3], look: { wall: "crema", roof: "r", ledge: "no" } }, { at: [-992.4, 12], look: { wall: "sabbia", roof: "r", ledge: "no" } }, { at: [-931.6, 38.3], look: { wall: "bianco", roof: "p", panes: "tapparelle", ledge: "no" } },
  // Il Menchetti: il palazzo di tre piani e, davanti, il pezzo basso con la terrazza.
  { at: [-763.5, 243], look: { wall: "crema", panes: "tapparelle", ledge: "lunghi", roof: "a", floors: 3 } }, { at: [-776, 237.5], look: { wall: "crema", ledge: "no", roof: "p", terrace: true } },
];
/** Le case che si disegnano a parte. */
export const HAND: readonly Flat[] = [[-593.9, -2.6], [-504.5, -28.4], [-517.4, -38.5], [-965.4, 55.8]];
export const byHand = (x: number, z: number) => HAND.some(([a, b]) => hypot(a - x, b - z) < 2.5);
/** Case da rifare: quella che sta lì se ne va, e al suo posto ci sono queste. */
export const REDONE: readonly { at: Flat; lines: readonly string[] }[] = [{ at: [-767.9, 241.5], lines: ["p108|nnbmbx|-7546,2404 -184,-59 -31,90 127,45 -3,10 55,19|a", "v44|nbbbx|-7730,2345 -77,-25 -5,83 11,18 40,14|p"] },
  // Su viale Gramsci le vetrine stanno sulla facciata lunga.
  { at: [-551, -1], lines: ["v85|nnnbxmmn|-5483,-66 -54,-44 -21,-8 -35,17 110,199 56,-32 -39,-70 25,-17|a"] }, { at: [-543.1, 12.6], lines: ["p95|bmmx|-5483,98 49,87 54,-36 -47,-83|a"] }];

/** Come si presenta la casa che sta qui. Le altre: i coppi vecchi stanno sulle case vecchie, con le persiane; le tegole nuove sui condomini. */
export function lookOf(kind: string, high: number, roof: Roof, x: number, z: number): Look {
  const seed = abs(floor(x * 7.3) * 31 + floor(z * 5.1) * 17), pick = <T,>(list: readonly T[], k = 1) => list[floor(seed / k) % list.length], big = kind === "palazzo" && high > 9.5, old = (roof === "v" || roof === "b") && high < 14;
  const look: Look = old
    ? { wall: pick(["crema", "ocra", "sabbia", "crema", "rosa", "pietra", "cipria", "ocra"] as const), roof, panes: pick(["verdi", "brune", "verdi"] as const, 8), ledge: pick(["no", "no", "singoli"] as const, 5) }
    : big
      ? { wall: pick(["mattone", "crema", "pannelli", "crema", "mattone", "ocra", "bianco", "sabbia", "rosa"] as const), roof, panes: "tapparelle", ledge: pick(["lunghi", "singoli", "lunghi"] as const, 7) }
      : { wall: pick(["crema", "ocra", "bianco", "sabbia", "mattone", "rosa", "crema", "cipria"] as const), roof, panes: pick(["tapparelle", "brune", "verdi"] as const, 8), ledge: pick(["singoli", "no"] as const, 5) };
  const seen = SEEN.reduce<{ d: number; look: Partial<Look> } | null>((best, s) => { const d = hypot(s.at[0] - x, s.at[1] - z); return d < (best?.d ?? 7) ? { d, look: s.look } : best; }, null);
  return seen && seen.d < 3 ? { ...look, ...seen.look } : look;
}

// --- Viale Regina Elena ---
export const AVENUE: readonly Flat[] = [[-905, 17.7], [-850, 12.2], [-770, 3.6], [-720, -1.4], [-690, -4.4], [-660, -7.3], [-630, -10.3], [-608, -12.7], [-590, -14.6]];
/** Mezza carreggiata; i marciapiedi di porfido arrivano alle case da una parte e dall'altra. */
export const HALF = 3, SOUTH = 6.7, NORTH = 9.4, LONG = 316;
/** Un punto del viale: `s` metri dalla stazione, `off` metri dal mezzo (verso sud se positivo). `turn` guarda verso la piazza. */
export function along(s: number, off: number): { x: number; z: number; turn: number } {
  for (let i = 1, left = s; i < AVENUE.length; i++) {
    const [[x, z], [a, b]] = [AVENUE[i - 1], AVENUE[i]], l = hypot(a - x, b - z), tx = (a - x) / l, tz = (b - z) / l;
    if (left <= l || i === AVENUE.length - 1) return { x: x + tx * left - tz * off, z: z + tz * left + tx * off, turn: atan2(tx, tz) };
    left -= l;
  }
  return { x: 0, z: 0, turn: 0 };
}
/** Quanto si è lontani dal mezzo del viale; lontanissimo se si è oltre i capi. */
export function offAvenue(x: number, z: number): number {
  let best = 1e9, off = 1e9;
  for (let i = 1; i < AVENUE.length; i++) { const [[a, b], [c, d]] = [AVENUE[i - 1], AVENUE[i]], l = hypot(c - a, d - b), k = ((x - a) * (c - a) + (z - b) * (d - b)) / (l * l); if (k < -0.02 || k > 1.02) continue; const o = ((z - b) * (c - a) - (x - a) * (d - b)) / l; if (abs(o) < best) { best = abs(o); off = o; } }
  return off;
}
/** Dove sboccano le vie: da nord via Garibaldi, via Zampagni e i passi carrai; da sud via Ipogeo e via IV Novembre. */
const MOUTHS = { n: [[28, 45], [112, 125], [169, 182], [197, 210]], s: [[172, 212]] } as const;
const open = (s: number, side: "n" | "s", more = 1.5) => MOUTHS[side].every(([a, b]) => s < a - more || s > b + more);
/** Davanti alle case tra via Zampagni e il palazzo Sandrelli si parcheggia a spina, altrove in fila. */
export const SLANT: readonly [number, number] = [212, 262];
const steps = (a: number, b: number, d: number) => Array.from({ length: floor((b - a) / d) + 1 }, (_, i) => a + i * d);
/** Platani e tigli sui due marciapiedi. */
export const AVENUE_TREES = [
  ...steps(4, 300, 9).filter((s) => open(s, "s") && s < 297).map((s, i) => ({ ...along(s, 3.75), high: 7.4 + (i * 7 % 5) * 0.35 })),
  ...steps(8, 306, 9).filter((s) => open(s, "n") && !(s > SLANT[0] && s < SLANT[1])).map((s, i) => ({ ...along(s, -5.75), high: 7.6 + (i * 5 % 6) * 0.3 })),
  ...[218.5, 232, 245.5, 259].map((s) => ({ ...along(s, -4.6), high: 7.2 })),
];
export const AVENUE_CARS = [
  ...steps(50, 290, 6).filter((s, i) => open(s, "n", 4) && !(s > SLANT[0] - 4 && s < SLANT[1] + 4) && i % 7 !== 3).map((s, i) => ({ ...along(s, -4.15), look: (i * 11 + 5) % 48 })),
  ...steps(214, 262, 3.4).filter((s) => [218.5, 232, 245.5, 259].every((t) => abs(t - s) > 2.1)).map((s, i) => { const p = along(s, -5.4); return { ...p, turn: p.turn + PI * 0.75, look: (i * 13 + 2) % 48 }; }),
];
/** I lampioni neri con i due globi. */
export const GLOBES = [...steps(12, 300, 24).filter((s) => open(s, "s")).map((s) => along(s + 0.4, 4.5)), ...steps(24, 300, 24).filter((s) => open(s, "n")).map((s) => along(s + 3.5, -6.9)), { x: -586.4, z: -9.4, turn: 0.5 }, { x: -597.5, z: -27.6, turn: 1.2 }, { x: -561.4, z: -24.6, turn: 2.2 }, { x: -590.2, z: 4.6, turn: 0.9 }];
/** I marciapiedi, tra uno sbocco e l'altro. */
export const WALKS = (["n", "s"] as const).flatMap((side) => { const out: { side: "n" | "s"; from: number; to: number }[] = []; let from = 0; for (const [a, b] of [...MOUTHS[side], [LONG, LONG] as const]) { if (a > from) out.push({ side, from, to: a }); from = b; } return out; });
/** Panchine di legno e fioriere tonde di graniglia, come quelle che si vedono davanti all'edicola. */
const back = (s: number, off: number) => { const p = along(s, off); return { ...p, turn: p.turn - PI / 2 }; };
export const BENCHES = [...[57.5, 75.5, 93.5, 147.5, 156.6, 281, 290.5].map((s) => back(s, -6.4)), { x: -590.4, z: -10.7, turn: 2.9 }, { x: -598.6, z: -17.9, turn: 0.1 }];
export const POTS: readonly Flat[] = [...[49.5, 66.5, 84.5, 102.5, 138.5, 165.5, 276, 285.6, 295].map((s): Flat => { const p = along(s, -6.4); return [p.x, p.z]; }), [-587.9, -10.2], [-600.6, -10], [-596.1, -18]];
/** La siepe del viale, davanti ai giardini dalla parte della stazione. */
export const AVENUE_HEDGE = steps(48, 110, 4).map((s) => { const p = along(s, -7.1); return { x: p.x, z: p.z, turn: p.turn - PI / 2 }; });
/** Il muro di pietra con la ringhiera del giardino accanto alla villa gialla. */
export const STONE_WALL: readonly Flat[] = [[-613.2, -20.6], [-600, -20.2], [-596.4, -23.2], [-594.3, -27.6]];

// --- L'edicola, la rotatoria, la casina dell'acqua ---
export const KIOSK = { x: -593.95, z: -2.65, turn: 0.092, wide: 4.2, deep: 7.6, high: 3.1 } as const;
export const ISLAND = { x: -573, z: -20.4, r: 2.9, road: 9.2 } as const;
export const WATER = { x: -396.2, z: 203, turn: 0.55, wide: 2.6, deep: 2 } as const;

// --- Piazza Sergardi ---
/** Le lastre di travertino, le fasce di pietra scura, il quadrato scuro in mezzo e l'aiuola con le agavi. */
export const SLABS: readonly Flat[] = [[-591.5, 33], [-587, 30.2], [-580.4, 26], [-571.7, 21.9], [-568.3, 20.5], [-561.1, 20.5], [-555.5, 29], [-549.9, 40], [-553, 43.5], [-561, 49.9], [-567.2, 54.1], [-573.9, 59], [-576.8, 60.8], [-584.9, 56.4], [-591.5, 53]];
export const BANDS = { turn: -0.05, x: [-586.6, -580.2, -573.5, -566.5, -559.6, -552.4], z: [20.3, 27, 33.8, 40.6, 47.4, 54, 60.3] } as const;
export const DARK: readonly Flat[] = [[-579.7, 33.6], [-565.6, 34.1], [-566.2, 47.7], [-580.1, 47.1]];
export const BED: readonly Flat[] = [[-576.8, 40.4], [-575.9, 39.2], [-572, 37], [-569, 37.3], [-569.2, 39.2], [-570.9, 40.9], [-572.3, 40.9], [-573.4, 42.4], [-575.1, 42.8], [-576.6, 41.9]];
export const LAWNS: readonly (readonly Flat[])[] = [
  [[-559.6, 17.3], [-557.2, 21], [-556, 25.2], [-553.4, 30.4], [-549.2, 37.6], [-546.6, 36.4], [-549.6, 30], [-553.4, 23], [-557.4, 16.2]],
  [[-567.6, 56], [-573.2, 60], [-577, 62.4], [-575.6, 65], [-570, 61.8], [-565.2, 58.2]], [[-560.4, 52.2], [-552.6, 46], [-549.4, 43], [-547, 46.4], [-552, 51], [-558.4, 55.6]], [[-592.4, 34], [-592.4, 53], [-586.4, 58], [-580, 62], [-581.6, 64.6], [-589, 60.4], [-595.4, 54.4], [-595.4, 36]],
];
export const BLOCKS: readonly (readonly [number, number, number])[] = [[-573.3, 60.3, -0.1], [-558.2, 21.3, 0.1], [-559.5, 51.3, 0.72], [-590.8, 39.5, 1.57], [-590.8, 48.5, 1.57]];
export const PERGOLAS = [{ x: -550.7, z: 31.4, turn: -1.05 }, { x: -553.6, z: 48.4, turn: 0.72 }] as const;
export const BOOTH = { x: -555.7, z: 26.2, turn: -1.05 } as const;
/** I lampioni a collo di cigno, e da che parte guardano. */
export const SWANS: readonly (readonly [number, number, number])[] = [[-570.3, 57.4, 2.6], [-584.8, 56.9, 1.9], [-549.6, 38.6, -1.5], [-558.4, 24.2, -0.8], [-571.4, 20.6, 0.2], [-590.6, 31, 0.9]];
export const SQUARE_TREES: readonly (readonly [number, number, number])[] = [[-573.8, 20.2, 6.4], [-579.4, 22.8, 6.8], [-559.1, 18.6, 7], [-556.3, 23.6, 6.2], [-552, 27.6, 7.2], [-547.9, 34.4, 7.4], [-562.4, 53.9, 6.6], [-568.4, 57.6, 7], [-555.2, 49.8, 8.2], [-549.6, 44.6, 7.6], [-588.6, 58.4, 7.2], [-580.6, 62.2, 7.4], [-576.5, 62.8, 6.4], [-594, 37.4, 8], [-594, 44, 7.6], [-594, 51, 8.2], [-586.2, 27.2, 6.6], [-592.6, 30.6, 7.4], [-928.5, 9.2, 6]];
/** I tavolini dell'ExtraBar e della pizzeria, sotto agli ombrelloni color panna. */
export const TABLES: readonly Flat[] = [[-572.6, 17.4], [-569, 15.6], [-565.4, 13.8], [-576.2, 19.4], [-580, 21.6], [-583.8, 23.6]];
export const SQUARE = { x: -571.5, z: 41, turn: 0 } as const;
/** Gli spigoli di tutta la piazza, giardini compresi. */
export const SQUARE_EDGE: readonly Flat[] = [[-602, 37], [-563, 14.5], [-556.4, 13.2], [-543.5, 36.5], [-541.4, 45], [-549, 51.6], [-566, 62.6], [-578.5, 70.5], [-586, 67], [-598.5, 52]];

// --- La stazione ---
/** Il fianco corto verso nord, con il nome, e quello lungo verso i binari, con la pensilina di cemento. */
export const STATION = { end: [-955.4, 7.7, -965.4, 12.9], track: [-965.4, 12.9, -952.1, 38.7], yard: [-942, 33.6, -955.4, 7.7] } as const;
export const WAITING = { x: -965.4, z: 55.75, turn: 0.497, wide: 4, deep: 15.6, high: 3 } as const;
export const SHELTER = { x: -934.2, z: -1.4, turn: 2.2 } as const;
export const ROUND = { x: -928.5, z: 9.2, r: 2.7 } as const;

// --- Chiesa di Cristo Re: la facciata guarda a ponente ---
export const CHURCH = { x: -518.35, z: -25.6, turn: -PI / 2 + 0.193, wide: 17.3, nave: 8.6, deep: 25.4, eave: 9.9, side: 11.6, top: 14.6, peak: 16.6 } as const;
/** Davanti alla chiesa: il leccio e il cipresso a sinistra, che nascondono la porta piccola, e il cipresso alto a destra. */
export const CHURCH_TREES: readonly { kind: "c" | "s"; x: number; z: number; high: number }[] = [{ kind: "s", x: -523.6, z: -37.2, high: 7.6 }, { kind: "c", x: -523.2, z: -30.9, high: 8.6 }, { kind: "c", x: -521.5, z: -12.6, high: 17 }];
export const TOWER = { x: -517.4, z: -38.45, turn: -PI / 2 + 0.168, wide: 4.76, deep: 4.76, high: 24.6 } as const;

/** L'agenzia A Viaggi, viale Regina Elena 91. Com'è fatta si vede in una foto; in che casa sta è stimato dai civici vicini (3, 13, 36/38), non verificato. */
export const AGENCY = { at: [-798.4, 18.5], side: 3, wide: 7.7, low: 0.4, shift: -1.95, /** Centro, larghezza e ante. */ doors: [[-1.15, 2.6, 3], [2.6, 1.7, 2]], mills: [-3.25, 0.95] } as const;

/** Le botteghe che mancano su OpenStreetMap, e quelle che lì stanno fuori posto: l'edicola è il chiosco, non la casa dietro, e la banca è una casa più in su. */
export const SHOPS_ALSO = ["Cautha|cautha|-5365,304,-92,50,112", "Banca Popolare di Cortona|negozio|-5459,142,-106,60,95", "Simone Del Principe|negozio|-5499,70,-107,50,85",
  // Sul viale, dai civici degli elenchi pubblici (gli stessi di Kartmucia): 8, 14 e 35.
  "Rovy Beauty Salon|negozio|-6190,-219,11,50,85", "Original Marines|negozio|-6300,-207,11,50,85", "Sartoria Silvia|negozio|-6742,8,-304,50,85"] as const, SHOPS_NOT = /^(Edicola Ghezzi|Banca Popolare di Cortona)\|/;

const inside = (ring: readonly Flat[], x: number, z: number) => { let on = false; ring.forEach(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; if (b > z !== d > z && x < a + ((z - b) / (d - b)) * (c - a)) on = !on; }); return on; };
/** Qui alberi, macchine, siepi e lampioni sono quelli di questo file, non quelli messi lungo le strade. */
export function handmade(x: number, z: number): boolean {
  const o = offAvenue(x, z);
  return (o > -9.2 && o < 7.2) || inside(SQUARE_EDGE, x, z) || hypot(x - ISLAND.x, z - ISLAND.z) < 14 || hypot(x - KIOSK.x, z - KIOSK.z) < 9 || (x > -616 && x < -593 && z > -24 && z < -14) || hypot(x - WATER.x, z - WATER.z) < 5 || hypot(x - ROUND.x, z - ROUND.z) < 5 || hypot(x - SHELTER.x, z - SHELTER.z) < 4 || hypot(x - WAITING.x, z - WAITING.z) < 13 || (x > -972 && x < -955 && z > -2 && z < 9) || (x > -536 && x < -517 && z > -46 && z < -17);
}
export const inBed = (x: number, z: number) => inside(BED, x, z);
/** Un muro da un punto a un altro: il mezzo, quanto è lungo, e da che parte guarda. */
export const onSide = ([x, z, a, b]: readonly [number, number, number, number]) => { const l = hypot(a - x, b - z); return { x: (x + a) / 2, z: (z + b) / 2, long: l, turn: atan2(-(b - z), a - x) }; };
/** Lastricati che la foto non fa capire: all'ombra dei palazzi, sotto alla pensilina della stazione, davanti alla chiesa. */
export const PAVED: readonly (readonly Flat[])[] = [[[-599, -9], [-590, -11.5], [-583, -14], [-584, -28], [-576, -36], [-562, -40], [-553, -31], [-546, -22], [-551, -10], [-556, 4], [-563, 9], [-566, -3], [-570, -2.5], [-594.5, 11], [-599, 10]], [[-972.3, 0.7], [-976.7, 3], [-950.6, 53.7], [-945.2, 50.9], [-951.5, 38.6], [-965, 12.4]], [[-531, -42], [-515.5, -41], [-512, -16], [-526, -13.5]]];
/** Una striscia del viale, da `from` a `to` metri, tra due distanze dal mezzo. */
export const strip = (from: number, to: number, a: number, b: number): Flat[] => { const cuts = [from, ...steps(0, LONG, 8).filter((s) => s > from && s < to), to], row = (off: number) => cuts.map((s): Flat => { const p = along(s, off); return [p.x, p.z]; }); return [...row(a), ...row(b).reverse()]; };
