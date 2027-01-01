"use client";

import { Component, useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { withTimeout } from "@/components/tavolo3d/tempo";
import type { Regia } from "../regia";
import type { TableView } from "../vista";

export interface Hall3DProps {
  regia: Regia;
  /** Chi tira da questo schermo; null se si guarda. */
  me: string | null;
  seen: "occhi" | "sala";
  /** La sala è pronta (o è stata spenta). */
  onView: (view: TableView | null) => void;
  /** Non parte, o si è fermata: si passa alla vista dall'alto. */
  onFail: () => void;
  onSlow: () => void;
}

const load = () => import("./Biliardo3D");

/** La sala in 3D, scaricata solo quando si accende. */
export function Hall3D(props: Hall3DProps) {
  const [Scene, setScene] = useState<ComponentType<Hall3DProps & { preparing: React.ReactNode }> | null>(null);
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
  }, []);
  const preparing = (
    <p className="absolute inset-0 grid place-items-center bg-night-950 text-white/60" role="status">
      Accendo le luci in sala…
    </p>
  );
  if (!Scene) return preparing;
  return (
    <Guard onFail={props.onFail}>
      <Scene {...props} preparing={preparing} />
    </Guard>
  );
}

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
