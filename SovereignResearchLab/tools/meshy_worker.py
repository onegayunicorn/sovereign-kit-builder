"""Minimal Meshy task worker. Keep API keys in the MESHY_API_KEY environment variable."""
import os
import time
from pathlib import Path
import requests

BASE_URL = "https://api.meshy.ai/openapi/v2"
HEADERS = {"Authorization": f"Bearer {os.environ['MESHY_API_KEY']}", "Content-Type": "application/json"}

def create_task(prompt: str, target_polycount: int = 1500) -> str:
    response = requests.post(f"{BASE_URL}/text-to-3d", headers=HEADERS, json={"prompt": prompt, "art_style": "realistic", "topology": "triangle", "target_polycount": target_polycount, "enable_pbr": True}, timeout=30)
    response.raise_for_status()
    data = response.json()
    return data.get("id") or data.get("result")

def poll_and_download(task_id: str, destination: Path, timeout: int = 600) -> Path:
    started = time.time()
    while time.time() - started < timeout:
        response = requests.get(f"{BASE_URL}/tasks/{task_id}", headers=HEADERS, timeout=30)
        response.raise_for_status()
        data = response.json()
        if data.get("status") == "SUCCEEDED":
            destination.parent.mkdir(parents=True, exist_ok=True)
            artifact = requests.get(data["output"]["model_urls"]["glb"], timeout=120)
            artifact.raise_for_status()
            destination.write_bytes(artifact.content)
            return destination
        if data.get("status") in {"FAILED", "CANCELED"}:
            raise RuntimeError(f"Meshy task stopped: {data.get('status')}")
        time.sleep(15)
    raise TimeoutError(f"Meshy task {task_id} exceeded {timeout} seconds")
