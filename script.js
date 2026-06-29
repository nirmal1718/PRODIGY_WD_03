/* =============================================
   ADVANCED TIC-TAC-TOE — JAVASCRIPT ENGINE
   Features:
     • Player vs Player
     • Player vs AI (Easy / Medium / Hard)
     • Minimax with Alpha-Beta pruning (Hard)
     • Animated particle background
     • Sound effects via Web Audio API
     • Score persistence via localStorage
     • Confetti celebration
     • Keyboard accessible
   ============================================= */

'use strict';

// ── State ─────────────────────────────────────
const state = {
  mode:        'pvp',       // 'pvp' | 'pvc'
  difficulty:  'hard',      // 'easy' | 'medium' | 'hard'
  board:       Array(9).fill(null),
  currentPlayer: 'X',
  gameActive:  false,
  aiThinking:  false,
  scores:      { X: 0, O: 0, draws: 0 },
  soundEnabled: true,
};

// ── Win Conditions ────────────────────────────
const WIN_COMBOS = [
  [0,1,2],[3,4,5],[6,7,8],  // rows
  [0,3,6],[1,4,7],[2,5,8],  // cols
  [0,4,8],[2,4,6],           // diagonals
];

// Grid positions for SVG win-line
const CELL_CENTERS = [
  [0.167,0.167],[0.5,0.167],[0.833,0.167],
  [0.167,0.5  ],[0.5,0.5  ],[0.833,0.5  ],
  [0.167,0.833],[0.5,0.833],[0.833,0.833],
];

// ── DOM Refs ──────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

const screens     = { mode: $('screen-mode'), diff: $('screen-difficulty'), game: $('screen-game') };
const boardEl     = $('board');
const cells       = Array.from($$('.cell'));
const statusText  = $('status-text');
const turnDot     = $$('.turn-dot')[0];
const scoreXEl    = $('score-x');
const scoreOEl    = $('score-o');
const scoreDrawEl = $('score-draws');
const labelXEl    = $('label-x');
const labelOEl    = $('label-o');
const modeTextEl  = $('mode-text');
const winLineSVG  = $('win-line-svg');
const winLine     = $('win-line');
const modal       = $('result-modal');
const modalIcon   = $('modal-icon');
const modalTitle  = $('modal-title');
const modalSub    = $('modal-subtitle');
const scoreXWrap  = $('score-x-wrap');
const scoreOWrap  = $('score-o-wrap');
const soundOnIcon  = $('icon-sound-on');
const soundOffIcon = $('icon-sound-off');

// ── Audio Engine ──────────────────────────────
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function getAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}

function playTone(freq, type = 'sine', duration = 0.12, vol = 0.18, delay = 0) {
  if (!state.soundEnabled) return;
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    gain.gain.setValueAtTime(vol, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration + 0.05);
  } catch(e) {}
}

const sounds = {
  placeX()  { playTone(440, 'triangle', 0.1, 0.15); },
  placeO()  { playTone(330, 'triangle', 0.1, 0.15); },
  win()     {
    [0, 0.12, 0.24].forEach((d,i) => playTone([523,659,784][i], 'sine', 0.25, 0.18, d));
  },
  draw()    { playTone(220, 'sawtooth', 0.3, 0.1); },
  hover()   { playTone(600, 'sine', 0.04, 0.05); },
  click()   { playTone(800, 'square', 0.06, 0.08); },
  aiMove()  { playTone(280, 'triangle', 0.12, 0.12); },
};

// ── Screen Navigation ────────────────────────
function showScreen(name) {
  Object.values(screens).forEach(s => {
    s.classList.remove('active');
    s.style.display = 'none';
  });
  const target = screens[name];
  target.style.display = 'block';
  // Force reflow for animation
  target.getBoundingClientRect();
  target.classList.add('active');
}

// ── Particles ─────────────────────────────────
(function initParticles() {
  const canvas = $('particle-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let W, H;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  window.addEventListener('resize', resize);
  resize();

  const COLORS = ['rgba(167,139,250,', 'rgba(56,189,248,', 'rgba(244,114,182,'];

  for (let i = 0; i < 60; i++) {
    particles.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.5 + 0.3,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      col: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: Math.random() * 0.5 + 0.1,
    });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.col + p.alpha + ')';
      ctx.fill();
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = W;
      if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H;
      if (p.y > H) p.y = 0;
    });
    requestAnimationFrame(draw);
  }

  draw();
})();

