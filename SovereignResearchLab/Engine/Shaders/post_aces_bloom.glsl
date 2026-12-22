#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_colorTexture;
uniform sampler2D u_bloomTexture;
uniform float u_bloomStrength;
uniform float u_vignetteStrength;
vec3 ACESFilm(vec3 x) {
  const float a=2.51; const float b=0.03; const float c=2.43; const float d=0.59; const float e=0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0);
}
void main() {
  vec3 hdr=texture(u_colorTexture,vUv).rgb+texture(u_bloomTexture,vUv).rgb*u_bloomStrength;
  vec2 centered=vUv*2.0-1.0;
  float vignette=1.0-u_vignetteStrength*smoothstep(0.25,1.55,dot(centered,centered));
  vec3 mapped=ACESFilm(hdr*vignette);
  fragColor=vec4(pow(max(mapped,vec3(0.0)),vec3(1.0/2.2)),1.0);
}