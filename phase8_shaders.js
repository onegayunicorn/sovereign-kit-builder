export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

export const GBUFFER_VERTEX_SHADER = `#version 300 es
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
}`;

export const GBUFFER_FRAGMENT_SHADER = `#version 300 es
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
}`;

export const PBR_FORWARD_FRAGMENT_SHADER = `#version 300 es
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
}`;

export const SSAO_FRAGMENT_SHADER = `#version 300 es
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
}`;

export const SSAO_BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_sourceTexture;
uniform sampler2D u_positionTexture;
uniform sampler2D u_normalTexture;
uniform vec2 u_texelSize;
uniform vec2 u_direction;
uniform bool u_floatPosition;
void main() {
  vec4 centerPosition = texture(u_positionTexture, vUv);
  float centerDepth = u_floatPosition ? centerPosition.a : centerPosition.a * 128.0;
  vec3 centerNormal = normalize(texture(u_normalTexture, vUv).xyz * 2.0 - 1.0);
  float centerAO = texture(u_sourceTexture, vUv).r;
  float sum = centerAO * 0.40;
  float total = 0.40;
  for (int i = 1; i <= 2; i++) {
    float distanceValue = float(i);
    float baseWeight = i == 1 ? 0.24 : 0.06;
    for (int side = -1; side <= 1; side += 2) {
      vec2 uv = vUv + u_direction * u_texelSize * distanceValue * float(side);
      vec4 samplePosition = texture(u_positionTexture, uv);
      float sampleDepth = u_floatPosition ? samplePosition.a : samplePosition.a * 128.0;
      vec3 sampleNormal = normalize(texture(u_normalTexture, uv).xyz * 2.0 - 1.0);
      float depthWeight = exp(-abs(centerDepth - sampleDepth) * 0.7);
      float normalWeight = pow(max(dot(centerNormal, sampleNormal), 0.0), 8.0);
      float weight = baseWeight * depthWeight * normalWeight;
      sum += texture(u_sourceTexture, uv).r * weight;
      total += weight;
    }
  }
  fragColor = vec4(vec3(sum / max(total, 0.0001)), 1.0);
}`;

export const DEFERRED_LIGHTING_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_albedoTexture;
uniform sampler2D u_normalTexture;
uniform sampler2D u_positionTexture;
uniform sampler2D u_aoTexture;
uniform vec3 u_cameraPosition;
uniform vec3 u_lightDirection;
uniform vec3 u_lightColor;
uniform float u_lightIntensity;
uniform vec3 u_pointPositions[2];
uniform vec3 u_pointColors[2];
uniform bool u_floatPosition;
const float PI = 3.14159265359;
float D_GGX(vec3 N, vec3 H, float r) { float a=r*r; float a2=a*a; float nh=max(dot(N,H),0.0); float d=nh*nh*(a2-1.0)+1.0; return a2/max(PI*d*d,0.0001); }
float G_Schlick(float nv, float r) { float k=(r+1.0)*(r+1.0)/8.0; return nv/max(nv*(1.0-k)+k,0.0001); }
float G_Smith(vec3 N, vec3 V, vec3 L, float r) { return G_Schlick(max(dot(N,V),0.0),r)*G_Schlick(max(dot(N,L),0.0),r); }
vec3 F_Schlick(float hv, vec3 F0) { return F0+(1.0-F0)*pow(clamp(1.0-hv,0.0,1.0),5.0); }
vec3 shadeLight(vec3 N, vec3 V, vec3 L, vec3 radiance, vec3 albedo, float metallic, float roughness) {
  vec3 H=normalize(V+L); vec3 F0=mix(vec3(0.04),albedo,metallic); vec3 F=F_Schlick(max(dot(H,V),0.0),F0);
  float D=D_GGX(N,H,roughness); float G=G_Smith(N,V,L,roughness);
  vec3 specular=(D*G*F)/max(4.0*max(dot(N,V),0.0)*max(dot(N,L),0.0),0.0001);
  vec3 kd=(vec3(1.0)-F)*(1.0-metallic);
  return (kd*albedo/PI+specular)*radiance*max(dot(N,L),0.0);
}
void main() {
  vec4 albedoRoughness=texture(u_albedoTexture,vUv);
  if (albedoRoughness.a <= 0.0) { fragColor=vec4(0.015,0.025,0.035,1.0); return; }
  vec4 normalMetallic=texture(u_normalTexture,vUv);
  vec4 positionDepth=texture(u_positionTexture,vUv);
  vec3 worldPosition=u_floatPosition?positionDepth.xyz:vec3(positionDepth.r*128.0-64.0,positionDepth.g*32.0-16.0,positionDepth.b*128.0-64.0);
  vec3 albedo=albedoRoughness.rgb;
  float roughness=clamp(albedoRoughness.a,0.04,1.0);
  float metallic=clamp(normalMetallic.a,0.0,1.0);
  float ao=texture(u_aoTexture,vUv).r;
  vec3 N=normalize(normalMetallic.rgb*2.0-1.0);
  vec3 V=normalize(u_cameraPosition-worldPosition);
  vec3 L=normalize(-u_lightDirection);
  vec3 color=vec3(0.035)*albedo*ao+shadeLight(N,V,L,u_lightColor*u_lightIntensity,albedo,metallic,roughness);
  for(int i=0;i<2;i++) {
    vec3 delta=u_pointPositions[i]-positionDepth.xyz;
    float distanceToLight=max(length(delta),0.01);
    float attenuation=1.0/(1.0+0.12*distanceToLight+0.035*distanceToLight*distanceToLight);
    color+=shadeLight(N,V,normalize(delta),u_pointColors[i]*attenuation,albedo,metallic,roughness);
  }
  fragColor=vec4(color,1.0);
}`;