// ── Confetti ──────────────────────────────────
function launchConfetti() {
  const container = $('confetti-container');
  container.innerHTML = '';
  const colors = ['#a78bfa','#f472b6','#38bdf8','#fbbf24','#34d399'];
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      top: ${Math.random() * 30}%;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      --tx: ${(Math.random() - 0.5) * 120}px;
      --rot: ${Math.random() * 720}deg;
      animation-delay: ${Math.random() * 0.4}s;
      width: ${4 + Math.random() * 8}px;
      height: ${4 + Math.random() * 8}px;
      border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
    `;
    container.appendChild(p);
  }
}

// ── Score Persistence ─────────────────────────
function loadScores() {
  try {
    const saved = localStorage.getItem('ttt_scores');
    if (saved) {
      const parsed = JSON.parse(saved);
      state.scores = { ...state.scores, ...parsed };
    }
  } catch(e) {}
}

function saveScores() {
  try {
    localStorage.setItem('ttt_scores', JSON.stringify(state.scores));
  } catch(e) {}
}

function updateScoreDisplay(animate = false) {
  scoreXEl.textContent = state.scores.X;
  scoreOEl.textContent = state.scores.O;
  scoreDrawEl.textContent = state.scores.draws;
  if (animate) {
    scoreXEl.classList.remove('score-pop');
    scoreOEl.classList.remove('score-pop');
    void scoreXEl.offsetWidth;
    if (state.currentPlayer === 'X') {
      scoreXEl.classList.add('score-pop');
    } else {
      scoreOEl.classList.add('score-pop');
    }
  }
}

// ── Game Initialization ───────────────────────
function initGame() {
  state.board = Array(9).fill(null);
  state.currentPlayer = 'X';
  state.gameActive = true;
  state.aiThinking = false;

  cells.forEach(c => {
    c.className = 'cell';
    c.removeAttribute('data-value');
  });

  winLine.setAttribute('x1', 0); winLine.setAttribute('y1', 0);
  winLine.setAttribute('x2', 0); winLine.setAttribute('y2', 0);
  winLine.classList.remove('drawn');
  winLineSVG.style.opacity = '0';

  updateStatus();
  updatePlayerHighlight();

  // Labels
  if (state.mode === 'pvc') {
    labelXEl.textContent = 'You';
    labelOEl.textContent = 'AI';
    modeTextEl.textContent = `Player vs AI · ${cap(state.difficulty)}`;
  } else {
    labelXEl.textContent = 'Player X';
    labelOEl.textContent = 'Player O';
    modeTextEl.textContent = 'Player vs Player';
  }

  updateScoreDisplay();
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ── Status & Highlight ────────────────────────
function updateStatus(msg) {
  if (msg) {
    statusText.innerHTML = msg;
    return;
  }
  if (state.mode === 'pvc' && state.currentPlayer === 'O') {
    statusText.innerHTML = `AI is thinking <span class="thinking-dots"><span></span><span></span><span></span></span>`;
  } else {
    const name = state.mode === 'pvc'
      ? (state.currentPlayer === 'X' ? 'Your' : "AI's")
      : `Player ${state.currentPlayer}'s`;
    statusText.textContent = `${name} turn`;
  }
}

function updatePlayerHighlight() {
  scoreXWrap.classList.remove('turn-active');
  scoreOWrap.classList.remove('turn-active');
  if (state.currentPlayer === 'X') scoreXWrap.classList.add('turn-active');
  else scoreOWrap.classList.add('turn-active');

  turnDot.className = 'turn-dot';
  turnDot.classList.add(state.currentPlayer === 'X' ? 'x-dot' : 'o-dot');

  // Hover preview class
  cells.forEach(c => {
    c.classList.remove('preview-x', 'preview-o');
    if (!c.classList.contains('taken')) {
      c.classList.add(state.currentPlayer === 'X' ? 'preview-x' : 'preview-o');
    }
  });
}

// ── Cell Click ────────────────────────────────
function handleCellClick(idx) {
  if (!state.gameActive) return;
  if (state.board[idx]) return;
  if (state.aiThinking) return;
  if (state.mode === 'pvc' && state.currentPlayer === 'O') return;

  placeMove(idx, state.currentPlayer);
}

