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
    metalness: 0.7,
    emissive: 0x4488ff,
    emissiveIntensity: 0.2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 5, 0);
  return { mesh, radius };
}
