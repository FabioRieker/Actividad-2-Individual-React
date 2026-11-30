import React, { startTransition } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { initTheme } from './services/theme';

/* Fuentes variables autoalojadas (sin CDN): solo eje wght para reducir peso de carga */
import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';

/* Estilos globales propios: despues de los CSS de Ionic (importados en App) */
import './theme/global.css';

initTheme();

const container = document.getElementById('root');
const root = createRoot(container!);
/* Render inicial como transición: React lo trocea en tareas cortas y no bloquea el hilo principal */
startTransition(() => {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
