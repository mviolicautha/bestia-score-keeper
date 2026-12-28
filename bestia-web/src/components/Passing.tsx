"use client";

import { useEffect, useEffectEvent } from "react";

/** Compare, resta `ms` millisecondi e svanisce; poi chiama `onDone`. */
export function Passing({ ms, onDone, className, children }: { ms: number; onDone: () => void; className: string; children: React.ReactNode }) {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const t = setTimeout(() => done(), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return (
    <div className={`animate-moment-life ${className}`} style={{ animationDuration: `${ms}ms` }}>
      {children}
    </div>
  );
}
