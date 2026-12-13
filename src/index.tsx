import {
  ButtonItem,
  PanelSection,
  PanelSectionRow,
  ToggleField,
  staticClasses,
} from "@decky/ui";
import { callable, definePlugin, toaster } from "@decky/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { t, type MessageKey } from "./i18n";

/**
 * Panel de Twinpad en el Quick Access Menu.
 *
 * POR QUÉ ASÍ: refleja la interfaz local del Servidor PC (SPEC-010 W2/W4/W9)
 * sin inventar contrato — todo lo que muestra viene de `GET /` y `GET /qr`
 * del puerto loopback 8430; las acciones son `GET /qr/rotate` y `GET /stop`.
 * El arranque y el autoarranque los resuelve el backend del plugin.
 *
 * Los textos salen de `i18n.ts` (es/en); los errores propios del backend
 * llegan con `code` y se traducen aquí.
 */

type VideoConfig = { width: number; height: number; bitrate_kbps: number };

type Status = {
  running: boolean;
  port: number;
  uri: string | null;
  ttl_ms: number | null;
  svg: string | null;
  sessions: number | null;
  games: string[];
  video: VideoConfig | null;
  virtual_pad: boolean | null;
  autostart: boolean;
  can_start: boolean;
};

type QrPayload = { ok: boolean; uri?: string; ttl_ms?: number; svg?: string; error?: string };
type ActionResult = {
  ok: boolean;
  running?: boolean;
  enabled?: boolean;
  code?: string;
  error?: string;
};

/** `code` del backend → clave de traducción (el texto del backend es respaldo). */
const ERROR_MESSAGES: Record<string, MessageKey> = {
  server_not_found: "errServerNotFound",
  start_failed: "errStartFailed",
  start_exited: "errStartExited",
  start_timeout: "errStartTimeout",
  stop_timeout: "errStopTimeout",
};

const getStatus = callable<[], Status>("get_status");
const regenerateQr = callable<[], QrPayload>("regenerate_qr");
const stopServer = callable<[], ActionResult>("stop_server");
const startServer = callable<[], ActionResult>("start_server");
const setAutostart = callable<[enabled: boolean], ActionResult>("set_autostart");
const setVirtualPad = callable<[enabled: boolean], ActionResult>("set_virtual_pad");

/** Sondeo del panel: 5 s de estado; el contador del QR corre en local. */
const POLL_MS = 5000;

const EMPTY: Status = {
  running: false,
  port: 8430,
  uri: null,
  ttl_ms: null,
  svg: null,
  sessions: null,
  games: [],
  video: null,
  virtual_pad: null,
  autostart: false,
  can_start: false,
};

function svgDataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  // Por bloques: concatenar byte a byte es cuadrático con un QR grande.
  const CHUNK = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/** Copia al portapapeles de Steam; fallback si `navigator.clipboard` falta. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

function mmss(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Texto del aviso: mensaje traducido del `code`, o el que dio el backend. */
function errorText(result: ActionResult, fallback: MessageKey): string {
  const key = result.code ? ERROR_MESSAGES[result.code] : undefined;
  if (key) return t(key);
  return result.error ?? t(fallback);
}

/**
 * Contenedor que ya está desplazado: el panel de Decky no es scrollable por sí
 * mismo, Steam envuelve el contenido del plugin en un ancestro con scroll
 * (a veces `overflow: hidden` y `scrollTop` programático, por eso se comprueba
 * la posición y no solo el estilo).
 */
