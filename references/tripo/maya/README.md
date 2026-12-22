# Tripo3D Maya Bridge — reference guide

> Reference scaffold only. This is not an official Tripo3D installer or a complete plugin. Use the official package for production.

## Supplied compatibility

- Maya 2022+ with Python 3.9+
- PySide2 / PySide6 panel
- FBX, OBJ, and GLB import handoff
- Chunked binary WebSocket transfer
- Host and port come from `core.constants`; this app does not guess them

## Entry-point usage from the supplied source

```python
import sys
sys.path.insert(0, r"<folder containing Tripo3d_Maya_Bridge>")

import Tripo3d_Maya_Bridge as bridge
bridge.register()       # start server + UI
bridge.unregister()     # stop server + UI
```

## Supplied version and startup behavior

The pasted entry point reports version `1.0.2`. Registration starts the task manager and WebSocket server, then opens the panel. Task startup failure is non-fatal so the panel can still show an error. Unregister closes the panel before stopping tasks.

## Server behavior represented in the reference

- One active client; a new client closes older connections.
- Handshake, ping/pong, and a 30-second heartbeat timeout.
- Automatic bind retries every three seconds when the port is occupied.
- JSON header plus binary chunk frames.
- ACK before final assembly; assembled files go to a cache directory.
- Client-supplied paths are reduced to a safe base name.
- File-type extension is appended when missing.
- Completed files are handed to the Maya main thread through `on_file_ready`.
- Import result is sent back as `import_complete`.

## Required official modules

A working plugin also needs the official `core.task`, `core.status_manager`, `core.file_transfer`, `core.model_loader`, `ui.panel`, logging, version compatibility, and i18n modules. Those implementations were not fully included in the paste and are not fabricated here.

## Tutorial

See the [Tripo DCC Bridge Guide Hub](https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub).
