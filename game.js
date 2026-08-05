const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const COLS = 10, ROWS = 20, SIZE = 30;

const SHAPES = [
  [[1,1,1,1]], [[1,1],[1,1]], [[0,1,0],[1,1,1]],
  [[1,0,0],[1,1,1]], [[0,0,1],[1,1,1]],
  [[0,1,1],[1,1,0]], [[1,1,0],[0,1,1]]
];
const COLORS = ['#00d9ff','#ffd500','#b05cff','#348cff','#ff8b24','#4ee46e','#ff4f64'];
let board, piece, score, timer;

function newPiece() {
  const type = Math.floor(Math.random() * SHAPES.length);
  piece = { shape: SHAPES[type].map(r => [...r]), color: COLORS[type], x: 3, y: 0 };
  if (collides()) start();
}

function collides() {
  return piece.shape.some((row, y) => row.some((cell, x) => cell &&
    (piece.x + x < 0 || piece.x + x >= COLS || piece.y + y >= ROWS ||
     board[piece.y + y]?.[piece.x + x])));
}

function merge() {
  piece.shape.forEach((row, y) => row.forEach((cell, x) => {
    if (cell) board[piece.y + y][piece.x + x] = piece.color;
  }));
  const before = board.length;
  board = board.filter(row => row.some(cell => !cell));
  const lines = before - board.length;
  while (board.length < ROWS) board.unshift(Array(COLS).fill(0));
  score += lines * 100;
  scoreEl.textContent = score;
  newPiece();
}

function drop() {
  piece.y++;
  if (collides()) { piece.y--; merge(); }
  draw();
}

function rotate() {
  const old = piece.shape;
  piece.shape = old[0].map((_, i) => old.map(row => row[i]).reverse());
  if (collides()) piece.shape = old;
}

function drawBlock(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * SIZE + 1, y * SIZE + 1, SIZE - 2, SIZE - 2);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  board.forEach((row, y) => row.forEach((cell, x) => cell && drawBlock(x, y, cell)));
  piece.shape.forEach((row, y) => row.forEach((cell, x) =>
    cell && drawBlock(piece.x + x, piece.y + y, piece.color)));
}

function start() {
  clearInterval(timer);
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  score = 0;
  scoreEl.textContent = score;
  newPiece();
  draw();
  timer = setInterval(drop, 500);
}

document.addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'ArrowDown') return drop();
  if (event.key === 'ArrowUp') rotate();
  const oldX = piece.x;
  if (event.key === 'ArrowLeft') piece.x--;
  if (event.key === 'ArrowRight') piece.x++;
  if (collides()) piece.x = oldX;
  draw();
});

document.querySelector('#restart').addEventListener('click', start);
start();
