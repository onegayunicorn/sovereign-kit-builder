# Tripo3D Unreal Engine Bridge — reference guide

> Setup reference only. No Unreal plugin binary or C++ module was supplied.

## Choose the exact version

Use the plugin package matching the project's Unreal minor version: UE 5.4, 5.5, 5.6, 5.7, or 5.8. Do not mix binaries built for different engine versions.

## Place the plugin

Extract the complete official plugin into the project's `Plugins` directory. If needed, create that directory first.

```text
YourProject/
  Plugins/
    Tripo3DUEBridge-UE5.7-Win64/
      Tripo3DUEBridge.uplugin
      Source/
      Config/
      Content/
      ThirdParty/
      Resources/
```

## Prebuilt package

Open the `.uproject`. If Unreal asks to rebuild modules, choose **Yes** and wait for compilation.

## Source build requirements

- Matching Unreal Engine version
- Visual Studio 2022
- Desktop development with C++
- Game development with C++
- Windows SDK

The source distribution should contain `Tripo3DUEBridge.uplugin`, `Config`, `Content`, `ThirdParty`, `Resources`, and `Source`.

1. Place it in `Plugins/Tripo3d_UE_Bridge`.
2. Right-click the `.uproject` and choose **Generate Visual Studio project files**.
3. Open the generated `.sln`.
4. Select **Development Editor** and **Win64**.
5. Set the Unreal project as startup project and build.

## Imported asset structure

```text
Content/TripoModels/
  Materials/M_Tripo_PBR_Master
  YourModelName/
    YourModelName
    YourModelName_Mat
    Textures/
      YourModelName_basecolor
      YourModelName_normal
      YourModelName_roughness
      YourModelName_metallic
    Animations/
```

## Common issues

If the plugin does not appear, verify its location, `.uplugin` file, and exact engine-version match. If compilation fails, verify Visual Studio, C++ workloads, Windows SDK, and that `Source` and `ThirdParty` are complete.

Official tutorial: [Tripo DCC Bridge for UE](https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-ue).
