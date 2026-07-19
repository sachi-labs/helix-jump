/**
 * Simple particle burst effect using Three.js Points.
 */
import * as THREE from 'three';

export class ParticleBurst {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
  }

  emit(x, y, z, color = 0xffffff, count = 12, speed = 3) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    const lifetimes = [];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      velocities.push(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed + 1,
        Math.cos(phi) * Math.cos(theta) * speed
      );
      lifetimes.push(0.3 + Math.random() * 0.4);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color,
      size: 0.3,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.particles.push({
      points,
      velocities,
      lifetimes,
      age: 0,
      maxAge: Math.max(...lifetimes),
    });

    // Limit max particle systems
    if (this.particles.length > 30) {
      const old = this.particles.shift();
      this.scene.remove(old.points);
      old.points.geometry.dispose();
      old.points.material.dispose();
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.points);
        p.points.geometry.dispose();
        p.points.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const pos = p.points.geometry.attributes.position;
      const arr = pos.array;
      const alpha = 1 - p.age / p.maxAge;
      p.points.material.opacity = alpha;
      for (let j = 0; j < arr.length / 3; j++) {
        arr[j * 3] += p.velocities[j * 3] * dt;
        arr[j * 3 + 1] += p.velocities[j * 3 + 1] * dt;
        arr[j * 3 + 2] += p.velocities[j * 3 + 2] * dt;
        // Slow down
        p.velocities[j * 3] *= 0.95;
        p.velocities[j * 3 + 1] *= 0.95;
        p.velocities[j * 3 + 2] *= 0.95;
      }
      pos.needsUpdate = true;
    }
  }
}
