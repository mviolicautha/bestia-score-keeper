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

export function noticeOf(kind: string, c: Called): Notice {
  const g = GAMES[kind];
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
