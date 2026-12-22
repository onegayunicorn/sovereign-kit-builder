# Print production

The STL files are scaled to the requested target height in millimetres. JSON reports are topology preflight only: they do not certify wall thickness, self-intersections, supports, or printer compatibility.

## Generate G-code externally
Install PrusaSlicer, review Printing/slicer_profile.ini for your printer, then run:

    python tools/slice_with_prusa.py Printing/humanoid_researcher.stl

Or pass --slicer /full/path/to/prusa-slicer and --output Printing/model.gcode. Inspect the resulting toolpaths in the slicer before printing. Multi-part researcher/lab assets may require separate printing and assembly; disconnected parts are reported for review.
