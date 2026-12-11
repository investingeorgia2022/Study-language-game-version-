import { AdditiveBlending, BackSide, Color, FrontSide, ShaderMaterial, Vector3 } from "three";

/**
 * Outer Fresnel atmospheric halo: subtle sapphire Rayleigh scatter transitioning
 * gently into warm champagne-gold light along the sunlit limb without washing out land detail.
 */
export function createAtmosphereMaterial(lightDir = new Vector3(1, 0.5, 0.8).normalize()): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir.clone() },
      uGoldColor: { value: new Color("#E8C783") },
      uBlueColor: { value: new Color("#2E6BD4") },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform vec3 uGoldColor;
      uniform vec3 uBlueColor;
      uniform float uTime;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(vViewDir);
        float rim = pow(clamp(0.59 - dot(n, -v), 0.0, 1.0), 4.2);
        float sunBias = clamp(dot(n, normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
        vec3 tint = mix(uBlueColor, uGoldColor, smoothstep(0.42, 0.94, sunBias));
        float dayFalloff = mix(0.20, 1.0, smoothstep(0.16, 0.80, sunBias));
        float breathe = 0.97 + 0.03 * sin(uTime * 0.85);
        gl_FragColor = vec4(tint, rim * 0.44 * dayFalloff * breathe);
      }
    `,
    side: BackSide,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Delicate inner atmospheric veil hugging the Earth's horizon edge for 3D limb depth.
 */
export function createInnerRimMaterial(lightDir = new Vector3(1, 0.5, 0.8).normalize()): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uLightDir: { value: lightDir.clone() },
      uGoldColor: { value: new Color("#F5DFAD") },
      uBlueColor: { value: new Color("#4F8FEF") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir;
      uniform vec3 uGoldColor;
      uniform vec3 uBlueColor;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(vViewDir);
        float fresnel = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.6);
        float sun = clamp(dot(n, normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBlueColor, uGoldColor, smoothstep(0.44, 0.92, sun));
        float terminator = mix(0.14, 1.0, smoothstep(0.18, 0.84, sun));
        gl_FragColor = vec4(col, fresnel * 0.22 * terminator);
      }
    `,
    side: FrontSide,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Depth-aware orbital ring shader: front-facing arcs remain clean and luminous
 * while rear-facing segments recede into subtle 8% atmospheric depth behind Earth.
 */
export function createDepthOrbitMaterial(colorHex: string, opacity: number, radius: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(colorHex) },
      uOpacity: { value: opacity },
      uRadius: { value: radius },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uRadius;
      varying vec3 vWorldPos;
      void main() {
        vec3 camDir = normalize(cameraPosition);
        float depthProj = dot(vWorldPos, camDir);
        float frontFactor = smoothstep(-uRadius * 0.72, uRadius * 0.62, depthProj);
        float alpha = uOpacity * mix(0.16, 1.0, frontFactor);
        vec3 col = mix(uColor * 0.72, uColor * 1.15, frontFactor);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
}

/**
 * Depth-aware great-circle bridge material so the Georgia <-> Israel arc tapers
 * smoothly into both surface anchors and dims naturally if rotated to the limb/rear.
 */
export function createArcBridgeMaterial(colorHex = "#F5DFAD", opacity = 0.52): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec3 camDir = normalize(cameraPosition);
        float facing = smoothstep(-0.25, 0.75, dot(normalize(vWorldPos), camDir));
        float endsFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float crown = 0.78 + 0.22 * sin(vUv.x * 3.14159265);
        gl_FragColor = vec4(uColor * crown, uOpacity * endsFade * facing);
      }
    `,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
}

/**
 * Delicate distant starfield (tiny pinpoint stars with restrained slow twinkle).
 */
export function createStarfieldMaterial(pixelRatio: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vTwinkle;
      varying vec3 vColor;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vTwinkle = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * aSpeed + aPhase));
        vColor = aColor;
        gl_PointSize = clamp(aSize * uPixelRatio * (8.5 / max(2.0, -mvPosition.z)), 1.2, 5.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTwinkle;
      varying vec3 vColor;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.8);
        gl_FragColor = vec4(vColor, core * vTwinkle * 0.56);
      }
    `,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}
