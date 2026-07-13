const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const nextCanvas = document.getElementById("next");
const nextCtx = nextCanvas.getContext("2d");

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");
const highScoreEl = document.getElementById("highScore");
const modeBadge = document.getElementById("modeBadge");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");

const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const menuButton = document.getElementById("menuButton");

const tutorialScreen = document.getElementById("tutorialScreen");
const tutorialContinue = document.getElementById("tutorialContinue");
const showTutorialButton = document.getElementById("showTutorialButton");

const menuScreen = document.getElementById("menuScreen");
const boardWrap = document.getElementById("boardWrap");

const COLS = 10;
const ROWS = 20;
const BLOCK = canvas.width / COLS;

/* game.js içinde MODE_SETTINGS bölümünü bununla değiştir */

const MODE_SETTINGS = {
  classic: {
    name: "KLASİK",
    startSpeed: 750,
    levelStep: 65,
    minSpeed: 100
  },

  hard: {
    name: "ZOR",
    startSpeed: 300,
    levelStep: 42,
    minSpeed: 45
  },

  random: {
    name: "RANDOM",
    startSpeed: 600,
    levelStep: 0,
    minSpeed: 70
  }
};

const COLORS = {
  I: "#38c7ff",
  J: "#4169e1",
  L: "#ff9f1c",
  O: "#ffe13d",
  S: "#35e28f",
  T: "#b66cff",
  Z: "#ff4cc4",
  ghost: "rgba(255,255,255,.16)"
};

const SHAPES = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]],
  O: [[1,1],[1,1]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]]
};

let board = [];
let current = null;
let nextPiece = null;

let score = 0;
let lines = 0;
let level = 1;

let dropInterval = 800;
let lastDrop = 0;

let running = false;
let paused = false;
let animationId = null;
let bag = [];

let selectedMode = null;
let randomSpeedTimer = 0;

let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;

function createBoard() {
  return Array.from(
    { length: ROWS },
    () => Array(COLS).fill("")
  );
}

function refillBag() {
  bag = Object.keys(SHAPES);

  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
}

function getRandomType() {
  if (!bag.length) {
    refillBag();
  }

  return bag.pop();
}

function createPiece(type = getRandomType()) {
  const matrix = SHAPES[type].map(row => [...row]);

  return {
    type,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: -1
  };
}

function getHighScoreKey() {
  return `blokAkisiHigh_${selectedMode || "classic"}`;
}

function resetGame() {
  if (!selectedMode) {
    openMenu();
    return;
  }

  board = createBoard();

  score = 0;
  lines = 0;
  level = 1;

  const settings = MODE_SETTINGS[selectedMode];
  dropInterval = settings.startSpeed;

  current = createPiece();
  nextPiece = createPiece();

  paused = false;
  running = true;

  randomSpeedTimer = 0;
  lastDrop = performance.now();

  pauseBtn.textContent = "Ⅱ";

  updateUI();
  hideOverlay();

  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(gameLoop);
}

function collide(
  piece,
  offsetX = 0,
  offsetY = 0,
  matrix = piece.matrix
) {
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) {
        continue;
      }

      const nx = piece.x + x + offsetX;
      const ny = piece.y + y + offsetY;

      if (nx < 0 || nx >= COLS || ny >= ROWS) {
        return true;
      }

      if (ny >= 0 && board[ny][nx]) {
        return true;
      }
    }
  }

  return false;
}

function merge() {
  current.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) {
        return;
      }

      const boardY = current.y + y;

      if (boardY >= 0) {
        board[boardY][current.x + x] = current.type;
      }
    });
  });
}

function rotateMatrix(matrix) {
  return matrix[0].map(
    (_, index) => matrix.map(row => row[index]).reverse()
  );
}

function rotate() {
  if (!running || paused) {
    return;
  }

  const rotated = rotateMatrix(current.matrix);
  const kicks = [0, -1, 1, -2, 2];

  for (const kick of kicks) {
    if (!collide(current, kick, 0, rotated)) {
      current.x += kick;
      current.matrix = rotated;
      draw();
      return;
    }
  }
}

function move(direction) {
  if (!running || paused) {
    return;
  }

  if (!collide(current, direction, 0)) {
    current.x += direction;
    draw();
  }
}

function softDrop() {
  if (!running || paused) {
    return;
  }

  if (!collide(current, 0, 1)) {
    current.y++;
    score += 1;
  } else {
    lockPiece();
  }

  updateUI();
  draw();
}

function hardDrop() {
  if (!running || paused) {
    return;
  }

  let distance = 0;

  while (!collide(current, 0, 1)) {
    current.y++;
    distance++;
  }

  score += distance * 2;

  lockPiece();
  updateUI();
  draw();
}

