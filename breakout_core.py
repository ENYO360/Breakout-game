"""Breakout game rules, shared by the desktop (Tkinter) app. static/breakout-core.js is its
twin for the web app. No drawing code in here: this file only knows positions, speeds and rules."""

import json
import math
import random
from dataclasses import dataclass
from pathlib import Path

WIDTH, HEIGHT = 800, 600
PADDLE_W, PADDLE_H, PADDLE_Y = 110, 14, 556
PADDLE_SPEED = 620                     # pixels per second when using the keyboard
BALL_R = 8
START_SPEED, MAX_SPEED = 380, 700      # ball speed in pixels per second
COLS, MARGIN, GAP, BRICK_H, TOP = 10, 30, 4, 22, 80
START_LIVES = 3
MAX_ANGLE = math.radians(60)           # steepest bounce off the edge of the paddle
HIGH_SCORE_FILE = Path.home() / ".breakout_high_score.json"
PALETTE = ("#ef4444", "#f97316", "#f59e0b", "#84cc16", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6")


@dataclass(eq=False)  # eq=False: two bricks are only equal if they are the same brick
class Brick:
    x: float
    y: float
    w: float
    h: float
    row: int
    points: int


class Game:
    """state is one of: ready (ball on paddle), playing, paused, game_over."""

    def __init__(self, high_score=0, rng=None):
        self.rng = rng or random.Random()
        self.high_score = high_score
        self.new_game()

    # ---------- setting up ----------
    def new_game(self):
        self.best_at_start = self.high_score
        self.score, self.lives, self.level = 0, START_LIVES, 1
        self.paddle_x = WIDTH / 2
        self._start_level()

    def _start_level(self):
        rows = min(8, 5 + self.level)  # 6 rows on level 1, up to 8 later
        brick_w = (WIDTH - 2 * MARGIN - (COLS - 1) * GAP) / COLS
        self.bricks = [
            Brick(MARGIN + c * (brick_w + GAP), TOP + r * (BRICK_H + GAP), brick_w, BRICK_H, r, (rows - r) * 10)
            for r in range(rows) for c in range(COLS)
        ]
        self.base_speed = min(MAX_SPEED, START_SPEED * (1 + 0.08 * (self.level - 1)))
        self._stick_ball()

    def _stick_ball(self):
        self.state = "ready"
        self.speed = self.base_speed
        self.vx = self.vy = 0.0
        self.ball_x, self.ball_y = self.paddle_x, PADDLE_Y - BALL_R

    @property
    def new_best(self):
        return self.score > self.best_at_start

    # ---------- player actions ----------
    def launch(self, angle=None):
        if self.state != "ready":
            return False
        if angle is None:
            limit = math.radians(25)
            angle = self.rng.uniform(-limit, limit)
        self.vx, self.vy = self.speed * math.sin(angle), -self.speed * math.cos(angle)
        self.state = "playing"
        return True

    def toggle_pause(self):
        if self.state == "playing":
            self.state = "paused"
        elif self.state == "paused":
            self.state = "playing"

    def set_paddle(self, x):  # used by the mouse and by touch
        self.paddle_x = min(max(x, PADDLE_W / 2), WIDTH - PADDLE_W / 2)

    # ---------- one frame ----------
    def step(self, dt, direction=0):
        """Advance the game by dt seconds. direction: -1 left, 0 none, 1 right.
        Returns a list of events ('wall', 'paddle', 'brick', 'lose_life', 'level_up', 'game_over')."""
        events = []
        if self.state in ("paused", "game_over"):
            return events
        dt = min(dt, 0.05)  # after a lag spike, don't let the ball jump through things
        if direction:
            self.set_paddle(self.paddle_x + direction * PADDLE_SPEED * dt)
        if self.state == "ready":
            self.ball_x = self.paddle_x
            return events
        # Move in small sub-steps (at most ~4 px) so a fast ball can never skip over a brick.
        sub_steps = max(1, math.ceil(self.speed * dt / 4))
        for _ in range(sub_steps):
            self._move_ball(dt / sub_steps, events)
            if self.state != "playing":
                break
        return events

    def _move_ball(self, h, events):
        r = BALL_R
        self.ball_x += self.vx * h
        self.ball_y += self.vy * h

        if self.ball_x < r:
            self.ball_x, self.vx = r, abs(self.vx)
            events.append("wall")
        elif self.ball_x > WIDTH - r:
            self.ball_x, self.vx = WIDTH - r, -abs(self.vx)
            events.append("wall")
        if self.ball_y < r:
            self.ball_y, self.vy = r, abs(self.vy)
            events.append("wall")

        # paddle: where the ball lands decides the new angle (centre = straight up)
        if (self.vy > 0 and self.ball_y + r >= PADDLE_Y and self.ball_y - r <= PADDLE_Y + PADDLE_H
                and abs(self.ball_x - self.paddle_x) <= PADDLE_W / 2 + r):
            self.ball_y = PADDLE_Y - r
            t = min(max((self.ball_x - self.paddle_x) / (PADDLE_W / 2), -1), 1)
            self.vx = self.speed * math.sin(t * MAX_ANGLE)
            self.vy = -self.speed * math.cos(t * MAX_ANGLE)
            events.append("paddle")

        self._hit_brick(events)
        if self.state != "playing":
            return
        self._normalise()

        if self.ball_y - r > HEIGHT:
            self.lives -= 1
            events.append("lose_life")
            if self.lives <= 0:
                self.state = "game_over"
                events.append("game_over")
            else:
                self._stick_ball()

    def _hit_brick(self, events):
        r = BALL_R
        for b in self.bricks:
            nearest_x = min(max(self.ball_x, b.x), b.x + b.w)  # closest point of the brick to the ball
            nearest_y = min(max(self.ball_y, b.y), b.y + b.h)
            if (self.ball_x - nearest_x) ** 2 + (self.ball_y - nearest_y) ** 2 > r * r:
                continue
            # bounce along the axis where the ball has sunk in the least
            overlap_x = min(self.ball_x + r - b.x, b.x + b.w - (self.ball_x - r))
            overlap_y = min(self.ball_y + r - b.y, b.y + b.h - (self.ball_y - r))
            if overlap_x < overlap_y:
                self.vx = -self.vx
            else:
                self.vy = -self.vy
            self.bricks.remove(b)
            self.score += b.points
            self.high_score = max(self.high_score, self.score)
            self.speed = min(MAX_SPEED, self.speed + 4)  # the game gets faster as bricks fall
            self._normalise()
            events.append("brick")
            if not self.bricks:
                self.level += 1
                events.append("level_up")
                self._start_level()
            return  # one brick per sub-step is plenty

    def _normalise(self):
        """Keep the speed constant and stop the ball drifting almost sideways forever."""
        mag = math.hypot(self.vx, self.vy) or 1.0
        self.vx, self.vy = self.vx / mag * self.speed, self.vy / mag * self.speed
        min_vy = 0.25 * self.speed
        if abs(self.vy) < min_vy:
            self.vy = math.copysign(min_vy, self.vy or -1)
            self.vx = math.copysign(math.sqrt(self.speed ** 2 - self.vy ** 2), self.vx or 1)


# ---------- high score (one small JSON file in your home folder) ----------

def load_high_score(path=HIGH_SCORE_FILE):
    try:
        return max(0, int(json.loads(Path(path).read_text())["high_score"]))
    except (OSError, ValueError, KeyError, TypeError):
        return 0


def save_high_score(score, path=HIGH_SCORE_FILE):
    try:
        Path(path).write_text(json.dumps({"high_score": int(score)}))
    except OSError:
        pass
