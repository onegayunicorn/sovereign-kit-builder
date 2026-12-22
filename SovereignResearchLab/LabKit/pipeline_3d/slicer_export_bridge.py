"""Generate a slicer profile JSON next to an STL for PrusaSlicer/Bambu/Cura."""
import json, os, sys

def profile(layer_height=0.2, infill=20, nozzle=215, bed=60):
    return {
        "layer_height_mm": layer_height,
        "first_layer_height_mm": 0.28,
        "perimeters": 3,
        "infill_density_percent": infill,
        "infill_pattern": "gyroid",
        "nozzle_temperature_c": nozzle,
        "bed_temperature_c": bed,
        "supports": "tree",
        "note": "Starting profile only; tune for your printer and filament, then re-slice.",
    }

def main():
    if len(sys.argv) < 2:
        print("Usage: python slicer_export_bridge.py <model.stl> [outdir]")
        return
    outdir = sys.argv[2] if len(sys.argv) > 2 else "dist/print_bundles"
    os.makedirs(outdir, exist_ok=True)
    base = os.path.splitext(os.path.basename(sys.argv[1]))[0]
    path = os.path.join(outdir, base + "_slice_profile.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(profile(), fh, indent=2)
    print("Profile written to", path)

if __name__ == "__main__":
    main()
