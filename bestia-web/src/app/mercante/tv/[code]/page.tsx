"use client";

/* eslint-disable @next/next/no-img-element -- il QR è un'immagine generata al volo (data URL) */
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Gavel } from "lucide-react";
import { formatCents } from "@/engine/money";
import { normalizeCode } from "@/lib/online";
import { displayHost } from "@/lib/tvLink";
import { Passing } from "@/components/Passing";
import { Avatar } from "@/components/ui";
import { Card, CardBack } from "@/mercante/Card";
import { Faces } from "@/mercante/Faces";
import { DECK_SIZE, PRIZE_LABEL, aliveCards, balanceOf, cardsLeft, isFaceUp, nextPrizes, ownerOf, prizesOf, type MercanteState } from "@/mercante/engine";
import { Notice, countCards, lastTwo, lotSize, nameIn, prizeMark, prizeWorth, rankingOf, seatIn } from "@/mercante/parts";
import { Fair3D, MAX_AT_TABLE } from "@/mercante/tavolo3d";
import { SoundButton, useEventSounds } from "@/mercante/Suoni";
import { chip, Toggle3D, useFair3D } from "@/mercante/tavolo3d/interruttore";
import { useMercante, useMercanteCode } from "@/mercante/useMercante";

/**
 * Lo schermo della serata: i premi in alto, al centro quello che sta succedendo (lotto e
 * offerte, carta girata, premio scoperto), accanto tutte le carte e chi ne ha ancora in gioco.
 * Si guarda e basta: comanda il telefono di chi conduce.
 */
export default function MercanteTvPage() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const found = useMercanteCode(code);
  const { status, snap, state: s, online } = useMercante(found.id);
  const view = useFair3D();
  // In 3D i suoni li fa la scena, a tempo con quello che mostra.
  useEventSounds(snap?.events, s, !(view.on && (s?.players.length ?? 0) <= MAX_AT_TABLE));
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");

  if (found.status === "error" || status === "error") return <Notice title="Non riesco ad aprire la partita" href="/mercante/tv" link="Riprova">Controlla la connessione della TV.</Notice>;
  if (found.status === "missing" || status === "missing") return <Notice title={`Nessuna partita con il codice ${code}`} href="/mercante/tv" link="Scrivi un altro codice" />;
  if (!s || !snap) return <div className="grid h-dvh place-items-center bg-night-950 text-[2.5vw] text-white/60">Apro la partita…</div>;

  const join = online && s.phase === "asta" ? code : null;
  const fits = s.players.length <= MAX_AT_TABLE;
  const toggle = fits && <Toggle3D on={view.on} onToggle={view.toggle} />;
  if (view.on && fits)
    return (
      <main className="fixed inset-0 bg-night-950 text-[clamp(10px,1.15vw,30px)]">
        <Faces s={s} snap={snap}>
          <Fair3D
            key={snap.game.id}
            title={snap.game.title}
            state={s}
            events={snap.events}
            controls={toggle}
            corner={join !== null && snap.seats.length < s.players.length ? <Join code={join} small /> : null}
            onFail={view.fail}
            onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))}
          />
        </Faces>
        {slow === "ora" && (
          <Passing ms={20000} onDone={() => setSlow("già detto")} className={notice}>
            <span>La fiera 3D va a scatti su questo dispositivo.</span>
            <button onClick={view.toggle} className={noticeButton}>
              Torna allo schermo normale
            </button>
            <button onClick={() => setSlow("già detto")} className={noticeButton}>
              Continua così
            </button>
          </Passing>
        )}
      </main>
    );

  const inPlay = s.called.length === 0 ? null : DECK_SIZE - s.called.length;
  return (
    <main className="flex h-dvh flex-col gap-[1.6vh] overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#1f5c3a_0%,#123423_45%,#0b1a14_100%)] p-[2vh_1.6vw] text-[clamp(10px,1.15vw,30px)]">
      <header className="flex items-center justify-between gap-[2em]">
        <div className="min-w-0">
          <p className="text-[0.8em] font-semibold uppercase tracking-[0.3em] text-gold-400">Mercante in Fiera</p>
          <h1 className="truncate text-[1.7em] font-black leading-tight">{snap.game.title}</h1>
        </div>
        <div className="flex gap-[0.4em]">
          {toggle}
          <SoundButton where="tv" label className={`${chip} text-white`} />
        </div>
        <Count label="Da vendere" value={s.toSell} show={s.phase === "asta"} />
        <Count label="Ancora in gioco" value={inPlay ?? DECK_SIZE} show={s.phase !== "asta"} />
        <Count label="Prima dei premi" value={s.callsLeft} show={s.phase === "conta"} />
        <div className="text-right">
          <p className="text-[0.8em] font-semibold uppercase tracking-widest text-white/65">Piatto</p>
          <p data-testid="piatto" className="tabular text-[2.8em] font-black leading-none text-gold-400">
            {formatCents(s.potCents)}
          </p>
        </div>
      </header>

      <Faces s={s} snap={snap}>
        <Prizes s={s} />

        <div className="grid min-h-0 flex-1 grid-cols-[25%_1fr_20%] gap-[1.2vw]">
          <Stage s={s} />
          <Board s={s} />
          <Players s={s} seats={snap.seats} join={join} />
        </div>
      </Faces>
      {view.failed && (
        <Passing ms={7000} onDone={view.clearFailed} className={notice}>
          La fiera 3D non parte su questo dispositivo: torno allo schermo normale.
        </Passing>
      )}
    </main>
  );
}

