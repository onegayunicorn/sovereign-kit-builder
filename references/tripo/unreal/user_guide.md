# Tripo3D UE Bridge User Guide — supplied reference

Official tutorial: https://www.tripo3d.ai/blog/tripo-dcc-bridge-for-ue

## 1. Choose the correct version

Select the plugin package matching the Unreal Engine minor version: UE 5.4, UE 5.5, UE 5.6, UE 5.7, or UE 5.8. Do not mix plugin binaries built for different versions. If unsure, choose the package exactly matching the project.

## 2. Where to place the plugin

Extract the plugin folder into the project's `Plugins` directory, creating it if necessary:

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

## 3. Prebuilt version

Place the correct plugin in `Plugins`, open the `.uproject`, choose **Yes** if Unreal asks to rebuild modules, and wait for Unreal or Visual Studio to finish compiling.

## 4. Build from source

Install the matching Unreal Engine, Visual Studio 2022, Desktop development with C++, Game development with C++, and Windows SDK.

The source distribution should contain `Tripo3DUEBridge.uplugin`, `Config`, `Content`, `ThirdParty`, `Resources`, and `Source`.

1. Place the plugin in `Plugins/Tripo3d_UE_Bridge`.
2. Right-click the `.uproject` and select **Generate Visual Studio project files**.
3. Open the generated `.sln` in Visual Studio.
4. Select **Development Editor** and **Win64**.
5. Set the Unreal project as startup project.
6. Build the solution.

## 5. Imported asset structure

```text
Content/
  TripoModels/
    Materials/
      M_Tripo_PBR_Master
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

## 6. Common issues

If the plugin does not appear, verify the `Plugins` location, root `.uplugin`, and exact engine-version match. If compilation fails, verify the engine match, Visual Studio C++ toolchain, Windows SDK, and complete `Source` and `ThirdParty` folders.
