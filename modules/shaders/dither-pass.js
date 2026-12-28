import { DitherShader } from './dither-shader.js'

export function DitherPassGen({ THREE, Pass, FullScreenQuad }) {
  return class DitherPass extends Pass {
    constructor({
      resolution = new THREE.Vector2(0, 0),
      bias = 0,
      excludedColor = new THREE.Vector3(1, 1, 0),
      tolerance = 0.05,
      pixelSize = 2.5,
      scanlineStrength = 2.25,
      scanlineDensity = 10.0
    } = {}) {
      super();

      this.time = 0;

      this._fsQuad = new FullScreenQuad(new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.clone(DitherShader.uniforms),
        vertexShader: DitherShader.vertexShader,
        fragmentShader: DitherShader.fragmentShader,
      }));

      this._fsQuad.material.uniforms.resolution.value = resolution;
      this._fsQuad.material.uniforms.bias.value = bias;
      this._fsQuad.material.uniforms.excludedColor.value = excludedColor;
      this._fsQuad.material.uniforms.tolerance.value = tolerance;
      this._fsQuad.material.uniforms.pixelSize.value = pixelSize;
      this._fsQuad.material.uniforms.scanlineStrength.value = scanlineStrength;
      this._fsQuad.material.uniforms.scanlineDensity.value = scanlineDensity;

      this._uniforms = this._fsQuad.material.uniforms;
    }

    render(renderer, writeBuffer, readBuffer, deltaTime /*, maskActive */) {
      this._uniforms.textureSampler.value = readBuffer.texture;

      this.time += deltaTime || 0;
      this._uniforms.uTime.value = this.time;

      if (this.renderToScreen) {
        renderer.setRenderTarget(null);
      } else {
        renderer.setRenderTarget(writeBuffer);
        if (this.clear) renderer.clear();
      }

      this._fsQuad.render(renderer);
    }

    setSize(width, height) {
      this._uniforms.resolution.value.set(width, height);
    }

    get bias() { return this._uniforms.bias.value; }
    set bias(value) { this._uniforms.bias.value = value; }

    get tolerance() { return this._uniforms.tolerance.value; }
    set tolerance(value) { this._uniforms.tolerance.value = value; }

    get pixelSize() { return this._uniforms.pixelSize.value; }
    set pixelSize(value) { this._uniforms.pixelSize.value = value; }

    get scanlineStrength() { return this._uniforms.scanlineStrength.value; }
    set scanlineStrength(value) { this._uniforms.scanlineStrength.value = value; }

    get scanlineDensity() { return this._uniforms.scanlineDensity.value; }
    set scanlineDensity(value) { this._uniforms.scanlineDensity.value = value; }

  };
}
