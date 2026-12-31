#version 300 es
uniform highp int loopBias;

out vec2 i_uv;

void main()
{
    vec2 _116 = vec2(float((uint(gl_VertexID) << uint(1)) & 2u), float(uint(gl_VertexID) & 2u));
    gl_Position = vec4(_116 * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    i_uv = _116;
    gl_Position.z = 2.0 * gl_Position.z - gl_Position.w;
    gl_Position.y = -gl_Position.y;
}


