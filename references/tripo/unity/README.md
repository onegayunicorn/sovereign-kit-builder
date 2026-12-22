# Tripo3D Unity Bridge — reference guide

> C# reference scaffold only; not an official Unity package.

## Installation from the supplied guide

1. Use Unity 2021.3 or later.
2. Open **Window > Package Manager**.
3. Click **+ → Add package from disk...**.
4. Select `package.json` inside the complete extracted `Tripo3d_Unity_Bridge` folder.
5. Open **Tools > Tripo3D Bridge** and click **Start Server**.

## Supplied server behavior

- `WebSocketSharpServer` hosts `TripoWebSocketBehavior` at `/`.
- Connection, progress, and file-start events are marshalled with `EditorApplication.delayCall`.
- OPEN sends a handshake acknowledgement containing Unity and protocol versions.
- Text messages handle handshake and ping/pong.
- Binary messages contain a JSON header followed by chunk bytes.
- Chunks are acknowledged and assembled by `FileTransferManager`.
- Completed bytes are removed from the session before main-thread import to prevent duplicate imports.
- `ModelImporter` reports progress and returns success/failure.
- `import_complete` is sent after import.

## Required official dependencies

The complete plugin also needs `ProtocolConstants`, message DTOs, `FileTransferManager`, `ModelImporter`, `LogHelper`, `package.json`, and the websocket-sharp dependency. Those are not fully present in the paste and are not fabricated in this scaffold.

## Tutorials

- [Tripo DCC Bridge Guide Hub](https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub)
- [Tripo help center](https://studio.tripo3d.com/help.html#api)