function placeMove(idx, player) {
  state.board[idx] = player;
  const cell = cells[idx];
  cell.classList.add('taken', player === 'X' ? 'x-cell' : 'o-cell');
  cell.setAttribute('data-value', player);
  cell.classList.remove('preview-x', 'preview-o');

  // Ripple effect
  addRipple(cell);

  if (player === 'X') sounds.placeX();
  else if (state.mode === 'pvc') sounds.aiMove();
  else sounds.placeO();

  const result = checkWin(state.board);
  if (result) {
    endGame(result);
    return;
  }

  if (state.board.every(c => c)) {
    endGame({ winner: null });
    return;
  }

  state.currentPlayer = state.currentPlayer === 'X' ? 'O' : 'X';
  updateStatus();
  updatePlayerHighlight();

  if (state.mode === 'pvc' && state.currentPlayer === 'O' && state.gameActive) {
    state.aiThinking = true;
    const delay = state.difficulty === 'easy' ? 400 : state.difficulty === 'medium' ? 600 : 700;
    setTimeout(aiMove, delay);
  }
}

function addRipple(cell) {
  const r = document.createElement('div');
  r.className = 'ripple';
  r.style.left = '50%'; r.style.top = '50%';
  r.style.marginLeft = '-20px'; r.style.marginTop = '-20px';
  cell.appendChild(r);
  setTimeout(() => r.remove(), 700);
}

// ── Win Detection ─────────────────────────────
function checkWin(board) {
  for (const combo of WIN_COMBOS) {
    const [a, b, c] = combo;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) {
      return { winner: board[a], combo };
    }
  }
  return null;
}

// ── End Game ──────────────────────────────────
function endGame(result) {
  state.gameActive = false;
  state.aiThinking = false;

  if (result.winner) {
    // Highlight winning cells
    result.combo.forEach(i => cells[i].classList.add('winner'));

    // Draw animated win line
    drawWinLine(result.combo);

    // Update scores
    state.scores[result.winner]++;
    saveScores();
    updateScoreDisplay(true);
    sounds.win();

    const isAI = state.mode === 'pvc' && result.winner === 'O';
    const isHuman = state.mode === 'pvc' && result.winner === 'X';

    setTimeout(() => {
      if (isAI) {
        showModal('🤖', 'AI Wins!', "The machine outplayed you this time. Try again!");
      } else if (isHuman) {
        launchConfetti();
        showModal('🏆', 'You Win!', "Incredible! You outsmarted the AI!");
      } else {
        launchConfetti();
        showModal('🎉', `Player ${result.winner} Wins!`, "Fantastic move! Well played!");
      }
    }, 600);

  } else {
    // Draw
    state.scores.draws++;
    saveScores();
    updateScoreDisplay();
    sounds.draw();
    boardEl.classList.add('shake');
    setTimeout(() => boardEl.classList.remove('shake'), 500);
    setTimeout(() => showModal('🤝', "It's a Draw!", "No winner this time — play again!"), 500);
  }
}

// ── Win Line Animation ────────────────────────
function drawWinLine(combo) {
  const [a,, c] = combo;
  const [x1, y1] = CELL_CENTERS[a];
  const [x2, y2] = CELL_CENTERS[c];

  winLine.setAttribute('x1', x1);
  winLine.setAttribute('y1', y1);
  winLine.setAttribute('x2', x2);
  winLine.setAttribute('y2', y2);

  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.sqrt(dx*dx + dy*dy);
  winLine.style.strokeDasharray  = len;
  winLine.style.strokeDashoffset = len;
  winLineSVG.style.opacity = '1';

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      winLine.style.transition = 'stroke-dashoffset 0.5s ease';
      winLine.style.strokeDashoffset = '0';
    });
  });
}

// ── Modal ─────────────────────────────────────
let modalTriggerEl = null;

function showModal(icon, title, sub) {
  modalIcon.textContent = icon;
  modalTitle.textContent = title;
  modalSub.textContent = sub;
  // Store the element that had focus before opening modal
  modalTriggerEl = document.activeElement;
  // Remove inert so the modal is interactive
  modal.removeAttribute('inert');
  modal.classList.add('show');
  // Move focus into modal after transition
  setTimeout(() => {
    const firstFocusable = modal.querySelector('button, [tabindex="0"]');
    if (firstFocusable) firstFocusable.focus();
  }, 50);
}

