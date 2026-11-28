# PERSISTENCIA — ExpenseTracker PWA (Sprint 3)

## Arquitectura por capas: qué se guarda en local vs. Firestore y por qué

App web (React + Vite + `vite-plugin-pwa`) desplegada en Vercel. Implementa una arquitectura de persistencia en dos capas:

| Capa | Dato | Dónde se guarda | Clave / colección | Por qué |
| :--- | :--- | :--- | :--- | :--- |
| **Capa 1 (Local)** | Ajustes (`Notificaciones`, `Modo oscuro`) | `localStorage` (US #4) | `@expensetracker/settings` | Son preferencias visuales/locales de cada navegador o dispositivo: no deben imponerse sobre otros dispositivos del usuario. |
| **Capa 2 (Remota)** | Gastos (`id`, `title`, `amount`, `category`, `notes`, `createdAt`) | Cloud Firestore con caché persistente en IndexedDB (US #5) | Colección `expenses` | Son datos de dominio compartidos que deben sobrevivir a recargas/cierres y sincronizarse en tiempo real con la app móvil React Native. |

En la **US #4** se persistieron los gastos y los ajustes en `localStorage`. En la **US #5**, los gastos pasaron a **Cloud Firestore** sin modificar la lógica de las pantallas (todo pasa por `useExpenses()`), mientras que los ajustes quedaron en `localStorage` (Capa 1).

---

## Hidratación, `isLoaded` y comparación `localStorage` vs. `AsyncStorage`

- **Lectura segura con `try/catch` (`src/utils/storage.js`):** todas las lecturas y escrituras envuelven `localStorage` y `JSON.parse()` en `try/catch` para que, si el JSON almacenado está corrupto o el almacenamiento está bloqueado/lleno, la aplicación arranque con los valores por defecto sin romperse.
- **Por qué en `localStorage` se puede leer directo en `useState` y en `AsyncStorage` no (US #4):**
  - `localStorage` es **síncrono**: `SettingsContext.jsx` puede pasar una función inicializadora a `useState(loadStoredSettings)` y disponer de los ajustes en el primer render (aplicando `[data-theme="dark"]` en `useLayoutEffect` antes del primer pintado, sin destello claro).
  - En React Native, `AsyncStorage.getItem()` es **asíncrono** (devuelve una `Promise`), por lo que no puede usarse dentro del valor inicial de `useState`: requiere hidratarse en un `useEffect` y bloquear la UI (`ActivityIndicator`) y la escritura con la bandera `isLoaded`.
- **Modo oscuro visual:** `SettingsContext` actualiza `document.documentElement.dataset.theme` (`'light'` / `'dark'`) y `global.css` redefine las variables CSS (`--color-bg`, `--color-surface`, `--color-input-bg`, etc.).
- **Para qué sirve `isLoaded` en la PWA con Firestore:** aunque los ajustes son síncronos, el primer `onSnapshot` de Firestore llega de forma asíncrona. `isLoaded` evita que al recargar `/expenses` o entrar directo por un deep link `/expenses/:id` se muestre erróneamente *"Todavía no registraste gastos"* o *"Gasto no encontrado"* mientras llega la respuesta inicial (`Cargando gastos…` / `Cargando gasto…`).

---

## Conexión a Cloud Firestore y sincronización en tiempo real (US #5)

- **Inicialización (`src/services/firebase.js`):** conecta con el proyecto único de Firebase (`expense-tracker-web`) usando `initializeFirestore(app, { localCache: persistentLocalCache({}) })`, que habilita la caché offline en **IndexedDB** del navegador (con fallback a `getFirestore(app)` ante recargas de HMR en desarrollo). Las credenciales salen de variables `VITE_FIREBASE_*` en `.env` (ignorado por Git, plantilla en `.env.example`) y en producción desde **Vercel → Settings → Environment Variables**.
- **Tiempo real y Optimistic UI (`src/context/ExpensesContext.jsx`):**
  - **Lectura:** `onSnapshot()` sobre `expenses` ordenada con `orderBy('createdAt', 'desc')`, leyendo cada documento con `doc.data({ serverTimestamps: 'estimate' })` para tener fecha estimada al instante antes de que confirme el servidor.
  - **Alta y baja sin bloqueo:** `addDoc()` (con `serverTimestamp()`) y `deleteDoc()` se ejecutan **sin `await`** para no colgar el modal cuando el navegador está offline; Firestore actualiza el snapshot local al instante desde la caché y sincroniza al reconectar.
  - **Encapsulamiento:** ninguna pantalla accede directo a `localStorage` ni a Firestore; todas usan `useExpenses()` y `useSettings()`.

---

## Pruebas sin conexión (Chrome DevTools Offline + Service Worker)

Las pruebas se validaron sobre el build de producción con Service Worker (`npm run build` + `npm run preview` en `http://localhost:4173`) y DevTools → **Red → Sin conexión**:

| # | Prueba (Consigna oficial) | Resultado observado en la PWA | Captura |
| :-: | :--- | :--- | :--- |
| **1** | Sin conexión, crear un gasto. ¿Aparece en el listado? | Con DevTools en **Sin conexión** se creó **`Ropa` ($60.000 — Otros)**. El modal se cerró sin bloquear y el gasto apareció al instante en el listado por Optimistic UI. | [`prueba-1.png`](docs/persistencia/prueba-1.png) |
| **2** | Volver a conectar. ¿Aparece en Firestore Console y en la otra app? | Al pasar Red a **No hay limitación**, **`Ropa`** se sincronizó automáticamente en Firestore Console (`expenses`) y apareció en tiempo real en React Native. | [`prueba-2-firestore.png`](docs/persistencia/prueba-2-firestore.png) |
| **3** | Sin conexión, crear un gasto, **cerrar la pestaña/app** y volver a abrirla con conexión. ¿Se conservó? | En **Sin conexión** se registró **`Jugo` ($2.000 — Alimentos, Notas: `prueba 3`)**, se cerró la pestaña por completo y se volvió a abrir online: **sí se conservó** en el listado y se subió automáticamente a Firestore gracias a `persistentLocalCache` en IndexedDB. | [`prueba-3-offline.png`](docs/persistencia/prueba-3-offline.png)<br>[`prueba-3-online.png`](docs/persistencia/prueba-3-online.png)<br>[`prueba-3-firestore.png`](docs/persistencia/prueba-3-firestore.png) |
| **4** | Sin conexión, abrir/recargar la app desde cero. ¿Se ven los gastos? | Al recargar `localhost:4173/expenses` desde cero en **Sin conexión**, el Service Worker sirvió todos los recursos (`200 (ServiceWorker)`) y **los 5 gastos siguieron visibles** desde IndexedDB. | [`prueba-4.png`](docs/persistencia/prueba-4.png) |

### Capturas de las pruebas en la PWA

**Prueba 1 — Alta en modo `Sin conexión` (`Ropa` visible al instante):**

![Prueba 1 PWA sin conexión](docs/persistencia/prueba-1.png)

**Prueba 2 — Reconexión y documento `Ropa` sincronizado en Firestore Console:**

![Prueba 2 Firestore sincronizado](docs/persistencia/prueba-2-firestore.png)

**Prueba 3 — Alta offline (`Jugo`), cierre de pestaña y reapertura con conexión (se conserva y sincroniza):**

![Prueba 3a gasto Jugo creado offline](docs/persistencia/prueba-3-offline.png)

![Prueba 3b reapertura online con Jugo conservado](docs/persistencia/prueba-3-online.png)

![Prueba 3c Jugo sincronizado en Firestore Console](docs/persistencia/prueba-3-firestore.png)

**Prueba 4 — Recarga desde cero en `Sin conexión` servida por Service Worker + IndexedDB:**

![Prueba 4 recarga offline con Service Worker e IndexedDB](docs/persistencia/prueba-4.png)

---

## Por qué la Prueba 3 da distinto en React Native y en la PWA

Cuando se crea un gasto sin conexión, Firestore lo registra localmente como **escritura pendiente** para subirlo cuando vuelva la red.
- En la **PWA**, `persistentLocalCache({})` persiste esa caché y la cola de escrituras pendientes en **IndexedDB**, que sobrevive al cierre de la pestaña, recargas y cierre de la PWA instalada: al reabrir la app, el gasto sigue visible y se sincroniza al instante.
- En **React Native**, el SDK web de Firebase no dispone de IndexedDB y utiliza **caché en memoria** (`getFirestore(app)`). Si la app se cierra desde el selector antes de recuperar conexión, el proceso se destruye y la escritura pendiente se pierde.

---

## Sincronización en tiempo real (React Native ↔ PWA)

Se verificó la sincronización en tiempo real entre Expo Go y la PWA abiertas juntas contra la misma colección `expenses` de Firestore: los gastos creados o eliminados en una app aparecen al instante en la otra vía `onSnapshot()`.

- [Ver video de sincronización en tiempo real (`sincro.mp4`)](docs/persistencia/sincro.mp4)

---

## Comparativa React Native vs PWA

| Aspecto | React Native (Expo Go) | PWA (React + Vite) |
| :--- | :--- | :--- |
| **Almacenamiento local (Capa 1)** | `AsyncStorage` (asíncrono, requiere bandera `isLoaded`) | `localStorage` (síncrono, lectura inicial en `useState`) |
| **Hidratación al iniciar** | Asíncrona: `ActivityIndicator` hasta hidratar | Síncrona para ajustes; `isLoaded` en pantallas para snapshot remoto / deep links |
| **Inicialización de Firestore** | `getFirestore(app)` — caché solo en memoria | `initializeFirestore(app, { localCache: persistentLocalCache({}) })` — IndexedDB |
| **Prueba 3 (crear offline + cerrar app + reabrir)** | **Se pierde** el gasto pendiente | **Se conserva** en IndexedDB y sincroniza al reconectar |
| **Prueba 4 (abrir desde cero sin conexión)** | Expo Go requiere red/Metro y no tiene caché en disco | Abre completa gracias al Service Worker y muestra los gastos desde IndexedDB |
| **Modo oscuro** | Paleta `LIGHT_THEME` / `DARK_THEME` vía `useSettings()` | Variables CSS con `[data-theme="dark"]` en `:root` |

---

## Variables de entorno y despliegue en Vercel

- En local: copiar `.env.example` a `.env` y completar las 6 claves `VITE_FIREBASE_*` (`.env` está en `.gitignore`).
- En producción (**Vercel**): las mismas 6 variables `VITE_FIREBASE_*` están configuradas en **Settings → Environment Variables** para que la URL pública ([https://expense-tracker-pwa-pink.vercel.app/](https://expense-tracker-pwa-pink.vercel.app/)) funcione conectada a Firestore junto con `vercel.json` y el `navigateFallback` del Service Worker para rutas profundas (`/expenses/:id`).
