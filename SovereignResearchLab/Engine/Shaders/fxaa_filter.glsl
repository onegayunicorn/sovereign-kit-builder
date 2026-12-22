#version 300 es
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
}