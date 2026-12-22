# Three.js WebGL Cube

## Run
1. Install Node.js 20 or newer.
2. Run npm install.
3. Run npm start and open the local URL shown by webpack-dev-server.

## Production build
Run npm run build, then serve dist with any static HTTP server, for example npx serve dist.

Three.js and OrbitControls are bundled locally by webpack. The checker texture and all geometry are generated in src/main.js; no remote art assets are required.
