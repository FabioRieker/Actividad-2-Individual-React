import {
  IonApp,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  setupIonicReact,
} from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { cubeOutline, gitNetworkOutline, pieChartOutline, settingsOutline, timeOutline } from 'ionicons/icons';
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Redirect, Route } from 'react-router-dom';

import Home from './pages/Home';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* Theme variables */
import './theme/variables.css';
import './theme/tabs.css';

/* Las secciones secundarias se cargan bajo demanda: la vista de paquetes es la única crítica. */
const loadActivity = () => import('./pages/Activity');
const loadPackageDetail = () => import('./pages/PackageDetail');
const loadRed = () => import('./pages/Red');
const loadSettings = () => import('./pages/Settings');
const loadSummary = () => import('./pages/Summary');

const Activity = lazy(loadActivity);
const PackageDetail = lazy(loadPackageDetail);
const Red = lazy(loadRed);
const Settings = lazy(loadSettings);
const Summary = lazy(loadSummary);

/** Precarga las secciones cuando el navegador queda libre, para que cambiar de pestaña sea inmediato. */
function usePrefetchSections(): void {
  useEffect(() => {
    const prefetch = () => {
      void Promise.all([loadSummary(), loadRed(), loadActivity(), loadSettings(), loadPackageDetail()]);
    };
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(prefetch, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = globalThis.setTimeout(prefetch, 2500);
    return () => globalThis.clearTimeout(timer);
  }, []);
}

const Lazy = ({ children }: { readonly children: ReactNode }) => <Suspense fallback={null}>{children}</Suspense>;

setupIonicReact({ mode: 'md' });

const App: React.FC = () => {
  usePrefetchSections();
  return (
    <IonApp>
      <IonReactRouter>
        <IonTabs>
          <IonRouterOutlet>
            <Route exact path="/paquetes">
              <Home />
            </Route>
            <Route exact path="/paquetes/:id">
              <Lazy>
                <PackageDetail />
              </Lazy>
            </Route>
            <Route exact path="/resumen">
              <Lazy>
                <Summary />
              </Lazy>
            </Route>
            <Route exact path="/red">
              <Lazy>
                <Red />
              </Lazy>
            </Route>
            <Route exact path="/actividad">
              <Lazy>
                <Activity />
              </Lazy>
            </Route>
            <Route exact path="/ajustes">
              <Lazy>
                <Settings />
              </Lazy>
            </Route>
            <Route exact path="/">
              <Redirect to="/paquetes" />
            </Route>
          </IonRouterOutlet>
          <IonTabBar slot="bottom" aria-label="Navegación principal">
            <IonTabButton tab="paquetes" href="/paquetes">
              <IonIcon icon={cubeOutline} aria-hidden="true" />
              <IonLabel>Paquetes</IonLabel>
            </IonTabButton>
            <IonTabButton tab="resumen" href="/resumen">
              <IonIcon icon={pieChartOutline} aria-hidden="true" />
              <IonLabel>Resumen</IonLabel>
            </IonTabButton>
            <IonTabButton tab="red" href="/red">
              <IonIcon icon={gitNetworkOutline} aria-hidden="true" />
              <IonLabel>Red</IonLabel>
            </IonTabButton>
            <IonTabButton tab="actividad" href="/actividad">
              <IonIcon icon={timeOutline} aria-hidden="true" />
              <IonLabel>Actividad</IonLabel>
            </IonTabButton>
            <IonTabButton tab="ajustes" href="/ajustes">
              <IonIcon icon={settingsOutline} aria-hidden="true" />
              <IonLabel>Ajustes</IonLabel>
            </IonTabButton>
          </IonTabBar>
        </IonTabs>
      </IonReactRouter>
    </IonApp>
  );
};

export default App;
