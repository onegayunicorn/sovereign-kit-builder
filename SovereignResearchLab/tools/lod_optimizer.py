"""Generate LOD1 and LOD2 GLB variants with gltf-transform."""
import subprocess
from pathlib import Path

TARGETS = (("LOD1", 0.40), ("LOD2", 0.15))

def generate_lods(source_glb: str, output_dir: str) -> list[Path]:
    source = Path(source_glb)
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    created = []
    for tag, ratio in TARGETS:
        destination = output / f"{source.stem}_{tag}.glb"
        subprocess.run(["gltf-transform", "simplify", str(source), str(destination), "--ratio", str(ratio), "--error", "0.001"], check=True)
        created.append(destination)
    return created
