<p align="center">
  <img src="docs/art/readme-banner.svg" alt="The Unwritten Expanse — a world written in ink, a life rewritten by loss" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-in%20development-b59a63?style=flat-square" alt="In development" />
  <img src="https://img.shields.io/badge/engine-Babylon.js-526f61?style=flat-square" alt="Babylon.js" />
  <img src="https://img.shields.io/badge/language-TypeScript-3178c6?style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/platform-browser-455b50?style=flat-square" alt="Browser game" />
</p>

<p align="center"><em>An original 3D cultivation fantasy action RPG. Built as a world to enter, not a story to watch.</em></p>

<p align="center">
  <a href="#the-world">The World</a> ·
  <a href="#cultivation-has-a-price">Cultivation</a> ·
  <a href="#the-game-today">The Game</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#build-from-source">Build</a>
</p>

---

> **You were never meant to exist.**
>
> Nine primordial Brushwrights wrote the world into being. Whole civilisations were later erased from its pages. Their cities remain, their histories do not, and one name survives in the oldest ruin.
>
> Yours.

## The world

The world is a **Folio of Leaves**, written by nine primordial Brushwrights.

Everything that lives is an unfinished **Draft**. Spiritual energy is called **Ink**. Those who learn to command it can **Revise** themselves, carving new possibilities into their own existence.

But power is never free.

Every true breakthrough demands a sacrifice. Something precious must be **Struck** from the cultivator's own **Ledger**. The loss is permanent.

Long ago, the **Redaction** unwrote entire cities, civilisations and peoples. Their roads still cross the land. Their gates still stand. Their builders have vanished from every record.

You are the **Blank-born**: no talent, no spiritual foundation, no Ink. Yet the oldest ruin bears your name.

### Veilspine Reach

<p align="center"><strong>THE FIRST REGION</strong><br/><sub>A limestone highland where the mist keeps what history forgot.</sub></p>

The journey begins in Veilspine Reach, a vast landscape of karst towers, forested ridges, river valleys, weathered shrines and forgotten structures. The first Hermitage offers a glimpse of shelter in a place that has outlived the people who built it.

The world is being developed as a continuous 3D environment. The intention is to let the player step directly into the landscape and discover it through movement, distance, weather, light and exploration.

## Cultivation has a price

The cultivation system is being shaped around the world's central idea: **advancement changes you, and something must be given up in return.**

The lore is organised around the Nine Revisions:

| Revision | The idea |
|:--|:--|
| **I · Trace** | Sense the Ink left behind by other lives. |
| **II · Vessel** | Hold a first drop of Ink. |
| **III · Stroke** | Direct Ink through a blade or an open hand. |
| **IV · Script** | Bind strokes into repeatable techniques. |
| **V · Margin** | Draw boundaries that alter the world within them. |
| **VI · Leaf** | Read the histories a place has discarded. |
| **VII · Binding** | Share a technique, and share its cost. |
| **VIII · Palimpsest** | Restore a trace of what was erased. |
| **IX · Brushwright** | Write a new law and surrender the last claim to authorship. |

These are the foundations of the world's lore and long-term progression design. They are **not yet implemented as playable cultivation systems**.

## A cultivation world, not just a combat arena

The ambition is to build a world that feels inhabited, dangerous and worth returning to. Exploration, progression and conflict should belong to the same world rather than exist as disconnected menus or isolated stages.

The long-term direction includes:

- **A world with its own geography** — distant regions, hidden routes, ancient ruins, dangerous frontiers and places with distinct histories.
- **A living cultivation society** — sects, clans, wandering cultivators, rival powers, teachers, merchants and people with goals beyond the player.
- **Power with consequences** — cultivation realms, techniques, rare inheritances, breakthroughs and tribulations, shaped by the cost of Revision.
- **Creatures and territories** — spirit beasts, dangerous wildlife, powerful guardians and places where survival demands preparation.
- **Discovery over hand-holding** — forgotten records, concealed paths, lost methods and mysteries that reward curiosity.
- **A world that grows with the player** — a progression journey from an unknown traveller toward powers capable of changing the rules of the world.

This is the intended direction, not a claim that these systems are already playable. The current build is focused on the world and its underlying foundations.

## Creative influences

The project's cultivation-fantasy sensibilities are informed by works such as:

*Renegade Immortal*, *Perfect World*, *Library of Heaven's Path*, *Battle Through the Heavens*, *Eternal God Emperor* and *Peerless Battle Spirit*, alongside the wider xianxia and cultivation-fiction tradition.

The aim is to capture the scale, wonder, long-form progression, ancient mysteries and sense of power found in the genre while creating an original world. **The Unwritten Expanse is not an adaptation**: its setting, characters, terminology, story, creatures and visual identity are being developed independently.

## The game today

<sub>WHAT EXISTS IN THE CURRENT BUILD</sub>

