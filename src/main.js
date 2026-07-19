/**
 * Helix Jump — Entry point
 */
import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
if (!canvas) {
  // Create canvas if not in HTML
  const c = document.createElement('canvas');
  c.id = 'game-canvas';
  document.body.prepend(c);
}

const gameCanvas = canvas || document.getElementById('game-canvas');
const game = new Game(gameCanvas);

// Expose for debugging
window.__game = game;
