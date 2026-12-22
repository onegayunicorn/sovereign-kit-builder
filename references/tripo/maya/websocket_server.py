"""Tripo3D Maya WebSocket server — abridged supplied-source reference.

REFERENCE ONLY. Requires the official package's constants, status manager,
FileTransferManager, model loader cache, logger, version compatibility, and i18n.
The complete original is approximately 600 lines; this excerpt preserves the
important protocol and lifecycle behavior without claiming to be a drop-in file.
"""

import asyncio
import json
import threading
import time
import traceback
import uuid
from typing import Optional

from ..lib.websockets.asyncio.server import serve
from ..lib.websockets.exceptions import ConnectionClosed
from ..utils.logger import logger
from ..utils import version_compat
from ..i18n import tr
from .constants import WS_HOST, WS_PORT, ws_address, ws_url
from .status_manager import status
from .file_transfer import FileTransferManager
from .model_loader import _tripo_cache_dir


class Server:
    """One-client Maya WebSocket server with chunked file transfer."""

    _host = WS_HOST
    _port = WS_PORT
    _server = None
    _PORT_RETRY_INTERVAL = 3.0

    def __init__(self, port: Optional[int] = None):
        self.host = self._host
        self.port = port if port is not None else self._port
        self._sockets = {}
        self._handlers = {}
        self._binary_handlers = {}
        self.stop_event: Optional[asyncio.Event] = None
        self._stop_requested = threading.Event()
        self._transfer_manager: Optional[FileTransferManager] = None
        self._client_info = {}
        self._last_ping_time = {}
        self._heartbeat_timeout = 30
        self._heartbeat_task: Optional[asyncio.Task] = None
        self.loop: Optional[asyncio.AbstractEventLoop] = None
        self.on_file_ready = None
        self.reg_handler("_default", self._default)
        self.reg_handler("ping", self._ping)
        self.reg_handler("handshake", self._handshake)
        self.reg_binary_handler("file_transfer", self._handle_file_transfer_blob)

    def reg_handler(self, event_type: str, handler):
        self._handlers[event_type] = handler

    def reg_binary_handler(self, event_type: str, handler):
        self._binary_handlers[event_type] = handler

    def run(self):
        """Run in a dedicated daemon thread with its own asyncio event loop."""
        if self._stop_requested.is_set():
            return
        self.loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self.loop)
        fatal_message = None
        try:
            self.loop.run_until_complete(self._main())
        except Exception as e:
            detail = str(e) or type(e).__name__
            fatal_message = tr("server_failed", error=detail[:60])
            logger.error(f"Event loop error: {e}")
            status.set_log(fatal_message)
        finally:
            try:
                if self.loop is not None and not self.loop.is_closed():
                    self.loop.close()
            except Exception as e:
                logger.error(f"Error closing event loop: {e}")
            if fatal_message is not None:
                status.set_server_error(fatal_message)
                status.set_disconnected()
            elif not status.server_error:
                status.set_disconnected()

    def _direct_close(self):
        """Thread-safe, non-blocking shutdown request."""
        self._stop_requested.set()
        loop = self.loop
        if loop is None or loop.is_closed():
            return
        try:
            if self.stop_event is not None:
                asyncio.run_coroutine_threadsafe(self._graceful_shutdown(), loop)
            else:
                loop.call_soon_threadsafe(self._stop_requested.set)
        except Exception as e:
            logger.error(f"Error requesting shutdown: {e}")

    async def _graceful_shutdown(self):
        for sid, ws in list(self._sockets.items()):
            try:
                await asyncio.wait_for(ws.close(1001, "Server shutting down"), timeout=2.0)
            except Exception as e:
                logger.debug(f"Error closing socket {sid}: {e}")
        self._sockets.clear()
        self._last_ping_time.clear()
        self._client_info.clear()
        if self.stop_event:
            self.stop_event.set()

    def _schedule_status(self, message: str):
        status.set_log(message)

    async def _main(self):
        self.stop_event = asyncio.Event()
        if self._stop_requested.is_set():
            self.stop_event.set()
        announced_port_conflict = False
        while not self.stop_event.is_set() and not self._stop_requested.is_set():
            bound = False
            try:
                async with serve(self.handle, self.host, self.port, max_size=None) as server:
                    bound = True
                    Server._server = server
                    status.server_address = ws_address(self.host, self.port)
                    status.set_listening()
                    logger.info(f"WebSocket server running on {ws_url(self.host, self.port)}")
                    self._schedule_status(f"Server running on port: {self.port}")
                    self._heartbeat_task = asyncio.create_task(self._check_heartbeat())
                    await self.stop_event.wait()
                    if self._heartbeat_task:
                        self._heartbeat_task.cancel()
                        try:
                            await self._heartbeat_task
                        except asyncio.CancelledError:
                            pass
                    pending = [task for task in asyncio.all_tasks(self.loop) if not task.done()]
                    for task in pending:
                        task.cancel()
                    if pending:
                        try:
                            await asyncio.wait(pending, timeout=2.0)
                        except asyncio.CancelledError:
                            pass
                break
            except OSError as e:
                if bound or not self._is_port_in_use_error(e):
                    raise
                if self._stop_requested.is_set():
                    break
                err = tr("port_in_use", port=self.port)
                status.set_server_error(err)
                if not announced_port_conflict:
                    announced_port_conflict = True
                    self._schedule_status(err)
                    logger.warning(f"Port {self.port} in use; retrying")
                try:
                    await asyncio.wait_for(self.stop_event.wait(), timeout=self._PORT_RETRY_INTERVAL)
                except asyncio.TimeoutError:
                    pass

    @staticmethod
    def _is_port_in_use_error(e: BaseException) -> bool:
        errno = getattr(e, "errno", None)
        if errno in (10048, 48, 98):
            return True
        message = str(e).lower()
        return "10048" in message or "address already in use" in message

    async def handle(self, websocket, path=None):
        sid = str(uuid.uuid4())
        client_id = id(websocket)
        if self._sockets:
            old = list(self._sockets.items())
            self._sockets.clear()
            for old_sid, old_ws in old:
                try:
                    self._last_ping_time.pop(id(old_ws), None)
                    await old_ws.close(1000, "New client connected")
                except Exception as e:
                    logger.warning(f"Error closing old socket {old_sid}: {e}")
        self._sockets[sid] = websocket
        self._last_ping_time[client_id] = time.time()
        try:
            client_ip = websocket.remote_address[0] if websocket.remote_address else "Unknown"
            status.set_connected(f"{client_ip} ({sid[:8]})")
            status.set_log("Client connected successfully.")
        except Exception as e:
            logger.warning(f"Failed to set connected status: {e}")
        try:
            async for message in websocket:
                try:
                    data_bytes = message if isinstance(message, (bytes, bytearray)) else message.encode("utf-8")
                    json_end = self._find_json_end(data_bytes)
                    if json_end == -1:
                        logger.error("No valid JSON header in received message")
                        continue
                    parsed = json.loads(data_bytes[:json_end].decode("utf-8"))
                    msg_type = parsed.get("type", "_default")
                    if msg_type in self._binary_handlers:
                        await self._binary_handlers[msg_type](websocket, data_bytes)
                    else:
                        if msg_type != "ping":
                            status.set_log(f"Received: {msg_type}")
                        await self._handlers.get(msg_type, self._default)(websocket, parsed)
                except (ConnectionClosed, asyncio.CancelledError):
                    raise
                except Exception as e:
                    logger.error(f"Message handling error [{sid}]: {type(e).__name__}: {e}")
                    traceback.print_exc()
            status.set_listening()
            status.set_log("Client closed connection")
        except ConnectionClosed as e:
            reason_map = {1000: "Normal closure", 1001: "Going away", 1006: "Abnormal closure (network issue)"}
            reason = reason_map.get(e.code, f"Code {e.code}: {e.reason or 'no reason'}")
            logger.info(f"Client {sid} disconnected: {reason}")
            status.set_listening()
            status.set_log(f"Disconnected: {reason}")
        except Exception as e:
            logger.error(f"WebSocket error for {sid}: {e}")
            traceback.print_exc()
            status.set_listening()
            status.set_log(f"Connection error: {str(e)[:60]}")
        finally:
            self._sockets.pop(sid, None)
            self._client_info.pop(client_id, None)
            self._last_ping_time.pop(client_id, None)
            if not self._sockets:
                status.set_listening()

    async def _handshake(self, websocket, event: dict):
        payload = event.get("payload", {})
        client_name = payload.get("clientName", "Unknown")
        self._client_info[id(websocket)] = {
            "clientName": client_name,
            "protocolVersion": payload.get("protocolVersion", "1.0.0"),
        }
        try:
            import maya.cmds as cmds
            maya_ver = cmds.about(version=True)
        except Exception:
            year = version_compat.maya_year()
            maya_ver = str(year) if year else "unknown"
        try:
            from .. import __version__ as plugin_version
        except Exception:
            plugin_version = "unknown"
        response = {
            "type": "handshake_ack",
            "payload": {
                "success": True,
                "clientName": "maya",
                "dccVersion": str(maya_ver),
                "pluginVersion": plugin_version,
                "protocolVersion": "1.0.0",
            },
        }
        if await self._safe_send(websocket, response, "handshake_ack"):
            status.set_log(f"Connected: {client_name}")

    async def _ping(self, websocket, event: dict):
        self._last_ping_time[id(websocket)] = time.time()
        await self._safe_send(websocket, {"type": "pong"}, "pong")

    async def _default(self, websocket, message: dict):
        logger.warning(f"Unhandled message type: {message.get('type')}")
        await self._safe_send(websocket, {"type": "default", "data": message}, "default")

    async def _check_heartbeat(self):
        while not self.stop_event.is_set():
            try:
                await asyncio.sleep(5)
                current = time.time()
                timed_out = []
                for sid, ws in list(self._sockets.items()):
                    last = self._last_ping_time.get(id(ws))
                    if last is None:
                        continue
                    elapsed = current - last
                    if elapsed > self._heartbeat_timeout:
                        timed_out.append((sid, ws, elapsed))
                for sid, ws, elapsed in timed_out:
                    try:
                        await ws.close(1001, "Heartbeat timeout")
                    except Exception:
                        pass
                    finally:
                        self._sockets.pop(sid, None)
                        self._last_ping_time.pop(id(ws), None)
                        self._client_info.pop(id(ws), None)
                if timed_out and not self._sockets:
                    status.set_listening()
                    status.set_log("Client disconnected (heartbeat timeout)")
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Heartbeat check error: {e}")

    async def _handle_file_transfer_blob(self, websocket, data: bytes):
        try:
            json_end = self._find_json_end(data)
            if json_end == -1:
                await self._send_transfer_error(websocket, None, 0, 1001, "Invalid blob: JSON not found")
                return
            metadata = json.loads(data[:json_end].decode("utf-8"))
            payload = metadata.get("payload", {})
            file_type = payload.get("fileType")
            file_id = payload.get("fileId")
            file_name = payload.get("fileName")
            chunk_total = payload.get("chunkTotal")
            chunk_index = payload.get("chunkIndex")
            blob_data = data[json_end:]
            if self._transfer_manager is None:
                self._transfer_manager = FileTransferManager()
            session = self._transfer_manager.get_or_create_session(file_id, chunk_total, file_type, file_name)
            session.add_chunk(chunk_index, blob_data)
            await self._send_transfer_ack(websocket, file_id, chunk_index, True)
            received = len(session.chunks)
            status.set_progress(received / chunk_total * 0.7, "receiving")
            status.set_log(f"Receiving {file_name}: {received}/{chunk_total} chunks")
            if session.is_complete():
                await self._finalize_transfer(websocket, session)
        except Exception as e:
            logger.error(f"File transfer error: {type(e).__name__}: {e}")
            traceback.print_exc()
            if isinstance(e, (ConnectionClosed, asyncio.CancelledError)):
                raise

    async def _finalize_transfer(self, websocket, session):
        file_id = session.file_id
        file_name = session.file_name
        file_type = session.file_type
        try:
            status.set_progress(0.7, "extracting")
            assembled = session.assemble()
            from pathlib import Path
            transfer_dir = _tripo_cache_dir() / file_id
            transfer_dir.mkdir(parents=True, exist_ok=True)
            save_name = Path(file_name or file_id).name or file_id
            ext = (file_type or "").lstrip(".").lower()
            if ext and not save_name.lower().endswith(f".{ext}"):
                save_name = f"{save_name}.{ext}"
            file_path = transfer_dir / save_name
            file_path.write_bytes(assembled)
            status.set_progress(0.8, "extracting")
            await self._safe_send(websocket, {
                "type": "file_transfer_complete",
                "payload": {"fileId": file_id, "status": "importing", "message": "File transfer complete, importing model..."},
            }, "file_transfer_complete")
            if self.on_file_ready:
                self.on_file_ready(str(file_path), file_type, file_name, lambda success, msg: self._notify_import_result(websocket, file_id, success, msg))
            self._transfer_manager.remove_session(file_id)
        except Exception as e:
            logger.error(f"Finalize transfer error [{file_id}]: {e}")
            await self._send_transfer_error(websocket, file_id, -1, 1002, str(e))
            self._transfer_manager.remove_session(file_id)

    def _notify_import_result(self, websocket, file_id: str, success: bool, message: str):
        msg = {"type": "import_complete", "payload": {"fileId": file_id, "success": success, "message": message}}
        if self.loop and not self.loop.is_closed():
            asyncio.run_coroutine_threadsafe(self._safe_send(websocket, msg, "import_complete"), self.loop)

    async def _send_transfer_ack(self, websocket, file_id: Optional[str], chunk_index: int, success: bool):
        await self._safe_send(websocket, {"type": "file_transfer_ack", "payload": {"success": success, "fileId": file_id, "fileIndex": chunk_index}}, "file_transfer_ack")

    async def _send_transfer_error(self, websocket, file_id: Optional[str], chunk_index: int, code: int, message: str = ""):
        await self._safe_send(websocket, {"type": "file_transfer_ack", "payload": {"success": False, "fileId": file_id, "fileIndex": chunk_index, "code": code}}, "file_transfer_error")
        if message:
            logger.error(f"File transfer error {code}: {message}")

    async def _safe_send(self, websocket, message_dict: dict, context: str = "", timeout: float = 5.0) -> bool:
        try:
            if hasattr(websocket, "close_code") and websocket.close_code is not None:
                return False
            await asyncio.wait_for(websocket.send(json.dumps(message_dict)), timeout=timeout)
            return True
        except asyncio.TimeoutError:
            logger.warning(f"Timeout sending {context} (>{timeout}s)")
            return False
        except ConnectionClosed as e:
            logger.debug(f"Connection closed while sending {context}: {e}")
            return False
        except Exception as e:
            logger.warning(f"Failed to send {context}: {e}")
            return False

    @staticmethod
    def _find_json_end(data_bytes: bytes) -> int:
        brace_count = 0
        in_string = False
        escape = False
        for i, byte in enumerate(data_bytes):
            char = chr(byte) if byte < 128 else None
            if char is None:
                continue
            if escape:
                escape = False
                continue
            if char == "\\":
                escape = True
                continue
            if char == '"':
                in_string = not in_string
                continue
            if not in_string:
                if char == "{":
                    brace_count += 1
                elif char == "}":
                    brace_count -= 1
                    if brace_count == 0:
                        return i + 1
        return -1
