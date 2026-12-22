# Tripo3D Godot Bridge — reference guide

> GDScript reference scaffold only. It needs the official protocol constants, message factory, log helper, and file-transfer manager.

## Supplied implementation

- Godot 4 `TCPServer` and `WebSocketPeer`
- `@tool`, extends `RefCounted`
- `start()`, `stop()`, and per-frame `poll()`
- 8 MiB inbound and 1 MiB outbound WebSocket buffers
- Handshake acknowledgement on the first OPEN poll
- Text and binary ping handling
- JSON-header + binary-chunk file transfer
- Transfer progress, ACK, completion, and import-result signals

## Integration contract

Call `start()` after the plugin is ready. Call `poll()` every frame from the plugin `_process()`. Consume `file_transfer_completed`, assemble/take the completed session, perform the import on the appropriate thread, then call `send_import_result(file_id, success, message)`.

`SERVER_HOST`, `SERVER_PORT`, message constants, `MessageTypes`, `FileTransferManager`, and `LogHelper` must come from the complete official add-on. Their implementations were not included in the paste.

## Tutorial

See the [Tripo DCC Bridge Guide Hub](https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub).
