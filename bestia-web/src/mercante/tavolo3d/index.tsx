"use client";

import { Component, useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { withTimeout } from "@/components/tavolo3d/tempo";
import type { MercanteEvent, MercanteState } from "../engine";
import type { TradeStart } from "../TradeSheet";

/** Oltre, attorno al tavolo non ci si sta: si usa lo schermo normale. */
export const MAX_AT_TABLE = 10;

export interface Fair3DProps {
  title: string;
  state: MercanteState;
  events: MercanteEvent[];
  /** Accanto al titolo: i pulsanti. */
  controls?: React.ReactNode;
  /** Nell'angolo in basso: il QR per chi deve ancora collegarsi. */
  corner?: React.ReactNode;
  /** Non parte, o si è fermata: chi la usa torna allo schermo normale. */
  onFail: () => void;
  /** Va a scatti anche con la grafica al minimo. */
  onSlow?: () => void;
}

export interface Seat3DProps {
  state: MercanteState;
  events: MercanteEvent[];
  /** Chi guarda: siede davanti al banco, con le sue carte in mano. */
  me: string;
  busy: boolean;
  /** Dove si suona: in una partita vera si parte in silenzio. */
  sounds: "posto" | "prova";
  onBid: (cents: number) => void;
  onShow: (cards: number[], shown: boolean) => void;
  /** Apre la proposta di scambio, già cominciata con le carte indicate. */
  onTrade: (start: TradeStart) => void;
  /** Le proposte aperte che riguardano chi guarda. */
  trades: { waiting: number; onOpen: () => void } | null;
  onClose: () => void;
  onFail: () => void;
  onSlow?: () => void;
}

/** La fiera in 3D per la TV. Riempie il contenitore; se non si scarica o si rompe chiama `onFail`. */
export const Fair3D = (props: Fair3DProps) => <Lazy load={loadFair} props={props} />;
/** La stessa fiera dal proprio posto, sul telefono. */
export const Seat3D = (props: Seat3DProps) => <Lazy load={loadSeat} props={props} />;
const loadFair = () => import("./Fair3D"), loadSeat = () => import("./Seat3D");

/** Scaricata solo quando si accende. */
function Lazy<P extends { onFail: () => void }>({ load, props }: { load: () => Promise<{ default: ComponentType<P> }>; props: P }) {
  const [Scene, setScene] = useState<ComponentType<P> | null>(null);
  const fail = useEffectEvent(() => props.onFail());
  useEffect(() => {
    let alive = true;
    withTimeout(load())
      .then(({ default: Loaded }) => alive && setScene(() => Loaded))
      .catch((e) => {
        console.error(e);
        if (alive) fail();
      });
    return () => {
      alive = false;
    };
  }, [load]);
  if (!Scene) return <Preparing />;
  return (
    <Guard onFail={props.onFail}>
      <Scene {...props} />
    </Guard>
  );
}

export const Preparing = () => (
  <p className="absolute inset-0 grid place-items-center text-[max(1rem,2.5vw)] text-white/60" role="status">
    Preparo la fiera…
  </p>
);

class Guard extends Component<{ onFail: () => void; children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
