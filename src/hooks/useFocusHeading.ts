import { useIonViewDidEnter } from '@ionic/react';
import { useRef } from 'react';

/** La primera vista tras cargar el documento no necesita mover el foco: el navegador ya empieza arriba. */
let isInitialView = true;

/**
 * Devuelve una ref para el <h1> de la página y le mueve el foco cada vez que la vista
 * pasa a ser la activa tras una navegación, de modo que lectores de pantalla y teclado empiezan en el contenido nuevo.
 * En la carga inicial se omite: enfocar durante el montaje fuerza un cálculo de layout síncrono que bloquea el primer render.
 */
export function useFocusHeading<T extends HTMLElement = HTMLHeadingElement>(): React.RefObject<T | null> {
  const ref = useRef<T>(null);
  useIonViewDidEnter(() => {
    if (isInitialView) {
      isInitialView = false;
      return;
    }
    ref.current?.focus({ preventScroll: true });
  });
  return ref;
}
