import { useEffect, useState } from "react";

/** The current time, updated every `intervalMs`. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Whole seconds left until `isoTime`, never negative. */
export const secondsUntil = (isoTime: string, now: number): number =>
  Math.max(0, Math.ceil((Date.parse(isoTime) - now) / 1000));
