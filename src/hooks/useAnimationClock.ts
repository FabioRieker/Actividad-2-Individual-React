import { useEffect, useRef } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Llama a onFrame en cada fotograma (requestAnimationFrame) con el tiempo virtual acumulado en ms.
 * Permite pausar (enabled=false) y variar la velocidad (speed) sin saltos en la simulacion.
 * No arranca con prefers-reduced-motion: reduce ni en pestanas ocultas.
 */
export function useAnimationClock(onFrame: (timeMs: number) => void, enabled = true, speed = 1): void {
  const callback = useRef(onFrame);
  const speedRef = useRef(speed);
  const virtualTime = useRef(0);

  useEffect(() => {
    callback.current = onFrame;
  });
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) return;
    let frame = 0;
    let running = false;
    let lastReal: number | null = null;
    const tick = (now: number): void => {
      if (lastReal !== null) {
        const dt = Math.min(now - lastReal, 100);
        virtualTime.current += dt * speedRef.current;
      }
      lastReal = now;
      callback.current(virtualTime.current);
      frame = requestAnimationFrame(tick);
    };
    const start = (): void => {
      if (running || document.hidden) return;
      running = true;
      lastReal = null;
      frame = requestAnimationFrame(tick);
    };
    const stop = (): void => {
      cancelAnimationFrame(frame);
      running = false;
      lastReal = null;
    };
    const onVisibility = (): void => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [enabled]);
}
