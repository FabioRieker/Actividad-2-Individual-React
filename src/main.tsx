import React, { startTransition } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { createSupabaseRepository } from './services/packageRepository';
import { connectRepository } from './services/packageStore';
import { createSupabaseFromEnv } from './services/supabaseClient';
import { initTheme } from './services/theme';

/* Fuentes variables autoalojadas (sin CDN): solo eje wght para reducir peso de carga */
import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';

/* Estilos globales propios: despues de los CSS de Ionic (importados en App) */
import './theme/global.css';

initTheme();

/* Con Supabase configurado, los paquetes se leen y se guardan en la base de datos */
const supabase = createSupabaseFromEnv();
if (supabase) {
  void connectRepository(createSupabaseRepository(supabase));
}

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
