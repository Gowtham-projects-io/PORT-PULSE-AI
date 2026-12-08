import * as THREE from 'three';

/**
 * Procedural high-resolution Canvas PBR textures generated once in memory
 * so coastal terrain, concrete aprons, granite breakwaters, and container yards
 * look weathered and photographic without external asset network failures.
 */
export function createCoastalConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7e8482';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain & weathered asphalt patches
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 105 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade}, 0.28)`;
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }

  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(42, 48, 48, 0.35)';
  ctx.lineWidth = 1.5;
  for (let g = 0; g <= 512; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCoastlineTerrainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Gradient from inland Tamil Nadu coastal scrub/soil to golden sandy beach
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#44543d');
  grad.addColorStop(0.45, '#5b6346');
  grad.addColorStop(0.74, '#a69878');
  grad.addColorStop(0.92, '#cbb890');
  grad.addColorStop(1.0, '#d8c7a0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Natural foliage clusters, field plots & dune ripples
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    if (x < 340) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(48, 66, 42, 0.35)' : 'rgba(95, 92, 66, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(235, 220, 185, 0.22)';
      ctx.fillRect(x, y, 3, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRockBreakwaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#535654';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 3 + Math.random() * 7;
    const c = 55 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${c}, ${c + 2}, ${c})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Physically inspired GLSL Ocean Water Shader:
 * - Multi-directional swell + capillary waves on GPU
 * - Analytical surface normals for realistic Fresnel sky reflections
 * - Solar specular glint across Bay of Bengal
 * - Coastal shallow-water turquoise gradient + shoreline surf foam
 */
export function createOceanShaderMaterial(waveHeight: number, windSpeed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uWaveAmp: { value: Math.max(0.04, Math.min(0.32, waveHeight * 0.1)) },
      uWindFactor: { value: Math.max(0.5, Math.min(2.2, windSpeed / 14.0)) },
      uSunDir: { value: new THREE.Vector3(0.65, 0.48, -0.52).normalize() },
      uDeepColor: { value: new THREE.Color('#0e4c68') },
      uShallowColor: { value: new THREE.Color('#1d7d88') },
      uSkyColor: { value: new THREE.Color('#b6dcf0') },
      uFoamColor: { value: new THREE.Color('#edf6f8') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveAmp;
      uniform float uWindFactor;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      float wave(vec2 p, vec2 dir, float freq, float speed, float amp) {
        return sin(dot(p, dir) * freq + uTime * speed) * amp;
      }

      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 p = world.xz;

        float a1 = uWaveAmp;
        float a2 = uWaveAmp * 0.52;
        float a3 = uWaveAmp * 0.24 * uWindFactor;

        vec2 d1 = normalize(vec2(-0.85, 0.45));
        vec2 d2 = normalize(vec2(-0.4, -0.9));
        vec2 d3 = normalize(vec2(0.7, 0.65));

        float h = wave(p, d1, 0.35, 1.35, a1)
                + wave(p, d2, 0.65, 1.75, a2)
                + wave(p, d3, 1.35, 2.35, a3);

        float shelter = smoothstep(-0.5, 3.0, p.x);
        h *= mix(0.15, 1.0, shelter);

        world.y += h;

        float eps = 0.22;
        float hx = (wave(p + vec2(eps, 0.0), d1, 0.35, 1.35, a1)
                  + wave(p + vec2(eps, 0.0), d2, 0.65, 1.75, a2)
                  + wave(p + vec2(eps, 0.0), d3, 1.35, 2.35, a3)) * mix(0.15, 1.0, shelter);
        float hz = (wave(p + vec2(0.0, eps), d1, 0.35, 1.35, a1)
                  + wave(p + vec2(0.0, eps), d2, 0.65, 1.75, a2)
                  + wave(p + vec2(0.0, eps), d3, 1.35, 2.35, a3)) * mix(0.15, 1.0, shelter);

        vec3 n = normalize(vec3(h - hx, eps, h - hz));
        vNormal = n;
        vWorldPos = world.xyz;

        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFoamColor;

      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        // Mask out water west of real Cuddalore shoreline so Esri satellite coastline shows cleanly
        float shoreMask = smoothstep(-0.35, 1.85, vWorldPos.x);
        if (shoreMask <= 0.01) discard;

        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float micro = sin(vWorldPos.x * 5.2 + uTime * 2.1) * cos(vWorldPos.z * 4.8 - uTime * 1.8) * 0.045;
        N = normalize(N + vec3(micro, 0.0, micro * 0.8));

        float coastDist = clamp((vWorldPos.x - 0.2) / 14.0, 0.0, 1.0);
        vec3 waterBase = mix(uShallowColor, uDeepColor, pow(coastDist, 0.82));

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        fresnel = clamp(0.08 + 0.82 * fresnel, 0.0, 0.9);
        vec3 col = mix(waterBase, uSkyColor, fresnel * 0.68);

        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 170.0);
        col += vec3(1.0, 0.97, 0.88) * spec * 1.1;

        // Subtle coastal surf shimmer right along the sandy shoreline outside harbor entrance
        float outsideHarbor = smoothstep(3.0, 5.2, abs(vWorldPos.z));
        float surfBand = (1.0 - smoothstep(0.0, 1.5, vWorldPos.x)) * outsideHarbor;
        float foamWave = 0.5 + 0.5 * sin(vWorldPos.x * 4.2 - uTime * 2.2 + sin(vWorldPos.z * 0.9));
        col = mix(col, uFoamColor, surfBand * foamWave * 0.55);

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = smoothstep(80.0, 210.0, dist);
        col = mix(col, vec3(0.76, 0.85, 0.90), fogFactor);

        float alpha = mix(0.78, 0.93, coastDist) * shoreMask;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
