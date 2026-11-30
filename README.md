<div align="center">

# LogiTrack Express

**Interfaz híbrida, reactiva y accesible para recepción, inspección y clasificación de paquetes en almacén.**

2.º CFGS DAM · Desarrollo de Interfaces (0488) · Instituto Nebrija · Curso 2026/2027

<br />

<a href="https://logitrack-express-liart.vercel.app">
  <strong>Abrir aplicación en producción ↗</strong>
</a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="https://github.com/FabioRieker/Actividad-2-Individual-React/actions">
  <strong>GitHub Actions (CI/CD)</strong>
</a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="docs/despliegue.md">
  <strong>Guía de despliegue</strong>
</a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="#arranque-rápido">
  <strong>Arranque rápido</strong>
</a>

<br />
<br />

[![CI](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/ci.yml/badge.svg)](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/ci.yml)
[![Docker & AWS Emulator](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/docker.yml/badge.svg)](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/docker.yml)
[![CD Vercel](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/cd.yml/badge.svg)](https://github.com/FabioRieker/Actividad-2-Individual-React/actions/workflows/cd.yml)

![React 19](https://img.shields.io/badge/React-19.0.0-111111?style=flat-square&logo=react&logoColor=61DAFB)
![Ionic 8](https://img.shields.io/badge/Ionic-8.8.21-111111?style=flat-square&logo=ionic&logoColor=3880FF)
![TypeScript strict](https://img.shields.io/badge/TypeScript-5.9_strict-111111?style=flat-square&logo=typescript&logoColor=3178C6)
![Supabase RLS](https://img.shields.io/badge/Supabase-PostgreSQL_RLS-111111?style=flat-square&logo=supabase&logoColor=3ECF8E)
![WCAG 2.1 AA](https://img.shields.io/badge/WCAG_2.1_AA-100%2F100-15803D?style=flat-square)
![Lighthouse](https://img.shields.io/badge/Lighthouse_Móvil-95–100-B91C1C?style=flat-square&logo=lighthouse&logoColor=white)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/paquetes-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/paquetes-light.png" />
  <img
    src="docs/images/paquetes-light.png"
    alt="Vista principal de LogiTrack Express con contadores KPI, búsqueda reactiva y tarjetas de paquetes"
    width="100%"
  />
</picture>

<sub>La captura superior se adapta automáticamente al tema claro u oscuro de GitHub.</sub>

</div>

---

## Vista rápida de la interfaz

<table>
  <tr>
    <td width="50%" valign="top">
      <img
        src="docs/images/red-dark.png"
        alt="Mapa interactivo de red logística de España en modo oscuro"
        width="100%"
      />
      <p align="center">
        <strong>
          Mapa de red (<code>/red</code>)
        </strong>{' '}
        — Mapa SVG propio de los centros logísticos en España con simulación de rutas y desvío de envíos en vivo.
      </p>
    </td>
    <td width="50%" valign="top">
      <img
        src="docs/images/resumen-light.png"
        alt="Panel de resumen con KPIs y distribución por hub logístico"
        width="100%"
      />
      <p align="center">
        <strong>
          Resumen operativo (<code>/resumen</code>)
        </strong>{' '}
        — KPIs en tiempo real, porcentaje de inspección, peso total y carga desglosada por hub.
      </p>
    </td>
  </tr>
</table>

---

## Qué hace la aplicación

**LogiTrack Express** es una aplicación web híbrida (móvil, tablet y escritorio) pensada para operarios de muelle que reciben, inspeccionan y clasifican paquetes en tiempo real. Está organizada en cinco vistas conectadas a una base de datos real en **Supabase**:

| Vista         | Ruta            | Funcionalidad principal                                                                                                                    |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Paquetes**  | `/paquetes`     | Listado con búsqueda reactiva (RxJS), filtros por prioridad y estado, ordenación, alta de envíos (`<dialog>`) y gestos `IonItemSliding`.   |
| **Detalle**   | `/paquetes/:id` | Ficha completa del paquete, cambio de estado, desvío a otro hub, notas de inspección persistidas en BD e historial de eventos.             |
| **Resumen**   | `/resumen`      | Panel de indicadores: totales, tasa de inspección, peso acumulado y reparto de carga por centro logístico.                                 |
| **Red**       | `/red`          | Mapa SVG interactivo de España (sin librerías externas de mapas, compatible con CSP estricta) con rutas, estado de flota y desvío directo. |
| **Actividad** | `/actividad`    | Línea temporal persistente de todos los cambios de estado con botón **Deshacer** sincronizado con PostgreSQL.                              |
| **Ajustes**   | `/ajustes`      | Selector de tema (claro / oscuro / sistema), estado de conexión con Supabase y recarga limpia del turno.                                   |

---

## Arquitectura y flujo de datos

La interfaz sigue una separación estricta entre **modelo**, **acceso a datos**, **estado global inmutable** y **componentes visuales**:

```mermaid
flowchart LR
    DB[("Supabase PostgreSQL<br/>RLS + Trigger auditoría")] <--> REPO["packageRepository<br/>(validación en runtime)"]
    REPO <--> STORE["packageStore<br/>(estado inmutable)"]
    STORE -- "useSyncExternalStore" --> HOME["Home / Vistas<br/>(contenedores)"]
    RX["useDebouncedSearchTerm<br/>(RxJS Subject + 300ms)"] --> HOME
    HOME -- "props: pkg" --> CARD["PackageCard<br/>(React.memo, sin store)"]
    CARD -- "onStatusChange" --> HOME
```

- **Única fuente de verdad:** `packageStore` guarda snapshots inmutables y expone lecturas con `useSyncExternalStore`; las listas filtradas y métricas se calculan al vuelo con `useMemo`.
- **Actualización optimista con reversión:** cada cambio de estado, alta, nota o desvío responde al instante en pantalla y se guarda en Supabase; si falla la red o una política RLS, el cambio se revierte automáticamente.
- **Componente desacoplado:** `PackageCard` no importa el store ni Supabase; solo recibe props tipadas (`pkg`, `onStatusChange`, `onReroute`) y emite eventos al contenedor.

<details>
<summary><strong>Ver estructura del proyecto</strong></summary>

```text
├── src/
│   ├── models/          # WarehousePackage, prioridades y estados (strict: true)
│   ├── services/        # packageStore, packageRepository, supabaseClient, hubs, fleetSimulation
│   ├── hooks/           # useDebouncedSearchTerm (RxJS), useFocusHeading, usePageEnter
│   ├── components/      # PackageCard (reutilizable + React.memo), PackageLink
│   ├── pages/           # Home, PackageDetail, Summary, Red, Activity, Settings
│   ├── theme/           # Variables de color/contraste WCAG AA, modo claro/oscuro, tipografía
│   └── utils/           # Etiquetas y formatos de UI
├── supabase/
│   ├── migrations/      # 4 migraciones SQL (packages, hubs, package_activity + trigger, RLS, notas)
│   └── seed.sql         # Semilla inicial de centros y paquetes
├── nginx/               # Configuración SPA + cabeceras de seguridad (CSP, HSTS, X-Frame-Options)
├── scripts/             # deploy-aws-emulator.sh, a11y-probe.mjs, capture.mjs
├── evidence/            # Evidencias verificables de las tareas 1–5 y fase de despliegue
├── Dockerfile           # Build multietapa (node:24.21.0-alpine → nginx:alpine) + HEALTHCHECK
├── docker-compose.yml   # Arranque local en http://localhost:8080
└── vercel.json          # Rewrite SPA, caché inmutable en /assets/* y cabeceras de seguridad
```

</details>

---

## Tareas de la actividad

| Tarea                            | RA / CE                 | Qué se ha implementado                                                                                             | Evidencias                             |
| -------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| **T1 · Andamiaje y modelo**      | RA 1 · CE 1.c, 1.d      | Proyecto Ionic React 8.8.21 + TypeScript `strict` sin `any`, modelo `WarehousePackage` y almacén tipado.           | [`evidence/tarea1/`](evidence/tarea1/) |
| **T2 · Vista declarativa**       | RA 2 · CE 2.b, 2.c      | `IonHeader`, `IonSearchbar`, `IonSegment`, `IonList` con `IonItemSliding`, estado vacío y KPIs calculados.         | [`evidence/tarea2/`](evidence/tarea2/) |
| **T3 · Componente reutilizable** | RA 3 · CE 3.b, 3.c      | `PackageCard` desacoplado con props estrictas, callback `onStatusChange` y memoización (`React.memo`).             | [`evidence/tarea3/`](evidence/tarea3/) |
| **T4 · Accesibilidad WCAG AA**   | RA 4 · CE 4.a, 4.b, 4.c | Auditoría Lighthouse + sonda a 320 px: 5 hallazgos corregidos, subiendo de **94 a 100/100** en claro y oscuro.     | [`evidence/tarea4/`](evidence/tarea4/) |
| **T5 · Revisión crítica IA**     | Transversal RA 1–3      | Auditoría de código generado por IA y refactorización a `useDebouncedSearchTerm` (RxJS `debounceTime` + limpieza). | [`evidence/tarea5/`](evidence/tarea5/) |
| **Extra · BD y despliegue**      | Mejora adicional        | Rediseño editorial, mapa `/red`, Supabase + RLS, Docker/nginx, AWS Emulator, GitHub Actions CI/CD y Vercel.        | [`evidence/fase-f/`](evidence/fase-f/) |

---

## Stack tecnológico

| Capa                | Tecnología                                         | Detalle                                                   |
| ------------------- | -------------------------------------------------- | --------------------------------------------------------- |
| **Frontend**        | React 19 + Ionic React 8.8.21 + TypeScript 5.9     | Modo `strict: true`, cero `any`, Capacitor 8.6.3          |
| **Reactividad**     | RxJS 7.8 + `useSyncExternalStore`                  | Búsqueda con `debounceTime(300)` y `distinctUntilChanged` |
| **Build & Perf**    | Vite 8 + tree-shaking de `@ionic/core/components`  | JS de Ionic reducido ~65 % · **95–100** Lighthouse móvil  |
| **Base de datos**   | Supabase (PostgreSQL `eu-west-3`)                  | 3 tablas, trigger de auditoría y políticas **RLS**        |
| **Testing**         | Vitest 5 + Testing Library + Playwright 1.64       | **99 tests unitarios** + 5 de integración Supabase        |
| **Calidad**         | ESLint (`--max-warnings 0`), Prettier, commitlint  | Validación automática en `husky` y GitHub Actions         |
| **Infraestructura** | Docker + nginx, `aws-emulator`, Vercel, GH Actions | CSP estricta, HSTS, fallback SPA y smoke tests en CI/CD   |

---

## Arranque rápido

### 1. Desarrollo en local

Requisitos: **Node.js 24.21.0** (`.nvmrc`).

```bash
nvm use
npm ci
cp .env.example .env.local   # Rellena VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

> [!NOTE]
> Si arrancas sin configurar `.env.local`, la app no falla: muestra un aviso claro indicando que no hay base de datos conectada para no mezclar datos ficticios en el bundle de producción.

### 2. Contenedor local con Docker y nginx

Compila `dist/` en una fase con Node 24 y sirve solo los archivos finales con `nginx` (con cabeceras de seguridad, fallback SPA y `HEALTHCHECK` cada 30 s) en `http://localhost:8080`:

```bash
# Opcional: cargar variables de Supabase antes de compilar la imagen
set -a && source .env.local && set +a

docker compose up -d --build
curl -sI http://localhost:8080/
```

Para pararlo: `docker compose down`.

### 3. Emulador local de AWS (`aws-emulator`)

Permite probar un despliegue real del frontend estático en **Amazon S3** con comandos de AWS CLI v2 sin crear cuenta ni usar credenciales reales (los datos viven exclusivamente en Supabase, sin semillas mockup):

```bash
# Terminal 1: arrancar el emulador local en https://127.0.0.1:9297
aws-emulator -t off

# Terminal 2: compilar dist/, crear bucket logitrack-web y sincronizar los archivos en S3
npm run deploy:aws-emulator
```

El script [`scripts/deploy-aws-emulator.sh`](scripts/deploy-aws-emulator.sh) es idempotente: sincroniza `dist/` con `aws s3 sync --delete`, configura _website hosting_ y verifica `index.html` y el recuento de objetos. Toda la guía detallada está en [`docs/despliegue.md`](docs/despliegue.md).

---

## Base de datos, seguridad y calidad

- **Supabase con RLS:** las migraciones en [`supabase/migrations/`](supabase/migrations/) crean `packages`, `hubs` y `package_activity` (alimentada por el trigger `packages_status_audit`), además de las notas de inspección. El rol público del navegador solo puede leer, registrar paquetes en `IN_TRANSIT`, añadir notas y actualizar estado/destino; borrar paquetes o modificar `weight_kg` devuelve error `42501 permission denied`.
- **Cabeceras de seguridad:** `nginx/security-headers.conf` y `vercel.json` están sincronizados con `Content-Security-Policy` (`script-src 'self'`), `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `Permissions-Policy`.
- **Accesibilidad garantizada en CI:** el workflow [`ci.yml`](.github/workflows/ci.yml) ejecuta Lighthouse móvil en cada PR y falla automáticamente si la puntuación de accesibilidad baja de **100/100**.

<details>
<summary><strong>Ver todos los scripts de <code>package.json</code></strong></summary>

| Script                | Comando                                                | Para qué sirve                                      |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| `dev`                 | `vite`                                                 | Servidor de desarrollo local con HMR                |
| `build`               | `tsc && vite build`                                    | Compilación de producción en `dist/`                |
| `preview`             | `vite preview`                                         | Sirve el build de producción en local               |
| `lint`                | `eslint --max-warnings 0 && prettier --check ...`      | Comprobación de reglas de código y formato          |
| `lint:fix`            | `eslint --fix && prettier --write ...`                 | Corrige formato y reglas autofijables               |
| `typecheck`           | `tsc --noEmit && tsc -p tsconfig.e2e.json --noEmit`    | Verificación estricta de TypeScript                 |
| `test`                | `vitest run`                                           | Ejecuta la suite de pruebas unitarias e integración |
| `test:e2e`            | `playwright test`                                      | Pruebas de extremo a extremo en navegador           |
| `deploy:local`        | `npm run build && docker compose up -d --build`        | Compila y levanta el contenedor nginx en `:8080`    |
| `deploy:aws-emulator` | `npm run build && bash scripts/deploy-aws-emulator.sh` | Despliega `dist/` en S3 del emulador local de AWS   |
| `capture`             | `node scripts/capture.mjs`                             | Regenera capturas automatizadas con Playwright      |

</details>

---

## Flujo de ramas y commits

- `main`: rama protegida y desplegada automáticamente en **Vercel** mediante [`cd.yml`](.github/workflows/cd.yml).
- `develop`: rama de integración que agrupa funcionalidades y tareas antes de pasar a `main`.
- Ramas por tarea o mejora (`tarea-<n>-*`, `feat-*`, `docs/*`) integradas por _Pull Request_ con checks obligatorios.
- Mensajes validados con **Conventional Commits** en español mediante `commitlint` + `husky`.

---

<div align="center">

**Fabio Rieker** · 2.º CFGS Desarrollo de Aplicaciones Multiplataforma · Instituto Nebrija

Proyecto académico de uso educativo.

</div>
