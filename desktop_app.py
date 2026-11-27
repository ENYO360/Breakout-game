"""Breakout (desktop app built with Tkinter). The rules live in breakout_core.py."""

import time
import tkinter as tk

import breakout_core as core
from breakout_core import HEIGHT, WIDTH

BG, TEXT, MUTED = "#0e1830", "#e8eef8", "#6f7f9f"
FRAME_MS = 16  # about 60 frames per second


class BreakoutApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Breakout")
        self.resizable(False, False)
        self.canvas = tk.Canvas(self, width=WIDTH, height=HEIGHT, bg=BG, highlightthickness=0)
        self.canvas.pack()

        self.game = core.Game(core.load_high_score())
        self.saved_best = self.game.high_score
        self.held, self.release_jobs = set(), {}
        self.brick_items, self.bricks_ref, self.text_cache = {}, None, {}
        self.build_scene()

        self.bind("<KeyPress>", self.on_press)
        self.bind("<KeyRelease>", self.on_release)
        self.bind("<FocusOut>", self.on_focus_out)
        self.canvas.bind("<Motion>", lambda e: self.game.set_paddle(e.x))  # mouse moves the paddle
        self.canvas.bind("<Button-1>", lambda e: self.primary_action())
        self.protocol("WM_DELETE_WINDOW", self.quit_app)

        self.focus_force()
        self.last = time.perf_counter()
        self.sync()
        self.after(FRAME_MS, self.frame)

    # ---------- drawing ----------
    def build_scene(self):
        c = self.canvas
        self.paddle = c.create_rectangle(0, 0, 0, 0, fill=TEXT, outline="")
        self.ball = c.create_oval(0, 0, 0, 0, fill="white", outline="")
        hud = {"fill": TEXT, "font": ("TkDefaultFont", 14, "bold")}
        self.score_text = c.create_text(20, 28, anchor="w", **hud)
        self.level_text = c.create_text(WIDTH / 2, 28, **hud)
        self.lives_text = c.create_text(WIDTH - 20, 28, anchor="e", **hud)
        self.message = c.create_text(WIDTH / 2, 390, fill=TEXT, justify="center", font=("TkDefaultFont", 20, "bold"))
        c.create_text(WIDTH / 2, HEIGHT - 14, fill=MUTED, font=("TkDefaultFont", 10),
                      text="Left/Right or mouse: move    Space or click: launch    P: pause    R: restart")

    def set_text(self, item, text):  # only touch Tk when the text really changed
        if self.text_cache.get(item) != text:
            self.text_cache[item] = text
            self.canvas.itemconfig(item, text=text)

    def message_text(self):
        g = self.game
        if g.state == "ready":
            return f"Level {g.level}\nPress SPACE or click to launch"
        if g.state == "paused":
            return "Paused\nPress P to resume"
        if g.state == "game_over":
            best = "  -  new best!" if g.new_best else ""
            return f"GAME OVER\nScore {g.score}{best}\nPress ENTER to play again"
        return ""

    def sync(self):
        """Make the canvas match the game state."""
        g, c = self.game, self.canvas
        if g.bricks is not self.bricks_ref:  # a new level or a new game built a new wall
            c.delete("brick")
            self.brick_items.clear()
            self.bricks_ref = g.bricks
            for b in g.bricks:
                self.brick_items[b] = c.create_rectangle(
                    b.x, b.y, b.x + b.w, b.y + b.h, fill=core.PALETTE[b.row % len(core.PALETTE)],
                    outline=BG, width=2, tags="brick")
        elif len(g.bricks) != len(self.brick_items):  # some bricks were hit
            alive = set(g.bricks)
            for b in [b for b in self.brick_items if b not in alive]:
                c.delete(self.brick_items.pop(b))

        half, r = core.PADDLE_W / 2, core.BALL_R
        c.coords(self.paddle, g.paddle_x - half, core.PADDLE_Y, g.paddle_x + half, core.PADDLE_Y + core.PADDLE_H)
        c.coords(self.ball, g.ball_x - r, g.ball_y - r, g.ball_x + r, g.ball_y + r)
        self.set_text(self.score_text, f"Score {g.score}")
        self.set_text(self.level_text, f"Level {g.level}   Best {g.high_score}")
        self.set_text(self.lives_text, "Lives " + " ".join("●" * g.lives))
        self.set_text(self.message, self.message_text())

    # ---------- the game loop ----------
    def frame(self):
        now = time.perf_counter()
        dt, self.last = now - self.last, now
        direction = (("right" in self.held) or ("d" in self.held)) - (("left" in self.held) or ("a" in self.held))
        if "game_over" in self.game.step(dt, direction):
            self.save_best()
        self.sync()
        self.after(FRAME_MS, self.frame)

    # ---------- input ----------
    def primary_action(self):
        g = self.game
        if g.state == "ready":
            g.launch()
        elif g.state == "game_over":
            g.new_game()
        elif g.state == "paused":
            g.toggle_pause()

    def on_press(self, event):
        key = event.keysym.lower()
        if key in ("left", "right", "a", "d"):
            job = self.release_jobs.pop(key, None)  # cancel a pending "released" from key auto-repeat
            if job:
                self.after_cancel(job)
            self.held.add(key)
        elif key in ("space", "return"):
            self.primary_action()
        elif key == "p":
            self.game.toggle_pause()
        elif key == "r":
            self.game.new_game()

    def on_release(self, event):
        key = event.keysym.lower()
        if key in self.held:  # wait a moment: some systems send fake release/press pairs while a key is held
            self.release_jobs[key] = self.after(40, lambda: (self.held.discard(key), self.release_jobs.pop(key, None)))

    def on_focus_out(self, event):
        if event.widget is self and self.game.state == "playing":
            self.game.toggle_pause()  # pause when you click away

    def save_best(self):
        if self.game.high_score > self.saved_best:
            self.saved_best = self.game.high_score
            core.save_high_score(self.saved_best)

    def quit_app(self):
        self.save_best()
        self.destroy()


if __name__ == "__main__":
    BreakoutApp().mainloop()
