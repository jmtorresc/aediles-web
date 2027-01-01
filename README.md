# Aediles · Web

Aplicación web de Aediles: Vue 3, Vuetify 4 (Material 3), Pinia y vue-i18n (español e inglés). Habla con la API por OAuth 2 (Authorization Code + PKCE) y recibe los cambios al momento por WebSockets (Reverb).

Aediles es un gestor de tareas en tableros, para una persona o un equipo. Tiene tres aplicaciones, las tres software libre: [Android](https://github.com/jmtorresc/aediles-android), [GNOME y Windows](https://github.com/jmtorresc/aediles-desktop) y [web](https://github.com/jmtorresc/aediles-web). Todas se conectan a un servidor de Aediles, cuyo código no es público.

## Desarrollo

Este es uno de los cuatro repositorios de Aediles: el del servidor (API, despliegue y documentación, no público) y uno por aplicación. Para desarrollar, este se clona dentro del repositorio del servidor con el nombre `Web`, junto a `Desktop` y `Android`. Las rutas `docs/…`, `Api/…`, `Desktop/…` y `Android/…` que aparecen en este documento y en los comentarios del código se refieren a esa disposición: `docs/` y `Api/` son del servidor, y las otras dos, de las demás aplicaciones. Los cambios de esta aplicación se confirman, se etiquetan (`web-vX.Y.Z`) y se suben aquí.

El servicio `web` del `docker-compose` del servidor instala las dependencias y arranca Vite en http://localhost:5173. Para ejecutar las herramientas sin Node en el equipo, usa un contenedor `node:26-alpine` con la carpeta montada.

| Orden | Qué hace |
|---|---|
| `npm run dev` | servidor de desarrollo |
| `npm run lint` | ESLint (incluye la prohibición de `v-html` salvo en `MarkdownView`) |
| `npm run type-check` | `vue-tsc` |
| `npm run test:unit -- --run` | pruebas unitarias (Vitest) |
| `npm run test:e2e` | pruebas de extremo a extremo (Playwright) |
| `npm run build` | compilación de producción en `dist/` |
| `npm run api:types` | regenera `src/api/schema.d.ts` desde `../Api/openapi/v1.json` |
| `npm run licenses` | regenera el inventario de licencias de terceros (`src/assets/third-party-licenses.json`) |

### Pruebas de extremo a extremo

Se ejecutan contra el entorno de `docker compose` con la cuenta de demostración (`php artisan db:seed`). Su contraseña llega por la variable `AEDILES_E2E_PASSWORD` (la de `DEMO_USER_PASSWORD` en `Api/.env`). Un primer paso inicia sesión una vez y guarda la sesión en `playwright/.auth/` (ignorada por git); el resto entra con ella sin repetir la contraseña. Cada prueba crea su propio tablero y lo borra al terminar, y falla si la página registra cualquier error en la consola (también las violaciones de la CSP).

```bash
docker run --rm --network host --ipc host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e AEDILES_E2E_PASSWORD="$(grep '^DEMO_USER_PASSWORD=' ../Api/.env | cut -d= -f2-)" \
  -v "$(dirname "$PWD"):/repo" -w /repo/Web mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
```

### Licencias de terceros

Las bibliotecas que van en la compilación piden que su aviso de copyright y el texto de su licencia viajen con la aplicación. `build-aux/licenses.ts` es un complemento de Vite que mira qué paquetes de `node_modules` entran de verdad en el bundle de producción (no las herramientas de desarrollo ni las de pruebas) y saca de cada uno nombre, versión, licencia, repositorio y sus ficheros `LICENSE` y `NOTICE`; los textos idénticos se guardan una sola vez. El resultado, `src/assets/third-party-licenses.json`, se guarda en el repositorio y es lo que enseña «Preferencias → Acerca de → Licencias de terceros» (se descarga al abrir el diálogo).

- Tras añadir, quitar o actualizar una dependencia: `npm run licenses` (no necesita red) y guardar el cambio.
- `npm run build` falla si el inventario guardado no corresponde a lo que se compila, y las pruebas unitarias, si no corresponde a las versiones instaladas.
- Algunas bibliotecas llegan incrustadas en la compilación que publica otro paquete (SortableJS en `vue-draggable-plus`, `@stablelib` en `pusher-js`) y no están en `node_modules`: se declaran en la tabla `EMBEDDED` de `build-aux/licenses.ts`, con el texto de su licencia en `build-aux/embedded/`.

## Organización

| Carpeta | Contenido |
|---|---|
| `src/stores` | sesión OAuth (`auth`), réplica local de los datos (`replica`), cola de operaciones optimistas (`ops`) e interfaz (`ui`) |
| `src/composables/useActions.ts` | cada acción del usuario como operación de `/sync/ops` |
| `src/realtime` | conexión con Reverb: un único canal privado por usuario |
| `src/sync` | índice fraccionario compartido con la API y las demás aplicaciones |
| `src/components`, `src/views` | interfaz |
| `src/locales` | textos en español e inglés (mismas claves) |
| `e2e` | pruebas de Playwright |
| `build-aux` | inventario de licencias de terceros (complemento de Vite) |
| `docker` | configuración de nginx de la imagen |

## Producción

```bash
docker build -t aediles-web .
docker run -p 8080:8080 -e AEDILES_API_URL=https://api.ejemplo.org -e AEDILES_WS_URL=wss://ws.ejemplo.org \
  -e AEDILES_CLIENT_ID=<id del cliente OAuth web> aediles-web
```

La imagen (nginx sin *root*) sirve la compilación y genera `/config.js` al arrancar, así que la misma imagen vale para cualquier entorno. Envía una CSP estricta: los estilos de Vuetify llevan un *nonce* distinto en cada respuesta y no hay scripts en línea. Los tokens viven solo en memoria; al recargar, la aplicación los pide de nuevo en silencio a la sesión del servidor de autorización.

## Publicar una versión

1. Añade la versión, con su fecha y sus novedades en español y en inglés, al principio de `RELEASES` en `src/lib/releases.ts`: es lo que muestra **Novedades**.
2. Sube la versión con `npm version X.Y.Z --no-git-tag-version` (cambia `package.json` y `package-lock.json`).
3. Pasa `npm run lint`, `npm run type-check`, `npm run test:unit -- --run` y `npm run build`.
4. Commit, etiqueta y subida, en este repositorio:

```bash
git tag -a web-vX.Y.Z -m "Aediles Web X.Y.Z"
git push origin main web-vX.Y.Z
```

5. En el servidor, `git -C Web pull` y reconstruir la imagen (docs/despliegue.md, «Actualizar»). Si la versión usa algo nuevo de la API, el servidor se actualiza a la vez.

## Licencia

© 2026 Jaime Torres. Software libre bajo la [GPL-3.0-or-later](LICENSE): puedes usarlo, estudiarlo, modificarlo y redistribuirlo en los términos de esa licencia, sin ninguna garantía.

Las bibliotecas que usa y sus licencias están en la propia aplicación (**Preferencias → Licencias de terceros**) y en [`src/assets/third-party-licenses.json`](src/assets/third-party-licenses.json).

El nombre «Aediles» y su logotipo no se pueden usar en versiones modificadas.
