import * as THREE from "three";

const skyboxPath = "assets/models/textures/skybox";

const atmosphere = /* glsl */ `
    uniform sampler2D driftNoise;
    uniform float atmosphereTime;
    uniform vec3 moonDirection;
    uniform vec3 mistColor;

    float driftingNoise(vec2 position) {
        vec2 wind = vec2(0.007, -0.004) * atmosphereTime;
        float broad = texture2D(driftNoise, position - wind).r;
        float fine = texture2D(driftNoise, position * 2.1 - wind * 1.5).r;
        return broad * 0.72 + fine * 0.28;
    }

    float moonGlow(vec3 direction) {
        return pow(max(dot(direction, moonDirection), 0.0), 8.0);
    }
`;

const courtyardFog = /* glsl */ `
    varying vec3 fogWorldPosition;

    float stoneWeathering(vec3 point) {
        vec2 surface = point.xz + point.y * vec2(0.71, -0.47);
        float deposits = texture2D(driftNoise, surface * 0.028).r;
        float grain = texture2D(driftNoise, surface * 0.21 + vec2(0.19, 0.37)).r;
        float chips = smoothstep(0.44, 0.76, deposits) * smoothstep(0.52, 0.85, grain);
        return mix(0.74, 1.08, deposits) + (grain - 0.5) * 0.20 - chips * 0.27;
    }

    vec3 scatterMist(vec3 surfaceColor) {
        vec3 ray = fogWorldPosition - cameraPosition;
        float distanceToSurface = length(ray);
        float marchStart = 12.0;
        float marchEnd = min(distanceToSurface, 85.0);
        if (marchEnd <= marchStart) return surfaceColor;

        vec3 direction = ray / distanceToSurface;
        const int steps = 6;
        float stepLength = (marchEnd - marchStart) / float(steps);
        float opticalDepth = 0.0;
        // Integrate the low mist banks along the ray up to the visible surface.
        for (int step = 0; step < steps; step++) {
            vec3 point = cameraPosition + direction * (marchStart + (float(step) + 0.5) * stepLength);
            float heightDensity = exp(-max(point.y - 0.6, 0.0) * 0.44);
            float banks = smoothstep(0.34, 0.72, driftingNoise(point.xz * 0.008 + point.y * vec2(0.013, -0.01)));
            float clearing = smoothstep(11.0, 26.0, length(point.xz));
            opticalDepth += (0.002 + heightDensity * mix(0.009, 0.14, banks) * clearing) * stepLength;
        }

        vec3 scattering = mistColor * (0.64 + 0.55 * moonGlow(direction));
        return mix(scattering, surfaceColor, exp(-opticalDepth));
    }
`;

const skyVertex = /* glsl */ `
    varying vec3 skyDirection;

    void main() {
        skyDirection = position;
        vec3 viewDirection = mat3(viewMatrix) * position;
        gl_Position = (projectionMatrix * vec4(viewDirection, 1.0)).xyww;
    }
`;

const skyFragment = /* glsl */ `
    uniform samplerCube nightSky;
    varying vec3 skyDirection;

    void main() {
        vec3 direction = normalize(skyDirection);
        float elevation = max(direction.y, 0.0);
        float horizon = exp(-elevation * 6.0);
        float moonlight = moonGlow(direction);
        vec3 sky = mix(vec3(0.012, 0.015, 0.011), mistColor * 0.78, horizon);
        sky += vec3(0.017, 0.019, 0.013) * moonlight;

        vec2 cloudPosition = direction.xz / (0.33 + elevation) * 0.36;
        float clouds = smoothstep(0.40, 0.64, driftingNoise(cloudPosition));
        clouds *= smoothstep(0.0, 0.16, elevation);
        float stars = textureCube(nightSky, vec3(-direction.x, direction.yz)).r;
        sky += vec3(0.24, 0.26, 0.20) * stars * smoothstep(0.03, 0.3, elevation) * (1.0 - clouds);
        sky = mix(sky, sky * 0.48 + vec3(0.005, 0.006, 0.004), clouds);

        float moonAngle = length(direction - moonDirection);
        float moonEdge = max(fwidth(moonAngle), 0.001);
        float moonDisc = 1.0 - smoothstep(0.022 - moonEdge, 0.022 + moonEdge, moonAngle);
        sky += vec3(0.85, 0.79, 0.60) * (0.067 * exp(-moonAngle * 20.0) + moonDisc) * (1.0 - 0.72 * clouds);
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
    }
`;

function makeDriftTexture() {
    const size = 32;
    const values = new Uint8Array(size * size);
    let seed = 41;
    for (let index = 0; index < values.length; index++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        values[index] = seed >>> 24;
    }
    const texture = new THREE.DataTexture(values, size, size, THREE.RedFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

export class CourtyardAtmosphere {
    constructor(scene) {
        this.uniforms = {
            driftNoise: { value: makeDriftTexture() },
            atmosphereTime: { value: 0 },
            moonDirection: { value: new THREE.Vector3(-0.38, 0.34, 0.86).normalize() },
            mistColor: { value: new THREE.Color(0x49513e) },
        };
        this.startedAt = performance.now();

        const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
            uniforms: {
                ...this.uniforms,
                nightSky: {
                    value: new THREE.CubeTextureLoader().load(
                        ["px", "nx", "py", "ny", "pz", "nz"].map(face => `${skyboxPath}/bw_${face}.png`)
                    ),
                },
            },
            vertexShader: skyVertex,
            fragmentShader: atmosphere + skyFragment,
            side: THREE.BackSide,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
        }));
        sky.name = "Moonlit sky";
        sky.frustumCulled = false;
        sky.raycast = () => {};
        sky.renderOrder = -Infinity;
        scene.add(sky);
    }

    addFog(root, { weathered = false } = {}) {
        const materials = new Set();
        root.traverse(object => {
            if (!object.isMesh) return;
            for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
                materials.add(material);
            }
        });
        for (const material of materials) {
            material.customProgramCacheKey = () => weathered ? "weathered courtyard fog" : "courtyard fog";
            material.onBeforeCompile = shader => {
                Object.assign(shader.uniforms, this.uniforms);
                shader.vertexShader = /* glsl */ `
                    varying vec3 fogWorldPosition;
                ` + shader.vertexShader.replace("#include <project_vertex>", /* glsl */ `
                    #include <project_vertex>
                    vec4 fogPosition = vec4(transformed, 1.0);
                    #ifdef USE_BATCHING
                        fogPosition = batchingMatrix * fogPosition;
                    #endif
                    #ifdef USE_INSTANCING
                        fogPosition = instanceMatrix * fogPosition;
                    #endif
                    fogWorldPosition = (modelMatrix * fogPosition).xyz;
                `);
                shader.fragmentShader = atmosphere + courtyardFog
                    + shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
                        ${weathered ? "outgoingLight *= stoneWeathering(fogWorldPosition);" : ""}
                        outgoingLight = scatterMist(outgoingLight);
                        #include <opaque_fragment>
                    `);
            };
        }
    }

    update() {
        const elapsed = (performance.now() - this.startedAt) * 0.001;
        this.uniforms.atmosphereTime.value = elapsed;
        return elapsed;
    }
}
