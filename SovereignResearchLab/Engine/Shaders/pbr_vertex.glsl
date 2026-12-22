#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aTangent;
layout(location = 3) in vec2 aTexcoord;
layout(location = 4) in vec3 aOffset;
layout(location = 5) in vec3 aScale;
layout(location = 6) in vec3 aBaseColor;
layout(location = 7) in vec2 aMaterial;
layout(location = 8) in float aRotation;
layout(location = 9) in vec3 aPreviousOffset;
uniform mat4 u_view;
uniform mat4 u_viewProjection;
uniform mat4 u_previousViewProjection;
uniform vec2 u_jitter;
uniform vec2 u_previousJitter;
out vec3 vWorldPosition;
out vec3 vViewPosition;
out vec3 vNormal;
out mat3 vTBN;
out vec2 vTexcoord;
out vec3 vBaseColor;
out float vRoughness;
out float vMetallic;
out vec2 vMotion;
vec3 rotateY(vec3 value, float angle) {
  float sine = sin(angle);
  float cosine = cos(angle);
  return vec3(cosine * value.x + sine * value.z, value.y, -sine * value.x + cosine * value.z);
}
void main() {
  vec3 localPosition = aPosition * aScale;
  vec3 worldPosition = aOffset + rotateY(localPosition, aRotation);
  vec3 normal = normalize(rotateY(aNormal / max(aScale, vec3(0.001)), aRotation));
  vec3 tangent = normalize(rotateY(aTangent.xyz / max(aScale, vec3(0.001)), aRotation));
  tangent = normalize(tangent - dot(tangent, normal) * normal);
  vec3 bitangent = normalize(cross(normal, tangent)) * aTangent.w;
  vec4 currentClip = u_viewProjection * vec4(worldPosition, 1.0);
  currentClip.xy += u_jitter * currentClip.w;
  vec3 previousWorld = aPreviousOffset + rotateY(localPosition, aRotation);
  vec4 previousClip = u_previousViewProjection * vec4(previousWorld, 1.0);
  previousClip.xy += u_previousJitter * previousClip.w;
  vMotion = (currentClip.xy / max(currentClip.w, 0.0001) - previousClip.xy / max(previousClip.w, 0.0001)) * 0.5;
  vWorldPosition = worldPosition;
  vViewPosition = (u_view * vec4(worldPosition, 1.0)).xyz;
  vNormal = normal;
  vTBN = mat3(tangent, bitangent, normal);
  vTexcoord = aTexcoord;
  vBaseColor = aBaseColor;
  vRoughness = aMaterial.x;
  vMetallic = aMaterial.y;
  gl_Position = currentClip;
}