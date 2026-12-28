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
            float heightDensity = exp(-max(point.y - 0.8, 0.0) * 0.23);
            float banks = smoothstep(0.25, 0.75, driftingNoise(point.xz * 0.005 + point.y * vec2(0.013, -0.01)));
            float clearing = smoothstep(10.0, 27.0, length(point.xz));
            opticalDepth += (0.004 + heightDensity * mix(0.018, 0.095, banks) * clearing) * stepLength;
        }

        vec3 scattering = mistColor * (0.72 + 0.7 * moonGlow(direction));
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
        vec3 sky = mix(vec3(0.008, 0.013, 0.029), mistColor * 0.78, horizon);
        sky += vec3(0.031, 0.046, 0.072) * moonlight;

        vec2 cloudPosition = direction.xz / (0.33 + elevation) * 0.36;
        float clouds = smoothstep(0.33, 0.71, driftingNoise(cloudPosition));
        clouds *= smoothstep(0.0, 0.16, elevation);
        float stars = textureCube(nightSky, vec3(-direction.x, direction.yz)).r;
        sky += vec3(0.38, 0.52, 0.8) * stars * smoothstep(0.03, 0.3, elevation) * (1.0 - clouds);
        sky += vec3(0.024, 0.034, 0.049) * clouds * (0.35 + moonlight);

        float moonAngle = length(direction - moonDirection);
        float moonEdge = max(fwidth(moonAngle), 0.001);
        float moonDisc = 1.0 - smoothstep(0.022 - moonEdge, 0.022 + moonEdge, moonAngle);
        sky += vec3(1.0, 1.16, 1.42) * (0.13 * exp(-moonAngle * 17.0) + moonDisc) * (1.0 - 0.72 * clouds);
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
            mistColor: { value: new THREE.Color(0x456479) },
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

    addFog(root) {
        root.traverse(object => {
            if (!object.isMesh) return;
            object.material.onBeforeCompile = shader => {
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
                        outgoingLight = scatterMist(outgoingLight);
                        #include <opaque_fragment>
                    `);
            };
        });
    }

    update() {
        const elapsed = (performance.now() - this.startedAt) * 0.001;
        this.uniforms.atmosphereTime.value = elapsed;
        return elapsed;
    }
}
