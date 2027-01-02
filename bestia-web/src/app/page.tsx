"use client";
/* eslint-disable @next/next/no-img-element -- copertine WebP già della misura giusta */

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Bot, ChevronRight, Share, Tv, UserRoundPlus, Users, X } from "lucide-react";
import { formatCents } from "@/engine/money";
import { PushCard } from "@/components/Avvisi";
import { CodeEntry } from "@/components/CodeEntry";
import { CoinBalance } from "@/components/CoinBalance";
import { Disclaimer } from "@/components/Disclaimer";
import { FestiveLights, Snowfall } from "@/components/Festive";
import { MemberFace } from "@/components/groupUi";
import { PackArt } from "@/components/PackOpening";
import { collectionAlerts } from "@/components/nav";
import { coverOf, GAMES, type GameId } from "@/home/giochi";
import { useHomeGames, type DoneRow, type LiveRow } from "@/home/partite";
import { hasLook } from "@/lib/avatar/catalog";
import { useCollection, type Collection } from "@/lib/avatar/collection";
import { formatWait, msToNextDaily, PACKS, progressOf } from "@/lib/avatar/packs";
import { getGroups, type GroupSummary } from "@/lib/groups";
import { useKept } from "@/lib/kept";
import { useFestive } from "@/lib/season";
import { isSupabaseConfigured } from "@/lib/supabase";
import { tableNameOf, useAccount } from "@/lib/useAccount";

/** Quante righe si vedono prima di "Mostra le altre". */
const LIVE_SHOWN = 2;
const DONE_SHOWN = 4;

const INSTALL_HINT_KEY = "bestia:install-hint-dismissed";
/** Su iPhone/iPad Safari non mostra un pulsante "Installa": suggeriamo come fare. */
function shouldShowInstallHint(): boolean {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  try {
    if (localStorage.getItem(INSTALL_HINT_KEY) === "1") return false;
  } catch {
    /* storage non disponibile */
  }
  return ios && !standalone;
}
const noSubscribe = () => () => {};
function greeting(): string {
  const hour = new Date().getHours();
  return hour >= 5 && hour < 13 ? "Buongiorno" : hour >= 13 && hour < 18 ? "Buon pomeriggio" : "Buonasera";
}

