/**
 * The player ball.
 */
import * as THREE from 'three';

export function createBall() {
  const radius = 0.35;
  const geo = new THREE.SphereGeometry(radius, 24, 24);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.8,
    emissive: 0x4488ff,
    emissiveIntensity: 0.4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, radius };
}
