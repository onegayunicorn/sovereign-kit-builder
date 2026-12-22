shader_type spatial;
render_mode unshaded;
uniform vec4 color_a : source_color = vec4(0.08, 0.12, 0.16, 1.0);
uniform vec4 color_b : source_color = vec4(0.84, 0.95, 0.49, 1.0);
uniform float scale = 8.0;
void fragment() {
	vec2 cell = floor(UV * scale);
	ALBEDO = mod(cell.x + cell.y, 2.0) < 1.0 ? color_a.rgb : color_b.rgb;
}
