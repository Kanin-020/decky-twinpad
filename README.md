# Twinpad — plugin de Decky Loader

<p align="center">
  <b>Español</b> |
  <a href="README.en.md">English</a>
</p>

Panel de Twinpad en el Quick Access Menu de Steam (Steam Deck / SteamOS).
Muestra **lo mismo que la interfaz local del Servidor PC** (SPEC-010) y permite
operarla sin salir de Game Mode.

Estado actual: **0.5.0**. El panel es bilingüe (español e inglés), el ZIP de cada
release declara la versión del tag y el interruptor del mando virtual comparte
estado con la página local y el tray del servidor.

## Qué hace

- QR de vinculación vigente, con contador `mm:ss` hasta que se renueva.
- «Regenerar QR»: rota el token al instante (`GET /qr/rotate`).
- URI de vinculación copiable con un botón.
- Estado: sesiones activas, juegos compatibles y video configurado del Plugin.
- «Mando virtual (DualSense)»: activa y desactiva el HID virtual del servidor
  con el mismo estado y la misma preferencia que la página y el tray
  (CR-132).
- «Detener servidor» (parada con gracia) y «Arrancar servidor».
- «Iniciar servidor al arrancar el equipo» (autoarranque XDG).

## Instalación

### Desde una release

1. Descarga el ZIP de <https://github.com/Kanin-020/decky-twinpad/releases/latest>.
2. Instálalo con Decky Loader (**Ajustes → Decky → Instalar plugin desde
   archivo**) o copia el contenido en `~/homebrew/plugins/twinpad`.
3. Recarga Decky (**Ajustes → Decky → Recargar**). El plugin aparece como
   **Twinpad** en el menú de acceso rápido.

La versión que declara el ZIP es la del tag de la release: el workflow la estampa
en `package.json` al empaquetar, así el gestor de plugins y DeckyHub ven la misma
versión que el tag.

### Desde el código

Con Decky en modo desarrollador:

```bash
pnpm install
pnpm run build          # genera dist/index.js

cp -r . ~/homebrew/plugins/twinpad
```

Después, recarga Decky.

## Idiomas

El panel habla español e inglés. Los textos están en `src/i18n.ts` y el idioma se
elige una vez al cargar, con el locale del cliente de Steam
(`navigator.language`): si empieza por `es` se usa español; si no, inglés. Los
errores propios del backend (`main.py`) llegan al panel con un campo `code` que
se traduce; el campo `error` sigue siendo el texto de respaldo y lo usan los
errores que devuelve el Servidor PC.

## Por qué no hay canal nuevo

El plugin **no** define protocolo propio: consume la superficie local ya
contratada en `127.0.0.1:8430` — `GET /`, `GET /qr`, `GET /qr/rotate`,
`GET /stop` y `POST /virtual-pad` (SPEC-010 §4–§5). El backend solo añade lo que
es responsabilidad del host: lanzar el proceso del servidor cuando no está
corriendo y conmutar la misma entrada XDG de autoarranque que instala
`server/src/autostart.rs`.

El servidor debe correr **en el mismo dispositivo** que Decky: la página de
gestión es loopback-only y no se sirve a la LAN.

## Variables de entorno (host)

| Variable | Uso |
|---|---|
| `TWINPAD_LOCAL_PORT` | Puerto de la interfaz local (por defecto 8430). |
| `TWINPAD_SERVER_BIN` | Ruta explícita del binario `twinpad-server` para «Arrancar servidor». Sin ella se usa la ruta que el servidor publica en `~/.local/share/twinpad/server-path` al arrancar, `$APPIMAGE`, `PATH` y `~/twinpad/target/release/`. |

## Capturas

Falta la captura del panel en el menú de acceso rápido. El nombre y lo que debe
mostrar están en [`docs/assets/screenshots`](../../docs/assets/screenshots/README.md)
(`decky-panel.png`).

## Límites conocidos

- **Autoarranque en Game Mode:** la entrada XDG
  `autostart/twinpad-server.desktop` funciona en Desktop Mode; en Game Mode
  SteamOS no ejecuta autoarranque XDG. Si se necesita arranque en Game Mode, hace
  falta una decisión de producto (unidad systemd de usuario o integración en el
  arranque de Decky) — hoy no se implementa.
- **Estado desde HTML:** sesiones, juegos y video solo existen en `GET /` (no hay
  endpoint JSON). El backend ancla las etiquetas que fija TEST-0135 y, si el
  render cambia, muestra «—» en lugar de romper el panel. Un `GET /status` JSON
  sería la solución limpia, pero es contrato nuevo (requiere CR/SPEC).
- **Sin audio, cámara ni QR de cámara** en el panel: no forman parte de la
  superficie local del servidor.
- **Trazabilidad:** el plugin se rige por SPEC-010; el interruptor del mando
  virtual está cubierto por CR-132 y TEST-0231. La prueba Python vive en
  `tests/test_virtual_pad.py` y el resto del panel sigue sin harness propio; la
  interacción física del QAM requiere banco.

## Créditos

Deriva del `decky-plugin-template` (BSD-3-Clause, ver `LICENSE`).
