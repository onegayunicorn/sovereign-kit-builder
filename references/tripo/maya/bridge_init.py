"""Tripo3D Maya Bridge entry-point reference (supplied source).

REFERENCE ONLY: relative imports require the complete official package.
This file is not represented as a complete installable plugin.
"""

from .core import task
from .core.status_manager import status
from .ui import panel
from .utils.logger import logger
from .utils import version_compat
from .i18n import tr

__version__ = "1.0.2"
__author__ = "Tripo3D"


def register():
    """Start the bridge: launch WS server, show UI panel."""
    logger.info(
        f"Tripo3D Maya Bridge v{__version__} — registering… "
        f"[{version_compat.describe()}]"
    )
    try:
        task.register()
    except Exception as e:
        logger.error(f"Failed to start TaskManager (non-fatal): {e}")
        detail = str(e) or type(e).__name__
        status.set_server_error(tr("server_failed", error=detail[:60]))
    try:
        panel.register()
    except Exception as e:
        logger.warning(f"Panel registration failed (non-fatal): {e}")
    logger.info("Tripo3D Maya Bridge registered successfully.")


def unregister():
    """Stop the bridge: hide UI, stop server."""
    logger.info("Tripo3D Maya Bridge — unregistering…")
    try:
        panel.unregister()
    except Exception as e:
        logger.warning(f"Panel unregistration error (non-fatal): {e}")
    try:
        task.unregister()
    except Exception as e:
        logger.error(f"TaskManager unregistration error: {e}")
    logger.info("Tripo3D Maya Bridge unregistered.")