| World and environment | Player and rendering |
|:--|:--|
| Procedural terrain and landscape generation | Playable third-person character controller |
| Streamed world across an approximately 8 km region | Touchscreen joystick and camera controls |
| Rivers, water surfaces and swimming simulation | Keyboard, mouse and gamepad input |
| Procedural forests, vegetation and limestone formations | Walking, jumping and sprinting |
| Terrain materials and procedural surface detail | Character rendering and animation foundations |
| Dynamic sky, atmosphere and time-of-day lighting | Automatic device quality profiles |
| Cascaded shadows and local light sources | GPU recovery and lifecycle handling |
| Procedural Hermitage with courtyard and interior | Development overlay and performance diagnostics |

### In development

These are planned systems and should not be mistaken for completed gameplay:

- Advanced traversal, climbing and aerial movement.
- Combat, weapons and enemy encounters.
- Cultivation progression, techniques and breakthroughs.
- Character creation and customisation.
- NPCs, factions and social simulation.
- Spirit beasts, wildlife and boss encounters.
- Dialogue, quests and branching stories.
- Inventory, crafting, economy and persistent progression.

## Controls

| Action | Touch | Keyboard / mouse | Gamepad |
|:--|:--|:--|:--|
| Move | Left virtual joystick | <code>W A S D</code> / arrows | Left stick |
| Look | Drag right side | Mouse drag | Right stick |
| Walk | Short movement drag | <code>Ctrl</code> | — |
| Sprint | Sprint gesture / control | <code>Shift</code> | Left stick click or right bumper |
| Jump | Jump button | <code>Space</code> | South face button |
| Lantern | Lantern icon | <code>L</code> | — |
| Diagnostics | Three-finger tap | <code>F1</code> | — |

The development overlay provides rendering and frame-time diagnostics, world-streaming information, quality selection, performance runs, screenshot capture and copyable reports.

## Roadmap

Development follows a 100-step programme, organised into ten phases.

| Phase | Focus | State |
|:--:|:--|:--|
| I | Playable World | In progress |
| II | World Depth | In progress |
| III | Characters and Creatures | Planned |
| IV | Traversal and Feel | Planned |
| V | Combat | Planned |
| VI | Cultivation Systems | Planned |
| VII | Living Society | Planned |
| VIII | Economy and Content | Planned |
| IX | Polish and Quality Assurance | Planned |
| X | Vertical Slice and Release | Planned |

Individual stage reports live in [docs/reports/](docs/reports/). They record implementation details, checks performed, limitations and remaining work. Those reports take precedence over broad roadmap summaries.

## Technology

| Area | Stack |
|:--|:--|
| 3D engine | [Babylon.js](https://www.babylonjs.com/) |
| Language | TypeScript |
| Build tooling | Vite |
| Rendering | WebGPU with WebGL 2 fallback |
| Tests | Vitest and Playwright |
| Package manager | pnpm |
| Deployment target | Browser / static hosting |

The project is designed around direct entry into gameplay, with touchscreen support treated as a core requirement rather than a later port.

## Build from source

### Requirements

- Node.js compatible with the project's Vite toolchain
- pnpm
- A modern browser with WebGL 2 support

### Run locally

<pre><code>git clone https://github.com/arkvoidai/unwritten-expanse.git
cd unwritten-expanse
pnpm install
pnpm dev</code></pre>

### Useful commands

| Command | Purpose |
|:--|:--|
| <code>pnpm dev</code> | Start the local development server |
| <code>pnpm build</code> | Generate world assets, type-check and build |
| <code>pnpm test</code> | Run unit and system tests |
| <code>pnpm test:e2e</code> | Run Playwright end-to-end tests |
| <code>pnpm verify</code> | Run the verification pipeline |
| <code>pnpm budget</code> | Run performance-budget checks |
| <code>pnpm world:gen</code> | Run world and environment generation |

## Development principles

1. **World first.** The root URL should open directly into the playable world.
2. **Mobile is a first-class target.** Touch controls must remain usable as the game grows.
3. **Original identity.** The world, lore, characters and art direction must stand on their own.
4. **Measured performance.** Budgets and diagnostics matter; automated checks are not proof of real-device performance.
5. **Honest progress.** Implemented, tested, planned and physically verified features must be distinguished.
6. **Traceable assets.** External assets require documented sources and appropriate licences.

See [AGENTS.md](AGENTS.md) for repository-specific development rules and [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) for the current world and gameplay design.

## Licence and asset rights

No project-wide licence has been selected yet. Until one is added, do not assume that the source code, original lore, art direction or other project material is available for reuse.

Third-party assets may have separate terms. Their provenance and licensing information is tracked in the asset ledger.

---

<p align="center">
  <em>The world remembers what was written.</em><br/>
  <strong>It fears what was erased.</strong>
</p>

<p align="center">
  <sub>THE UNWRITTEN EXPANSE · AN ORIGINAL CULTIVATION FANTASY WORLD</sub><br/>
  <a href="https://github.com/arkvoidai/unwritten-expanse">Source repository</a>
</p>
