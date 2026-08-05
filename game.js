const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const nextCanvas = document.querySelector('#next');
const nextCtx = nextCanvas.getContext('2d');
const ui = {
  score: document.querySelector('#score'), level: document.querySelector('#level'),
  lines: document.querySelector('#lines'), best: document.querySelector('#best'),
  timer: document.querySelector('#timer'), timerCard: document.querySelector('#timer-card'),
  message: document.querySelector('#message'), title: document.querySelector('#message-title'),
  text: document.querySelector('#message-text'), icon: document.querySelector('#message-icon')
};

const COLS = 10, ROWS = 20, SIZE = 30;
const SHAPES = [
  [[1,1,1,1]], [[1,1],[1,1]], [[0,1,0],[1,1,1]],
  [[1,0,0],[1,1,1]], [[0,0,1],[1,1,1]],
  [[0,1,1],[1,1,0]], [[1,1,0],[0,1,1]]
];
const COLORS = ['#9ddde4','#f6d998','#c7afe8','#a9c8ee','#f3b99e','#afe0bd','#efadc4'];
const LINE_POINTS = [0, 100, 300, 500, 800];
const LEVEL_SECONDS = 60;

let board, piece, nextPiece, score, lines, level, levelTime, shownSecond, best, paused, gameOver;
let lastTime = 0, dropCounter = 0, particles = [], shake = 0, soundOn = false;

function createPiece() {
  const type = Math.floor(Math.random() * SHAPES.length);
  return { shape: SHAPES[type].map(row => [...row]), color: COLORS[type], x: 3, y: -1 };
}

function collides(testPiece = piece, offsetX = 0, offsetY = 0) {
  return testPiece.shape.some((row, y) => row.some((cell, x) => cell && (
    testPiece.x + x + offsetX < 0 || testPiece.x + x + offsetX >= COLS ||
    testPiece.y + y + offsetY >= ROWS ||
    (testPiece.y + y + offsetY >= 0 && board[testPiece.y + y + offsetY][testPiece.x + x + offsetX])
  )));
}

function spawn() {
  piece = nextPiece || createPiece();
  piece.x = Math.floor((COLS - piece.shape[0].length) / 2);
  piece.y = -1;
  nextPiece = createPiece();
  drawNext();
  if (collides()) endGame();
}

function merge() {
  piece.shape.forEach((row, y) => row.forEach((cell, x) => {
    const boardY = piece.y + y;
    if (cell && boardY >= 0) board[boardY][piece.x + x] = piece.color;
  }));

  const completeRows = [];
  board.forEach((row, y) => { if (row.every(Boolean)) completeRows.push(y); });
  if (completeRows.length) clearLines(completeRows);
  spawn();
}

function clearLines(rows) {
  rows.forEach(y => {
    for (let x = 0; x < COLS; x++) burst(x * SIZE + SIZE / 2, y * SIZE + SIZE / 2, board[y][x]);
  });
  board = board.filter((_, y) => !rows.includes(y));
  while (board.length < ROWS) board.unshift(Array(COLS).fill(0));
  lines += rows.length;
  score += LINE_POINTS[rows.length] * level;
  shake = rows.length * 3;
  tone(420 + rows.length * 90, .09);
  updateStats();
}

function move(dx) {
  if (paused || gameOver) return;
  if (!collides(piece, dx, 0)) { piece.x += dx; tone(190, .025); }
}

function softDrop(manual = false) {
  if (paused || gameOver) return;
  if (!collides(piece, 0, 1)) {
    piece.y++;
    if (manual) { score++; updateStats(); }
  } else merge();
  dropCounter = 0;
}

function hardDrop() {
  if (paused || gameOver) return;
  let distance = 0;
  while (!collides(piece, 0, 1)) { piece.y++; distance++; }
  score += distance * 2;
  tone(150, .06);
  merge();
  updateStats();
}

function rotate() {
  if (paused || gameOver) return;
  const oldShape = piece.shape;
  const oldX = piece.x;
  piece.shape = oldShape[0].map((_, i) => oldShape.map(row => row[i]).reverse());
  for (const kick of [0, -1, 1, -2, 2]) {
    piece.x = oldX + kick;
    if (!collides()) { tone(280, .035); return; }
  }
  piece.shape = oldShape;
  piece.x = oldX;
}

function ghostY() {
  let offset = 0;
  while (!collides(piece, 0, offset + 1)) offset++;
  return piece.y + offset;
}

function roundedRect(context, x, y, w, h, radius) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
}

