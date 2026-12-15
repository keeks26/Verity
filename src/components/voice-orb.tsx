"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState, useSyncExternalStore } from "react";
import { MathUtils, type Mesh, type ShaderMaterial } from "three";
import type { VoiceLevels } from "@/lib/debrief/use-voice-debrief";

// Ashima Arts 3D simplex noise (MIT), used for the swirling folds, the swells, and the speaking ripples.
const NOISE = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

// Molten ice: the shape of the swirling folds. Coordinates are domain-warped, then stretched so
// the folds sweep diagonally across the sphere in long bands, like liquid frozen mid-swirl.
const FLOW = /* glsl */ `
float flow(vec3 p, float scale) {
  vec3 q = p * 0.8;
  vec3 warp = vec3(
    snoise(q * 0.8 + vec3(0.0, uTime * 0.06, 0.0)),
    snoise(q * 0.8 + vec3(4.1, 1.7, uTime * 0.06)),
    snoise(q * 0.8 + vec3(9.3, uTime * 0.06, 2.8))
  );
  q += warp * 1.0;
  vec3 sweep = normalize(vec3(0.62, -0.74, 0.25));
  vec3 along = sweep * dot(q, sweep);
  return snoise(((q - along) * 1.3 + along * 0.4) * scale + vec3(0.0, uTime * 0.05, 0.0));
}
// Crested ridges where the flow crosses zero, on top of broad bulges. A smoothed abs() keeps
// the crests from aliasing into sawteeth on the mesh.
float folds(vec3 p, float scale) {
  float s = flow(p, scale);
  return pow(1.0 - sqrt(s * s + 0.004), 3.0) + 0.4 * s;
}
`;

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uSpeak;
uniform float uListen;
varying vec3 vNormal;
varying vec3 vSphereNormal;
varying vec3 vViewDir;
varying vec3 vSurface;
varying vec3 vTangent;
varying vec3 vBitangent;
varying float vWater;
${NOISE}
${FLOW}
// One wave train rolling across the sphere along dir; squaring the sine gives narrow crests.
float wave(vec3 n, vec3 dir, float frequency, float speed) {
  float s = 0.5 + 0.5 * sin(dot(n, normalize(dir)) * frequency - uTime * speed);
  return s * s - 0.375;
}
float swell(vec3 n) {
  return 0.65 * wave(n, vec3(1.0, 0.35, 0.2), 7.0, 1.2) + 0.35 * wave(n, vec3(0.8, 0.6, -0.1), 12.0, 1.8);
}
// Flowing, domain-warped noise plus travelling ripples: the surface ripples like water while voice plays.
float water(vec3 p) {
  vec3 q = p * 2.2 + vec3(uTime * 0.9, -uTime * 0.6, uTime * 0.4);
  float flowNoise = snoise(q + 0.6 * snoise(q * 0.8));
  float ripples = 0.5 * sin(dot(p, vec3(0.28, 0.93, 0.21)) * 14.0 - uTime * 7.0) + 0.3 * sin(length(p.xz) * 18.0 - uTime * 9.0);
  return 0.6 * flowNoise + 0.4 * ripples;
}
float height(vec3 n) {
  return folds(n, 1.0) * 0.035 + swell(n) * uAmp + water(n) * (uSpeak * 0.07 + uListen * 0.025);
}
vec3 displace(vec3 p) {
  vec3 n = normalize(p);
  return n * (1.0 + height(n));
}
void main() {
  vec3 n = normalize(position);
  // Normal of the displaced surface from two nearby displaced points.
  vec3 helper = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t = normalize(cross(n, helper));
  vec3 b = normalize(cross(n, t));
  vec3 d = displace(n);
  vec3 dn = normalize(cross(displace(n + t * 0.008) - d, displace(n + b * 0.008) - d));
  if (dot(dn, n) < 0.0) dn = -dn;
  vWater = water(n);
  vNormal = normalize(normalMatrix * dn);
  vSphereNormal = normalize(normalMatrix * n);
  vSurface = d;
  vTangent = normalize(normalMatrix * t);
  vBitangent = normalize(normalMatrix * b);
  vec4 viewPosition = modelViewMatrix * vec4(d, 1.0);
  vViewDir = normalize(-viewPosition.xyz);
  gl_Position = projectionMatrix * viewPosition;
}
`;

const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uSpeak;
varying vec3 vNormal;
varying vec3 vSphereNormal;
varying vec3 vViewDir;
varying vec3 vSurface;
varying vec3 vTangent;
varying vec3 vBitangent;
varying float vWater;
${NOISE}
${FLOW}
// High-contrast studio the ice reflects: white softboxes, pale grey-blue walls, a deep blue floor.
vec3 environment(vec3 r) {
  vec3 color = mix(vec3(0.02, 0.12, 0.36), vec3(0.42, 0.6, 0.82), smoothstep(-0.55, 0.3, r.y));
  color = mix(color, vec3(0.95, 0.98, 1.0), smoothstep(0.55, 0.95, r.y));
  color += vec3(1.0) * smoothstep(0.86, 0.875, dot(r, normalize(vec3(-0.5, 0.55, 0.65)))) * 1.6;
  color += vec3(0.92, 0.96, 1.0) * smoothstep(0.9, 0.912, dot(r, normalize(vec3(0.75, 0.15, 0.62)))) * 1.1;
  return color;
}
void main() {
  // The folds' slope, sampled per pixel in object space, keeps the shading smooth and sharp
  // instead of following the mesh's triangles.
  const float sampleStep = 0.003;
  vec3 objectNormal = normalize(vSurface);
  vec3 helper = abs(objectNormal.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 objectTangent = normalize(cross(objectNormal, helper));
  vec3 objectBitangent = normalize(cross(objectNormal, objectTangent));
  float fold = folds(objectNormal, 1.0);
  float slopeT = (folds(objectNormal + objectTangent * sampleStep, 1.0) - fold) / sampleStep;
  float slopeB = (folds(objectNormal + objectBitangent * sampleStep, 1.0) - fold) / sampleStep;
  vec3 N = normalize(normalize(vSphereNormal) - 0.035 * (slopeT * normalize(vTangent) + slopeB * normalize(vBitangent)));
  // Swells and speaking ripples come from the mesh.
  N = normalize(N + (normalize(vNormal) - normalize(vSphereNormal)) * 0.6);

  vec3 V = normalize(vViewDir);
  float facing = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - facing, 3.0);
  // Where the surface turns steeply away from the sphere (the sides of each fold) the ice looks
  // thick and deep blue; flatter tops read pale and milky.
  float steep = smoothstep(0.01, 0.08, 1.0 - dot(N, normalize(vSphereNormal)));
  vec3 body = mix(vec3(0.42, 0.6, 0.82), vec3(0.8, 0.89, 0.97), smoothstep(0.5, 1.0, fold));
  body = mix(body, vec3(0.03, 0.24, 0.62), steep * 0.9);
  vec3 color = mix(body, environment(reflect(-V, N)), 0.3 + 0.55 * fresnel);
  // Glints on wave crests while Verity speaks.
  color += vec3(0.85, 0.95, 1.0) * smoothstep(0.35, 0.9, vWater) * uSpeak * 0.25;
  gl_FragColor = vec4(color, 1.0);
}
`;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

