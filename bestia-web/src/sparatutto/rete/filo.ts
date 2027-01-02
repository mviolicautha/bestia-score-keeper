/**
 * Il filo tra i telefoni. Quando si può si parlano direttamente (WebRTC): è più svelto e non consuma i messaggi di
 * Supabase, che nel piano gratuito sono 100 al secondo. Supabase serve a farli incontrare, e fa da riserva quando due
 * reti non si vedono: lì i messaggi si raggruppano e vanno più piano.
 */
import { clamp } from "../arena";
import { write } from "./pacco";

export type Msg = { k: string } & Record<string, unknown>;
/** Un posto dove tutti sentono tutti. */
export interface Radio { readonly up: boolean; send: (text: string) => void; close: () => void }
export type OpenRadio = (code: string, hear: (text: string) => void) => Radio;
/** Quello che serve alla stanza: la prova nei test ne usa uno finto. */
export interface Wire {
  readonly up: boolean;
  /** Arriva di sicuro, a uno o a tutti quelli che si conoscono. */
  tell: (m: Msg, to?: string) => void;
  /** Conta solo l'ultimo di ogni tipo: se uno si perde, pazienza. */
  quick: (m: Msg) => void;
  /** Anche a chi non si conosce ancora. */
  shout: (m: Msg) => void;
  meet: (id: string) => void;
  /** Non c'è più: se torna si farà sentire lui. */
  forget: (id: string) => void;
  direct: (id: string) => boolean;
  beat: (now: number) => void;
  /** Manda subito quello che aspetta: la pagina sta per fermarsi. */
  flush: () => void;
  close: () => void;
}

/** La versione dei messaggi: chi ha l'app vecchia non si mischia. */
const V = 2;
/** Messaggi al secondo che la riserva può usare in tutto: un po' meno del limite, che vale per tutta l'app. */
const BUDGET = 75;
const SILENT = 4000, OPENING = 12_000;
const SERVERS: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] };

interface Peer { boot: string; pc: RTCPeerConnection | null; sure: RTCDataChannel | null; fast: RTCDataChannel | null; /** Quale tentativo è. */ n: number; /** L'ultima volta che si è sentito direttamente. */ heard: number; open: boolean; tries: number; next: number; since: number; /** Messaggi sicuri che passano dalla riserva. */ queue: Msg[] }

