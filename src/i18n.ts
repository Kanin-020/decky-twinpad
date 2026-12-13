/**
 * Textos del panel en español e inglés.
 *
 * POR QUÉ un diccionario local: Decky no ofrece API de traducción para
 * plugins y el panel solo necesita dos idiomas. El idioma se elige UNA vez al
 * cargar, con el locale del cliente de Steam (`navigator.language`), y toda
 * cadena visible del panel pasa por `t()`.
 */

export type Language = "es" | "en";

const ES = {
  // Secciones
  panelPairing: "Vinculación",
  panelUri: "URI de vinculación",
  panelState: "Estado",
  panelVirtualPad: "Mando virtual",
  panelControl: "Control",
  panelStartup: "Inicio",
  // Vinculación
  serverActive: "Servidor activo",
  serverStopped: "Servidor detenido",
  regenerateQr: "Regenerar QR",
  qrAlt: "QR de vinculación",
  renewIn: "Se renueva en {time}",
  // URI
  uriEmpty: "— sin URI mientras el servidor está detenido —",
  copyUri: "Copiar URI",
  // Estado
  sessions: "Sesiones activas: {count}",
  games: "Juegos compatibles: {games}",
  video: "Vídeo: {video}",
  // Mando virtual
  virtualPadLabel: "Mando virtual (DualSense)",
  virtualPadDesc: "Steam lo ve como un DualSense con botón PS, touchpad y giroscopio.",
  virtualPadUnknown: "No se pudo leer el estado del mando virtual.",
  // Control e inicio
  stopServer: "Detener servidor",
  startServer: "Arrancar servidor",
  startServerMissing: "Arrancar servidor (no instalado)",
  autostartLabel: "Iniciar servidor al arrancar el equipo",
  autostartDesc: "El servidor se inicia solo al encender el equipo.",
  // Etiquetas cortas para los avisos
  actionStop: "detener",
  actionStart: "arrancar",
  actionAutostart: "autoarranque",
  actionVirtualPad: "mando virtual",
  // Avisos
  qrRegenerateFailed: "No se pudo regenerar el QR; se conserva el vigente.",
  uriCopied: "URI copiada; pégala en la app.",
  uriCopyFailed: "No se pudo copiar el URI.",
  fallbackStop: "No se pudo detener el servidor.",
  fallbackStart: "No se pudo arrancar el servidor.",
  fallbackAutostart: "No se pudo cambiar el autoarranque.",
  fallbackVirtualPad: "No se pudo cambiar el mando virtual.",
  actionFailed: "Operación fallida.",
  // Errores propios del backend del plugin (campo `code`)
  errServerNotFound:
    "No se encontró el servidor de Twinpad en este equipo. Ábrelo una vez desde el escritorio del PC.",
  errStartFailed: "No se pudo arrancar el servidor.",
  errStartExited: "El servidor terminó al arrancar.",
  errStartTimeout: "El servidor no respondió a tiempo.",
  errStopTimeout: "El servidor sigue en ejecución.",
} as const;

export type MessageKey = keyof typeof ES;

const EN: Record<MessageKey, string> = {
  panelPairing: "Pairing",
  panelUri: "Pairing URI",
  panelState: "Status",
  panelVirtualPad: "Virtual controller",
  panelControl: "Control",
  panelStartup: "Startup",

  serverActive: "Server running",
  serverStopped: "Server stopped",
  regenerateQr: "Regenerate QR",
  qrAlt: "Pairing QR",
  renewIn: "Renews in {time}",

  uriEmpty: "— no URI while the server is stopped —",
  copyUri: "Copy URI",

  sessions: "Active sessions: {count}",
  games: "Supported games: {games}",
  video: "Video: {video}",

  virtualPadLabel: "Virtual controller (DualSense)",
  virtualPadDesc: "Steam sees it as a DualSense with PS button, touchpad and gyro.",
  virtualPadUnknown: "Could not read the virtual controller state.",

  stopServer: "Stop server",
  startServer: "Start server",
  startServerMissing: "Start server (not installed)",
  autostartLabel: "Start server at boot",
  autostartDesc: "The server starts by itself when the PC boots.",

  actionStop: "stop",
  actionStart: "start",
  actionAutostart: "autostart",
  actionVirtualPad: "virtual controller",

  qrRegenerateFailed: "Could not regenerate the QR; the current one stays.",
  uriCopied: "URI copied; paste it in the app.",
  uriCopyFailed: "Could not copy the URI.",
  fallbackStop: "Could not stop the server.",
  fallbackStart: "Could not start the server.",
  fallbackAutostart: "Could not change the autostart.",
  fallbackVirtualPad: "Could not change the virtual controller.",
  actionFailed: "Action failed.",

  errServerNotFound:
    "No Twinpad server found on this PC. Open it once from the PC desktop.",
  errStartFailed: "Could not start the server.",
  errStartExited: "The server exited while starting.",
  errStartTimeout: "The server did not answer in time.",
  errStopTimeout: "The server is still running.",
};

const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { es: ES, en: EN };

/** Idioma del cliente de Steam; si no es español, se usa inglés. */
export function detectLanguage(): Language {
  const tags = [...(navigator.languages ?? []), navigator.language ?? ""];
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    if (lower.startsWith("es")) return "es";
    if (lower.startsWith("en")) return "en";
  }
  return "en";
}

const LANGUAGE: Language = detectLanguage();

export function currentLanguage(): Language {
  return LANGUAGE;
}

/** Traduce una clave; `vars` sustituye los `{nombre}` de la plantilla. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  let text = DICTIONARIES[LANGUAGE][key];
  if (!vars) return text;
  for (const [name, value] of Object.entries(vars)) {
    text = text.split(`{${name}}`).join(String(value));
  }
  return text;
}
