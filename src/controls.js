/**
 * Input controls: mouse drag, touch drag, keyboard arrows.
 * Reports a normalized rotation delta [-1, 1] per frame.
 */
export class Controls {
  constructor(canvas) {
    this.canvas = canvas;
    this.delta = 0;
    this._active = false;
    this._prevX = 0;

    // Mouse
    canvas.addEventListener('mousedown', (e) => this._start(e.clientX));
    window.addEventListener('mousemove', (e) => this._move(e.clientX));
    window.addEventListener('mouseup', () => this._end());

    // Touch
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) this._start(e.touches[0].clientX);
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1) this._move(e.touches[0].clientX);
    }, { passive: true });
    canvas.addEventListener('touchend', () => this._end(), { passive: true });

    // Keyboard
    this._keys = { left: false, right: false };
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') { this._keys.left = true; e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'd') { this._keys.right = true; e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') this._keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') this._keys.right = false;
    });
  }

  _start(x) {
    this._active = true;
    this._prevX = x;
    this.delta = 0;
  }
  _move(x) {
    if (!this._active) return;
    const dx = x - this._prevX;
    this._prevX = x;
    // Scale sensitivity: ~0.005 per pixel gives smooth control
    this.delta = Math.max(-1, Math.min(1, dx * 0.008));
  }
  _end() {
    this._active = false;
    this.delta = 0;
  }

  update() {
    let val = this.delta;
    // Keyboard input (held keys produce a constant rotation)
    if (this._keys.left) val = -0.8;
    if (this._keys.right) val = 0.8;
    // Decay delta for mouse/touch (momentum-like decay)
    if (!this._active && !this._keys.left && !this._keys.right) {
      this.delta *= 0.85;
    }
    return val;
  }
}
