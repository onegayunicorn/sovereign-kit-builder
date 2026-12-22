#version 300 es
precision highp float;
in vec3 v_fragPosition;
in vec3 v_normal;
in vec2 v_texcoord;
in mat3 v_TBN;
uniform vec3 u_cameraPosition;
uniform vec3 u_lightDirection;
uniform vec3 u_lightColor;
uniform float u_lightIntensity;
uniform sampler2D u_albedoMap;
uniform sampler2D u_normalMap;
uniform sampler2D u_ormMap;
uniform sampler2D u_ssaoMap;
uniform bool u_hasTextures;
uniform vec4 u_baseColor;
out vec4 fragColor;
const float PI = 3.14159265359;
float DistributionGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float denominator = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denominator * denominator, 0.0001);
}
float GeometrySchlickGGX(float NdotV, float roughness) {
  float r = roughness + 1.0;
  float k = r * r / 8.0;
  return NdotV / max(NdotV * (1.0 - k) + k, 0.0001);
}
float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
  return GeometrySchlickGGX(max(dot(N, V), 0.0), roughness) * GeometrySchlickGGX(max(dot(N, L), 0.0), roughness);
}
vec3 FresnelSchlick(float cosine, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosine, 0.0, 1.0), 5.0);
}
void main() {
  vec4 albedoSample = u_hasTextures ? texture(u_albedoMap, v_texcoord) : u_baseColor;
  vec3 albedo = pow(max(albedoSample.rgb, vec3(0.0)), vec3(2.2));
  vec3 orm = u_hasTextures ? texture(u_ormMap, v_texcoord).rgb : vec3(1.0, 0.5, 0.2);
  float ao = orm.r;
  float roughness = clamp(orm.g, 0.04, 1.0);
  float metallic = clamp(orm.b, 0.0, 1.0);
  vec2 screenUV = gl_FragCoord.xy / vec2(textureSize(u_ssaoMap, 0));
  ao *= texture(u_ssaoMap, screenUV).r;
  vec3 N = normalize(v_normal);
  if (u_hasTextures) N = normalize(v_TBN * (texture(u_normalMap, v_texcoord).xyz * 2.0 - 1.0));
  vec3 V = normalize(u_cameraPosition - v_fragPosition);
  vec3 L = normalize(-u_lightDirection);
  vec3 H = normalize(V + L);
  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  vec3 F = FresnelSchlick(max(dot(H, V), 0.0), F0);
  float NDF = DistributionGGX(N, H, roughness);
  float G = GeometrySmith(N, V, L, roughness);
  vec3 specular = NDF * G * F / max(4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0), 0.0001);
  vec3 diffuse = (vec3(1.0) - F) * (1.0 - metallic) * albedo / PI;
  vec3 color = vec3(0.035) * albedo * ao + (diffuse + specular) * u_lightColor * u_lightIntensity * max(dot(N, L), 0.0);
  fragColor = vec4(color, 1.0);
}