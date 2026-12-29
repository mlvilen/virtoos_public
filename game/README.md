# Solitaire

A lightweight, browser based classic Klondike Solitaire game.

## Run

Open `index.html` in a modern browser, or serve this folder locally with `python3 -m http.server` and open the local address it prints.

## Included

- Draw one or three, drag and drop, double click to auto move, and recycle the stock.
- Score, move count, timer, undo, hints, sound toggle, and game options.
- The standard 52-card SVG set from the provided `SVG-cards/` collection. Large alternate face illustrations and jokers are not loaded.
- Short synthesized sound cues produced with Web Audio, so no audio downloads are needed.

Controls: `Ctrl/⌘ Z` to undo, `H` for a hint, and `Esc` to close a menu or dialog.

## Deploy to Cloudflare

This is a static site and does not need a build step. From the repository root, authenticate with Wrangler and deploy:

```sh
npx wrangler login
npx wrangler deploy
```

The root `wrangler.jsonc` serves this folder as static assets. For automatic deployments, connect the repository to Cloudflare Workers Builds, leave the build command empty, and use `npx wrangler deploy` as the deploy command.
