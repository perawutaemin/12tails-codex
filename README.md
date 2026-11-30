# 12 Tails Codex

A fan-made reference site for the game **12 Tails Online** (TailsTopia server).

**Live site:** https://perawutaemin.github.io/12tails-codex/

> **Unofficial fan project.** This site is not affiliated with, endorsed by, or connected to the developers or publishers of 12 Tails Online. All game names, artwork, icons, and in-game data belong to their respective owners.
>
> Some data comes from the Thai **12 Tails Online Wiki** (Fandom) and **tailstopia.online**.

## Features

- **The 12 Tails** with a skill-tree simulator
- **NPCs:** shops, crafting recipes, item exchanges, Mimi's quests, and Mosoly's pet upgrades
- **Dungeons & drops**, with tips for leveling spots
- **Boss & arena schedule** (Thai time, TailsTopia server)
- **Item breakdown** and a searchable list of all items, showing where each one comes from
- **Build board:** player-written build guides with likes, views, and favorites
- **Market board** for buy/sell listings
- **Maps** with NPC locations

## Project structure

| Path | Purpose |
|---|---|
| `index.html` | The whole site in a single file (HTML/CSS/JS) |
| `data.json` | Items, recipes, shops, dungeons, NPCs, and skills |
| `img-*.json` | Icons and artwork, stored as base64 WebP |
| `maps.json`, `maps/` | Area maps and NPC positions |
| `wd/`, `wardrobe.json` | Outfit images for the dressing room (hidden menu) |
| `counter/` | Cloudflare Worker for the visit counter and build-board API (`worker.js`, `wrangler.toml`) |
| `functions/api/visits.js` | Alternative visit counter for Cloudflare Pages Functions |
| `deploy.ps1` | Copies the latest build files and pushes them to GitHub Pages |
| `start-tunnel.ps1`, `start-tunnel.bat` | Helper scripts for a local preview tunnel |

## Deploy

### Website

The site is hosted on GitHub Pages (branch `main`, root folder).

```powershell
git pull        # always pull first so you don't overwrite newer commits
./deploy.ps1
```

### Build-board API (Cloudflare Worker)

The build board and visit counter run on a Cloudflare Worker. Data is stored in the KV namespace `TTC_VISITS`.

```bash
cd counter
npx wrangler login
npx wrangler deploy
npx wrangler secret put ADMIN_KEY   # admin password used to delete builds
```

The site calls the Worker at `https://12tails-codex-visits.ails-odex.workers.dev`. If the Worker URL changes, update the `API` constant in `index.html`.

## License

The **source code** of this project (the HTML, CSS, and JavaScript in `index.html`, the Worker code, and the scripts) is released under the [MIT License](LICENSE).

The MIT License **does not** cover third-party content in this repository:

- **Game content.** Game names, characters, artwork, icons, item and skill images, outfit images, maps, music, and in-game data belong to the developers and publishers of 12 Tails Online. They are used here for non-commercial fan reference only.
- **Wiki content.** Text and data taken from the 12 Tails Online Wiki on Fandom are licensed by their contributors under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/), as stated by Fandom.
- **tailstopia.online content.** Data and images from tailstopia.online belong to their respective owners.
- **User content.** Builds and guides posted on the build board belong to the players who wrote them.

If you own any of this content and want it removed, please open an issue.
