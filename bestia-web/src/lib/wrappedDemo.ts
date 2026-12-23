import { replay, type GameEvent } from "@/engine";
import { itemsOf, randomCharacter, type CharacterConfig } from "./avatar/catalog";
import type { GroupNight } from "./groupStats";

/** Una stagione finta, sempre uguale, per provare il wrapped (/natale/prova) e per i test. */

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio", "Giulia", "Iaco"];
const TITLES = ["Prima bestia dell'anno", "Bestia da Carla", "Venerdì sera", "Tombola e bestia", "Vigilia", "Bestia di Natale", "Santo Stefano"];
/** Quanto spesso ognuno entra in gioco, e quanto spesso poi vince: danno un carattere a tutti. */
const DARING = [0.35, 0.85, 0.5, 0.45, 0.6, 0.15, 0.5, 0.65];
const SKILL = [1, 0.45, 1.2, 1.9, 0.8, 0.9, 1, 0.5];

export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DemoMember {
  id: string;
  name: string;
  character: CharacterConfig | null;
}

export function demoSeason(seed = 26): { members: DemoMember[]; nights: GroupNight[] } {
  const rnd = seeded(seed);
  const backs = itemsOf("back");
  const members = NAMES.map((name, i) => ({
    id: `m${i}`,
    name,
    // uno senza personaggio, per vedere anche l'iniziale
    character: name === "Elena" ? null : { ...randomCharacter(rnd), back: backs[(i * 5 + 1) % backs.length]?.id },
  }));

  const nights = TITLES.map((title, night): GroupNight => {
    // mancano al massimo in due: per giocare bisogna essere almeno in cinque
    const away = [Math.floor(rnd() * 12), Math.floor(rnd() * 16)];
    const seats = NAMES.map((_, i) => i).filter((i) => !away.includes(i));
    const events: GameEvent[] = [
      { type: "game_started", baseBetCents: 30 },
      ...seats.map((i): GameEvent => ({ type: "player_added", playerId: `p${i}`, name: NAMES[i] })),
    ];
    const hands = 22 + Math.floor(rnd() * 26);
    let clean = false;
    for (let h = 0; h < hands || (!clean && h < 200); h++) {
      const last = h >= hands; // per chiudere serve un piatto senza bestie
      const inPlay = seats.filter((i) => rnd() < DARING[i]);
      if (inPlay.length === 0) inPlay.push(seats[h % seats.length]);
      const ranked = inPlay.map((i) => ({ i, luck: rnd() * SKILL[i] })).sort((a, b) => b.luck - a.luck).map((x) => `p${x.i}`);
      const winners =
        ranked.length >= 4 && rnd() < 0.5
          ? [{ playerIds: ranked.slice(0, 2), tricks: 3 as const }]
          : ranked.length >= 2 && rnd() < 0.6
            ? [{ playerIds: [ranked[0]], tricks: 2 as const }, { playerIds: [ranked[1]], tricks: 1 as const }]
            : [{ playerIds: [ranked[0]], tricks: 3 as const }];
      const won = new Set(winners.flatMap((w) => w.playerIds));
      // i piatti non devono esplodere: al massimo due in bestia, e non sempre
      const losers = last ? [] : ranked.filter((id) => !won.has(id) && rnd() < 0.55).slice(0, 2).map((id) => [id]);
      events.push({ type: "hand_played", winners, losers });
      clean = losers.length === 0;
    }
    events.push({ type: "game_ended" });
    return {
      gameId: `demo${night}`,
      title,
      endedAt: new Date(Date.UTC(2026, 10, 14 + night * 7, 22)).toISOString(),
      ...replay(events),
      memberOf: Object.fromEntries(seats.map((i) => [`p${i}`, `m${i}`])),
    };
  });
  return { members, nights };
}
