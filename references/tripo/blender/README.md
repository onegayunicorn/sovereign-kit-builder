# Tripo3D Blender Bridge — reference guide

> Entry-point reference only; not a complete installable Blender add-on.

## Supplied add-on metadata

- Name: Tripo Bridge
- Author: Tripo AI
- Version: 1.1.0
- Blender: 4.1.0+
- Location: View3D > Sidebar > Tripo Bridge
- Category: 3D View

## Registration flow

The supplied entry point registers the `i18n`, `core`, and `ui` submodules, configures auto-update resources from `ui.bridge_panel.release_resources`, and attempts to register auto-update. Update-check failure is logged without preventing the base add-on from registering.

Teardown unregisters auto-update, clears its resource callback, and explicitly unregisters nested modules in reverse order.

## Installation

Install the complete official add-on package through Blender's Preferences > Add-ons workflow. Do not install the single reference `bridge_init.py` file as though it were the full add-on; its relative imports require the official package structure.

## Tutorial

See [Tripo DCC Bridge for Blender](https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-blender) and the [guide hub](https://www.tripo3d.ai/blog/tripo-dcc-bridge-guide-hub).
