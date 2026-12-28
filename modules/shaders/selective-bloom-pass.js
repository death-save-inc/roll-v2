import * as THREE from "three";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/**
 * Selective Bloom Pass that excludes specific objects from bloom effect
 * Uses material swapping during bloom render to exclude certain objects
 */
export class SelectiveBloomPass extends Pass {
  constructor(resolution, strength, radius, threshold) {
    super();

    // Create the actual bloom pass that will do the work
    this.bloomPass = new UnrealBloomPass(
      resolution,
      strength !== undefined ? strength : 1.0,
      radius !== undefined ? radius : 0.0,
      threshold !== undefined ? threshold : 0.0
    );

    // Dark material for excluded objects
    this.darkMaterial = new THREE.MeshBasicMaterial({ 
      color: new THREE.Color(0, 0, 0),
      transparent: false
    });
    
    // Store original materials during rendering
    this.materials = {};
    
    // Store scene and camera references
    this.scene = null;
    this.camera = null;
  }

  // Delegate properties to the inner bloom pass
  get threshold() {
    return this.bloomPass.threshold;
  }

  set threshold(value) {
    this.bloomPass.threshold = value;
  }

  get strength() {
    return this.bloomPass.strength;
  }

  set strength(value) {
    this.bloomPass.strength = value;
  }

  get radius() {
    return this.bloomPass.radius;
  }

  set radius(value) {
    this.bloomPass.radius = value;
  }

  dispose() {
    this.bloomPass.dispose();
    this.darkMaterial.dispose();

    // Clean up stored materials
    for (const uuid in this.materials) {
      delete this.materials[uuid];
    }
  }

  setSize(width, height) {
    this.bloomPass.setSize(width, height);
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    // Use stored scene and camera references
    const scene = this.scene;
    const camera = this.camera;
    
    if (!scene) {
      // Fallback to regular bloom if we can't get scene
      this.bloomPass.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      return;
    }

    // Store the current render target
    const currentRenderTarget = renderer.getRenderTarget();

    try {
      // Apply material masking for bloom exclusion
      this.applyBloomMask(scene);
      
      // Render bloom pass with masked materials
      this.bloomPass.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);

    } finally {
      // Always restore original materials, even if there's an error
      this.restoreOriginalMaterials(scene);
      
      // Restore render target
      renderer.setRenderTarget(currentRenderTarget);
    }
  }

  applyBloomMask(scene) {
    scene.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        if (this.shouldExcludeFromBloom(obj)) {
          // Store original material and replace with dark material
          this.materials[obj.uuid] = obj.material;
          
          // Handle both single materials and material arrays
          if (Array.isArray(obj.material)) {
            // For material arrays, replace all materials with dark material
            obj.material = obj.material.map(() => this.darkMaterial);
          } else {
            // For single materials
            obj.material = this.darkMaterial;
          }
        }
      }
    });
  }

  restoreOriginalMaterials(scene) {
    scene.traverse((obj) => {
      if (obj.isMesh && this.materials[obj.uuid]) {
        // Restore original material (handles both arrays and single materials)
        obj.material = this.materials[obj.uuid];
        delete this.materials[obj.uuid];
      }
    });
  }

  /**
   * Determine if an object should be excluded from bloom
   */
  shouldExcludeFromBloom(obj) {
    // Check if object has a userData flag
    if (obj.userData.excludeFromBloom === true) {
      return true;
    }

    // Check if object is tagged as a card
    if (obj.userData.isCard === true) {
      return true;
    }

    return false;
  }
}
