"""Web version of Breakout. The game runs in the browser (static/game.js), so it is smooth
and works on phones; Flask just serves the page."""

from flask import Flask, render_template

app = Flask(__name__)


@app.get("/")
def index():
    return render_template("index.html")


if __name__ == "__main__":
    app.run(debug=True)
