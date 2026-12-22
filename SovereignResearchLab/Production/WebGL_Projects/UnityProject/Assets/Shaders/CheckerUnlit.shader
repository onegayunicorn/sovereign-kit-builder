Shader "Sovereign/CheckerUnlit"
{
    Properties { _ColorA("Color A", Color) = (0.08,0.12,0.16,1) _ColorB("Color B", Color) = (0.84,0.95,0.49,1) _Scale("Scale", Float) = 8 }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct Input { float4 vertex : POSITION; float2 uv : TEXCOORD0; };
            struct Output { float4 position : SV_POSITION; float2 uv : TEXCOORD0; };
            fixed4 _ColorA; fixed4 _ColorB; float _Scale;
            Output vert(Input input) { Output output; output.position = UnityObjectToClipPos(input.vertex); output.uv = input.uv; return output; }
            fixed4 frag(Output input) : SV_Target
            {
                float2 cell = floor(input.uv * _Scale);
                return fmod(cell.x + cell.y, 2.0) < 1.0 ? _ColorA : _ColorB;
            }
            ENDCG
        }
    }
}