function hideModal() {
  modal.classList.remove('show');
  // Re-apply inert so hidden modal can't be tabbed into
  modal.setAttribute('inert', '');
  // Return focus to the element that was active before modal opened
  if (modalTriggerEl && modalTriggerEl !== document.body) {
    modalTriggerEl.focus();
  }
  modalTriggerEl = null;
}

// ── AI Logic ──────────────────────────────────
function aiMove() {
  if (!state.gameActive) { state.aiThinking = false; return; }

  let idx;
  switch(state.difficulty) {
    case 'easy':   idx = aiEasy();   break;
    case 'medium': idx = aiMedium(); break;
    case 'hard':   idx = aiHard();   break;
  }

  state.aiThinking = false;
  placeMove(idx, 'O');
}

function aiEasy() {
  const empty = state.board.map((v,i) => v ? null : i).filter(v => v !== null);
  return empty[Math.floor(Math.random() * empty.length)];
}

function aiMedium() {
  // 60% chance of optimal, 40% random
  if (Math.random() < 0.6) return aiHard();
  return aiEasy();
}

function aiHard() {
  const result = minimax(state.board.slice(), 'O', -Infinity, Infinity);
  return result.index;
}

// ── Minimax with Alpha-Beta Pruning ──────────
function minimax(board, player, alpha, beta) {
  const win = checkWin(board);
  if (win) return { score: win.winner === 'O' ? 10 : -10 };
  const empty = board.map((v,i) => v ? null : i).filter(v => v !== null);
  if (empty.length === 0) return { score: 0 };

  let best = player === 'O'
    ? { score: -Infinity, index: -1 }
    : { score:  Infinity, index: -1 };

  for (const idx of empty) {
    board[idx] = player;
    const next = minimax(board, player === 'O' ? 'X' : 'O', alpha, beta);
    board[idx] = null;
    next.index = idx;

    if (player === 'O') {
      if (next.score > best.score) best = next;
      alpha = Math.max(alpha, best.score);
    } else {
      if (next.score < best.score) best = next;
      beta = Math.min(beta, best.score);
    }

    if (beta <= alpha) break; // prune
  }
  return best;
}

// ── Event Listeners ───────────────────────────

// Mode selection
$('btn-pvp').addEventListener('click', () => {
  sounds.click();
  state.mode = 'pvp';
  loadScores();
  showScreen('game');
  initGame();
});

$('btn-pvc').addEventListener('click', () => {
  sounds.click();
  showScreen('diff');
});

// Difficulty selection
$$('.diff-card').forEach(btn => {
  btn.addEventListener('click', () => {
    sounds.click();
    state.mode = 'pvc';
    state.difficulty = btn.dataset.diff;
    loadScores();
    showScreen('game');
    initGame();
  });
});

// Back button
$('btn-back-mode').addEventListener('click', () => {
  sounds.click();
  showScreen('mode');
});

// Cell clicks
cells.forEach((cell, idx) => {
  cell.addEventListener('click', () => handleCellClick(idx));
  cell.addEventListener('mouseenter', () => {
    if (!cell.classList.contains('taken') && state.gameActive && !state.aiThinking) {
      sounds.hover();
    }
  });
  // Keyboard support
  cell.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCellClick(idx);
    }
  });
});

// Restart
$('btn-restart').addEventListener('click', () => {
  sounds.click();
  hideModal();
  initGame();
});

// Home
$('btn-home').addEventListener('click', () => {
  sounds.click();
  hideModal();
  showScreen('mode');
});

// Modal buttons
$('btn-play-again').addEventListener('click', () => {
  sounds.click();
  hideModal();
  initGame();
});

$('btn-change-mode').addEventListener('click', () => {
  sounds.click();
  hideModal();
  showScreen('mode');
});

// Sound toggle
$('btn-sound').addEventListener('click', () => {
  state.soundEnabled = !state.soundEnabled;
  soundOnIcon.style.display  = state.soundEnabled ? '' : 'none';
  soundOffIcon.style.display = state.soundEnabled ? 'none' : '';
  if (state.soundEnabled) sounds.click();
});

// Keyboard: close modal on Escape
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal.classList.contains('show')) {
    $('btn-play-again').click();
  }
});

// ── Init ──────────────────────────────────────
loadScores();
showScreen('mode');
