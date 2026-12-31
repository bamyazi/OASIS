# OASIS Racing

**[Play OASIS Racing in your browser](https://bamyazi.github.io/OASIS/)**

Race nine rivals on 11 courses, from the streets of Night Market to the snow at Glacier Pass. Pick up weapons, shields and boosts along the way.

Open the game on a desktop computer with hardware acceleration enabled. Microsoft Edge supports the WebGL 2 and WebAssembly features the game uses. The first visit downloads the game assets and compiles the shaders, so allow time for the loading screen to finish.

The game renders at 1600 × 900 with full vehicle detail by default. On slower graphics hardware, [use adaptive graphics](https://bamyazi.github.io/OASIS/?quality=adaptive) to let the game lower its rendering resolution and reduce rival car detail when needed.

## Start a race

Use the arrow keys and **Enter** to choose **Arcade**, select a course and start the race. Progress is saved in the current browser.

| Action | Keyboard |
| --- | --- |
| Accelerate and brake | W and S or ↑ and ↓ |
| Steer | A and D or ← and → |
| Handbrake | Space |
| Use selected pickup | E |
| Cycle or select a pickup | F or 1, 2, 3 |
| Change camera | C |
| Look behind | Hold Q |
| Reset car | R |
| Pause or go back | Esc |
| Toggle fullscreen in Edge | F11 |

This repository contains the playable WebGL and WebAssembly release. GitHub Pages serves the files directly from the root of `main`. Keep `.nojekyll` in place so the browser can load the `_framework` directory.

[Game credits and software notices](CREDITS.md)
