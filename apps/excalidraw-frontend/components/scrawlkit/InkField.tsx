"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";

export const SHAPES = ["Sketch", "Cube", "Globe", "Knot"] as const;
const COUNT = 7000;

function targets(kind: number): Float32Array {
  const a = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    let x = 0, y = 0, z = 0;
    const r = Math.random;
    if (kind === 0) {
      // three boxes joined by connectors: a rough architecture diagram
      const boxes = [[-2.1, 0.9], [2.1, 0.9], [0, -1.2]] as const;
      if (i % 4 < 3) {
        const [cx, cy] = boxes[i % 4];
        const t = r() * 2 - 1, s = r() < 0.5 ? -1 : 1;
        if (r() < 0.62) { x = cx + t * 0.95; y = cy + s * 0.55; } else { x = cx + s * 0.95; y = cy + t * 0.55; }
      } else {
        const e = Math.floor(r() * 3), p = boxes[e], q = boxes[(e + 1) % 3], t = 0.25 + r() * 0.5;
        x = p[0] + (q[0] - p[0]) * t; y = p[1] + (q[1] - p[1]) * t;
      }
      x += (r() - 0.5) * 0.07; y += (r() - 0.5) * 0.07; z = (r() - 0.5) * 0.12;
    } else if (kind === 1) {
      const edge = Math.floor(r() * 12), axis = Math.floor(edge / 4);
      const p = [edge & 1 ? 1.5 : -1.5, edge & 2 ? 1.5 : -1.5];
      p.splice(axis, 0, (r() * 2 - 1) * 1.5);
      [x, y, z] = p;
    } else if (kind === 2) {
      const lat = r() < 0.5;
      const u = lat ? Math.round(r() * 10) / 10 * Math.PI : r() * Math.PI;
      const v = lat ? r() * Math.PI * 2 : Math.round(r() * 16) / 16 * Math.PI * 2;
      x = 2.1 * Math.sin(u) * Math.cos(v); y = 2.1 * Math.cos(u); z = 2.1 * Math.sin(u) * Math.sin(v);
    } else {
      const t = r() * Math.PI * 2, k = 1.2 + 0.5 * Math.cos(3 * t);
      x = k * Math.cos(2 * t) * 1.25 + (r() - 0.5) * 0.18;
      y = k * Math.sin(2 * t) * 1.25 + (r() - 0.5) * 0.18;
      z = Math.sin(3 * t) * 0.9 + (r() - 0.5) * 0.18;
    }
    a.set([x, y, z], i * 3);
  }
  return a;
}

const vertexShader = `
attribute vec3 aTo; attribute float aSeed;
uniform float uMix, uTime, uSize; uniform vec3 uPointer;
varying float vSeed;
void main(){
  float m = smoothstep(0.0, 1.0, clamp(uMix * 1.6 - aSeed * 0.6, 0.0, 1.0));
  vec3 p = mix(position, aTo, m);
  float burst = sin(m * 3.14159);
  p += burst * vec3(sin(aSeed*91.0), cos(aSeed*47.0), sin(aSeed*23.0)) * 1.1;
  p += 0.025 * vec3(sin(uTime*2.0+aSeed*60.0), cos(uTime*1.7+aSeed*40.0), 0.0);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vec2 d = w.xy - uPointer.xy;
  w.xy += normalize(d + 0.0001) * smoothstep(1.1, 0.0, length(d)) * 0.55;
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + aSeed) / -mv.z;
  vSeed = aSeed;
}`;
const fragmentShader = `
varying float vSeed;
void main(){
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
  vec3 c = vSeed > 0.93 ? vec3(1.0,0.85,0.30) : vSeed > 0.87 ? vec3(1.0,0.45,0.45) : vec3(0.93,0.95,1.0);
  gl_FragColor = vec4(c, 0.9);
}`;

export function InkField({ shape, reduced }: { shape: number; reduced: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<(s: number) => void>(undefined);
  const current = useRef(shape);
  current.current = shape;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { el.dataset.fallback = "true"; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.z = 8;
    const sets = SHAPES.map((_, i) => targets(i));
    const geo = new THREE.BufferGeometry();
    const from = new THREE.BufferAttribute(sets[current.current].slice(), 3);
    const to = new THREE.BufferAttribute(sets[current.current].slice(), 3);
    geo.setAttribute("position", from);
    geo.setAttribute("aTo", to);
    geo.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: COUNT }, Math.random), 1));
    const uniforms = { uMix: { value: 1 }, uTime: { value: 0 }, uSize: { value: 30 }, uPointer: { value: new THREE.Vector3(99, 99, 0) } };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    const seeds = geo.getAttribute("aSeed").array as Float32Array;

    let tween: gsap.core.Tween | undefined;
    api.current = (s) => {
      // bake the in-flight position so interrupting a morph never jumps
      const f = from.array as Float32Array, t = to.array as Float32Array;
      for (let i = 0; i < COUNT; i++) {
        let m = Math.min(Math.max(uniforms.uMix.value * 1.6 - seeds[i] * 0.6, 0), 1);
        m = m * m * (3 - 2 * m);
        for (let k = i * 3; k < i * 3 + 3; k++) f[k] += (t[k] - f[k]) * m;
      }
      t.set(sets[s]);
      from.needsUpdate = to.needsUpdate = true;
      tween?.kill();
      uniforms.uMix.value = reduced ? 1 : 0;
      if (reduced) renderer.render(scene, camera);
      else tween = gsap.to(uniforms.uMix, { value: 1, duration: 2, ease: "power2.inOut" });
    };

    const mouse = new THREE.Vector2(99, 99);
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    window.addEventListener("pointermove", move);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.z = Math.max(8, 8 / camera.aspect);
      camera.updateProjectionMatrix();
      uniforms.uSize.value = h * renderer.getPixelRatio() * 0.035;
      renderer.render(scene, camera);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(el);
    const frame = (time: number) => {
      if (!visible) return;
      uniforms.uTime.value = time / 1000;
      points.rotation.y = Math.sin(time / 4000) * 0.45 + (Math.abs(mouse.x) <= 1 ? mouse.x * 0.3 : 0);
      points.rotation.x = Math.abs(mouse.y) <= 1 ? -mouse.y * 0.2 : 0;
      const halfH = Math.tan(THREE.MathUtils.degToRad(22.5)) * camera.position.z;
      uniforms.uPointer.value.set(mouse.x * halfH * camera.aspect, mouse.y * halfH, 0);
      renderer.render(scene, camera);
    };
    if (!reduced) renderer.setAnimationLoop(frame);

    return () => {
      tween?.kill(); renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect();
      window.removeEventListener("pointermove", move);
      geo.dispose(); mat.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [reduced]);

  useEffect(() => api.current?.(shape), [shape]);
  return <div className="sk-field" ref={host} aria-hidden="true" />;
}
