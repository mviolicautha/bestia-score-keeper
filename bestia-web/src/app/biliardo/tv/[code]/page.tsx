"use client";

/* eslint-disable @next/next/no-img-element -- il QR è un'immagine generata al volo (data URL) */
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Notice } from "@/biliardo/parti";
import { Sala } from "@/biliardo/Sala";
import { useBiliardo } from "@/biliardo/useBiliardo";
import { Faces } from "@/biliardo/Volti";
import { normalizeCode } from "@/lib/online";

const never = () => false;

/** La sala sulla TV: si guarda e basta, si tira dai telefoni. */
export default function BiliardoTvPage() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const b = useBiliardo(code);
  if (b.status === "error") return <Notice title="Non riesco ad aprire la partita" href="/biliardo/tv" link="Riprova">Controlla la connessione della TV.</Notice>;
  if (b.status === "missing") return <Notice title={`Nessuna partita con il codice ${code}`} href="/biliardo/tv" link="Scrivi un altro codice" />;
  if (!b.state || !b.snap) return <div className="grid h-dvh place-items-center bg-night-950 text-[2.5vw] text-white/60">Apro la partita…</div>;
  const waiting = b.online && b.state.phase !== "fine" && b.snap.seats.length < b.state.players.length;
  return (
    <Faces events={b.events} faces={b.snap.faces}>
      <Sala tv gameId={b.online ? b.snap.game.id : null} deaf={b.deaf} events={b.events} plays={never} play={b.play} exit="/biliardo" corner={waiting && <Join code={code} />} />
    </Faces>
  );
}

/** Finché manca qualcuno: il QR per collegare il telefono. */
function Join({ code }: { code: string }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(`${window.location.origin}/biliardo/g/${code}`, { margin: 1, width: 400, color: { dark: "#0d1220", light: "#ffffff" } })
      .then((d) => alive && setQr(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code]);
  return (
    <div className="rounded-[0.8em] bg-night-950/85 p-[0.5em] text-center ring-1 ring-white/15">
      {qr && <img src={qr} alt="QR per collegare il telefono" className="w-full rounded-[0.4em]" />}
      <p className="mt-[0.2em] font-mono text-[1.4em] font-black leading-tight tracking-[0.12em] text-gold-400">{code}</p>
    </div>
  );
}