function lockPiece() {
  merge();
  clearLines();

  current = nextPiece;
  nextPiece = createPiece();

  if (collide(current, 0, 0)) {
    gameOver();
  }
}

function clearLines() {
  let cleared = 0;

  for (let y = ROWS - 1; y >= 0; y--) {
    if (board[y].every(Boolean)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(""));
      cleared++;
      y++;
    }
  }

  if (!cleared) {
    return;
  }

  const points = [0, 100, 300, 500, 800];

  score += points[cleared] * level;
  lines += cleared;
  level = Math.floor(lines / 10) + 1;

  updateModeSpeed();
}

function updateModeSpeed() {
  const settings = MODE_SETTINGS[selectedMode];

  if (selectedMode === "random") {
    return;
  }

  dropInterval = Math.max(
    settings.minSpeed,
    settings.startSpeed - (level - 1) * settings.levelStep
  );
}

function updateRandomSpeed(time) {
  if (selectedMode !== "random") {
    return;
  }

  if (time - randomSpeedTimer < 2200) {
    return;
  }

  randomSpeedTimer = time;

  /* Random modun da daha hareketli olması için
   updateRandomSpeed fonksiyonundaki randomOptions dizisini değiştir */

const randomOptions = [
  850,
  650,
  480,
  340,
  240,
  150,
  90
];

  dropInterval =
    randomOptions[
      Math.floor(Math.random() * randomOptions.length)
    ];
}

function getGhostY() {
  let ghostY = current.y;

  while (!collide({ ...current, y: ghostY }, 0, 1)) {
    ghostY++;
  }

  return ghostY;
}

function drawBlock(
  context,
  x,
  y,
  color,
  size = BLOCK
) {
  const padding = 1.5;

  context.fillStyle = color;
  context.fillRect(
    x * size + padding,
    y * size + padding,
    size - padding * 2,
    size - padding * 2
  );

  context.fillStyle = "rgba(255,255,255,.18)";
  context.fillRect(
    x * size + 3,
    y * size + 3,
    size - 6,
    4
  );

  context.strokeStyle = "rgba(0,0,0,.20)";
  context.lineWidth = 1;
  context.strokeRect(
    x * size + padding,
    y * size + padding,
    size - padding * 2,
    size - padding * 2
  );
}

function drawBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  board.forEach((row, y) => {
    row.forEach((type, x) => {
      if (type) {
        drawBlock(ctx, x, y, COLORS[type]);
      }
    });
  });
}

function drawPiece(
  piece,
  targetContext = ctx,
  overrideY = null,
  ghost = false
) {
  const pieceY = overrideY ?? piece.y;

  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value || pieceY + y < 0) {
        return;
      }

      drawBlock(
        targetContext,
        piece.x + x,
        pieceY + y,
        ghost ? COLORS.ghost : COLORS[piece.type]
      );
    });
  });
}

function drawGhost() {
  if (!current || !running) {
    return;
  }

  drawPiece(current, ctx, getGhostY(), true);
}

function drawNext() {
  nextCtx.clearRect(
    0,
    0,
    nextCanvas.width,
    nextCanvas.height
  );

  if (!nextPiece) {
    return;
  }

  const size = 24;
  const matrix = nextPiece.matrix;

  const width = matrix[0].length * size;
  const height = matrix.length * size;

  const offsetX =
    (nextCanvas.width - width) / 2 / size;

  const offsetY =
    (nextCanvas.height - height) / 2 / size;

  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawBlock(
          nextCtx,
          offsetX + x,
          offsetY + y,
          COLORS[nextPiece.type],
          size
        );
      }
    });
  });
}

function draw() {
  drawBoard();
  drawGhost();

  if (current) {
    drawPiece(current);
  }

  drawNext();
}

function updateUI() {
  scoreEl.textContent = score.toLocaleString("tr-TR");
  levelEl.textContent = level;
  linesEl.textContent = lines;

  const storedHigh =
    Number(localStorage.getItem(getHighScoreKey()) || 0);

  highScoreEl.textContent =
    Math.max(storedHigh, score).toLocaleString("tr-TR");
}

function gameOver() {
  running = false;

  const highKey = getHighScoreKey();
  const oldHigh =
    Number(localStorage.getItem(highKey) || 0);

  if (score > oldHigh) {
    localStorage.setItem(highKey, String(score));
  }

  updateUI();

  showOverlay(
    "OYUN BİTTİ",
    `Skor: ${score.toLocaleString("tr-TR")} • Satır: ${lines}`,
    "TEKRAR OYNA"
  );
}

