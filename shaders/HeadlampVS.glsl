#version 300 es
uniform highp int loopBias;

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
} _122;

layout(std140) uniform LampSelection
{
    uint lampIndex;
} _126;

layout(location = 0) in vec3 v_pos;
layout(location = 4) in vec4 v_world0;
layout(location = 5) in vec4 v_world1;
layout(location = 6) in vec4 v_world2;
layout(location = 7) in vec4 v_world3;

void main()
{
    uint _320 = _126.lampIndex / 2u;
    vec4 _465 = _122.traffic[_320].pose;
    vec4 _466 = _122.traffic[_320].levels;
    vec4 _467 = _122.traffic[_320].grade;
    vec4 _468 = _122.traffic[_320].mount;
    float _336 = float(((_126.lampIndex % 2u) == 0u) ? (-1) : 1);
    vec4 _346 = mat4(v_world0, v_world1, v_world2, v_world3) * vec4(v_pos, 1.0);
    vec3 _306 = _346.xyz;
    vec2 _353 = _346.xz - _122.traffic[_320].pose.xy;
    float _361 = dot(_353, _122.traffic[_320].pose.zw) - _466.x;
    gl_Position = vec4(((-_361) * _467.w + ((-_336) * _468.x + dot(_353, vec2(-_465.w, _465.z)))) * 1.7241380214691162109375, (0.1500000059604644775390625 * _361 + ((-_361) * _468.w + ((-_336) * _468.z + (_306.y - _468.y)))) * 3.5714285373687744140625, _361 - 0.180000007152557373046875, _361);
    gl_Position.z = 2.0 * gl_Position.z - gl_Position.w;
    gl_Position.y = -gl_Position.y;
}


