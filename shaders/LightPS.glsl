#version 300 es
uniform highp int loopBias;
precision highp float;
precision highp int;

struct LampPair
{
    vec4 pose;
    vec4 levels;
    vec4 grade;
    vec4 mount;
};

struct StreetFixture
{
    vec4 position;
    vec4 power;
};

layout(std140) uniform Frame
{
    mat4 vp;
    mat4 viewRays;
    mat4 light;
    vec4 eye;
    vec4 sun;
    vec4 ambient;
    vec4 horizon;
    vec4 zenith;
    vec4 conditions;
    vec4 motion;
    vec4 car;
    vec4 direction;
    mat4 rearView;
    vec4 hit;
    mat4 leftMirror;
    mat4 rightMirror;
    vec4 storm;
    vec4 rocket;
    vec4 action;
    vec4 flow;
    vec4 wave;
    vec4 climate;
    LampPair traffic[10];
    vec4 impacts[40];
    vec4 docks;
    StreetFixture street[12];
    vec4 printWindow;
} _127;

uniform highp sampler2DArray tex_map1024_tile;

in vec3 i_p;
in vec4 i_color;
in vec2 i_uv;

void main()
{
    vec4 _376 = i_color;
    if (roundEven(_376.w) == 17.0)
    {
        vec2 _354 = i_uv;
        vec2 _265 = fract(vec2(_354.x + _354.y, _354.x - _354.y) * 6.599999904632568359375);
        if (((-0.0529999993741512298583984375) * smoothstep(19.0, 48.0, length(_127.eye.xyz - i_p)) + (0.05200000107288360595703125 - min(_265.x, _265.y))) < 0.0)
        {
            discard;
        }
    }
    float _253 = roundEven(_376.w);
    if ((_253 >= 14.0) && (_253 <= 16.0))
    {
        vec4 _302 = vec4(0.0);
        if (_253 == 14.0)
        {
            _302 = texture(tex_map1024_tile, vec3(i_uv, 4.0), -0.550000011920928955078125);
        }
        else
        {
            if (_253 == 15.0)
            {
                _302 = texture(tex_map1024_tile, vec3(i_uv, 5.0), -0.63999998569488525390625);
            }
            else
            {
                _302 = texture(tex_map1024_tile, vec3(i_uv, 6.0), -0.449999988079071044921875);
            }
        }
        if ((_302.w - 0.2599999904632568359375) < 0.0)
        {
            discard;
        }
    }
}


