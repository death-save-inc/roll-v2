export const screenVertexShader = /* glsl */ `
    varying vec2 vUv;

    void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
    }
`;

export const ditherFragmentShader = /* glsl */ `
    #include <tonemapping_pars_fragment>

    uniform sampler2D sceneColor;
    uniform sampler2D coverage;
    uniform sampler2D bloomColor;
    uniform vec2 resolution;
    uniform float pixelSize;
    uniform float colorSteps;
    uniform float ditherAmount;
    uniform float bloomStrength;
    uniform float outlineWidth;
    uniform bool protectObjects;
    uniform bool hasSelection;
    uniform bool protectOutlines;

    const float bayer[16] = float[16](
         0.0,  8.0,  2.0, 10.0,
        12.0,  4.0, 14.0,  6.0,
         3.0, 11.0,  1.0,  9.0,
        15.0,  7.0, 13.0,  5.0
    );

    float outlineAt(vec2 uv, float width) {
        vec2 delta = width / resolution;
        float center = texture2D(coverage, uv).g;
        float edge = max(
            max(texture2D(coverage, uv + vec2(delta.x, 0.0)).g,
                texture2D(coverage, uv - vec2(delta.x, 0.0)).g),
            max(texture2D(coverage, uv + vec2(0.0, delta.y)).g,
                texture2D(coverage, uv - vec2(0.0, delta.y)).g)
        );
        return smoothstep(0.02, 0.75, max(edge - center, 0.0));
    }

    void main() {
        vec2 pixel = floor(gl_FragCoord.xy);
        vec2 fullUV = (pixel + 0.5) / resolution;
        vec2 cell = floor((pixel + 0.5) / pixelSize);
        vec2 first = cell * pixelSize;
        vec2 last = min(first + pixelSize, resolution);
        vec2 gridUV = (floor(0.5 * (first + last)) + 0.5) / resolution;

        float protection = 0.0;
        if (protectObjects || pixelSize > 1.0) {
            vec3 fullCoverage = texture2D(coverage, fullUV).rgb;
            vec3 gridCoverage = texture2D(coverage, gridUV).rgb;
            // Keep the card silhouette and thin stock edges at their real width.
            if (fullCoverage.b != gridCoverage.b) gridUV = fullUV;
            if (protectObjects) {
                protection = fullCoverage.r;
                // Keep the original subpixel blend at transparent edges and
                // avoid repeating protected texels outside their silhouette.
                if (protection > 0.0 || gridCoverage.r > 0.0) gridUV = fullUV;
            }
        }

        vec4 hdr = texture2D(sceneColor, gridUV);
        if (bloomStrength > 0.0) {
            hdr.rgb += texture2D(bloomColor, gridUV).rgb * bloomStrength * (1.0 - protection);
        }

        float sharpOutline = 0.0;
        if (hasSelection) {
            if (protectOutlines) sharpOutline = outlineAt(fullUV, outlineWidth);
            else hdr.rgb += vec3(1.0, 0.85, 0.02) * 2.0 * outlineAt(gridUV, max(pixelSize, outlineWidth));
        }

        // All scene buffers are linear HDR. These are the only display transforms.
        vec3 display = linearToOutputTexel(vec4(ACESFilmicToneMapping(max(hdr.rgb, 0.0)), 1.0)).rgb;
        if (protection < 1.0 && (ditherAmount > 0.0 || colorSteps >= 2.0)) {
            float levels = max(colorSteps - 1.0, 1.0);
            float offset = 0.0;
            if (ditherAmount > 0.0) {
                ivec2 index = ivec2(mod(cell, 4.0));
                offset = ((bayer[index.y * 4 + index.x] + 0.5) / 16.0 - 0.5) * ditherAmount;
            }
            vec3 reduced = colorSteps >= 2.0
                ? floor(display * levels + 0.5 + offset) / levels
                : display + offset / 32.0;
            display = mix(clamp(reduced, 0.0, 1.0), display, protection);
        }

        display = mix(display, vec3(1.0, 0.93, 0.24), sharpOutline);
        gl_FragColor = vec4(display, hdr.a);
    }
`;
