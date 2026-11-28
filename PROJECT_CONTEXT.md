# PROJECT_CONTEXT.md — Rutas Jamar (Cendis Siberia)

## 1. Identidad del proyecto
- Nombre: Rutas Jamar (Planificador y Telemetría de Rutas Cendis Siberia)
- Propósito en una frase: Sistema web logístico para optimizar, despachar, auditar y hacer seguimiento satelital en tiempo real de rutas de entrega de muebles para Muebles Jamar en Bogotá y Cundinamarca a costo $0.
- Usuario objetivo: Jefe de Cendis, Coordinador de Transporte / Despachos, y Conductores de camiones de reparto en ruta.
- Dolor principal que resuelve: Planificación manual ineficiente de pedidos voluminosos (muebles), sobrecosto de APIs de enrutamiento/mapas, falta de trazabilidad en ruta e imposibilidad de auditar entregas con GPS real de los conductores.
- Diferenciador real: Algoritmo VRP determinista con zonificación local (Siberia/Bogotá/Cundinamarca), enrutamiento OSRM libre sin costos por API, modo conductor web liviano con verificación obligatoria de GPS físico (`maximumAge: 0`) y persistencia de jornada diaria confirmada.

## 2. Stack técnico
- Frontend: TypeScript (`~5.8.2`), Vite 6 (`^6.2.3`), interfaz principal en TypeScript imperativo sobre DOM + React 19 (`^19.0.1`) únicamente para la pantalla de login (`LoginView.tsx` / `authGate.tsx`). Tailwind CSS v4 (`@tailwindcss/vite` + CDN en `index.html`), Leaflet 1.9.4, SheetJS (`xlsx`), jsPDF y html2canvas cargados vía CDN en `index.html`.
- Backend/API:
  - Producción (Vercel): SPA estática que consulta Firebase Realtime Database vía REST y OSRM público (`router.project-osrm.org`).
  - Desarrollo local: Servidor Express 4 (`server.ts`) con WebSocket (`ws`) para sincronización local en puerto 3000.
