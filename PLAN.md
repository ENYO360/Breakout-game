# Breakout: plan

## What the game does
A paddle at the bottom, a ball, and a wall of bricks. Bounce the ball to break every brick.
Miss the ball and you lose a life. Three lives. Clear the wall to reach the next level (faster ball, more rows).

## Rules I decided on
- The ball starts stuck to the paddle; Space / click / tap launches it.
- Where the ball hits the paddle decides its angle: centre = straight up, edge = steep (max 60 degrees).
- Higher bricks are worth more points (10 points per row counted from the bottom).
- The ball speeds up a little with every brick, up to a maximum.
- The ball is never allowed to travel almost flat (that would take forever).
- The high score is saved between games.

## To-do checklist
- [x] 1. Pick the game size and the sizes of paddle, ball and bricks
- [x] 2. Build the wall of bricks (rows x columns) with a colour and points per row
- [x] 3. Move the paddle with keys, mouse and touch (and keep it inside the screen)
- [x] 4. Move the ball and bounce it off the side walls and the ceiling
- [x] 5. Bounce the ball off the paddle, with the angle depending on where it lands
- [x] 6. Detect ball vs brick, remove the brick, bounce, add points
- [x] 7. Lose a life when the ball falls past the paddle; game over at 0 lives
- [x] 8. Level up when the wall is cleared
- [x] 9. Score, lives, level and high score on screen
- [x] 10. Pause, restart, and messages ("Press Space to launch", "Game over")
- [x] 11. Stop the ball tunnelling through bricks at high speed (move in small sub-steps)
- [x] 12. Desktop version (Tkinter) and responsive web version (HTML canvas + JavaScript)

## Flow chart of the game loop (runs about 60 times a second)

```mermaid
flowchart TD
    A([Start]) --> B[New game: 3 lives, level 1, build the wall]
    B --> C[Ball sits on the paddle<br>player moves the paddle]
    C -->|Space / click / tap| D[Launch the ball]
    D --> E[Move the paddle<br>move the ball in small steps]
    E --> F{Hit a side wall<br>or the ceiling?}
    F -->|yes| F1[Bounce]
    F -->|no| G
    F1 --> G{Hit the paddle?}
    G -->|yes| G1[Bounce at an angle<br>based on where it landed]
    G -->|no| H
    G1 --> H{Hit a brick?}
    H -->|yes| H1[Remove brick, add points,<br>bounce, speed up a little]
    H -->|no| I
    H1 --> H2{Wall cleared?}
    H2 -->|yes| H3[Next level: new wall,<br>faster ball] --> C
    H2 -->|no| I
    I{Ball below the paddle?}
    I -->|no| E
    I -->|yes| J[Lose a life]
    J --> K{Lives left?}
    K -->|yes| C
    K -->|no| L[Game over<br>save the high score]
    L -->|Enter / tap| B
```

## Ideas for later
Power-ups (wider paddle, multi-ball), bricks that need two hits, a level editor, a shared online leaderboard.
