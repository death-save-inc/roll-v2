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
    uniform float printGrade;
    uniform float bloomStrength;
    uniform float outlineWidth;
    uniform vec3 accentColor;
    uniform bool protectObjects;
    uniform bool hasSelection;
    uniform bool protectOutlines;

    const float bayer[16] = float[16](
         0.0,  8.0,  2.0, 10.0,
        12.0,  4.0, 14.0,  6.0,
         3.0, 11.0,  1.0,  9.0,
        15.0,  7.0, 13.0,  5.0
    );
    const vec3 lumaWeights = vec3(0.2126, 0.7152, 0.0722);

    vec3 gradePrint(vec3 color, vec2 uv) {
        float luma = dot(color, lumaWeights);
        float ink = luma * (0.96 + 0.04 * luma);
        vec3 paperTint = mix(vec3(0.88, 1.02, 0.91), vec3(1.05, 0.99, 0.88),
            smoothstep(0.22, 0.74, luma));
        float edge = smoothstep(0.28, 1.28, length(uv * 2.0 - 1.0));
        vec3 graded = ink * paperTint + (color - luma) * 0.66;
        return graded * (1.0 - 0.13 * edge);
    }

    float grainAt(vec2 cell) {
        vec3 hash = fract(vec3(cell.xyx) * 0.1031);
        hash += dot(hash, hash.yzx + 33.33);
        return fract((hash.x + hash.y) * hash.z) - 0.5;
    }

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

        float outline = 0.0;
        if (hasSelection) {
            outline = protectOutlines ? outlineAt(fullUV, outlineWidth)
                : outlineAt(gridUV, max(pixelSize, outlineWidth));
        }

        // All scene buffers are linear HDR. These are the only display transforms.
        vec3 display = linearToOutputTexel(vec4(ACESFilmicToneMapping(max(hdr.rgb, 0.0)), 1.0)).rgb;
        // Strong color from the spell and lettering survives the print grade.
        float chroma = max(max(display.r, display.g), display.b) - min(min(display.r, display.g), display.b);
        float grade = printGrade * (1.0 - protection) * (1.0 - smoothstep(0.14, 0.50, chroma));
        if (grade > 0.0) display = mix(display, gradePrint(display, gridUV), grade);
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
            if (printGrade > 0.0 && colorSteps >= 2.0) {
                // Screen the ink density together so shadows keep a single hue.
                float luma = dot(display, lumaWeights);
                float screenedLuma = floor(luma * levels + 0.5 + offset) / levels;
                reduced = mix(reduced, display + screenedLuma - luma, printGrade);
            }
            display = mix(clamp(reduced, 0.0, 1.0), display, protection);
        }

        if (grade > 0.0) {
            float luma = dot(display, lumaWeights);
            float grain = grainAt(cell) * smoothstep(0.015, 0.22, luma) * (1.0 - 0.55 * luma);
            display = clamp(display + 0.085 * grain * grade, 0.0, 1.0);
        }
        display = mix(display, accentColor, outline);
        gl_FragColor = vec4(display, hdr.a);
    }
`;
