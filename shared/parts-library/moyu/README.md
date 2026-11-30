# MoYu runtime (vendored)

Source: `https://github.com/YYTT20261026/moyu`, commit `e0e937c`.
The upstream repository has no root `LICENSE`; this project treats it as reusable
material by product decision. This folder keeps the five browser runtime modules
(`core.js`, `art.js`, `gl.js`, `scene.js`, `audio.js`) unmodified so the Garden
room can reuse the koi simulation, sprite painter, WebGL2 water renderer and
seasonal scene without copying the 100 KB `app.js` UI.

The web asset pack is in `assets/koi-moyu/`; see its `CREDITS.md` for artwork and
the required Gravity Sound CC BY 4.0 audio attribution.
