/**
 * Helix tower — stacked ring segments with gaps.
 * Built procedurally with Three.js geometry.
 */
import * as THREE from 'three';

const COLORS = [
  0xff4757, 0xff6b81, 0xffa502, 0xffd43b,
  0x2ed573, 0x26de81, 0x1e90ff, 0x3742fa,
  0x5f27cd, 0x8854d0, 0xfd79a8, 0x00cec9,
];

export class HelixTower {
  constructor(group, numLevels = 80) {
    this.group = group;
    this.numLevels = numLevels;
    this.platforms = []; // { mesh, bodyIndex, color, y, isGap }
    this.gapIndex = 0;   // which segment in the ring is the gap
    this.gapAngle = Math.PI * 0.5; // how wide the gap is
    this.lastLevelPassed = -1; // track for scoring

    // Configuration
    this.ringRadius = 3;
    this.segments = 8;
    this.segmentWidth = (Math.PI * 2 * this.ringRadius) / this.segments * 0.45;
    this.segmentDepth = 0.8;
    this.segmentHeight = 0.25;
    this.levelHeight = 0.6;

    this._build();
  }

  _build() {
    for (let level = 0; level < this.numLevels; level++) {
      // Gap rotates progressively to form the helix
      const gapSegment = (level * 3) % this.segments;
      const color = COLORS[level % COLORS.length];
      const y = this.numLevels * this.levelHeight - level * this.levelHeight;

      for (let seg = 0; seg < this.segments; seg++) {
        // Every other level, skip 2 segments for the gap (harder)
        const gapCount = level % 3 === 0 ? 2 : 1;
        let isGap = false;
        for (let g = 0; g < gapCount; g++) {
          if (seg === (gapSegment + g) % this.segments) isGap = true;
        }

        const angle = (seg / this.segments) * Math.PI * 2;
        const cx = Math.cos(angle) * this.ringRadius;
        const cz = Math.sin(angle) * this.ringRadius;

        // Each platform segment is a box
        const geo = new THREE.BoxGeometry(this.segmentWidth, this.segmentHeight, this.segmentDepth);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.4,
          metalness: 0.3,
          emissive: color,
          emissiveIntensity: isGap ? 0 : 0.08,
        });
        const mesh = new THREE.Mesh(geo, mat);

        // Position ring segment — radial orientation
        mesh.position.set(cx, y - this.numLevels * this.levelHeight / 2, cz);
        mesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(cx, 0, cz).normalize()
        );

        this.group.add(mesh);

        if (!isGap) {
          this.platforms.push({
            mesh,
            color,
            y,
            level,
            localX: cx,
            localZ: cz,
            segmentWidth: this.segmentWidth,
            segmentDepth: this.segmentDepth,
            segmentHeight: this.segmentHeight,
          });
        }
      }
    }
  }
}
