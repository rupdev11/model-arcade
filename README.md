# Model Arcade

A dark, quiet page about what AI models actually do. Six studies, one per habit:
writing, sight, sound, drawing, reasoning and tools.

The 3D field behind the opening is live WebGL: 14,000 points that morph as you
scroll, three orbital rings and a wireframe core, all drawn in the browser. The
studies below it are canvas, SVG and plain DOM, each with its own state and motion.

## What is in it

- Six interactive studies with their own timing, keyboard handling and replay rules.
- A scroll driven point field, plus a token estimate that rolls like a mechanical counter.
- The map from each behaviour to the name it has on the OpenAI platform, for when you go and build.
- One honest paragraph at the end about what is real here and what is theatre.

## Run it

```sh
python3 -m http.server 8080
# open http://localhost:8080
```

No build step and no runtime dependencies. three.js, Instrument Serif and Geist
live in `assets/`, so the page keeps working with the network off.

## Layout

```
index.html
assets/
  css/style.css      tokens, layout, components
  css/futures.css    grid, telemetry, marquee, corner marks
  js/scene.js        the WebGL field
  js/demos.js        the six studies
  js/ui.js           decode, odometer, generate, reveal
  js/hud.js          progress, section state, field stats
  fonts/ vendor/     vendored, no CDN
```

Checked at 360, 390, 768, 1440, 1920 and 2560 wide, with and without reduced motion.

## Licence

MIT.