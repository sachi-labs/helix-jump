/**
 * Core game class — ties Three.js, Cannon-es, controls, audio, and UI together.
 * Platform collision handled manually (no Cannon-es platform bodies).
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from './physics.js';
import { Controls } from './controls.js';
import { AudioManager } from './audio.js';
import { ParticleBurst } from './particles.js';
import { HelixTower } from './helix.js';
import { createBall } from './ball.js';

const STATES = { START: 0, PLAYING: 1, GAME_OVER: 2 };

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = STATES.START;

    // Three.js setup
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // Scene
    this.scene = new THREE.Scene();
    this._setupBackground();
    this._setupLights();

    // Camera
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 5, 6);
    this.camera.lookAt(0, 0, 0);
    this._cameraTarget = new THREE.Vector3(0, 0, 0);
    this._cameraOffset = new THREE.Vector3(0, 5, 6);

    // Tower group (rotates)
    this.towerGroup = new THREE.Group();
    this.towerGroup.position.y = 0;
    this.scene.add(this.towerGroup);
    this._towerRotation = 0; // current rotation angle (radians)
    this._targetRotation = 0; // smoothed toward this

    // Build helix tower
    this.helix = new HelixTower(this.towerGroup, 80);

    // Ball — spawn at center above the tower
    const { mesh: ballMesh, radius: ballRadius } = createBall();
    this.ballMesh = ballMesh;
    this.ballRadius = ballRadius;
    this.scene.add(ballMesh);

    // Physics
    this.physics = new PhysicsWorld();
    const spawnY = this.helix.numLevels * this.helix.levelHeight + 1;
    this.physics.createBall(ballRadius, 0, spawnY, 0);
    this.ballBody = this.physics.ballBody;
    // Freeze ball until the player starts (START state)
    this.ballBody.type = CANNON.Body.STATIC;
    this.ballBody.velocity.set(0, 0, 0);
    this.ballBody.angularVelocity.set(0, 0, 0);

    // Add outer wall only (no central column — center is open)
    const towerHeight = this.helix.numLevels * this.helix.levelHeight;
    this.physics.addWall(this.helix.outerRadius + 0.8, towerHeight + 10, 24);

    // Controls
    this.controls = new Controls(canvas);

    // Audio
    this.audio = new AudioManager();

    // Particles
    this.particles = new ParticleBurst(this.scene);

    // UI elements
    this.startScreen = document.getElementById('start-screen');
    this.hud = document.getElementById('hud');
    this.gameOverScreen = document.getElementById('game-over-screen');
    this.finalScore = document.getElementById('final-score');
    this.bestScore = document.getElementById('best-score');
    document.getElementById('try-again-btn').addEventListener('click', () => this.restart());
    document.getElementById('mute-btn').addEventListener('click', () => {
      const muted = this.audio.toggleMute();
      document.getElementById('mute-btn').textContent = muted ? '🔇' : '🔊';
    });

    // State
    this.score = 0;
    this.best = parseInt(localStorage.getItem('helixjump_best') || '0', 10);
    this.bestScore.textContent = `Best: ${this.best}`;

    // Collision tracking
    this._lastPlatformLevel = -1;
    this._lastCollisionTime = 0;

    // Resize
    window.addEventListener('resize', () => this._resize());
    this._resize();

    // Start game loop
    this._lastTime = performance.now();
    this._gameLoop = this._gameLoop.bind(this);
    requestAnimationFrame(this._gameLoop);

    // Click/tap to start
    this._startHandler = () => this._startGame();
    this.startScreen.addEventListener('click', this._startHandler);
    this.startScreen.addEventListener('touchstart', this._startHandler, { passive: true });

    // Screen shake
    this._shakeAmount = 0;
  }

  _setupBackground() {
    // Gradient sky via canvas texture
    const c = document.createElement('canvas');
    c.width = 2; c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#87CEEB');   // light blue
    grad.addColorStop(0.5, '#B19CD9'); // soft purple
    grad.addColorStop(1, '#1a1a2e');   // dark at bottom
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2, 256);
    const tex = new THREE.CanvasTexture(c);
    this.scene.background = tex;
  }

  _setupLights() {
    const ambient = new THREE.AmbientLight(0x404060, 0.5);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
    dirLight.position.set(5, 15, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x8888ff, 0.6);
    rimLight.position.set(-5, 0, -5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xffaa88, 0.3);
    fillLight.position.set(-3, 5, -3);
    this.scene.add(fillLight);
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _startGame() {
    if (this.state !== STATES.START) return;
    this.state = STATES.PLAYING;
    this.startScreen.classList.add('hidden');
    this.hud.classList.add('visible');
    document.getElementById('mute-btn').style.display = 'flex';
    // Re-enable ball physics now that we're playing
    this.ballBody.type = CANNON.Body.DYNAMIC;
    this.ballBody.wakeUp();
    // Unmute on first interaction
    if (this.audio.ctx && this.audio.ctx.state === 'suspended') {
      this.audio.ctx.resume();
    }
  }

  restart() {
    this.state = STATES.START;
    this.gameOverScreen.classList.remove('visible');
    this.hud.classList.remove('visible');
    this.hud.textContent = '0';
    this.startScreen.classList.remove('hidden');
    this.score = 0;
    this._lastPlatformLevel = -1;
    this._towerRotation = 0;
    this._targetRotation = 0;
    this.towerGroup.rotation.y = 0;

    const spawnY = this.helix.numLevels * this.helix.levelHeight + 1;
    this.ballBody.position.set(0, spawnY, 0);
    this.ballBody.velocity.set(0, 0, 0);
    this.ballBody.angularVelocity.set(0, 0, 0);
    this.ballBody.quaternion.set(0, 0, 0, 1);
    this.ballBody.type = CANNON.Body.STATIC;

    this._shakeAmount = 0;
  }

  gameOver() {
    if (this.state === STATES.GAME_OVER) return;
    this.state = STATES.GAME_OVER;
    this.audio.gameOver();
    this._shakeAmount = 0.3;

    this.finalScore.textContent = this.score;
    if (this.score > this.best) {
      this.best = this.score;
      localStorage.setItem('helixjump_best', String(this.best));
    }
    this.bestScore.textContent = `Best: ${this.best}`;
    this.gameOverScreen.classList.add('visible');
    this.hud.classList.remove('visible');
  }

  _gameLoop(time) {
    requestAnimationFrame(this._gameLoop);
    const rawDt = (time - this._lastTime) / 1000;
    this._lastTime = time;

    // Clamp dt to avoid spiral of death
    const dt = Math.min(rawDt, 0.05);

    // Update controls
    const rotInput = this.controls.update();

    if (this.state === STATES.PLAYING) {
      // Rotate tower based on input
      const rotSpeed = 4.0;
      this._targetRotation += rotInput * rotSpeed * dt;
    }

    // Smoothly lerp rotation
    this._towerRotation += (this._targetRotation - this._towerRotation) * Math.min(1, dt * 12);
    this.towerGroup.rotation.y = this._towerRotation;

    // Physics step only while playing — freeze ball motion on START / GAME_OVER
    if (this.state === STATES.PLAYING) {
      this.physics.step(dt);
    }

    // Sync ball mesh with physics body
    this.ballMesh.position.copy(this.ballBody.position);
    this.ballMesh.quaternion.copy(this.ballBody.quaternion);

    // Manual platform collision (no Cannon-es platform bodies needed)
    if (this.state === STATES.PLAYING) {
      this._handlePlatformCollision();
    }

    // Particles update
    this.particles.update(dt);

    // Check death (ball fell off bottom)
    if (this.ballBody.position.y < -10 && this.state === STATES.PLAYING) {
      this.gameOver();
    }

    // Camera follow (smooth)
    const ballY = this.ballMesh.position.y;
    const ballX = this.ballMesh.position.x;
    const ballZ = this.ballMesh.position.z;
    const camY = Math.max(ballY + 5, 3);
    const camDist = 6;
    this._cameraTarget.lerp(new THREE.Vector3(ballX * 0.3, ballY, ballZ * 0.3), dt * 3);

    // Smooth camera position
    const tx = this._cameraTarget.x;
    const tz = this._cameraTarget.z;
    this.camera.position.lerp(new THREE.Vector3(tx, camY, tz + camDist), dt * 3);
    this.camera.lookAt(this._cameraTarget);

    // Screen shake
    if (this._shakeAmount > 0) {
      const sx = (Math.random() - 0.5) * this._shakeAmount;
      const sy = (Math.random() - 0.5) * this._shakeAmount;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this._shakeAmount *= 0.9;
      if (this._shakeAmount < 0.001) this._shakeAmount = 0;
    }

    // Render
    this.renderer.render(this.scene, this.camera);
  }

  _handlePlatformCollision() {
    const bx = this.ballBody.position.x;
    const by = this.ballBody.position.y;
    const bz = this.ballBody.position.z;
    const radius = this.ballRadius;
    const bottom = by - radius;

    // Check each platform segment
    for (const p of this.helix.platforms) {
      // Platform Y position in physics world space
      const pLocalY = p.y - (this.helix.numLevels * this.helix.levelHeight) / 2;
      const platformTop = pLocalY + this.helix.segmentHeight / 2;
      const platformBottom = pLocalY - this.helix.segmentHeight / 2;

      // Only check platforms near the ball
      if (bottom > platformTop + 0.1 || by < platformBottom) continue;

      // Check if ball is within this platform's radial range
      const dist = Math.sqrt(bx * bx + bz * bz);
      if (dist < p.innerRadius || dist > p.outerRadius) continue;

      // Check if ball is within this platform's angular range (accounting for tower rotation)
      const ballAngle = Math.atan2(bz, bx);
      let startAngle = p.startAngle + this._towerRotation;
      let endAngle = p.endAngle + this._towerRotation;
      // Normalize angles to [0, 2PI)
      startAngle = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      endAngle = ((endAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const normalizedBallAngle = ((ballAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

      let onPlatform = false;
      if (startAngle < endAngle) {
        onPlatform = normalizedBallAngle >= startAngle && normalizedBallAngle <= endAngle;
      } else {
        onPlatform = normalizedBallAngle >= startAngle || normalizedBallAngle <= endAngle;
      }

      if (onPlatform) {
        // Ball landed on platform — bounce it
        this.ballBody.position.y = platformTop + radius + 0.01; // push above surface
        const vy = this.ballBody.velocity.y;
        if (vy < 0) {
          this.ballBody.velocity.y = -vy * 0.6; // bounce with restitution
          // Add slight random horizontal deflection
          this.ballBody.velocity.x += (Math.random() - 0.5) * 0.5;
          this.ballBody.velocity.z += (Math.random() - 0.5) * 0.5;
        }

        // Audio + particles (with cooldown)
        const now = performance.now();
        if (now - this._lastCollisionTime > 100) {
          this.audio.bounce();
          this.particles.emit(bx, platformTop, bz, p.color, 8, 2);
          this._lastCollisionTime = now;

          // Score
          const levelIndex = p.level;
          if (levelIndex > this._lastPlatformLevel && this._lastPlatformLevel >= 0) {
            const newLevels = levelIndex - this._lastPlatformLevel;
            this.score += newLevels;
            this.hud.textContent = String(this.score);
            this.audio.scoreTick();
          }
          this._lastPlatformLevel = levelIndex;
        }
        break; // Only handle one platform per frame
      }
    }
  }
}
