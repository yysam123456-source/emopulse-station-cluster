# MoYu runtime (vendored)

Source: `https://github.com/YYTT20261026/moyu`, commit `e0e937c`.
The upstream repository has no root `LICENSE`; this project treats it as reusable
material by product decision. This folder keeps the five browser runtime modules
(`core.js`, `art.js`, `gl.js`, `scene.js`, `audio.js`) **unmodified except for the
product edits listed below**, so the Garden room can reuse the koi simulation,
sprite painter, WebGL2 water renderer and seasonal scene without copying the
100 KB `app.js` UI.

## Local edits to `scene.js` (product decisions)

2026-12-02, Garden 池生态加厚（用户点名「水生植物和其他生物，比如乌龟」）：

| 位置 | 上游 | 本地 |
| --- | --- | --- |
| `SEASONAL_FROGS` | 四季全 0（上游注释 "Frogs have been retired"） | `{spring:2, summer:3, autumn:1, winter:0}`，sprite 与行为代码原样复用 |
| `this.turtles` | `[0,1]`（2 只） | `[0,1,0]`（3 只，第三只复用 0 号变体） |
| Turtle 尺寸 | `(1.08 + rnd()*.14) * .8` | `* .95`，让乌龟在同屏里看得清 |
| `LOTUS_PLANTS` | spring 4 / summer 7 / autumn 5 株 | spring 7 / summer 10 / autumn 7 株，新株都用已有 sprite 类型、放在 `\|dx\|` 72–96 的边缘 |

其余代码与上游一致；回上游时把这四处摘掉即可。

The web asset pack is in `assets/koi-moyu/`; see its `CREDITS.md` for artwork and
the required Gravity Sound CC BY 4.0 audio attribution.