export function createWire(me: string, code: string, openRadio: OpenRadio, hear: (from: string, m: Msg) => void): Wire {
  const boot = Math.random().toString(36).slice(2), peers = new Map<string, Peer>();
  let now = performance.now(), closed = false, sent = 0;
  const wall: Msg[] = [], latest = new Map<string, Msg>();

  const drop = (p: Peer) => {
    p.pc?.close();
    p.pc = p.sure = p.fast = null;
    p.open = false;
  };
  const again = (p: Peer) => {
    drop(p);
    p.tries++;
    p.next = now + clamp(2500 * 2 ** p.tries, 5000, 30_000);
  };
  const meet = (id: string): Peer => {
    let p = peers.get(id);
    if (!p) peers.set(id, (p = { boot: "", pc: null, sure: null, fast: null, n: 0, heard: 0, open: false, tries: 0, next: now, since: 0, queue: [] }));
    return p;
  };
  const direct = (p: Peer) => p.open && now - p.heard < SILENT;

  const listen = (id: string, p: Peer, pc: RTCPeerConnection, ch: RTCDataChannel) => {
    if (ch.label === "sicuro") p.sure = ch; else p.fast = ch;
    const ready = () => {
      if (p.pc !== pc || p.sure?.readyState !== "open" || p.fast?.readyState !== "open") return;
      p.open = true;
      p.heard = now;
      p.tries = 0;
    };
    ch.onopen = ready;
    ch.onclose = () => { if (p.pc === pc) again(p); };
    ch.onmessage = (e) => {
      p.heard = performance.now();
      take(id, String(e.data));
    };
    ready();
  };
  const take = (id: string, raw: string | Msg) => {
    try {
      const m = (typeof raw === "string" ? JSON.parse(raw) : raw) as Msg;
      if (m && typeof m.k === "string") hear(id, m);
    } catch (e) {
      console.error(e); // un messaggio fatto male non deve fermare la partita
    }
  };
  /** La descrizione completa di tutte le strade: un messaggio solo invece di una decina. */
  const gathered = (pc: RTCPeerConnection) => new Promise<void>((ok) => {
    if (pc.iceGatheringState === "complete") return ok();
    const t = setTimeout(ok, 1500);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); ok(); } });
  });
  const start = (id: string, p: Peer, n: number): RTCPeerConnection | null => {
    drop(p);
    if (typeof RTCPeerConnection === "undefined") { p.next = Infinity; return null; }
    const pc = new RTCPeerConnection(SERVERS);
    p.pc = pc;
    p.n = n;
    p.since = now;
    pc.onconnectionstatechange = () => { if (p.pc === pc && pc.connectionState === "failed") again(p); };
    pc.ondatachannel = (e) => listen(id, p, pc, e.channel);
    return pc;
  };
  const call = async (id: string, p: Peer) => {
    const pc = start(id, p, p.n + 1);
    if (!pc) return;
    listen(id, p, pc, pc.createDataChannel("sicuro"));
    listen(id, p, pc, pc.createDataChannel("svelto", { ordered: false, maxRetransmits: 0 }));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (p.pc === pc) p.queue.push({ k: "rtc", n: p.n, type: "offer", sdp: pc.localDescription!.sdp });
  };
  const signal = async (id: string, p: Peer, m: Msg) => {
    const sdp = String(m.sdp), n = Number(m.n);
    if (m.type === "answer") {
      if (p.pc && n === p.n && p.pc.signalingState === "have-local-offer") await p.pc.setRemoteDescription({ type: "answer", sdp });
      return;
    }
    const pc = start(id, p, n);
    if (!pc) return;
    await pc.setRemoteDescription({ type: "offer", sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (p.pc === pc) p.queue.push({ k: "rtc", n, type: "answer", sdp: pc.localDescription!.sdp });
  };
  const safely = (p: Peer, job: Promise<void>) => void job.catch((e) => { console.warn("Collegamento diretto non riuscito", e); if (!closed) again(p); });

  const radio = openRadio(code, (text) => {
    let f: { v: number; f: string; s: string; to: string[] | null; l: Msg[]; o?: Record<string, Msg[]> };
    try { f = JSON.parse(text); } catch { return; }
    if (closed || f?.v !== V || typeof f.f !== "string" || f.f === me) return;
    const p = meet(f.f);
    // Ha riaperto la pagina: il filo di prima non c'è più.
    if (p.boot !== f.s) { if (p.boot) { drop(p); p.tries = 0; p.next = now; } p.boot = f.s; }
    for (const m of f.o?.[me] ?? []) {
      if (m.k === "rtc") safely(p, signal(f.f, p, m));
      else take(f.f, m);
    }
    if (f.to === null || f.to?.includes(me)) for (const m of f.l ?? []) take(f.f, m);
  });
  const send = (ch: RTCDataChannel | null, text: string) => { try { ch?.send(text); } catch { /* si è chiuso adesso: se ne accorge onclose */ } };

  const flush = () => {
    if (!radio.up) return;
    const far = [...peers].filter(([, p]) => !direct(p)).map(([id]) => id), own: Record<string, Msg[]> = {};
    // Le proposte per il filo diretto passano sempre di qui.
    for (const [id, p] of peers) if (p.queue.length) own[id] = p.queue.splice(0);
    const fresh = far.length ? [...latest.values()] : [], all = wall.length > 0;
    latest.clear();
    if (!all && !fresh.length && !Object.keys(own).length) return;
    sent = now;
    radio.send(write({ v: V, f: me, s: boot, to: all ? null : far, l: [...wall.splice(0), ...fresh], o: own }));
  };

  return {
    get up() { return radio.up; },
    tell(m, to) {
      const text = write(m);
      for (const [id, p] of peers) {
        if (to !== undefined && id !== to) continue;
        if (direct(p)) send(p.sure, text);
        else p.queue.push(m);
      }
    },
    quick(m) {
      const text = write(m);
      for (const p of peers.values()) if (direct(p) && p.fast!.bufferedAmount < 60_000) send(p.fast, text);
      latest.set(m.k, m);
    },
    shout(m) { wall.push(m); },
    meet(id) { if (id !== me) meet(id); },
    forget(id) { const p = peers.get(id); if (p) drop(p); peers.delete(id); },
    direct: (id) => { const p = peers.get(id); return !!p && direct(p); },
    beat(t) {
      now = t;
      for (const [id, p] of peers) {
        // Chi non si sente da nessuna parte non tiene da parte messaggi vecchi.
        if (p.queue.length > 200) p.queue.splice(0, p.queue.length - 200);
        if (p.pc && (p.open ? now - p.heard > SILENT * 1.5 : now - p.since > OPENING)) again(p);
        if (!p.pc && me < id && now >= p.next && radio.up) safely(p, call(id, p));
      }
      if (now - sent >= 1000 / clamp(BUDGET / (peers.size + 1) ** 2, 1.2, 12)) flush();
    },
    flush,
    close() {
      closed = true;
      for (const p of peers.values()) drop(p);
      radio.close();
    },
  };
}