const notice =
  "fixed inset-x-0 bottom-[1em] z-10 mx-auto flex w-fit max-w-[95%] flex-wrap items-center justify-center gap-[0.6em] rounded-[1em] bg-night-900/95 px-[1em] py-[0.6em] text-center font-semibold shadow-2xl ring-1 ring-white/10";
const noticeButton = "rounded-full bg-white/10 px-[0.8em] py-[0.3em] font-bold outline-none hover:bg-white/15 focus-visible:ring-4 focus-visible:ring-white";

function Count({ label, value, show }: { label: string; value: number; show: boolean }) {
  if (!show) return null;
  return (
    <div className="text-center">
      <p className="text-[0.8em] font-semibold uppercase tracking-widest text-white/65">{label}</p>
      <p className="tabular text-[2.4em] font-black leading-none">{value}</p>
    </div>
  );
}

/** Faccia e nome di un giocatore, su una riga. `className` dà la grandezza del testo: la faccia la segue. */
function Who({ s, id, className = "" }: { s: MercanteState; id: string | null; className?: string }) {
  if (!id) return null;
  return (
    <span className={`flex max-w-full items-center justify-center gap-[0.35em] font-black leading-tight ${className}`}>
      <span className="shrink-0 text-[0.6em]">
        <Avatar name={nameIn(s, id)} seat={seatIn(s, id)} size="lg" />
      </span>
      <span className="truncate">{nameIn(s, id)}</span>
    </span>
  );
}

