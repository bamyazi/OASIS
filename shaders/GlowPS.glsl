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
} _73;

uniform highp sampler2D tex_scene_linearFilter;

in vec2 i_uv;
layout(location = 0) out vec4 _entryPointOutput;

void main()
{
    vec3 _208 = vec3(0.0);
    _208 = vec3(0.0);
    vec3 _211 = vec3(0.0);
    for (int _207 = -2; _207 <= (2+loopBias); _208 = _211, _207++)
    {
        _211 = _208;
        vec3 _183 = vec3(0.0);
        for (int _209 = -2; _209 <= (2+loopBias); _211 = _183, _209++)
        {
            _183 = _211 + max(vec3(0.0), textureLod(tex_scene_linearFilter, i_uv + ((vec2(float(_207), float(_209)) * _73.conditions.xy) * 2.0499999523162841796875), 0.0).xyz - vec3(0.87999999523162841796875));
        }
    }
    _entryPointOutput = vec4(_208 * vec3(0.039999999105930328369140625), 1.0);
}


