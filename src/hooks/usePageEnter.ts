import { useIonViewWillEnter } from '@ionic/react';
import { useRef } from 'react';

/**
 * Ref para el contenido principal de una pantalla: en el primer pintado no oculta ni retrasa
 * el LCP; al cambiar entre pestañas reinicia una entrada corta por compositor.
 */
export function usePageEnter<T extends HTMLElement = HTMLElement>(): React.RefObject<T | null> {
  const ref = useRef<T>(null);
  const enteredOnce = useRef(false);
  useIonViewWillEnter(() => {
    const element = ref.current;
    if (!element) return;
    if (!enteredOnce.current) {
      enteredOnce.current = true;
      return;
    }
    element.classList.remove('lt-enter');
    requestAnimationFrame(() => {
      element.classList.add('lt-enter');
    });
  });
  return ref;
}