function Prizes({ s }: { s: MercanteState }) {
  const next = nextPrizes(s);
  return (
    <ul aria-label="I premi" className="grid auto-cols-fr grid-flow-col gap-[1.2vw]">
      {prizesOf(s).map((p) => {
        const r = s.prizes.find((x) => x.prize === p);
        return (
          <li key={p} className={`flex items-center gap-[0.9em] rounded-[1em] p-[0.7em] ring-1 ${r ? "bg-black/45 ring-gold-400" : next.includes(p) ? "animate-pulse bg-black/35 ring-gold-400/80 motion-reduce:animate-none" : "bg-black/30 ring-white/10"}`}>
            <span key={r ? "su" : "giù"} className={`block w-[11.5vh] shrink-0 ${r ? "animate-pop-in motion-reduce:animate-none" : ""}`}>
              {r ? <Card card={r.card} sizes="12vh" /> : <CardBack deck="blu" label={prizeMark(p)} />}
            </span>
            <span className="min-w-0">
              <span className="block text-[0.8em] font-semibold uppercase leading-tight tracking-wider text-white/65">{PRIZE_LABEL[p]}</span>
              <span className="tabular block whitespace-nowrap text-[1.45em] font-black text-gold-400">{prizeWorth(s, p)}</span>
              {r && <span className="block truncate text-[1.15em] font-bold">{nameIn(s, r.playerId)}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** L'ultimo lotto venduto: a chi, per quanto e quante carte erano. */
function LastSale({ s }: { s: MercanteState }) {
  const sale = s.sales.at(-1);
  if (!sale) return null;
  return (
    <div className="mt-[2vh] w-full border-t border-white/10 pt-[1.4vh]">
      <p className="flex items-center justify-center gap-[0.4em] text-white/75">
        <Gavel className="h-[1.1em] w-[1.1em]" />
        <strong className="text-white">{nameIn(s, sale.playerId)}</strong> {countCards(sale.cards.length)} per {formatCents(sale.cents)}
      </p>
      <span key={sale.lot} className="mt-[1vh] flex justify-center gap-[0.6em]">
        {sale.cards.map((c, i) => (
          <span key={c} className="w-[8vh] animate-card-in motion-reduce:animate-none" style={{ animationDelay: `${i * 0.35}s` }}>
            {isFaceUp(s, c) ? <Card card={c} sizes="8vh" /> : <CardBack deck="rosso" />}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Il centro della scena: una cosa sola, grande. */
function Stage({ s }: { s: MercanteState }) {
  const box = "flex min-h-0 flex-col items-center justify-center rounded-[1.2em] bg-black/30 p-[1em] text-center ring-1 ring-white/10";
  if (s.phase === "asta") {
    const top = s.bids[0];
    return (
      <section aria-label="Asta" className={box}>
        <h2 className="text-[1.9em] font-black leading-none">Lotto {s.lot}</h2>
        <p className="mt-[0.3em] text-white/65">{lotSize(s)}{s.toSell > 1 && ": quante? Si scopre dopo"}</p>
        {/* sempre tre dorsi (o quante ne restano): il disegno non deve far capire quante carte ci sono */}
        <span aria-hidden className="relative my-[1.5vh] block h-[19vh] w-[22vh]">
          {[-14, 0, 14].slice(-s.toSell).map((deg, i, all) => (
            <span key={deg} className="absolute left-[5.5vh] top-[0.5vh] w-[11vh] origin-bottom" style={{ transform: `rotate(${deg}deg)` }}>
              <CardBack deck="rosso" label={i === all.length - 1 ? "?" : undefined} />
            </span>
          ))}
        </span>
        <div aria-live="polite">
          <p key={top?.cents ?? 0} className="tabular animate-pop-in text-[3.6em] font-black leading-none text-gold-400 motion-reduce:animate-none">
            {top ? formatCents(top.cents) : "Chi offre?"}
          </p>
          {top && <Who s={s} id={top.playerId} className="mt-[0.4em] text-[1.8em]" />}
          {s.count > 0 && <p key={`conto${s.count}`} className="mx-auto mt-[0.3em] w-fit animate-pop-in rounded-full bg-white px-[0.8em] text-[1.7em] font-black text-night-950 motion-reduce:animate-none">{s.count === 1 ? "E uno…" : "E due…"}</p>}
        </div>
        <LastSale s={s} />
      </section>
    );
  }
  if (s.phase === "fine") {
    const [first, other] = (["primo", s.fool ? "tonto" : "secondo"] as const).map((p) => s.prizes.find((r) => r.prize === p)!);
    return (
      <section aria-label="Fine" className={box}>
        {/* le ultime due si girano insieme: qui si capisce chi ha vinto e chi no */}
        <div className="grid w-full grid-cols-2 gap-[1em]">
          {[first, other].map((r) => (
            <div key={r.prize} className="flex min-w-0 flex-col items-center">
              <p className={`text-[1em] font-bold ${r === first ? "text-gold-400" : "text-white/70"}`}>{PRIZE_LABEL[r.prize]}</p>
              <span className={`mt-[0.6vh] block w-[12vh] animate-card-settle motion-reduce:animate-none ${r === first ? "rounded-[7%/4.4%] ring-4 ring-gold-400" : ""}`}>
                <Card card={r.card} sizes="12vh" />
              </span>
              <Who s={s} id={r.playerId} className="mt-[1vh] text-[1.1em]" />
            </div>
          ))}
        </div>
        <ol className="mt-[1.4vh] w-full space-y-[0.15em] overflow-hidden text-[1.05em]">
          {rankingOf(s).slice(0, 8).map((p) => {
            const b = balanceOf(s, p.id);
            return (
              <li key={p.id} className="flex items-center justify-between gap-[1em]">
                <span className="truncate font-semibold">{p.name}</span>
                <span className={`tabular font-black ${b < 0 ? "text-loss" : b > 0 ? "text-gain" : "text-white/60"}`}>{formatCents(b, { signed: true })}</span>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }
  const last = cardsLeft(s);
  if (s.phase === "premi" && last.length === nextPrizes(s).length)
    return (
      <section aria-label="Estrazione" className={box}>
        <h2 className="text-[1.8em] font-black leading-tight">Le ultime due carte</h2>
        <p className="mt-[0.3em] text-white/70">{lastTwo(s)}</p>
        <div className="mt-[2.4vh] grid w-full grid-cols-2 gap-[1em]">
          {last.map((c) => (
            <div key={c} className="flex min-w-0 flex-col items-center">
              <span className="block w-[17vh] animate-card-settle motion-reduce:animate-none">
                <Card card={c} sizes="17vh" />
              </span>
              <Who s={s} id={ownerOf(s, c)} className="mt-[1.4vh] text-[1.5em]" />
            </div>
          ))}
        </div>
      </section>
    );
  const prize = s.prizes.at(-1);
  const card = prize?.card ?? s.called.at(-1);
  if (card === undefined)
    return (
      <section aria-label="Estrazione" className={box}>
        <h2 className="text-[2em] font-black leading-tight">Asta finita!</h2>
        <p className="mt-[0.3em] text-[1.05em] text-white/70">Adesso si girano le carte: quelle che escono non vincono.</p>
        <span className="mt-[1.8vh] block w-[12vh]">
          <CardBack deck="blu" />
        </span>
        <LastSale s={s} />
      </section>
    );
  return (
    <section aria-label="Estrazione" className={box}>
      <p className={`text-[1.3em] font-bold ${prize ? "text-gold-400" : "text-white/70"}`}>{prize ? PRIZE_LABEL[prize.prize] : s.phase === "premi" ? "L'ultima uscita. Ora i premi!" : "Esce e non vince"}</p>
      <span key={card} className="mt-[1.4vh] block w-[25vh] animate-card-settle motion-reduce:animate-none">
        <Card card={card} sizes="25vh" />
      </span>
      <div aria-live="polite">
        <Who s={s} id={prize ? prize.playerId : ownerOf(s, card)} className="mt-[1.6vh] text-[1.8em]" />
      </div>
    </section>
  );
}

/**
 * Tutte e quaranta, spente se uscite. Durante l'asta sono scoperte solo quelle mostrate: le altre non
 * dicono se sono nel mazzo o in mano a qualcuno. Finita l'asta sono tutte in gioco e si scoprono, ma
 * il nome di chi ce l'ha resta solo su quelle mostrate.
 */
function Board({ s }: { s: MercanteState }) {
  const latest = s.called.at(-1);
  return (
    <ul aria-label="Tutte le carte" className="grid min-h-0 grid-cols-10 place-content-center gap-x-[0.45vw] gap-y-[0.9vh]">
      {Array.from({ length: DECK_SIZE }, (_, i) => i + 1).map((c) => {
        const owner = s.shown.includes(c) && !s.called.includes(c) ? nameIn(s, ownerOf(s, c)) : null;
        const out = s.called.includes(c);
        const prize = s.prizes.some((p) => p.card === c);
        return (
          <li key={c} className={`relative mx-auto w-full max-w-[9.6vh] ${prize ? "rounded-[7%/4.4%] ring-4 ring-gold-400" : ""}`}>
            {s.phase !== "asta" || owner ? <Card card={c} dim={out} sizes="10vh" className={c === latest && s.phase === "conta" ? "ring-4 ring-loss" : ""} /> : <CardBack deck="rosso" label={String(c)} />}
            {owner && s.phase !== "fine" && (
              <span className="absolute inset-x-[6%] top-[62%] truncate rounded-full bg-gold-400 px-[0.4em] text-center text-[0.72em] font-black leading-[1.5] text-night-950 shadow">{owner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Players({ s, seats, join }: { s: MercanteState; seats: string[]; join: string | null }) {
  const waiting = join !== null && seats.length < s.players.length;
  // in tanti le righe si stringono: ci devono stare tutti, anche con il QR sotto
  const n = s.players.length;
  const faces = n <= (waiting ? 5 : 8) ? "" : n <= (waiting ? 11 : 16) ? "text-[0.58em]" : null;
  return (
    <aside className="flex min-h-0 flex-col gap-[1.2vh]">
      <ul aria-label="Giocatori" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.2em] bg-black/30 ring-1 ring-white/10">
        {s.players.map((p) => {
          const alive = aliveCards(s, p.id).length;
          const won = s.won[p.id];
          return (
            <li
              key={p.id}
              className={`flex max-h-[8.5vh] min-h-0 flex-1 items-center gap-[0.6em] border-b border-white/5 px-[0.9em] leading-none ${s.bids[0]?.playerId === p.id ? "bg-gold-400/20" : ""} ${alive === 0 && s.called.length > 0 ? "opacity-40" : ""}`}
            >
              {faces !== null && (
                <span className={faces}>
                  <Avatar name={p.name} seat={seatIn(s, p.id)} size="lg" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-[1.15em] font-bold">{p.name}</span>
              <span className="whitespace-nowrap text-[0.8em] text-white/55">{won > 0 ? formatCents(won) : alive === 1 ? "carta" : "carte"}</span>
              <span className="tabular w-[1.4em] text-right text-[1.4em] font-black">{alive}</span>
            </li>
          );
        })}
      </ul>
      {waiting && <Join code={join} />}
    </aside>
  );
}

/** Finché manca qualcuno: il QR per collegare il telefono. */
function Join({ code, small = false }: { code: string; /** Sulla fiera 3D: solo QR e codice. */ small?: boolean }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(`${window.location.origin}/mercante/g/${code}`, { margin: 1, width: 400, color: { dark: "#0d1220", light: "#ffffff" } })
      .then((d) => alive && setQr(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code]);
  if (small)
    return (
      <div className="rounded-[0.8em] bg-night-950/85 p-[0.5em] text-center ring-1 ring-white/15">
        {qr && <img src={qr} alt="QR per collegare il telefono" className="w-full rounded-[0.4em]" />}
        <p className="mt-[0.2em] font-mono text-[1.4em] font-black leading-tight tracking-[0.12em] text-gold-400">{code}</p>
      </div>
    );
  return (
    <div className="flex items-center gap-[0.9em] rounded-[1.2em] bg-black/40 p-[0.8em] ring-1 ring-white/10">
      {qr && <img src={qr} alt="QR per collegare il telefono" className="w-[13vh] shrink-0 rounded-[0.5em]" />}
      <div className="min-w-0">
        <p className="font-bold leading-tight">Le tue carte sul telefono</p>
        <p className="mt-[0.3em] break-all text-[0.8em] text-white/60">{displayHost(window.location.origin)}/mercante</p>
        <p className="font-mono text-[1.6em] font-black tracking-[0.15em] text-gold-400">{code}</p>
      </div>
    </div>
  );
}