function scrolledAncestor(root: HTMLElement | null): HTMLElement | null {
  let node = root?.parentElement ?? null;
  while (node) {
    if (node.scrollTop > 1 && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  const documentScroller = document.scrollingElement;
  return documentScroller instanceof HTMLElement && documentScroller.scrollTop > 1
    ? documentScroller
    : null;
}

function Content() {
  const [status, setStatus] = useState<Status>(EMPTY);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const uriRef = useRef<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // El QAM conserva el foco en el panel al desplazarse. Sin esto, D-pad arriba
  // desde el fondo salta a la flecha de volver aunque el contenido siga
  // desplazado; solo se permite ese salto cuando el scroll ya está a 0.
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.keyCode !== 38) return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const scroller = scrolledAncestor(root);
      if (!scroller) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const step = Math.max(96, scroller.clientHeight * 0.5);
      scroller.scrollTop = Math.max(0, scroller.scrollTop - step);
    };
    root.addEventListener("keydown", onKeyDown, true);
    return () => root.removeEventListener("keydown", onKeyDown, true);
  }, []);

  /** Apaga el contador sin tocar el resto del estado. */
  const clearCountdown = useCallback(() => {
    deadlineRef.current = null;
    uriRef.current = null;
    setDeadline(null);
    setRemaining(null);
  }, []);

  const refresh = useCallback(async () => {
    let next: Status;
    try {
      next = await getStatus();
    } catch (error) {
      console.warn("Twinpad: no se pudo leer el estado", error);
      // D6: sin lectura no hay QR vigente que contar; el sondeo de 5 s vuelve
      // a intentarlo, así que el contador no debe seguir bajando ni reiniciarse.
      clearCountdown();
      return;
    }
    setStatus(next);
    const ttl = next.running && typeof next.ttl_ms === "number" ? next.ttl_ms : null;
    if (ttl === null) {
      clearCountdown();
      return;
    }
    // El servidor envía el TTL restante: se conserva el plazo si el token no
    // cambió, para que el sondeo no reinicie el contador cada 5 s.
    if (uriRef.current === next.uri && deadlineRef.current !== null) {
      setRemaining(Math.max(0, deadlineRef.current - Date.now()));
      return;
    }
    const at = Date.now() + ttl;
    uriRef.current = next.uri;
    deadlineRef.current = at;
    setDeadline(at);
    setRemaining(ttl);
  }, [clearCountdown]);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(poll);
  }, [refresh]);

  // Contador del QR (W9): se recalcula en local, sin sondear el servidor.
  useEffect(() => {
    if (deadline === null) return;
    const tick = setInterval(() => {
      const left = (deadlineRef.current ?? Date.now()) - Date.now();
      setRemaining(Math.max(0, left));
      // Al vencer se reconsulta UNA vez (no rota): el servidor emite QR
      // nuevo si el token de 300 s caducó (W8/W9 automático).
      if (left <= 0) void refresh();
    }, 500);
    return () => clearInterval(tick);
  }, [deadline, refresh]);

  const run = async (
    label: MessageKey,
    action: () => Promise<ActionResult>,
    fallback: MessageKey,
  ) => {
    setBusy(true);
    try {
      const result = await action();
      if (!result.ok) {
        toaster.toast({ title: `Twinpad — ${t(label)}`, body: errorText(result, fallback) });
      }
      await refresh();
    } catch (error) {
      // Una excepción del backend no debe dejar el panel sin aviso.
      console.warn(`Twinpad: ${t(label)} falló`, error);
      toaster.toast({ title: `Twinpad — ${t(label)}`, body: t(fallback) });
    } finally {
      setBusy(false);
    }
  };

  const onRegenerate = async () => {
    setBusy(true);
    try {
      const result = await regenerateQr();
      if (!result.ok || !result.svg || !result.uri) {
        toaster.toast({ title: "Twinpad", body: t("qrRegenerateFailed") });
        return;
      }
      setStatus((current) => ({
        ...current,
        uri: result.uri ?? current.uri,
        ttl_ms: result.ttl_ms ?? current.ttl_ms,
        svg: result.svg ?? current.svg,
      }));
      const ttl = result.ttl_ms ?? 0;
      uriRef.current = result.uri;
      deadlineRef.current = Date.now() + ttl;
      setDeadline(deadlineRef.current);
      setRemaining(ttl);
    } catch (error) {
      console.warn("Twinpad: regenerar QR falló", error);
      toaster.toast({ title: "Twinpad", body: t("qrRegenerateFailed") });
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async () => {
    if (!status.uri) return;
    const ok = await copyText(status.uri);
    toaster.toast({
      title: "Twinpad",
      body: ok ? t("uriCopied") : t("uriCopyFailed"),
    });
  };

  const onAutostart = (enabled: boolean) =>
    run("actionAutostart", () => setAutostart(enabled), "fallbackAutostart");

  const onVirtualPad = (enabled: boolean) =>
    run("actionVirtualPad", () => setVirtualPad(enabled), "fallbackVirtualPad");

  return (
    <div ref={contentRef}>
      <PanelSection title={t("panelPairing")}>
        <PanelSectionRow>
          <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "12px" }}>
            {status.running ? t("serverActive") : t("serverStopped")}
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={!status.running || busy} onClick={onRegenerate}>
            {t("regenerateQr")}
          </ButtonItem>
        </PanelSectionRow>
        {status.running && status.svg ? (
          <PanelSectionRow>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                background: "#fff",
                borderRadius: "8px",
                padding: "8px",
              }}
            >
              <img
                src={svgDataUrl(status.svg)}
                alt={t("qrAlt")}
                style={{ width: "180px", height: "180px", imageRendering: "pixelated" }}
              />
            </div>
          </PanelSectionRow>
        ) : null}
        {status.running && remaining !== null ? (
          <PanelSectionRow>
            <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.6)" }}>
              {t("renewIn", { time: mmss(remaining) })}
            </div>
          </PanelSectionRow>
        ) : null}
      </PanelSection>

      <PanelSection title={t("panelUri")}>
        <PanelSectionRow>
          <div
            style={{
              fontFamily: "monospace",
              fontSize: "11px",
              wordBreak: "break-all",
              background: "rgba(0,0,0,0.3)",
              borderRadius: "4px",
              padding: "6px",
              color: status.uri ? "#fff" : "rgba(255,255,255,0.4)",
            }}
          >
            {status.uri ?? t("uriEmpty")}
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={!status.uri || busy} onClick={onCopy}>
            {t("copyUri")}
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title={t("panelState")}>
        <PanelSectionRow>
          <div style={{ fontSize: "12px" }}>
            {t("sessions", { count: status.sessions ?? "—" })}
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ fontSize: "12px" }}>
            {t("games", { games: status.games.length > 0 ? status.games.join(", ") : "—" })}
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ fontSize: "12px" }}>
            {t("video", {
              video: status.video
                ? `${status.video.width}×${status.video.height} · ${status.video.bitrate_kbps} kbps`
                : "—",
            })}
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title={t("panelVirtualPad")}>
        <PanelSectionRow>
          <ToggleField
            label={t("virtualPadLabel")}
            description={
              status.running && status.virtual_pad === null
                ? t("virtualPadUnknown")
                : t("virtualPadDesc")
            }
            checked={status.virtual_pad === true}
            disabled={!status.running || status.virtual_pad === null || busy}
            onChange={(enabled: boolean) => void onVirtualPad(enabled)}
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title={t("panelControl")}>
        {status.running ? (
          <PanelSectionRow>
            <ButtonItem
              layout="below"
              disabled={busy}
              onClick={() => void run("actionStop", stopServer, "fallbackStop")}
            >
              {t("stopServer")}
            </ButtonItem>
          </PanelSectionRow>
        ) : (
          <PanelSectionRow>
            <ButtonItem
              layout="below"
              disabled={busy || !status.can_start}
              onClick={() => void run("actionStart", startServer, "fallbackStart")}
            >
              {status.can_start ? t("startServer") : t("startServerMissing")}
            </ButtonItem>
          </PanelSectionRow>
        )}
      </PanelSection>

      <PanelSection title={t("panelStartup")}>
        <PanelSectionRow>
          <ToggleField
            label={t("autostartLabel")}
            description={t("autostartDesc")}
            checked={status.autostart}
            disabled={busy}
            onChange={(enabled: boolean) => void onAutostart(enabled)}
          />
        </PanelSectionRow>
      </PanelSection>
    </div>
  );
}

/**
 * Marca del plugin: solo los dos trapecios enfrentados del logo, sin lienzo
 * ni fondo. Se pintan con `currentColor` para que tomen el color del tema,
 * como el resto de iconos de plugins del QAM. El viewBox se recorta al dibujo
 * para que ocupen el icono entero y no queden pequeños.
 */
const TwinpadMark = () => (
  <svg viewBox="256 313 742 572" width="1em" height="1em" aria-hidden="true">
    <g fill="currentColor">
      <path d="M530,340C565,328 601,352 601,392L601,815C601,850 575,870 540,864L312,778C285,768 271,745 271,720L271,478C271,450 288,428 312,420Z" />
      <path d="M724,340C689,328 653,352 653,392L653,815C653,850 679,870 714,864L942,778C969,768 983,745 983,720L983,478C983,450 966,428 942,420Z" />
    </g>
  </svg>
);

export default definePlugin(() => {
  return {
    name: "Twinpad",
    titleView: <div className={staticClasses.Title}>Twinpad</div>,
    content: <Content />,
    icon: <TwinpadMark />,
    onDismount() {
      console.log("Twinpad: panel descargado");
    },
  };
});
