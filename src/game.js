/**
 * Core game class — ties Three.js, Cannon-es, controls, audio, and UI together.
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
    this.camera.position.set(0, 2, 8);
    this.camera.lookAt(0, 0, 0);
    this._cameraTarget = new THREE.Vector3(0, 0, 0);
    this._cameraOffset = new THREE.Vector3(0, 2, 8);

    // Tower group (rotates)
    this.towerGroup = new THREE.Group();
    this.towerGroup.position.y = 0;
    this.scene.add(this.towerGroup);
    this._towerRotation = 0; // current rotation angle (radians)
    this._targetRotation = 0; // smoothed toward this

    // Build helix tower
    this.helix = new HelixTower(this.towerGroup, 80);

    // Ball
    const { mesh: ballMesh, radius: ballRadius } = createBall();
    this.ballMesh = ballMesh;
    this.scene.add(ballMesh);

    // Physics
    this.physics = new PhysicsWorld();
    // Place ball on a top-level platform (platforms are at ringRadius from center)
    const spawn = this._getBallSpawnPosition();
    this.physics.createBall(ballRadius, spawn.x, spawn.y, spawn.z);
    this.ballBody = this.physics.ballBody;
    // Freeze ball until the player starts (START state)
    this.ballBody.type = CANNON.Body.STATIC;
    this.ballBody.velocity.set(0, 0, 0);
    this.ballBody.angularVelocity.set(0, 0, 0);

    // Add platform bodies
    for (const p of this.helix.platforms) {
      this.physics.addPlatform(
        p.segmentWidth, p.segmentHeight, p.segmentDepth,
        p.localX, p.y - this.helix.numLevels * this.helix.levelHeight / 2, p.localZ
      );
    }

    // Add cylinder walls and central column so the ball can't fall through the middle
    const towerHeight = this.helix.numLevels * this.helix.levelHeight;
    this.physics.addWall(this.helix.ringRadius + 0.8, towerHeight + 10, 24);
    this.physics.addCentralColumn(0.6, towerHeight + 10);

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

  _getBallSpawnPosition() {
    const p = this.helix.platforms.find((plat) => plat.level === 0);
    if (p) {
      return {
        x: p.localX,
        y: p.y - (this.helix.numLevels * this.helix.levelHeight / 2) + 0.5,
        z: p.localZ,
      };
    }
    return {
      x: 0,
      y: this.helix.numLevels * this.helix.levelHeight + 2,
      z: 0,
    };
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

    const spawn = this._getBallSpawnPosition();
    this.ballBody.position.set(spawn.x, spawn.y, spawn.z);
    this.ballBody.velocity.set(0, 0, 0);
    this.ballBody.angularVelocity.set(0, 0, 0);
    this.ballBody.quaternion.set(0, 0, 0, 1);
    this.ballBody.type = CANNON.Body.DYNAMIC;
    this.ballBody.wakeUp();

    this._shakeAmount = 0;
    this.startScreen.addEventListener('click', this._startHandler);
    this.startScreen.addEventListener('touchstart', this._startHandler, { passive: true });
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
      const rotSpeed = 2.5;
      this._targetRotation += rotInput * rotSpeed * dt;
    }

    // Smoothly lerp rotation
    this._towerRotation += (this._targetRotation - this._towerRotation) * Math.min(1, dt * 8);
    this.towerGroup.rotation.y = this._towerRotation;

    // Update physics bodies to follow tower rotation (always, so platforms stay synced)
    this.physics.updateTowerRotation(this._towerRotation);

    // Physics step only while playing — freeze ball motion on START / GAME_OVER
    if (this.state === STATES.PLAYING) {
      this.physics.step(dt);
    }

    // Sync ball mesh with physics body
    this.ballMesh.position.copy(this.ballBody.position);
    this.ballMesh.quaternion.copy(this.ballBody.quaternion);

    // Detect collision with platforms (check ball height vs platform heights)
    if (this.state === STATES.PLAYING) {
      this._checkPlatformCollisions();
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
    // Camera is slightly behind and above the ball
    const camY = Math.max(ballY + 2.5, 1);
    const camDist = 7;
    this._cameraTarget.lerp(new THREE.Vector3(ballX * 0.3, ballY + 1, ballZ * 0.3), dt * 3);

    // Smooth camera position
    const tx = this._cameraTarget.x;
    const ty = this._cameraTarget.y;
    const tz = this._cameraTarget.z;
    this.camera.position.lerp(new THREE.Vector3(tx, ty + 2.5, tz + camDist), dt * 3);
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

  _checkPlatformCollisions() {
    const by = this.ballBody.position.y;
    const bx = this.ballBody.position.x;
    const bz = this.ballBody.position.z;
    const dist = Math.sqrt(bx * bx + bz * bz);

    // Ball sits at ~ringRadius on platforms; only skip if far outside the ring
    if (dist > this.helix.ringRadius + 0.5) return;

    for (const p of this.helix.platforms) {
      // Check if ball is near this platform's level
      const pLocalY = p.y - this.helix.numLevels * this.helix.levelHeight / 2;
      if (Math.abs(by - pLocalY) < 0.4) {
        // Check radial distance
        const dx = bx - p.localX;
        const dz = bz - p.localZ;
        // Rotate platform position by tower rotation
        const cos = Math.cos(this._towerRotation);
        const sin = Math.sin(this._towerRotation);
        const px = p.localX * cos - p.localZ * sin;
        const pz = p.localX * sin + p.localZ * cos;
        const dx2 = bx - px;
        const dz2 = bz - pz;
        const hitDist = Math.sqrt(dx2 * dx2 + dz2 * dz2);
        if (hitDist < this.helix.segmentWidth * 0.6) {
          const now = performance.now();
          if (now - this._lastCollisionTime > 100) {
            this.audio.bounce();
            this.particles.emit(this.ballMesh.position.x, this.ballMesh.position.y, this.ballMesh.position.z, p.color, 8, 2);
            this._lastCollisionTime = now;

            // Score: track how many levels the ball has passed
            const levelIndex = Math.floor(
              (this.helix.numLevels * this.helix.levelHeight - pLocalY) / this.helix.levelHeight
            );
            if (levelIndex > this._lastPlatformLevel && this._lastPlatformLevel >= 0) {
              const newLevels = levelIndex - this._lastPlatformLevel;
              this.score += newLevels;
              this.hud.textContent = String(this.score);
              this.audio.scoreTick();
            }
            this._lastPlatformLevel = levelIndex;
          }
        }
      }
    }

    // Also check if ball passed a level boundary (gap)
    const normalizedY = this.helix.numLevels * this.helix.levelHeight - (by + this.helix.numLevels * this.helix.levelHeight / 2);
    const approxLevel = Math.floor(normalizedY / this.helix.levelHeight);
    if (approxLevel > this._lastPlatformLevel + 2 && this._lastPlatformLevel >= 0) {
      const newLevels = approxLevel - this._lastPlatformLevel - 1;
      if (newLevels > 0) {
        this.score += newLevels;
        this.hud.textContent = String(this.score);
        this.audio.scoreTick();
        this._lastPlatformLevel = approxLevel - 1;
      }
    }
  }
}