/** La home: cosa c'è in corso, i giochi tra cui scegliere, e tutto il resto dell'app a un tocco. */
export default function Home() {
  const { account } = useAccount();
  const registered = account === undefined ? undefined : !!account?.username;
  const games = useHomeGames(registered);
  const groups = useMyGroups(!!registered);
  const collection = useCollection();
  const festive = useFestive().active;
  const hello = useSyncExternalStore(noSubscribe, greeting, () => "Ciao");
  const name = tableNameOf(account), ready = collection.status === "ready" ? collection.collection : null;
  const groupName = (r: { group?: string | null; groupId?: string | null }) => r.group ?? groups?.find((g) => g.id === r.groupId)?.name;
  const { live, done } = games;

  return (
    <main className="relative z-10 mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))] md:max-w-4xl">
      {festive && <Snowfall />}
      {festive && <FestiveLights />}
      <header className="mb-5 flex items-center gap-3">
        {name ? (
          <Link href="/account" aria-label="Il tuo profilo" className="rounded-full transition hover:brightness-110">
            <MemberFace name={name} character={account?.character ?? null} size="lg" />
          </Link>
        ) : account === undefined ? (
          // non si sa ancora di chi è il telefono: meglio un posto vuoto che l'icona che poi cambia
          <span aria-hidden className="size-14 shrink-0 rounded-full bg-night-800" />
        ) : (
          <img src="/icons/icon-192.png" alt="" width={56} height={56} className="size-14 rounded-2xl" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm text-white/60">{festive ? "❄ Buone feste" : hello}</p>
          <h1 className="truncate text-2xl font-black leading-tight">{name ?? (account === undefined ? <span className="inline-block h-6 w-32 rounded-lg bg-night-800 align-middle"><span className="sr-only">Bestia</span></span> : "Bestia")}</h1>
        </div>
        {ready && (
          <Link href="/bustine" aria-label={`${ready.coins} gettoni: vai alle bustine`} className="shrink-0 rounded-full transition hover:brightness-110">
            <CoinBalance coins={ready.coins} />
          </Link>
        )}
      </header>

      <InstallHint />

      {live.length > 0 && <Live rows={live} groupName={groupName} />}
      {groups && groups.length > 0 && <PushCard className="mb-6" />}

      <section aria-labelledby="giochi">
        <h2 id="giochi" className="mb-3 text-xl font-black">A cosa si gioca?</h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {GAMES.map((g, i) => (
            <li key={g.id} className="max-md:last:odd:col-span-2">
              <Cover game={g} wide={i === GAMES.length - 1 && i % 2 === 0} live={live.filter((r) => r.game === g.id && r.action !== "Guarda").length} />
            </li>
          ))}
        </ul>
      </section>

      {isSupabaseConfigured && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <CodeEntry label="Ho un codice" />
          <Link href="/tv" className="flex items-center justify-center gap-2 rounded-2xl bg-night-800 py-3.5 font-bold text-white/85 ring-1 ring-white/10 transition hover:text-white hover:ring-gold-400/50 active:scale-[0.98]">
            <Tv size={19} /> Sulla TV
          </Link>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
        {registered === false && isSupabaseConfigured && <SignUp />}
        {ready && <Collected collection={ready} character={hasLook(account?.character)} />}
        {registered && groups && <Groups groups={groups} />}
        <section aria-labelledby="soli">
          <Title id="soli">Da soli, contro il computer</Title>
          <ul className="grid grid-cols-4 gap-2">
            {GAMES.flatMap((g) => g.solo ? [(
              <li key={g.id}>
                <Link href={g.solo.href} className="flex flex-col items-center gap-1.5 rounded-2xl bg-night-800 px-1 py-3 text-xs font-bold text-white/85 min-[400px]:text-sm ring-1 ring-white/5 transition hover:bg-night-700">
                  <span className="relative text-gold-400 [&>svg]:size-6">
                    {g.icon}
                    <Bot size={13} aria-hidden className="absolute -bottom-1.5 -right-3 text-white/50 [&&]:size-3.5" />
                  </span>
                  {g.solo.label}
                </Link>
              </li>
            )] : [])}
          </ul>
        </section>
        {done.length > 0 && <Done rows={done} groupName={groupName} history={!!registered} />}
      </div>

      {!isSupabaseConfigured && <p className="mt-10 text-center text-xs text-white/35">Le partite sono salvate solo su questo dispositivo.</p>}
      <Disclaimer className="mt-8" />
    </main>
  );
}

const Title = ({ id, children, more }: { id: string; children: React.ReactNode; more?: { href: string; label: string } }) => (
  <div className="mb-2 flex items-baseline justify-between gap-3">
    <h2 id={id} className="text-lg font-black">{children}</h2>
    {more && (
      <Link href={more.href} className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-gold-400 hover:underline">
        {more.label} <ChevronRight size={16} aria-hidden />
      </Link>
    )}
  </div>
);

/** La copertina di un gioco: si tocca e si va alle sue partite. */
function Cover({ game: g, live, wide }: { game: (typeof GAMES)[number]; live: number; /** Sul telefono resta da solo in fondo: prende tutta la riga. */ wide: boolean }) {
  return (
    <Link href={g.href} className={`group relative block ${wide ? "aspect-[2/1] md:aspect-[4/5]" : "aspect-[4/5]"} overflow-hidden rounded-3xl bg-night-800 shadow-lg ring-1 ring-white/10 transition hover:ring-gold-400/70 active:scale-[0.98]`}>
      <img src={coverOf(g.id)} alt="" width={512} height={640} className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-night-950 from-15% via-night-950/75 to-transparent" />
      {live > 0 && (
        <span className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-night-950/85 px-2.5 py-1 text-xs font-bold text-gain">
          <span aria-hidden className="h-2 w-2 rounded-full bg-gain" /> {live} in corso
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 p-3">
        <span className="block text-lg font-black leading-tight tracking-tight">{g.name}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-white/75">{g.about}</span>
      </span>
    </Link>
  );
}

const Thumb = ({ game, className }: { game: GameId; className: string }) => <img src={coverOf(game)} alt="" className={`shrink-0 rounded-xl object-cover ${className}`} />;
const nameOf = (id: GameId) => GAMES.find((g) => g.id === id)!.name;
type GroupName = (r: { group?: string | null; groupId?: string | null }) => string | undefined;

/** Le partite in corso di tutti i giochi: spesso sono il motivo per cui si apre l'app, quindi stanno in cima. */
function Live({ rows, groupName }: { rows: LiveRow[]; groupName: GroupName }) {
  const [all, setAll] = useState(false);
  const hidden = all ? 0 : rows.length - LIVE_SHOWN;
  return (
    <section aria-labelledby="in-corso" className="mb-6">
      <h2 id="in-corso" className="mb-2 flex items-center gap-2 text-lg font-black">
        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gain" /> In corso
      </h2>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {(all ? rows : rows.slice(0, LIVE_SHOWN)).map((r) => (
          <li key={r.key}>
            <Link href={r.href} className={`flex items-center gap-3 rounded-2xl bg-night-800 p-2 pr-3 ring-1 transition hover:bg-night-700 ${r.action === "Guarda" ? "ring-white/10" : "ring-gold-400/40"}`}>
              <Thumb game={r.game} className="h-14 w-14" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{r.title}</span>
                <span className="block truncate text-xs text-white/55">{[nameOf(r.game), r.note, groupName(r)].filter(Boolean).join(" · ")}</span>
              </span>
              <span className={`shrink-0 rounded-xl px-3 py-2 text-sm font-bold ${r.action === "Guarda" ? "bg-night-600" : "bg-gold-400 text-night-950"}`}>{r.action}</span>
            </Link>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 min-h-10 w-full text-sm font-semibold text-white/60 hover:text-white">
          {hidden === 1 ? "Mostra l'altra" : `Mostra le altre ${hidden}`}
        </button>
      )}
    </section>
  );
}

/** Le ultime partite finite, di tutti i giochi insieme. */
function Done({ rows, groupName, history }: { rows: DoneRow[]; groupName: GroupName; history: boolean }) {
  return (
    <section aria-labelledby="ultime">
      <Title id="ultime" more={history ? { href: "/statistiche", label: "Statistiche" } : undefined}>Ultime partite</Title>
      <ul className="divide-y divide-white/5">
        {rows.slice(0, DONE_SHOWN).map((r) => (
          <li key={r.key}>
            <Link href={r.href} className="flex items-center gap-3 py-2.5">
              <Thumb game={r.game} className="h-10 w-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.title}</span>
                <span className="block truncate text-xs text-white/50">
                  {[nameOf(r.game), new Date(r.date).toLocaleDateString("it-IT", { day: "numeric", month: "short" }), groupName(r)].filter(Boolean).join(" · ")}
                </span>
              </span>
              {r.score && <span className="tabular shrink-0 font-bold text-white/80">{r.score}</span>}
              {r.cents != null && (
                <span className={`tabular shrink-0 font-bold ${r.cents > 0 ? "text-gain" : r.cents < 0 ? "text-loss" : "text-white/60"}`}>{formatCents(r.cents, { signed: true })}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** La collezione: la bustina da aprire (o tra quanto arriva), a che punto è l'album e cosa c'è da riscuotere. */
function Collected({ collection: c, character }: { collection: Collection; character: boolean }) {
  const alerts = collectionAlerts({ status: "ready", collection: c }), { owned: have, total } = progressOf(c.owned);
  const pack = PACKS[c.welcome ? "benvenuto" : !c.daily && c.packs?.oro ? "oro" : !c.daily && c.packs?.classica ? "classica" : "giornaliera"];
  const toOpen = alerts.packs;
  const news = [
    alerts.goals ? { href: "/obiettivi", text: alerts.goals === 1 ? "Un premio da riscuotere" : `${alerts.goals} premi da riscuotere` } : null,
    alerts.trades ? { href: "/armadietto?tab=scambi", text: alerts.trades === 1 ? "Una novità negli scambi" : `${alerts.trades} novità negli scambi` } : null,
    character ? null : { href: "/account", text: "Crea il tuo personaggio" },
  ].filter((n) => n !== null);
  return (
    <section aria-labelledby="collezione">
      <Title id="collezione" more={{ href: "/armadietto", label: "Armadietto" }}>La tua collezione</Title>
      <Link href="/bustine" className={`flex items-center gap-4 rounded-3xl bg-night-800 p-4 ring-1 transition hover:bg-night-700 ${toOpen ? "ring-gold-400/50" : "ring-white/5"}`}>
        <PackArt pack={pack} className={`w-16 shrink-0 text-[9px] ${toOpen ? "animate-pack-float motion-reduce:animate-none" : "opacity-50 grayscale"}`} />
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-tight">{toOpen > 1 ? `${toOpen} bustine da aprire` : toOpen ? `${pack.name} da aprire` : "Bustina del giorno già aperta"}</span>
          {!toOpen && <span className="block text-sm text-white/55">La prossima tra {formatWait(msToNextDaily())}</span>}
          <span className="mt-2.5 block h-2 overflow-hidden rounded-full bg-night-600">
            <span className="block h-full rounded-full bg-gold-400" style={{ width: `${(100 * have) / Math.max(1, total)}%` }} />
          </span>
          <span className="mt-1 block text-xs text-white/55">{have} pezzi su {total}</span>
        </span>
        <ChevronRight size={20} aria-hidden className="shrink-0 text-white/30" />
      </Link>
      {news.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {news.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className="flex min-h-10 items-center rounded-full bg-gold-400/10 px-3.5 text-sm font-semibold text-gold-400 ring-1 ring-gold-400/30 hover:bg-gold-400/20">{n.text}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Groups({ groups }: { groups: GroupSummary[] }) {
  return (
    <section aria-labelledby="compagnie" className="min-w-0">
      <Title id="compagnie" more={groups.length > 0 ? { href: "/compagnie", label: "Tutte" } : undefined}>Le tue compagnie</Title>
      {groups.length === 0 ? (
        <Link href="/compagnie" className="flex items-center gap-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5 transition hover:bg-night-700">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-night-600 text-gold-400"><Users size={24} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Crea la tua compagnia</span>
            <span className="block text-sm text-white/55">Partite condivise, classifiche e scambi con i soliti amici.</span>
          </span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-white/30" />
        </Link>
      ) : (
        <ul className="space-y-2">
          {groups.slice(0, 3).map((g) => (
            <li key={g.id}>
              <Link href={`/compagnie/${g.id}`} className="flex items-center gap-3 rounded-2xl bg-night-800 p-3 ring-1 ring-white/5 transition hover:bg-night-700">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-felt-600 font-black">{g.name.trim().charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{g.name}</span>
                  <span className="block text-xs text-white/55">{g.memberCount} {g.memberCount === 1 ? "membro" : "membri"}</span>
                </span>
                <ChevronRight size={18} aria-hidden className="shrink-0 text-white/30" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const SignUp = () => (
  <Link href="/account" className="flex items-center gap-4 self-start rounded-3xl bg-gold-400/10 p-4 ring-1 ring-gold-400/40 transition hover:bg-gold-400/15">
    <PackArt pack={PACKS.benvenuto} className="w-16 shrink-0 text-[9px]" />
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5 font-bold"><UserRoundPlus size={18} aria-hidden /> Entra o crea un account</span>
      <span className="mt-0.5 block text-sm text-white/65">Il tuo personaggio, le compagnie, le statistiche e subito una bustina di benvenuto.</span>
    </span>
    <ChevronRight size={20} aria-hidden className="shrink-0 text-white/30" />
  </Link>
);

function InstallHint() {
  const [dismissed, setDismissed] = useState(false);
  const wanted = useSyncExternalStore(noSubscribe, shouldShowInstallHint, () => false);
  if (!wanted || dismissed) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(INSTALL_HINT_KEY, "1");
    } catch {
      /* storage non disponibile */
    }
  };
  return (
    <div className="mb-5 flex items-start gap-3 rounded-2xl bg-blue-500/10 p-4 text-sm ring-1 ring-blue-400/30">
      <Share size={20} className="mt-0.5 shrink-0 text-blue-300" aria-hidden />
      <p className="flex-1 text-white/80">
        Per usarla come un&apos;app e ricevere gli avvisi delle partite: tocca <strong>Condividi</strong> in Safari e poi <strong>Aggiungi alla schermata Home</strong>.
      </p>
      <button onClick={dismiss} className="rounded-full p-1 text-white/50 hover:bg-white/10" aria-label="Nascondi suggerimento">
        <X size={18} />
      </button>
    </div>
  );
}

/** Le mie compagnie. null: non ancora lette (o senza rete). */
function useMyGroups(registered: boolean): GroupSummary[] | null {
  const [groups, setGroups] = useKept<GroupSummary[] | null>("compagnie", null);
  useEffect(() => {
    const service = getGroups();
    if (!service || !registered) return;
    let alive = true;
    service.listMine().then(
      (list) => alive && setGroups(list),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [registered, setGroups]);
  return groups;
}
