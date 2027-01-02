import { ownTitle, targetText, versus, type Match } from "@/biliardo/incontro";

/** Quello che il database dice di una partita appena creata (push_people in 0027_avvisi.sql). */
export interface Called {
  title: string | null;
  code: string;
  group: string | null;
  from: string | null;
  phones: { endpoint: string; p256dh: string; auth: string }[];
}
export interface Notice { title: string; body: string; url: string; tag: string }

const GAMES: Record<string, { what: string; url: string }> = {
  bestia: { what: "gioca a Bestia", url: "/g/" },
  mercante: { what: "apre la fiera del Mercante", url: "/mercante/g/" },
  biliardo: { what: "gioca a biliardo", url: "/biliardo/g/" },
  sparatutto: { what: "ti aspetta in piazza", url: "/sparatutto/s/" },
};

const same = (a: string, b: string | null) => a.trim().toLowerCase() === b?.trim().toLowerCase();

/** Del biliardo si dice chi sfida chi e a quanto si gioca: le partite sono tante, e se no gli avvisi sono tutti uguali. */
function billiards(c: Called, m: Match): Pick<Notice, "title" | "body"> {
  const mine = m.teams.findIndex((t) => t.split(" e ").some((n) => same(n, c.from)));
  const title = mine < 0 ? `Biliardo: ${versus(m.teams)}` : `${m.teams[mine]} ${m.teams[mine].includes(" e ") ? "sfidano" : "sfida"} ${m.teams[1 - mine]} a biliardo`;
  return { title, body: `${[targetText(m.target), c.title && ownTitle(c.title, m.teams), c.group].filter(Boolean).join(" · ")}\nTocca per giocare o guardare` };
}

/** `match`: chi gioca, solo per il biliardo; se non si è riusciti a saperlo l'avviso resta generico. */
export function noticeOf(kind: string, c: Called, match?: Match | null): Notice {
  const g = GAMES[kind];
  if (kind === "biliardo" && match) return { ...billiards(c, match), url: g.url + c.code, tag: `${kind}:${c.code}` };
  return { title: `${c.from ?? "Un amico"} ${g.what}`, body: `${[c.title, c.group].filter(Boolean).join(" · ")}\nTocca per entrare`, url: g.url + c.code, tag: `${kind}:${c.code}` };
}

const HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];
/** L'indirizzo lo scrive il telefono: si manda solo ai servizi di notifica dei browser, mai altrove. */
export function sendable(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