type IceWaterSphereProps = { levels: () => VoiceLevels; reducedMotion: boolean };

function IceWaterSphere({ levels, reducedMotion }: IceWaterSphereProps) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  // Created once; animated through the material ref so re-renders never reset the clock.
  const [uniforms] = useState(() => ({
    uTime: { value: 0 },
    uAmp: { value: 0.025 },
    uSpeak: { value: 0 },
    uListen: { value: 0 },
  }));

  useFrame((_, delta) => {
    const shader = material.current;
    if (!shader || !mesh.current) return;
    const { agent, user } = levels();
    const speak = MathUtils.damp(shader.uniforms.uSpeak.value, agent, 10, delta);
    const listen = MathUtils.damp(shader.uniforms.uListen.value, user, 10, delta);
    shader.uniforms.uSpeak.value = speak;
    shader.uniforms.uListen.value = listen;
    const pace = reducedMotion ? 0.08 : 0.5 + speak * 2.4 + listen * 0.6;
    shader.uniforms.uTime.value += delta * pace;
    shader.uniforms.uAmp.value = 0.025 + speak * 0.06 + listen * 0.015;
    mesh.current.rotation.y += delta * pace * 0.12;
  });

  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[1, 96]} />
      <shaderMaterial ref={material} vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} />
    </mesh>
  );
}

/**
 * Sphere of swirling, half-frozen water: glossy folds sweep across it like liquid caught mid-swirl,
 * drifting slowly at rest and rolling into choppy waves while Verity speaks.
 */
export default function VoiceOrb({ levels }: { levels: () => VoiceLevels }) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );

  return (
    <Canvas camera={{ position: [0, 0, 4.2], fov: 35 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }} aria-hidden>
      <IceWaterSphere levels={levels} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
