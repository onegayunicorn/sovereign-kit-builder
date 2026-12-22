"""Pack Metallic, AO, and Roughness channels into a Unity-compatible ORM map."""
from pathlib import Path
from PIL import Image

def pack(metallic: Path, ao: Path, roughness: Path, output: Path) -> None:
    base = Image.open(metallic).convert("L") if metallic.exists() else Image.new("L", (1024, 1024), 0)
    ambient = Image.open(ao).convert("L") if ao.exists() else Image.new("L", base.size, 255)
    smoothness = Image.eval(Image.open(roughness).convert("L"), lambda value: 255 - value) if roughness.exists() else Image.new("L", base.size, 128)
    Image.merge("RGBA", (base, ambient, Image.new("L", base.size, 0), smoothness)).save(output, "PNG")

if __name__ == "__main__":
    print("Pass source maps and an output path to pack a mask texture.")
