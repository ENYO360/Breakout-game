/* Breakout rules for the browser. This is a line-by-line twin of breakout_core.py,
   so the desktop and web games behave the same. No drawing code in here. */

const BREAKOUT = {
  WIDTH: 800, HEIGHT: 600,
  PADDLE_W: 110, PADDLE_H: 14, PADDLE_Y: 556, PADDLE_SPEED: 620,
  BALL_R: 8, START_SPEED: 380, MAX_SPEED: 700,
  COLS: 10, MARGIN: 30, GAP: 4, BRICK_H: 22, TOP: 80,
  START_LIVES: 3, MAX_ANGLE: Math.PI / 3,
  PALETTE: ["#ef4444", "#f97316", "#f59e0b", "#84cc16", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6"],
};

class Game {
  constructor(highScore = 0, rng = Math.random) {
    this.rng = rng;
    this.highScore = highScore;
    this.newGame();
  }

  get newBest() { return this.score > this.bestAtStart; }

  newGame() {
    const K = BREAKOUT;
    this.bestAtStart = this.highScore;
    this.score = 0; this.lives = K.START_LIVES; this.level = 1;
    this.paddleX = K.WIDTH / 2;
    this.startLevel();
  }

  startLevel() {
    const K = BREAKOUT;
    const rows = Math.min(8, 5 + this.level);
    const brickW = (K.WIDTH - 2 * K.MARGIN - (K.COLS - 1) * K.GAP) / K.COLS;
    this.bricks = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < K.COLS; c++) {
        this.bricks.push({ x: K.MARGIN + c * (brickW + K.GAP), y: K.TOP + r * (K.BRICK_H + K.GAP),
                           w: brickW, h: K.BRICK_H, row: r, points: (rows - r) * 10 });
      }
    }
    this.baseSpeed = Math.min(K.MAX_SPEED, K.START_SPEED * (1 + 0.08 * (this.level - 1)));
    this.stickBall();
  }

  stickBall() {
    this.state = "ready";
    this.speed = this.baseSpeed;
    this.vx = 0; this.vy = 0;
    this.ballX = this.paddleX; this.ballY = BREAKOUT.PADDLE_Y - BREAKOUT.BALL_R;
  }

  launch(angle = null) {
    if (this.state !== "ready") return false;
    if (angle === null) { const limit = (25 * Math.PI) / 180; angle = -limit + 2 * limit * this.rng(); }
    this.vx = this.speed * Math.sin(angle);
    this.vy = -this.speed * Math.cos(angle);
    this.state = "playing";
    return true;
  }

  togglePause() {
    if (this.state === "playing") this.state = "paused";
    else if (this.state === "paused") this.state = "playing";
  }

  setPaddle(x) {
    const half = BREAKOUT.PADDLE_W / 2;
    this.paddleX = Math.min(Math.max(x, half), BREAKOUT.WIDTH - half);
  }

  /* Advance by dt seconds. direction: -1 left, 0 none, 1 right. Returns a list of event names. */
  step(dt, direction = 0) {
    const events = [];
    if (this.state === "paused" || this.state === "game_over") return events;
    dt = Math.min(dt, 0.05);
    if (direction) this.setPaddle(this.paddleX + direction * BREAKOUT.PADDLE_SPEED * dt);
    if (this.state === "ready") { this.ballX = this.paddleX; return events; }
    const subSteps = Math.max(1, Math.ceil((this.speed * dt) / 4));
    for (let i = 0; i < subSteps; i++) {
      this.moveBall(dt / subSteps, events);
      if (this.state !== "playing") break;
    }
    return events;
  }

  moveBall(h, events) {
    const K = BREAKOUT, r = K.BALL_R;
    this.ballX += this.vx * h;
    this.ballY += this.vy * h;

    if (this.ballX < r) { this.ballX = r; this.vx = Math.abs(this.vx); events.push("wall"); }
    else if (this.ballX > K.WIDTH - r) { this.ballX = K.WIDTH - r; this.vx = -Math.abs(this.vx); events.push("wall"); }
    if (this.ballY < r) { this.ballY = r; this.vy = Math.abs(this.vy); events.push("wall"); }

    if (this.vy > 0 && this.ballY + r >= K.PADDLE_Y && this.ballY - r <= K.PADDLE_Y + K.PADDLE_H
        && Math.abs(this.ballX - this.paddleX) <= K.PADDLE_W / 2 + r) {
      this.ballY = K.PADDLE_Y - r;
      const t = Math.min(Math.max((this.ballX - this.paddleX) / (K.PADDLE_W / 2), -1), 1);
      this.vx = this.speed * Math.sin(t * K.MAX_ANGLE);
      this.vy = -this.speed * Math.cos(t * K.MAX_ANGLE);
      events.push("paddle");
    }

    this.hitBrick(events);
    if (this.state !== "playing") return;
    this.normalise();

    if (this.ballY - r > K.HEIGHT) {
      this.lives -= 1;
      events.push("lose_life");
      if (this.lives <= 0) { this.state = "game_over"; events.push("game_over"); }
      else this.stickBall();
    }
  }

  hitBrick(events) {
    const r = BREAKOUT.BALL_R;
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      const nearestX = Math.min(Math.max(this.ballX, b.x), b.x + b.w);
      const nearestY = Math.min(Math.max(this.ballY, b.y), b.y + b.h);
      if ((this.ballX - nearestX) ** 2 + (this.ballY - nearestY) ** 2 > r * r) continue;
      const overlapX = Math.min(this.ballX + r - b.x, b.x + b.w - (this.ballX - r));
      const overlapY = Math.min(this.ballY + r - b.y, b.y + b.h - (this.ballY - r));
      if (overlapX < overlapY) this.vx = -this.vx; else this.vy = -this.vy;
      this.bricks.splice(i, 1);
      this.score += b.points;
      this.highScore = Math.max(this.highScore, this.score);
      this.speed = Math.min(BREAKOUT.MAX_SPEED, this.speed + 4);
      this.normalise();
      events.push("brick");
      if (!this.bricks.length) { this.level += 1; events.push("level_up"); this.startLevel(); }
      return;
    }
  }

  normalise() {
    const mag = Math.hypot(this.vx, this.vy) || 1;
    this.vx = (this.vx / mag) * this.speed;
    this.vy = (this.vy / mag) * this.speed;
    const minVy = 0.25 * this.speed;
    if (Math.abs(this.vy) < minVy) {
      this.vy = ((this.vy || -1) < 0 ? -1 : 1) * minVy;
      this.vx = ((this.vx || 1) < 0 ? -1 : 1) * Math.sqrt(this.speed ** 2 - this.vy ** 2);
    }
  }
}

if (typeof module !== "undefined") module.exports = { Game, BREAKOUT };
