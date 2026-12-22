# Unity WebGL Cube

A rotating checker-textured cube, ground plane, camera, and directional light. Uses supported C#, not deprecated UnityScript.

## Build
1. Install Unity 2022.3 LTS with the WebGL Build Support module.
2. Open this folder as a Unity project and let URP/package resolution finish.
3. Create Assets/Scenes if it does not exist.
4. Run **Sovereign → Build WebGL Scene**. The editor creates the scene and builds to Build/WebGL.
5. Serve Build/WebGL over HTTP, for example: npx serve Build/WebGL.

For manual editing, create a scene with the cube, plane, light, and camera, attach RotateCube.cs to the cube, then use File → Build Settings → WebGL → Build.

The shader is procedural and all generated art is CC0; see Assets/README.md.
