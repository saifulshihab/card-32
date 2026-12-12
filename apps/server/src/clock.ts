/** Cancels a scheduled callback. Calling it more than once, or after the callback ran, is harmless. */
export type Cancel = () => void;

/**
 * Time as the server sees it. Injected so tests can control timers without faking
 * the global timers that Socket.IO itself relies on.
 */
export interface Clock {
  now(): number;
  schedule(callback: () => void, delayMs: number): Cancel;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  schedule: (callback, delayMs) => {
    const timer = setTimeout(callback, delayMs);
    // Game timers should never keep the process alive on shutdown.
    timer.unref();
    return () => clearTimeout(timer);
  },
};
