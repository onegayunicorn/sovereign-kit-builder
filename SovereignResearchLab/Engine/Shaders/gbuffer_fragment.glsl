#version 300 es
precision highp float;
in vec3 vWorldPosition;
in vec3 vViewPosition;
in vec3 vNormal;
in mat3 vTBN;
in vec2 vTexcoord;
in vec3 vBaseColor;
in float vRoughness;
in float vMetallic;
in vec2 vMotion;
uniform sampler2D u_albedoMap;
uniform sampler2D u_normalMap;
uniform sampler2D u_ormMap;
uniform bool u_hasTextures;
uniform bool u_floatPosition;
layout(location = 0) out vec4 outAlbedoRoughness;
layout(location = 1) out vec4 outNormalMetallic;
layout(location = 2) out vec4 outWorldDepth;
layout(location = 3) out vec4 outMotion;
void main() {
  vec4 albedoSample = u_hasTextures ? texture(u_albedoMap, vTexcoord) : vec4(vBaseColor, 1.0);
  vec3 orm = u_hasTextures ? texture(u_ormMap, vTexcoord).rgb : vec3(1.0, vRoughness, vMetallic);
  vec3 normal = normalize(vNormal);
  if (u_hasTextures) {
    vec3 tangentNormal = texture(u_normalMap, vTexcoord).xyz * 2.0 - 1.0;
    normal = normalize(vTBN * tangentNormal);
  }
  vec3 linearAlbedo = pow(max(albedoSample.rgb, vec3(0.0)), vec3(2.2));
  outAlbedoRoughness = vec4(linearAlbedo, clamp(orm.g, 0.04, 1.0));
  outNormalMetallic = vec4(normal * 0.5 + 0.5, clamp(orm.b, 0.0, 1.0));
  if (u_floatPosition) {
    outWorldDepth = vec4(vWorldPosition, max(0.001, -vViewPosition.z));
    outMotion = vec4(vMotion, 0.0, 1.0);
  } else {
    outWorldDepth = vec4(vWorldPosition.x / 128.0 + 0.5, vWorldPosition.y / 32.0 + 0.5, vWorldPosition.z / 128.0 + 0.5, clamp(-vViewPosition.z / 128.0, 0.0, 1.0));
    outMotion = vec4(clamp(vMotion * 0.5 + 0.5, 0.0, 1.0), 0.0, 1.0);
  }
}