// Rendu basse résolution + filtre caméscope VHS (grain, lignes, couleurs qui bavent, bande de tracking).
import * as THREE from 'three';

export const RES_H = 360; // hauteur interne de l'image, en pixels

const vert = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform vec2 uRes;      // taille de l'écran
  uniform vec2 uSrc;      // taille de l'image interne
  uniform float uGamma;   // 2,2 = image fidèle ; plus haut = ombres plus claires (rules.js → NIGHT_GAMMA)
  uniform float uGlitch;  // 0..1 : parasites plus forts (peur, coups...)
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main() {
    vec2 uv = vUv;
    float row = floor(uv.y * uSrc.y);

    // bande de tracking qui défile lentement
    float bandPos = 1.0 - fract(uTime * 0.045);
    float band = smoothstep(0.045, 0.0, abs(uv.y - bandPos));
    float lineNoise = hash(vec2(row, floor(uTime * 24.0)));
    uv.x += (lineNoise - 0.5) * (0.0022 + uGlitch * 0.01) + band * (lineNoise - 0.5) * 0.028;
    uv.x += sin(uv.y * 30.0 + uTime * 1.7) * 0.0009;

    // couleurs qui bavent
    float ca = 0.0026 + band * 0.006 + uGlitch * 0.006;
    vec3 col;
    col.r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
    col.g = texture2D(tDiffuse, uv).g;
    col.b = texture2D(tDiffuse, uv - vec2(ca * 1.4, 0.0)).b;

    col = pow(max(col, 0.0), vec3(1.0 / uGamma));        // linéaire → écran

    // étalonnage : un peu désaturé, noirs relevés et verdâtres
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 0.62);
    col = col * vec3(0.96, 1.0, 0.94) + vec3(0.008, 0.012, 0.01);
    col = (col - 0.5) * 1.08 + 0.5;

    // grain
    float g = hash(vUv * uRes + fract(uTime * 7.13) * 91.0);
    col += (g - 0.5) * 0.12;
    // petites taches blanches (poussière sur la bande)
    col += step(0.9993, hash(floor(vUv * uSrc * 0.5) + floor(uTime * 18.0))) * 0.35;
    // neige dans la bande de tracking
    col += band * (hash(vec2(vUv.x * 300.0, uTime)) - 0.4) * 0.2;

    // lignes de balayage
    col *= 0.86 + 0.14 * sin(vUv.y * uSrc.y * 3.14159);

    // vignette
    vec2 d = vUv - 0.5;
    col *= 1.0 - dot(d, d) * 1.2;
    // légère respiration de luminosité
    col *= 0.97 + 0.03 * sin(uTime * 5.3) * sin(uTime * 2.1);

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export class VHS {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType, depthBuffer: true,
    });
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      uniforms: {
        uGamma: { value: 2.2 },
        tDiffuse: { value: this.target.texture },
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2() },
        uSrc: { value: new THREE.Vector2() },
        uGlitch: { value: 0 },
      },
      depthTest: false, depthWrite: false,
    });
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
  }

  setSize(w, h) {
    this.size = [w, h];
    const ih = this.resH || RES_H, iw = Math.round(ih * w / h);
    this.target.setSize(iw, ih);
    this.material.uniforms.uRes.value.set(w, h);
    this.material.uniforms.uSrc.value.set(iw, ih);
  }

  render(scene, camera, time, glitch = 0) {
    const r = this.renderer;
    if (this.enabled === false) { r.setRenderTarget(null); r.render(scene, camera); return; }
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uGlitch.value = glitch;
    r.render(this.scene, this.cam);
  }
}
