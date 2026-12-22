#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_positionTexture;
uniform sampler2D u_normalTexture;
uniform sampler2D u_noiseTexture;
uniform vec3 u_kernel[16];
uniform vec2 u_texelSize;
uniform vec2 u_noiseScale;
uniform float u_radius;
uniform float u_worldRadius;
uniform float u_bias;
uniform float u_strength;
uniform bool u_floatPosition;
vec3 unpackNormal(vec3 packed) { return normalize(packed * 2.0 - 1.0); }
void main() {
  vec4 centerRaw = texture(u_positionTexture, vUv);
  if (centerRaw.a <= 0.0) { fragColor = vec4(1.0); return; }
  vec3 centerPosition = u_floatPosition ? centerRaw.xyz : vec3(centerRaw.r * 128.0 - 64.0, centerRaw.g * 32.0 - 16.0, centerRaw.b * 128.0 - 64.0);
  float centerDepth = u_floatPosition ? centerRaw.a : centerRaw.a * 128.0;
  vec3 normal = unpackNormal(texture(u_normalTexture, vUv).xyz);
  vec2 randomVector = texture(u_noiseTexture, vUv * u_noiseScale).xy * 2.0 - 1.0;
  float angle = atan(randomVector.y, randomVector.x);
  mat2 rotation = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  float occlusion = 0.0;
  for (int i = 0; i < 16; i++) {
    vec2 offset = rotation * u_kernel[i].xy * u_radius * u_texelSize;
    vec4 sampleRaw = texture(u_positionTexture, vUv + offset);
    if (sampleRaw.a <= 0.0) continue;
    vec3 samplePosition = u_floatPosition ? sampleRaw.xyz : vec3(sampleRaw.r * 128.0 - 64.0, sampleRaw.g * 32.0 - 16.0, sampleRaw.b * 128.0 - 64.0);
    float sampleDepth = u_floatPosition ? sampleRaw.a : sampleRaw.a * 128.0;
    float depthDelta = centerDepth - sampleDepth;
    float distanceWeight = 1.0 - smoothstep(u_worldRadius * 0.25, u_worldRadius, abs(depthDelta));
    vec3 worldDelta = samplePosition - centerPosition;
    float facing = max(dot(normal, normalize(worldDelta + vec3(0.0001))), 0.0);
    if (depthDelta > u_bias && distance(worldDelta, vec3(0.0)) < u_worldRadius * 2.0) {
      occlusion += max(0.25, facing) * distanceWeight;
    }
  }
  float ao = clamp(1.0 - (occlusion / 16.0) * u_strength, 0.2, 1.0);
  fragColor = vec4(vec3(ao), 1.0);
}