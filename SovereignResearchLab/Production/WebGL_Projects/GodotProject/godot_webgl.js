// Optional host integration. Godot's standard Web export needs no custom glue.
window.sovereignGodot = {
  focusCanvas() { document.querySelector('#canvas')?.focus(); },
};
