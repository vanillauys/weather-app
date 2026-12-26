// Shader chunks that more than one material uses. The world is a disc with
// radius 1. X is east, Z is south, and Y is up.

export const HASH = /* glsl */ `
float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * .1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}
vec3 hash32(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
	p3 += dot(p3, p3.yxz + 33.33);
	return fract((p3.xxy + p3.yzz) * p3.zyx);
}
float noise2(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(
		mix(hash12(i), hash12(i + vec2(1, 0)), f.x),
		mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
`;

// Field texture: R surface height, G elevation in km, B distance from the
// shore in cells (0 is land), A how far the ground lies above its surroundings.
// The old place (A) sinks from the centre outward, then the new one (B) rises.
export const FIELD = /* glsl */ `
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform float uSink;
uniform float uRise;
vec4 fieldAt(vec2 xz) {
	vec2 uv = xz * .5 + .5;
	vec4 b = texture2D(uFieldB, uv);
	if (uRise >= 1.) return b;
	vec4 a = texture2D(uFieldA, uv);
	float r = min(length(xz), 1.) * .6;
	float sink = smoothstep(0., 1., clamp(uSink * 1.6 - r, 0., 1.));
	float rise = smoothstep(0., 1., clamp(uRise * 1.6 - r, 0., 1.));
	vec4 f = mix(a, b, smoothstep(0., .4, rise));
	f.r = a.r * (1. - sink) + b.r * rise;
	return f;
}
`;

export const CLOUD_DENSITY = /* glsl */ `
uniform highp sampler3D uNoise;
uniform vec2 uDrift;
uniform float uCoverage;
uniform float uCloudBase;
uniform float uCloudTop;
uniform float uTime;
float cloudDensity(vec3 p, bool detailed) {
	float h = (p.y - uCloudBase) / (uCloudTop - uCloudBase);
	if (h <= 0. || h >= 1. || uCoverage <= .01) return 0.;
	vec2 w = p.xz - uDrift;
	float field = texture(uNoise, vec3(w.x * .31, .37 + uTime * .002, w.y * .31)).g;
	float cover = clamp(uCoverage * 1.12 + (field - .5) * .95 * (1. - uCoverage * .45), 0., 1.15);
	float shape = texture(uNoise, vec3(w.x * .82, p.y * 1.25 + uTime * .004, w.y * .82)).r;
	float r = length(p.xz) + (field - .5) * .5 + (shape - .5) * .16;
	// Each heap has its own height, and the deck thins out to its edge.
	float tall = h / clamp(.38 + field * .5 + shape * .3, .3, 1.) * (1. + .8 * smoothstep(.55, 1., r));
	float dome = smoothstep(0., .14, h) * (1. - smoothstep(.35, 1., tall));
	float d = clamp((shape * dome - (1. - cover) * .82) / max(.18, cover * .82), 0., 1.);
	if (d <= 0.) return 0.;
	if (detailed) {
		float fine = texture(uNoise, vec3(w.x * 2.1, p.y * 2.1 - uTime * .01, w.y * 2.1)).g;
		d = clamp(d - (1. - fine) * .36 * (1. - d * .8), 0., 1.);
	}
	return d * (1. - smoothstep(.74, .98, r)) * (1. - smoothstep(.93, 1., length(p.xz)));
}
`;

export const OKLAB = /* glsl */ `
vec3 oklabToLinear(vec3 c) {
	float l = c.x + .3963377774 * c.y + .2158037573 * c.z;
	float m = c.x - .1055613458 * c.y - .0638541728 * c.z;
	float s = c.x - .0894841775 * c.y - 1.291485548 * c.z;
	l = l * l * l; m = m * m * m; s = s * s * s;
	return max(vec3(0.), vec3(
		4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
		-.0041960863 * l - .7034186147 * m + 1.707614701 * s));
}
`;
