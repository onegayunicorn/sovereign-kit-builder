# Tripo Bridge entry-point reference (supplied source).
# REFERENCE ONLY: install the complete official add-on package, not this file alone.

bl_info = {
    "name": "Tripo Bridge",
    "author": "Tripo AI",
    "version": (1, 1, 0),
    "blender": (4, 1, 0),
    "location": "View3D > Sidebar > Tripo Bridge",
    "description": "AI-Powered 3D Model Generation Addon",
    "category": "3D View",
    "doc_url": "https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-blender",
}

import bpy
from .core.logger import logger

modules = ["i18n", "core", "ui"]
reg, unreg = bpy.utils.register_submodule_factory(__package__, modules)


def register():
    logger.debug(f"{bl_info['name']}: register")
    reg()
    from .core import auto_update
    from .ui import bridge_panel
    auto_update.configure_resources(bridge_panel.release_resources)
    try:
        auto_update.register()
    except Exception as exc:
        logger.info("[TripoUpdate] check failed: %s", exc)


def unregister():
    from .core import auto_update
    auto_update.unregister()
    auto_update.configure_resources(None)
    logger.debug(f"{bl_info['name']}: unregister")
    import sys
    for module_name in reversed(modules):
        full_name = f"{__package__}.{module_name}"
        if full_name in sys.modules:
            try:
                mod = sys.modules[full_name]
                if hasattr(mod, "unregister"):
                    mod.unregister()
            except Exception as e:
                logger.debug(f"Error unregistering {module_name}: {e}")
