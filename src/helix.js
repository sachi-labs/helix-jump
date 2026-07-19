/**
 * Helix tower — stacked ring segments with gaps.
 * Built procedurally with Three.js geometry.
 */
import * as THREE from 'three';

export class HelixTower {
  constructor(group, numLevels = 80) {
    this.group = group;
    this.numLevels = numLevels;
    this.platforms = [];
    this.gapIndex = 0;
    this.lastLevelPassed = -1;

    // Configuration
    this.innerRadius = 2.2;
    this.outerRadius = 3.8;
    this.ringRadius = (this.innerRadius + this.outerRadius) / 2;
    this.segments = 8;
    this.segAngle = (Math.PI * 2) / this.segments;
    this.gapAngle = this.segAngle * 0.15;
    this.segmentWidth = this.ringRadius * (this.segAngle - this.gapAngle);
    this.segmentDepth = this.outerRadius - this.innerRadius;
    this.segmentHeight = 0.25;
    this.levelHeight = 0.6;

    this._build();
  }

  _createSegmentGeometry(startAngle, endAngle) {
    const shape = new THREE.Shape();

    shape.moveTo(
      Math.cos(startAngle) * this.outerRadius,
      Math.sin(startAngle) * this.outerRadius
    );
    shape.absarc(0, 0, this.outerRadius, startAngle, endAngle, false);
    shape.lineTo(
      Math.cos(endAngle) * this.innerRadius,
      Math.sin(endAngle) * this.innerRadius
    );
    shape.absarc(0, 0, this.innerRadius, endAngle, startAngle, true);
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: this.segmentHeight,
      bevelEnabled: false,
      curveSegments: 12,
    });

    // Shapes are created in XY; rotate into XZ and center the extrusion on Y.
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, -this.segmentHeight / 2, 0);
    geometry.computeVertexNormals();

    return geometry;
  }

  _addCentralPole() {
    const towerHeight = this.numLevels * this.levelHeight;
    const geometry = new THREE.CylinderGeometry(0.6, 0.6, towerHeight, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0x888888,
      metalness: 0.8,
      roughness: 0.2,
      transparent: true,
      opacity: 0.3,
    });
    const pole = new THREE.Mesh(geometry, material);

    // The level stack is centered half a level above the group's origin.
    pole.position.y = this.levelHeight / 2;
    this.group.add(pole);
  }

  _build() {
    this._addCentralPole();

    const segmentGeometries = Array.from({ length: this.segments }, (_, seg) => {
      const startAngle = seg * this.segAngle + this.gapAngle / 2;
      const endAngle = (seg + 1) * this.segAngle - this.gapAngle / 2;

      return {
        startAngle,
        endAngle,
        geometry: this._createSegmentGeometry(startAngle, endAngle),
      };
    });

    for (let level = 0; level < this.numLevels; level++) {
      // Gap rotates progressively to form the helix
      const gapSegment = (level * 3) % this.segments;
      const levelColor = new THREE.Color().setHSL(
        ((level * 30) % 360) / 360,
        0.7,
        0.6
      );
      const color = levelColor.getHex();
      const y = this.numLevels * this.levelHeight - level * this.levelHeight;
      const localY = y - (this.numLevels * this.levelHeight) / 2;

      for (let seg = 0; seg < this.segments; seg++) {
        // Every other level, skip 2 segments for the gap (harder)
        const gapCount = level % 3 === 0 ? 2 : 1;
        const isGap = Array.from(
          { length: gapCount },
          (_, gapOffset) => (gapSegment + gapOffset) % this.segments
        ).includes(seg);

        if (isGap) continue;

        const { startAngle, endAngle, geometry } = segmentGeometries[seg];
        const centerAngle = (startAngle + endAngle) / 2;
        const localX = Math.cos(centerAngle) * this.ringRadius;
        const localZ = Math.sin(centerAngle) * this.ringRadius;

        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.4,
          metalness: 0.3,
          emissive: color,
          emissiveIntensity: 0.15,
        });
        const mesh = new THREE.Mesh(geometry, material);

        mesh.position.y = localY;
        this.group.add(mesh);

        this.platforms.push({
          mesh,
          color,
          y,
          level,
          localX,
          localZ,
          segmentWidth: this.segmentWidth,
          segmentDepth: this.segmentDepth,
          segmentHeight: this.segmentHeight,
          innerRadius: this.innerRadius,
          outerRadius: this.outerRadius,
          startAngle,
          endAngle,
        });
      }
    }
  }
}
