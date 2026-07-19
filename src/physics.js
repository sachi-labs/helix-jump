/**
 * Cannon-es physics world for Helix Jump.
 */
import * as CANNON from 'cannon-es';

export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -12, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.restitution = 0.6;
    this.world.defaultContactMaterial.friction = 0.3;

    // Ground death plane (very far down)
    const groundBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    groundBody.position.set(0, -30, 0);
    this.world.addBody(groundBody);
    this.groundBody = groundBody;

    // Ball body
    this.ballBody = null;

    // All platform bodies (updated each frame to follow tower rotation)
    this.platformBodies = [];
    this.platformPositions = []; // local positions relative to tower center
    this.platformQuaternions = []; // local quaternions

    // Cylinder wall bodies (invisible)
    this.wallBodies = [];

    this._tempVec = new CANNON.Vec3();
    this._tempQuat = new CANNON.Quaternion();
  }

  createBall(radius, x, y, z) {
    const body = new CANNON.Body({ mass: 1 });
    body.addShape(new CANNON.Sphere(radius));
    body.position.set(x, y, z);
    // Slightly lower restitution for the ball
    body.linearDamping = 0.05;
    body.angularDamping = 0.3;
    body.ccdRadius = radius;
    body.ccdMotionThreshold = 0.01;
    this.world.addBody(body);
    this.ballBody = body;
    return body;
  }

  addPlatform(innerRadius, outerRadius, startAngle, endAngle, height, localY) {
    return this.addPlatformArc(
      innerRadius,
      outerRadius,
      startAngle,
      endAngle,
      height,
      localY
    );
  }

  addPlatformArc(innerRadius, outerRadius, startAngle, endAngle, height, localY) {
    const ringRadius = (innerRadius + outerRadius) / 2;
    const centerAngle = (startAngle + endAngle) / 2;
    const arcAngle = endAngle - startAngle;
    const width = 2 * ringRadius * Math.sin(arcAngle / 2);
    const depth = outerRadius - innerRadius;
    const localX = Math.cos(centerAngle) * ringRadius;
    const localZ = Math.sin(centerAngle) * ringRadius;
    const localRotation = Math.PI / 2 - centerAngle;

    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC });
    body.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2)));
    body.position.set(localX, localY, localZ);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), localRotation);
    this.world.addBody(body);
    this.platformBodies.push(body);
    this.platformPositions.push(new CANNON.Vec3(localX, localY, localZ));
    const localQuaternion = new CANNON.Quaternion();
    localQuaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), localRotation);
    this.platformQuaternions.push(localQuaternion);
    return body;
  }

  addCentralColumn(radius, height) {
    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    body.addShape(new CANNON.Cylinder(radius, radius, height, 8));
    body.position.set(0, 0, 0);
    this.world.addBody(body);
    return body;
  }

  addWall(radius, height, segments = 32) {
    // Use multiple thin box bodies arranged in a cylinder
    const count = segments;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
      // Thin tall box
      const wallW = 0.4;
      const wallD = radius * 0.06;
      body.addShape(new CANNON.Box(new CANNON.Vec3(wallW / 2, height / 2, wallD / 2)));
      body.position.set(x, 0, z);
      // Rotate box to face radially outward... actually just place boxes in a ring
      // Each box is positioned tangentially to form a ring
      this.world.addBody(body);
      this.wallBodies.push(body);
    }
  }

  /**
   * Update platform positions to follow the tower's current rotation angle.
   * Called each frame before physics step.
   */
  updateTowerRotation(angleRad) {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    for (let i = 0; i < this.platformBodies.length; i++) {
      const local = this.platformPositions[i];
      const body = this.platformBodies[i];
      // Rotate around Y axis
      const rx = local.x * cos - local.z * sin;
      const rz = local.x * sin + local.z * cos;
      body.position.set(rx, local.y, rz);
      this._tempQuat.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), angleRad);
      this._tempQuat.mult(this.platformQuaternions[i], body.quaternion);
      body.updateAABB(); // So broadphase picks up the new position
    }
  }

  step(dt) {
    this.world.step(1 / 60, dt, 3);
  }
}
