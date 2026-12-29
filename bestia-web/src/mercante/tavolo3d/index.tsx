"use client";

import { Component, useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { withTimeout } from "@/components/tavolo3d/tempo";
import type { MercanteEvent, MercanteState } from "../engine";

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

/** La fiera in 3D, scaricata solo quando si accende. Riempie il contenitore; se non si scarica o si rompe chiama `onFail`. */
export function Fair3D(props: Fair3DProps) {
  const [Scene, setScene] = useState<ComponentType<Fair3DProps> | null>(null);
  const fail = useEffectEvent(() => props.onFail());
  useEffect(() => {
    let alive = true;
    withTimeout(import("./Fair3D"))
      .then(({ default: Loaded }) => alive && setScene(() => Loaded))
      .catch((e) => {
        console.error(e);
        if (alive) fail();
      });
    return () => {
      alive = false;
    };
  }, []);
  if (!Scene) return <Preparing />;
  return (
    <Guard onFail={props.onFail}>
      <Scene {...props} />
    </Guard>
  );
}

export const Preparing = () => (
  <p className="absolute inset-0 grid place-items-center text-[2.5vw] text-white/60" role="status">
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
