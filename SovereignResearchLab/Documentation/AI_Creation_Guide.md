Open **AI Create** and describe an asset, kit, prop, or sector. Review the parsed brief and editable project context before confirming. The offline provider creates a deterministic contract and renders a live WebGL 2 PBR proxy at the contract dimensions (with an interactive 2D fallback when WebGL 2 is unavailable); it does not claim that a GLB was generated. Add an accepted contract to the catalog and place it in the active scene to include it in the shared recipes and Unity/Godot exports.

### Meshy bridge setup

Keep the Meshy credential on the local daemon, never in the browser. Set `MESHY_API_KEY` in the daemon process environment, start `sovereign-daemon.js` on port 8420, then choose **Meshy via bridge** in the creation workspace. The browser calls only the configured bridge URL. Routes are `POST /api/meshy/dispatch`, `GET /api/meshy/status?taskId=...`, and `POST /api/meshy/download`. Dispatch accepts a prompt, asset ID, category, target triangle count, engine, and brief; status returns provider state/progress/model URL; download writes the GLB under the selected project path.

### Task states

`draft` is awaiting brief review; `staged` is confirmed; `queued`, `running`, and `processing` reflect bridge/provider work; `complete` is a provider success; `needs_review` indicates contract checks need attention; `failed` records an error; `cancelled` stops local tracking (a remote provider job may continue); and `offline_staged` is a deterministic local contract ready for later dispatch. No fake progress or model URL is shown in offline mode.

### First asset walkthrough

1. Enter a short prompt such as “Create a modular sci-fi airlock door for a 2 metre metric grid.”
2. Inspect and edit the brief, physics, LOD targets, placement sockets, and project context.
3. Confirm in offline mode to create a persistent contract, or select Meshy via the secure bridge.
4. Review validation, add the contract to the catalog, place it in the scene, then sync the recipe or download the project ZIP.
5. Run the Unity or Godot build from the Project page.