function drawBlock(context, x, y, color, size = SIZE, alpha = 1) {
  const px = x * size + 2, py = y * size + 2, s = size - 4;
  context.save();
  context.globalAlpha = alpha;
  context.shadowColor = color;
  context.shadowBlur = alpha === 1 ? 7 : 0;
  context.shadowOffsetY = alpha === 1 ? 3 : 0;
  const gradient = context.createLinearGradient(px, py, px + s, py + s);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(.13, color);
  gradient.addColorStop(1, shade(color, -14));
  roundedRect(context, px, py, s, s, Math.max(4, size * .2));
  context.fillStyle = gradient;
  context.fill();
  context.shadowBlur = 0;
  roundedRect(context, px + 4, py + 3, s - 8, Math.max(3, s * .16), 4);
  context.fillStyle = 'rgba(255,255,255,.48)';
  context.fill();
  context.restore();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

function drawGrid() {
  ctx.strokeStyle = 'rgba(137,120,163,.065)';
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(x * SIZE, 0); ctx.lineTo(x * SIZE, canvas.height); ctx.stroke(); }
  for (let y = 1; y < ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * SIZE); ctx.lineTo(canvas.width, y * SIZE); ctx.stroke(); }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  drawGrid();
  board.forEach((row, y) => row.forEach((cell, x) => cell && drawBlock(ctx, x, y, cell)));
  if (piece && !gameOver) {
    const landingY = ghostY();
    piece.shape.forEach((row, y) => row.forEach((cell, x) => {
      if (cell && landingY + y >= 0) drawBlock(ctx, piece.x + x, landingY + y, piece.color, SIZE, .18);
    }));
    piece.shape.forEach((row, y) => row.forEach((cell, x) => {
      if (cell && piece.y + y >= 0) drawBlock(ctx, piece.x + x, piece.y + y, piece.color);
    }));
  }
  drawParticles();
  ctx.restore();
  shake *= .86;
}

function drawNext() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const size = 23;
  const offsetX = (nextCanvas.width / size - nextPiece.shape[0].length) / 2;
  const offsetY = (nextCanvas.height / size - nextPiece.shape.length) / 2;
  nextPiece.shape.forEach((row, y) => row.forEach((cell, x) => {
    if (cell) drawBlock(nextCtx, offsetX + x, offsetY + y, nextPiece.color, size);
  }));
}

function burst(x, y, color) {
  for (let i = 0; i < 3; i++) particles.push({ x, y, vx: (Math.random() - .5) * 4, vy: -Math.random() * 3 - 1, life: 1, color });
}

function drawParticles() {
  particles = particles.filter(p => p.life > .02);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.vy += .1; p.life *= .94;
    ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * p.life, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function updateStats() {
  best = Math.max(best, score);
  localStorage.setItem('gentle-tetris-best', best);
  ui.score.textContent = score.toLocaleString('ru-RU');
  ui.level.textContent = level;
  ui.lines.textContent = lines;
  ui.best.textContent = best.toLocaleString('ru-RU');
}

function updateTimer() {
  const seconds = Math.max(0, Math.ceil(levelTime));
  if (seconds === shownSecond) return;
  shownSecond = seconds;
  ui.timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  ui.timerCard.classList.toggle('urgent', seconds <= 10);
}

function advanceLevel() {
  level++;
  levelTime = LEVEL_SECONDS;
  shownSecond = -1;
  score += 250 * level;
  tone(620, .14);
  updateStats();
  updateTimer();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  showMessage(paused, 'Пауза', 'Нажми P, чтобы продолжить', '♡');
  lastTime = performance.now();
}

function showMessage(show, title, text, icon) {
  ui.message.hidden = !show;
  ui.title.textContent = title;
  ui.text.textContent = text;
  ui.icon.textContent = icon;
}

function endGame() {
  gameOver = true;
  updateStats();
  tone(120, .25);
  showMessage(true, 'Игра окончена', `Результат: ${score.toLocaleString('ru-RU')} очков`, '✦');
}

function start() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  score = 0; lines = 0; level = 1; levelTime = LEVEL_SECONDS; shownSecond = -1; paused = false; gameOver = false;
  particles = []; nextPiece = createPiece();
  best = Number(localStorage.getItem('gentle-tetris-best')) || 0;
  showMessage(false, '', '', '');
  spawn(); updateStats(); updateTimer();
  lastTime = performance.now(); dropCounter = 0;
}

function tone(frequency, duration) {
  if (!soundOn) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const audio = tone.context || (tone.context = new AudioContext());
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine'; oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.045, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + duration);
}

function loop(time = 0) {
  const delta = Math.min(time - lastTime, 100);
  lastTime = time;
  if (!paused && !gameOver) {
    dropCounter += delta;
    levelTime -= delta / 1000;
    if (levelTime <= 0) advanceLevel();
    updateTimer();
    if (dropCounter > Math.max(90, 760 - (level - 1) * 65)) softDrop();
  }
  draw();
  requestAnimationFrame(loop);
}

document.addEventListener('keydown', event => {
  if (['ArrowLeft','ArrowRight','ArrowDown','ArrowUp',' '].includes(event.key)) event.preventDefault();
  if (event.key.toLowerCase() === 'p') return togglePause();
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
  if (event.key === 'ArrowDown') softDrop(true);
  if (event.key === 'ArrowUp') rotate();
  if (event.key === ' ') hardDrop();
});

document.querySelector('#restart').addEventListener('click', start);
document.querySelector('#sound').addEventListener('click', event => {
  soundOn = !soundOn; event.currentTarget.classList.toggle('active', soundOn);
  event.currentTarget.textContent = soundOn ? '♫' : '♪'; tone(440, .08);
});
document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('pointerdown', () => {
    const actions = { left: () => move(-1), right: () => move(1), rotate, drop: hardDrop };
    actions[button.dataset.action]();
  });
});

start();
requestAnimationFrame(loop);
