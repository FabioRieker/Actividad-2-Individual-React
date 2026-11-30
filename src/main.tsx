import React from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { createSupabaseRepository } from './services/packageRepository';
import { connectRepository } from './services/packageStore';
import { createSupabaseFromEnv } from './services/supabaseClient';
import { initTheme } from './services/theme';

/* Fuentes variables autoalojadas (sin CDN): un solo archivo woff2 por familia */
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';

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
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
