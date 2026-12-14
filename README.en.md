# Twinpad — Decky Loader plugin

<p align="center">
  <a href="README.md">Español</a> |
  <b>English</b>
</p>

Twinpad panel in the Steam Quick Access Menu (Steam Deck / SteamOS). It shows
**the same as the PC Server's local page** (SPEC-010) and lets you operate it
without leaving Game Mode.

Current status: **0.5.0**. The panel is bilingual (Spanish and English), each
release ZIP declares the tag version, and the virtual controller switch shares
its state with the local page and the server tray.

## What it does

- Current pairing QR, with an `mm:ss` countdown until it renews.
- "Regenerate QR": rotates the token at once (`GET /qr/rotate`).
- Copyable pairing URI with one button.
- Status: active sessions, compatible games and the Plugin's video config.
- "Virtual controller (DualSense)": turns the server's virtual HID on and off,
  with the same state and preference as the local page and the tray (CR-132).
- "Stop server" (graceful stop) and "Start server".
- "Start server at boot" (XDG autostart).

## Install

### From a release

1. Download the ZIP from <https://github.com/Kanin-020/decky-twinpad/releases/latest>.
2. Install it with Decky Loader (**Settings → Decky → Install plugin from file**)
   or copy its contents into `~/homebrew/plugins/twinpad`.
3. Reload Decky (**Settings → Decky → Reload**). The plugin shows up as
   **Twinpad** in the Quick Access Menu.

The version in the ZIP is the release tag: the workflow stamps it into
`package.json` while packaging, so the plugin manager and DeckyHub see the same
version as the tag.

### From source

With Decky in developer mode:

```bash
pnpm install
pnpm run build          # writes dist/index.js

cp -r . ~/homebrew/plugins/twinpad
```

Then reload Decky.

## Languages

The panel speaks Spanish and English. The strings live in `src/i18n.ts` and the
language is picked once at load time from the Steam client locale
(`navigator.language`): if it starts with `es`, Spanish; otherwise English.
Backend errors (`main.py`) reach the panel with a `code` field that gets
translated; the `error` field stays as the fallback text and is used by errors
coming from the PC Server.

## Why there is no new channel

The plugin defines **no** protocol of its own: it consumes the local surface
already contracted at `127.0.0.1:8430` — `GET /`, `GET /qr`, `GET /qr/rotate`,
`GET /stop` and `POST /virtual-pad` (SPEC-010 §4–§5). The backend only adds what
belongs to the host: launching the server process when it is not running and
toggling the same XDG autostart entry that `server/src/autostart.rs` installs.

The server must run **on the same device** as Decky: the management page is
loopback-only and is not served to the LAN.

## Host environment variables

| Variable | Use |
|---|---|
| `TWINPAD_LOCAL_PORT` | Local interface port (8430 by default). |
| `TWINPAD_SERVER_BIN` | Explicit path to the `twinpad-server` binary for "Start server". Without it, the path the server publishes in `~/.local/share/twinpad/server-path` at startup is used, then `$APPIMAGE`, `PATH` and `~/twinpad/target/release/`. |

## Screenshots

The Quick Access Menu shot is still missing. Its name and what it must show are
in [`docs/assets/screenshots`](../../docs/assets/screenshots/README.md)
(`decky-panel.png`).

## Known limits

- **Autostart in Game Mode:** the XDG entry `autostart/twinpad-server.desktop`
  works in Desktop Mode; in Game Mode SteamOS does not run XDG autostart. Getting
  it to start in Game Mode needs a product decision (a user systemd unit or a hook
  in Decky's own startup) — it is not implemented today.
- **Status from HTML:** sessions, games and video exist only in `GET /` (there is
  no JSON endpoint). The backend anchors the labels that TEST-0135 fixes and, if
  the render changes, shows "—" instead of breaking the panel. A JSON
  `GET /status` would be the clean fix, but it is a new contract (needs a
  CR/SPEC).
- **No audio, camera or camera QR** in the panel: they are not part of the
  server's local surface.
- **Traceability:** the plugin follows SPEC-010; the virtual controller switch is
  covered by CR-132 and TEST-0231. The Python test lives in
  `tests/test_virtual_pad.py` and the rest of the panel still has no harness of
  its own; the physical QAM interaction needs a test bench.

## Credits

Derived from `decky-plugin-template` (BSD-3-Clause, see `LICENSE`).
