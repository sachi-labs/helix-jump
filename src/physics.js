/**
 * Cannon-es physics world for Helix Jump.
 * Simplified — platform collision is now manual (no Cannon-es platform bodies).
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

    // Cylinder wall bodies (invisible)
    this.wallBodies = [];
  }

  createBall(radius, x, y, z) {
    const body = new CANNON.Body({ mass: 1 });
    body.addShape(new CANNON.Sphere(radius));
    body.position.set(x, y, z);
    // Lower damping for more dynamic feel
    body.linearDamping = 0.02;
    body.angularDamping = 0.1;
    body.ccdRadius = radius;
    body.ccdMotionThreshold = 0.01;
    this.world.addBody(body);
    this.ballBody = body;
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
      this.world.addBody(body);
      this.wallBodies.push(body);
    }
  }

  step(dt) {
    this.world.step(1 / 60, dt, 3);
  }
}
