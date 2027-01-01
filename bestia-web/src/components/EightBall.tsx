/** La palla 8, l'icona del biliardo. */
export function EightBall({ size = 20 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="10" r="5" />
      <circle cx="12" cy="8.8" r="1.1" strokeWidth="1.5" />
      <circle cx="12" cy="11.5" r="1.4" strokeWidth="1.5" />
    </svg>
  );
}
