/* Page wiring: draws the game on a canvas and turns keys, mouse and touch into paddle moves. */
(() => {
  const K = BREAKOUT;
  const $ = (id) => document.getElementById(id);
  const canvas = $("game");
  const ctx = canvas.getContext("2d");
  const BEST_KEY = "breakout-best";

  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) {}
  const game = new Game(best);
  window.breakout = { game }; // handy for poking around in the browser console

  const keys = { left: false, right: false };
  let scale = 1, last = performance.now(), muted = false, audio = null, savedBest = best, pauseLabel = "";

  /* ---------- sizing: the canvas fills its box and stays sharp on high-density screens ---------- */
  function resize() {
    const width = canvas.getBoundingClientRect().width || K.WIDTH;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round((width * dpr * K.HEIGHT) / K.WIDTH);
    scale = canvas.width / K.WIDTH;
  }

  /* ---------- drawing (everything is drawn in 800x600 game units) ---------- */
  function rounded(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function message() {
    switch (game.state) {
      case "ready": return `Level ${game.level}\nTap or press Space to launch`;
      case "paused": return "Paused\nPress P or tap to resume";
      case "game_over": return `GAME OVER\nScore ${game.score}${game.newBest ? " · new best!" : ""}\nTap or press Enter to play again`;
      default: return "";
    }
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = "#0e1830";
    ctx.fillRect(0, 0, K.WIDTH, K.HEIGHT);

    for (const b of game.bricks) {
      ctx.fillStyle = K.PALETTE[b.row % K.PALETTE.length];
      rounded(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
    }
    ctx.fillStyle = "#e8eef8";
    rounded(game.paddleX - K.PADDLE_W / 2, K.PADDLE_Y, K.PADDLE_W, K.PADDLE_H, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(game.ballX, game.ballY, K.BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e8eef8";
    ctx.textAlign = "left";
    ctx.fillText("Score " + game.score, 20, 30);
    ctx.textAlign = "center";
    ctx.fillText(`Level ${game.level}  ·  Best ${game.highScore}`, K.WIDTH / 2, 30);
    ctx.textAlign = "right";
    ctx.fillText("Lives " + "● ".repeat(game.lives).trim(), K.WIDTH - 20, 30);

    const text = message();
    if (text) {
      const lines = text.split("\n");
      ctx.fillStyle = "rgba(14, 24, 48, 0.82)";
      rounded(150, 360 - 14, 500, 40 + lines.length * 34, 14);
      ctx.fill();
      ctx.textAlign = "center";
      lines.forEach((line, i) => {
        ctx.font = i === 0 ? "700 26px system-ui, sans-serif" : "500 18px system-ui, sans-serif";
        ctx.fillStyle = i === 0 ? "#ffcf4a" : "#e8eef8";
        ctx.fillText(line, K.WIDTH / 2, 380 + i * 34);
      });
    }
  }

  /* ---------- sound (small beeps, can be muted) ---------- */
  function ensureAudio() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (e) {}
  }

  function beep(freq, ms, type = "square") {
    if (muted || !audio) return;
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(audio.destination);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
      osc.start();
      osc.stop(audio.currentTime + ms / 1000);
    } catch (e) {}
  }

  function say(text) { $("status").textContent = text; } // read out by screen readers

  function onEvents(events) {
    for (const e of events) {
      if (e === "brick") beep(330 + 30 * (game.bricks.length % 8), 70);
      else if (e === "paddle") beep(220, 60);
      else if (e === "wall") beep(160, 40);
      else if (e === "lose_life") { beep(110, 300, "sawtooth"); say(`Life lost. ${game.lives} left.`); }
      else if (e === "level_up") { beep(660, 200); say(`Level ${game.level}`); }
      else if (e === "game_over") { saveBest(); say(`Game over. Score ${game.score}.`); }
    }
  }

  function saveBest() {
    if (game.highScore > savedBest) {
      savedBest = game.highScore;
      try { localStorage.setItem(BEST_KEY, String(savedBest)); } catch (e) {}
    }
  }

  /* ---------- the game loop ---------- */
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    onEvents(game.step(dt, (keys.right ? 1 : 0) - (keys.left ? 1 : 0)));
    draw();
    const label = game.state === "paused" ? "Resume" : "Pause";
    if (label !== pauseLabel) { pauseLabel = label; $("pause").textContent = label; }
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  function primary() { // tap / Space / Enter
    ensureAudio();
    if (game.state === "ready") game.launch();
    else if (game.state === "game_over") game.newGame();
    else if (game.state === "paused") game.togglePause();
  }

  function pointerX(e) {
    const rect = canvas.getBoundingClientRect();
    return ((e.clientX - rect.left) / (rect.width || K.WIDTH)) * K.WIDTH;
  }

  canvas.addEventListener("pointermove", (e) => game.setPaddle(pointerX(e)));
  canvas.addEventListener("pointerdown", (e) => { game.setPaddle(pointerX(e)); primary(); });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (key === "arrowleft" || key === "a") keys.left = true;
    else if (key === "arrowright" || key === "d") keys.right = true;
    else if (key === " " || key === "enter") primary();
    else if (key === "p" || key === "escape") game.togglePause();
    else if (key === "r") game.newGame();
    else return;
    ensureAudio();
    e.preventDefault(); // stops the arrow keys and Space from scrolling the page
  });
  window.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    if (key === "arrowleft" || key === "a") keys.left = false;
    if (key === "arrowright" || key === "d") keys.right = false;
  });

  $("pause").addEventListener("click", (e) => { game.togglePause(); e.currentTarget.blur(); });
  $("restart").addEventListener("click", (e) => { game.newGame(); e.currentTarget.blur(); });
  $("sound").addEventListener("click", (e) => {
    muted = !muted;
    ensureAudio();
    e.currentTarget.textContent = muted ? "Sound: off" : "Sound: on";
    e.currentTarget.blur();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && game.state === "playing") game.togglePause(); });
  window.addEventListener("resize", resize);

  resize();
  requestAnimationFrame(frame);
})();
