# maxwellpearson.com

Maxwell Pearson's portfolio. A porcelain statue turns to gold wherever you touch it, and all the way through as you scroll.

Plain HTML and CSS with a Three.js scene behind it, hosted on GitHub Pages. Project sub-sites live in `projects/`.

## Change words or projects

Edit `index.html` (and `projects/index.html` for the full list). To add a project, copy an `<article class="project">` block and put a 1600 x 1000 screenshot in `assets/work/`. The hand finds any link marked `data-frame` by itself.

## Change the scene

The code in `src/` is bundled into `js/`, which is what the site loads. Never edit `js/` by hand.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:8000. When you're happy, run this and commit both `src/` and `js/`:

```bash
npm run build
```

Run it after changing `css/styles.css` too, so visitors get the new styles straight away.

| File | What it does |
| --- | --- |
| `src/looks.js` | **Start here for mood.** Camera, gold, halo, darkness and mist for each section. |
| `src/scene.js` | The world: statue, halo, gold flakes, the hand and project frames. |
| `src/shaders.js` | What porcelain and gold look like. |
| `src/halo.js` | Wraps tubes around the branches in `halo.bin`. |
| `tools/grow_halo.py` | Grows a new halo. |
| `tools/bake_art.py` | Turns a sculpture picture into something light can move across. |

## Good to know

- The statue, hand, hall and tree are AI-generated. Originals are in the "Golden portfolio artwork" Figma file.
- The scene lowers its own quality on slow devices. Add `?full` to the address to turn that off.
- Visitors who ask for reduced motion get a still version. Anyone can use "Pause motion" at the bottom.
- Fonts are Grenze Gotisch and Ysabeau, both under the Open Font License.