export const BLOOM_EXTRACT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_sourceTexture;
uniform float u_threshold;
void main() {
  vec3 color=texture(u_sourceTexture,vUv).rgb;
  float brightness=max(max(color.r,color.g),color.b);
  fragColor=vec4(color*max(brightness-u_threshold,0.0)/max(brightness,0.0001),1.0);
}`;

export const BLOOM_BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_sourceTexture;
uniform vec2 u_texelSize;
uniform vec2 u_direction;
void main() {
  vec3 color=texture(u_sourceTexture,vUv).rgb*0.227027;
  color+=texture(u_sourceTexture,vUv+u_direction*u_texelSize*1.384615).rgb*0.316216;
  color+=texture(u_sourceTexture,vUv-u_direction*u_texelSize*1.384615).rgb*0.316216;
  color+=texture(u_sourceTexture,vUv+u_direction*u_texelSize*3.230769).rgb*0.070270;
  color+=texture(u_sourceTexture,vUv-u_direction*u_texelSize*3.230769).rgb*0.070270;
  fragColor=vec4(color,1.0);
}`;

export const POST_ACES_BLOOM_FRAGMENT_SHADER = `#version 300 es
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
}`;

export const FXAA_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_colorTexture;
uniform vec2 u_texelSize;
#define FXAA_SPAN_MAX 8.0
#define FXAA_REDUCE_MUL (1.0/8.0)
#define FXAA_REDUCE_MIN (1.0/128.0)
void main() {
  vec3 nw=texture(u_colorTexture,vUv+vec2(-1.0,-1.0)*u_texelSize).rgb;
  vec3 ne=texture(u_colorTexture,vUv+vec2(1.0,-1.0)*u_texelSize).rgb;
  vec3 sw=texture(u_colorTexture,vUv+vec2(-1.0,1.0)*u_texelSize).rgb;
  vec3 se=texture(u_colorTexture,vUv+vec2(1.0,1.0)*u_texelSize).rgb;
  vec3 center=texture(u_colorTexture,vUv).rgb;
  vec3 luma=vec3(0.299,0.587,0.114);
  float lnw=dot(nw,luma), lne=dot(ne,luma), lsw=dot(sw,luma), lse=dot(se,luma), lm=dot(center,luma);
  float lmin=min(lm,min(min(lnw,lne),min(lsw,lse)));
  float lmax=max(lm,max(max(lnw,lne),max(lsw,lse)));
  vec2 direction=vec2(-((lnw+lne)-(lsw+lse)),(lnw+lsw)-(lne+lse));
  float reduce=max((lnw+lne+lsw+lse)*(0.25*FXAA_REDUCE_MUL),FXAA_REDUCE_MIN);
  float inverse=1.0/(min(abs(direction.x),abs(direction.y))+reduce);
  direction=clamp(direction*inverse,vec2(-FXAA_SPAN_MAX),vec2(FXAA_SPAN_MAX))*u_texelSize;
  vec3 a=0.5*(texture(u_colorTexture,vUv+direction*(1.0/3.0-0.5)).rgb+texture(u_colorTexture,vUv+direction*(2.0/3.0-0.5)).rgb);
  vec3 b=a*0.5+0.25*(texture(u_colorTexture,vUv+direction*-0.5).rgb+texture(u_colorTexture,vUv+direction*0.5).rgb);
  float lb=dot(b,luma);
  fragColor=vec4((lb<lmin||lb>lmax)?a:b,1.0);
}`;

export const TAA_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_currentTexture;
uniform sampler2D u_historyTexture;
uniform sampler2D u_motionTexture;
uniform vec2 u_texelSize;
uniform bool u_historyValid;
uniform bool u_floatPosition;
void main() {
  vec3 current=texture(u_currentTexture,vUv).rgb;
  vec2 rawMotion=texture(u_motionTexture,vUv).xy;
  vec2 motion=u_floatPosition?rawMotion:rawMotion*2.0-1.0;
  vec2 historyUv=clamp(vUv-motion,vec2(0.0),vec2(1.0));
  vec3 history=texture(u_historyTexture,historyUv).rgb;
  vec3 minimumColor=vec3(1e4);
  vec3 maximumColor=vec3(-1e4);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
    vec3 sampleColor=texture(u_currentTexture,vUv+vec2(float(x),float(y))*u_texelSize).rgb;
    minimumColor=min(minimumColor,sampleColor);
    maximumColor=max(maximumColor,sampleColor);
  }
  history=clamp(history,minimumColor,maximumColor);
  float historyWeight=u_historyValid?0.88:0.0;
  fragColor=vec4(mix(current,history,historyWeight),1.0);
}`;

export const COPY_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D u_sourceTexture;
void main() { fragColor=texture(u_sourceTexture,vUv); }`;

export const COLLIDER_VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
uniform mat4 u_viewProjection;
uniform vec2 u_jitter;
void main() {
  vec4 clip=u_viewProjection*vec4(aPosition,1.0);
  clip.xy+=u_jitter*clip.w;
  gl_Position=clip;
}`;

export const COLLIDER_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec4 u_color;
out vec4 fragColor;
void main() { fragColor=u_color; }`;