function togglePause() {
  if (!running) {
    return;
  }

  paused = !paused;
  pauseBtn.textContent = paused ? "▶" : "Ⅱ";

  if (paused) {
    showOverlay(
      "DURAKLATILDI",
      "Devam etmek için butona bas.",
      "DEVAM ET"
    );
  } else {
    hideOverlay();
    lastDrop = performance.now();
    animationId = requestAnimationFrame(gameLoop);
  }
}

function showOverlay(title, text, buttonText) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  startBtn.textContent = buttonText;
  overlay.classList.add("active");
}

function hideOverlay() {
  overlay.classList.remove("active");
}

function gameLoop(time = 0) {
  if (!running || paused) {
    return;
  }

  updateRandomSpeed(time);

  if (time - lastDrop > dropInterval) {
    if (!collide(current, 0, 1)) {
      current.y++;
    } else {
      lockPiece();
    }

    lastDrop = time;
    updateUI();
  }

  draw();

  animationId = requestAnimationFrame(gameLoop);
}

function openTutorial() {
  tutorialScreen.classList.add("active");
}

function closeTutorial() {
  tutorialScreen.classList.remove("active");
}

function openMenu() {
  running = false;
  paused = false;

  cancelAnimationFrame(animationId);

  menuScreen.classList.add("active");
  hideOverlay();
}

function closeMenu() {
  menuScreen.classList.remove("active");
}

function selectMode(mode) {
  selectedMode = mode;

  modeBadge.textContent =
    `${MODE_SETTINGS[mode].name} MOD`;

  closeMenu();
  resetGame();
}

function handleSwipeEnd(event) {
  if (!running || paused) {
    return;
  }

  const touch =
    event.changedTouches
      ? event.changedTouches[0]
      : event;

  const deltaX = touch.clientX - touchStartX;
  const deltaY = touch.clientY - touchStartY;

  const duration = performance.now() - touchStartTime;

  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  const minimumDistance = 28;

  if (duration > 700) {
    return;
  }

  if (absX < minimumDistance && absY < minimumDistance) {
    return;
  }

  if (absX > absY) {
    if (deltaX > 0) {
      move(1);
    } else {
      move(-1);
    }

    return;
  }

  if (deltaY < 0) {
    rotate();
  } else {
    hardDrop();
  }
}

document.addEventListener("keydown", event => {
  const gameKeys = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowDown",
    "ArrowUp",
    " ",
    "p",
    "P"
  ];

  if (gameKeys.includes(event.key)) {
    event.preventDefault();
  }

  if (event.key === "ArrowLeft") {
    move(-1);
  }

  if (event.key === "ArrowRight") {
    move(1);
  }

  if (event.key === "ArrowDown") {
    softDrop();
  }

  if (event.key === "ArrowUp") {
    rotate();
  }

  if (event.key === " ") {
    hardDrop();
  }

  if (event.key.toLowerCase() === "p") {
    togglePause();
  }
});

boardWrap.addEventListener(
  "touchstart",
  event => {
    const touch = event.touches[0];

    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    touchStartTime = performance.now();
  },
  { passive: true }
);

boardWrap.addEventListener(
  "touchend",
  handleSwipeEnd,
  { passive: true }
);

document
  .querySelectorAll(".mobile-controls button")
  .forEach(button => {
    button.addEventListener("pointerdown", () => {
      const action = button.dataset.action;

      if (action === "left") {
        move(-1);
      }

      if (action === "right") {
        move(1);
      }

      if (action === "rotate") {
        rotate();
      }

      if (action === "down") {
        softDrop();
      }

      if (action === "drop") {
        hardDrop();
      }
    });
  });

document
  .querySelectorAll(".mode-card")
  .forEach(button => {
    button.addEventListener("click", () => {
      selectMode(button.dataset.mode);
    });
  });

tutorialContinue.addEventListener("click", () => {
  closeTutorial();
  openMenu();
  localStorage.setItem("blokAkisiTutorialSeen", "yes");
});

showTutorialButton.addEventListener("click", () => {
  menuScreen.classList.remove("active");
  openTutorial();
});

startBtn.addEventListener("click", () => {
  if (paused) {
    togglePause();
  } else if (!selectedMode) {
    openMenu();
  } else {
    resetGame();
  }
});

pauseBtn.addEventListener("click", togglePause);
menuButton.addEventListener("click", openMenu);

board = createBoard();
draw();

if (localStorage.getItem("blokAkisiTutorialSeen") === "yes") {
  tutorialScreen.classList.remove("active");
  menuScreen.classList.add("active");
} else {
  tutorialScreen.classList.add("active");
}