- Base de datos / persistencia: Firebase Realtime Database (`/telemetria`, `/bitacora`, `/rutas_activas`) + `localStorage` / `sessionStorage` para caché geográfico, rutas confirmadas del día (`rutasjamar_rutas_fijadas_*`), cola offline de entregas, sesión y bloqueo por intentos fallidos.
- Despliegue: Vercel (`vercel.json` con rewrite a `/index.html` y cabeceras `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

## 3. Estructura de carpetas (archivos reales)
```
src/
  main.ts                     -> Bootstrap general, geocodificación por lotes y orquestación.
  components/
    - LoginView.tsx           -> Pantalla de inicio de sesión en React (Jefe Cendis / Coordinador / recuperación).
  config/
    - constants.ts            -> Restricciones logísticas (Depósito Siberia, cubicajes 11-14 m³ / máx 18 m³, máx 15 paradas).
    - zones.ts                -> Polígonos y reglas de compatibilidad geográfica de Bogotá y Cundinamarca.
  map/
    - leafletMap.ts           -> Mapa Leaflet, polilíneas de rutas, marcadores y controles visuales.
    - mapExport.ts            -> Exportación del mapa a imagen PNG.
  services/
    - geocoding.ts            -> [ZONA CRÍTICA - REGLA DE ORO] Geocodificación hacia Google Maps con caché local y tope diario de 1000 llamadas.
    - routing.ts              -> Algoritmo VRP, cubicaje, clustering y optimización 2-Opt / Or-Opt.
    - osrm.ts                 -> Cliente OSRM público para distancias reales y geometrías viales.
    - excel.ts                -> Parser de Excel/CSV Jamar y mapeador de columnas.
    - polygonGeofence.ts      -> Polígonos dibujables y asignación geográfica manual en mapa.
    - dailyShift.ts           -> Confirmación oficial de jornada, persistencia local y recuperación desde Firebase.
    - auth.ts                 -> Hashes SHA-256 en cliente, inactividad (25 min), lockout (5 intentos / 15 min) y PIN diario de choferes.
    - telemetry.ts            -> Fachada central de telemetría, WebSocket/Firebase, watchdog GPS, vista conductor y panel oficina.
    - telemetry/
      - types.ts              -> Interfaces TruckTelemetry, BitacoraEntry y estado telemetryState.
      - dateUtils.ts          -> Claves de fecha local y formateadores de tiempo.
      - navigation.ts         -> Enlaces 1-tap a Google Maps y Waze.
      - offlineQueue.ts       -> Persistencia local de entregas y cola de reintentos offline.
  state/
    - store.ts                -> Estado global mutable `S` (expuesto en `window.S`) y toasts.
  types/
    - index.ts                -> Tipos TypeScript del dominio (rutas, destinos, alertas).
  ui/
    - authGate.tsx            -> Pasarela React que bloquea acceso hasta autenticar o entrar por link de conductor.
    - routeCards.ts           -> Tarjetas de rutas, búsqueda de clientes y reasignación de paradas.
    - editModal.ts            -> Modal de edición de direcciones/coordenadas y alertas.
    - toolbar.ts              -> Barra de controles, modos de distribución y acciones de despacho.
    - loader.ts               -> Pantalla de carga industrial Jamar.
```

## 4. Identidad visual actual
- Paleta de colores:
  - Acento principal (Naranja Jamar): `#EA580C`
  - Fondo oscuro / paneles: `#14171F`, `#1C1F26`, `#0F172A`, `#1E293B`
  - Estados: Emerald (`#059669` / `#10B981`), Amber (`#D97706`), Rose (`#E11D48`), Blue (`#2563EB`), Cyan (Waze).
- Tipografía principal: Inter, system-ui, sans-serif.
- Set de iconos en uso: Lucide React (en `LoginView.tsx`) + emojis/SVG en paneles DOM.
- Estilo general: Dashboard logístico de alto contraste optimizado para pantalla de despacho y vista móvil táctil para conductores.

## 5. Zonas sensibles de ESTE proyecto (no tocar sin pedido explícito)
- Autenticación / sesiones: `src/services/auth.ts`, `src/ui/authGate.tsx`, `src/components/LoginView.tsx`.
- Lógica de geocodificación: `src/services/geocoding.ts` (REGLA DE ORO: no tocar sin pedido explícito).
- Algoritmo de ruteo y cubicaje: `src/services/routing.ts`, `src/config/constants.ts`, `src/config/zones.ts`.
- Telemetría y validación GPS móvil: `src/services/telemetry.ts`, `src/services/telemetry/*`.
- Persistencia de jornada: `src/services/dailyShift.ts`.

## 6. Seguridad — dónde viven los secretos y qué está protegido
- Variables de entorno usadas realmente en código:
  - `VITE_GOOGLE_MAPS_API_KEY`: Inyectada en cliente vía `vite.config.ts` (`window.__APP_CONFIG__`) y `geocoding.ts`.
  - `VITE_FIREBASE_DATABASE_URL`: URL de Firebase Realtime Database.
  - `VITE_FIREBASE_API_KEY`: Web API Key pública de Firebase para autenticación real vía Identity Toolkit REST (`src/services/firebaseAuth.ts`). `VITE_FIREBASE_AUTH_SECRET` fue eliminado por completo del frontend.
  - `VITE_JEFE_EMAIL`, `VITE_COORD_EMAIL` (opcionales): Mapeo opcional de alias de usuario a correos de Firebase Auth.
  - `VITE_RECOVERY_WHATSAPP`, `VITE_WS_TELEMETRY_URL`: Opcionales en cliente.
- Reglas de acceso a datos:
  - Firebase Realtime Database protegido con JWT reales de Firebase Auth (`auth != null`; escritura en `/rutas_activas` restringible a `auth.token.firebase.sign_in_provider == 'password'`).
- Último chequeo de seguridad hecho:
  - 2026-11-27: Eliminado `FIREBASE_AUTH_SECRET` del frontend, implementado Firebase Auth REST (Email/Password para Cendis + Anónimo para conductores) y endurecido el PIN diario del conductor (sin comodín de placa ni PIN en URL).

## 7. Herramientas/servicios en uso y su tier
- Vercel: Tier Free (SPA estática).
- Firebase Realtime Database: Tier Spark (Gratuito: 1 GB almacenamiento, 10 GB/mes descarga).
- OSRM (Project OSRM Demo Server): Gratuito / Público.
- Google Maps Geocoding API: Crédito mensual gratuito de Google Cloud ($200 USD/mes), protegido por tope de 1,000 llamadas/día y caché en `localStorage`.

## 8. Historial corto de cambios recientes
- 2026-11-27: Corrección de bugs de lógica L1–L5 (cola offline funcional al reconectar y tras cooldown, respeto de entregas reabiertas, no vaciar caché de camiones antes de restaurar rutas, eliminación de doble sondeo GPS) y corrección de `PROJECT_CONTEXT.md` contra el árbol real.
- 2026-11-27: Modularización inicial de `src/services/telemetry/` (`types.ts`, `dateUtils.ts`, `navigation.ts`, `offlineQueue.ts`), navegación dual Google Maps + Waze y cooldown recuperable de 35s en Firebase.
