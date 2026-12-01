# CINDERMAW — 7 days, 5 phases, 12 crafts, 3 night raiders

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tothimai196xx-lgtm/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tothimai196xx-lgtm/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A survival game on a volcanic island, built for the
[make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).
You are the last survivor of **Cindermaw Isle**. The volcano breathes ash,
the nights belong to raiders, and the only way home is the beacon on the
cliff — lit with ember, and burning at dawn of day 8.

## The island

The **PYRELINE day/night survival engine** runs the island on one clock:
every day lasts 75 seconds and moves through five phases — **dawn, day,
dusk, night, deep-night**. Daylight drives the sky, the light, the music
and what dares to come out.

- **7 days** to survive. Light the beacon, then live to see dawn of day 8.
- **5 phases** a day, each with its own sky, light and danger.
- **12 crafts** — torch, stone axe, wooden spear, berry stew, ash bandage,
  stone pickaxe, ember blade, cinder armor, rope trap, sulfur poultice,
  obsidian arrows, ember lantern. Gathering leads to crafting, and crafting
  answers a danger.
- **3 night raiders** — ash wolves that run you down, ember bats that dive
  from above, cinder imps that spit burning embers from range.
- **Gather** wood, stone, ash-berries, fiber, obsidian, sulfur and ember
  from six node kinds that regrow over time.
- **Build** a campfire (light and warmth), a palisade wall (raiders must
  chew through it), a shelter (slow healing) and the beacon itself.
- **Health, hunger and stamina** — hunger always falls, a full belly heals,
  sprinting and swinging cost stamina, and standing by your own fire at
  night steadies you.
- **Last Stand report** — when you die it names what killed you, the day
  you reached, and one honest tip for the next run.

## How to play

| Key / mouse | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint (costs stamina) |
| E (hold) | Gather the nearest node |
| Click | Attack / start gathering a node / place a building |
| Q | Eat a berry (or cooked stew) |
| C | Craft panel (keys 1–9, 0, -, = pick a recipe) |
| B | Build bar (click a structure, then click the ground) |
| F | Light the beacon (needs 2 ember, stand close) |
| Esc / P | Pause |
| Enter / click | Start, restart |

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only — `game/index.html` plus ES modules under `game/src/`,
no build step, no network request. Sound is synthesized live with
WebAudio; all art is drawn on canvas. Original work: no copied names,
characters, art or music.

## Layout

```
game/
  index.html          page + canvas
  src/
    main.js           boot, loop, screens, screenshot staging
    world.js          island, clock, phases, weather (PYRELINE engine)
    player.js         movement, hunger, stamina, wounds, death causes
    gather.js         six node kinds and harvesting
    craft.js          the 12 recipes
    build.js          campfire, wall, shelter, beacon
    enemies.js        ash wolves, ember bats, cinder imps
    render.js         island, volcano, light, camera
    input.js          keyboard + mouse
    audio.js          synthesized WebAudio sound
    ui.js             HUD, panels, title, win, Last Stand report
main.ts               hands game/ + screenshots/ to the grader
serve.ts              local static server
vendor/makefun-game.ts  make.fun dossier library (kit copy, unchanged)
```

## Screenshots

`1-play.jpg` is the cover (daytime play), then the title screen, a night
raid by campfire light, and the Last Stand report.

## License

MIT — see `LICENSE`.
