"""Slice STL files with an installed PrusaSlicer CLI; no browser G-code claims."""
from pathlib import Path
import argparse
import shutil
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("stl", type=Path)
parser.add_argument("--slicer", default="prusa-slicer")
parser.add_argument("--profile", type=Path, default=Path("Printing/slicer_profile.ini"))
parser.add_argument("--output", type=Path)
args = parser.parse_args()
executable = shutil.which(args.slicer)
if not executable:
    raise SystemExit("PrusaSlicer was not found. Install it or pass --slicer /full/path/to/prusa-slicer.")
output = args.output or args.stl.with_suffix(".gcode")
command = [executable, "--export-gcode", "--load", str(args.profile), "--output", str(output), str(args.stl)]
print("Running:", " ".join(command))
subprocess.run(command, check=True)
print("G-code written to", output)
print("Preview toolpaths and confirm printer, temperatures, supports, and bed size before printing.")
