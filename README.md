The Unwritten Expanse

A world written in ink. A life rewritten by loss.

The Unwritten Expanse is an original Chinese-inspired cultivation fantasy action RPG built for the browser. Explore a vast, mist-covered world, discover the remains of a forgotten civilisation, and shape the destiny of someone the world was never meant to remember.

You play as the Blank-born: someone with no talent, no Ink, and a name carved into the oldest ruin of a world that was written, then partly erased.

Status: Early development. The game is playable, but many planned systems are still under construction.

---

The World

The world is a Folio of Leaves, written by nine primordial Brushwrights.

Spiritual energy is known as Ink. Living beings are unfinished Drafts, and cultivators Revise themselves through cultivation. But every breakthrough demands a sacrifice: something precious must be Struck from their own Ledger.

Long ago, an event known as the Redaction unwrote entire cities, civilisations and peoples. Their ruins remain scattered across the world, with no recorded builders and no explanation for their existence.

You are the Blank-born. Your existence challenges the rules upon which this world was written.

The first region is Veilspine Reach, a vast limestone highland of mist-covered valleys, towering karst formations, forests, rivers and forgotten structures.

All characters, locations, lore, names and art direction are original. The game draws on the broader cultivation fantasy genre rather than adapting any particular novel, game or anime.

---

The Game

The project is being developed as a continuous 3D world, designed to open directly into gameplay rather than presenting a conventional title screen.

Currently implemented

- Playable third-person character controller.
- Touchscreen virtual joystick and camera controls.
- Keyboard, mouse and gamepad input.
- Jumping and sprinting.
- Procedurally generated terrain and landscape.
- Large-scale world streaming across an approximately 8 km region.
- Rivers, water surfaces and swimming simulation.
- Procedural vegetation, forests and limestone formations.
- Terrain materials and procedural surface detail.
- Dynamic sky, atmosphere and time-of-day lighting.
- Cascaded shadows and local light sources.
- Procedural Hermitage structure with courtyard and interior.
- Character rendering and animation foundations.
- Automatic device quality profiles.
- GPU recovery and lifecycle handling.
- Hidden development overlay with performance diagnostics.

Planned systems

- Climbing and advanced traversal.
- Lightstep and sword flight.
- Complete combat and weapon systems.
- Cultivation, breakthroughs and spiritual progression.
- Character creation and customisation.
- NPCs, factions and social simulation.
- Spirit beasts and wildlife.
- Boss encounters.
- Dialogue and branching quests.
- Inventory, crafting and economy.
- Saving and persistent world progression.

Features under development are not presented as completed gameplay.

---

Controls

Action| Touch| Keyboard / Mouse| Gamepad
Move| Left virtual joystick| W A S D| Left stick
Look| Drag right side| Mouse drag| Right stick
Jump| Jump button| Space| South face button
Sprint| Sprint button| Shift| Left stick click
Lantern| Lantern button| L| Supported gamepad input
Debug overlay| Three-finger tap| F1| —

The debug overlay includes:

- Device quality and rendering information.
- Frame-time diagnostics.
- Draw calls and triangle counts.
- Memory estimates.
- World streaming information.
- Quality selection.
- Performance run.
- Screenshot capture.
- Copyable performance reports.

Additional controls will be documented as gameplay systems are implemented.

---

Technology

Component| Technology
3D engine| Babylon.js
Language| TypeScript
Build system| Vite
Rendering| WebGPU with WebGL 2 fallback
Game simulation| Custom TypeScript systems
Testing| Vitest and Playwright
Package manager| pnpm
Deployment| Vercel / static hosting
Development assistance| OpenAI Codex Cloud

The project separates game simulation from rendering and presentation wherever practical. This allows core movement, terrain and world logic to be tested independently of the graphics engine.

---

Getting Started

Requirements

- Node.js 24
- pnpm 11
- A modern browser with WebGL 2 support

Installation

git clone https://github.com/arkvoidai/unwritten-expanse.git

cd unwritten-expanse

pnpm install

pnpm dev

Build

pnpm build

Tests

pnpm test
pnpm test:e2e
pnpm verify
pnpm budget

World generation

pnpm world:gen

Check "package.json" for the complete list of available scripts.

---

Project Structure

unwritten-expanse/
│
├── src/
│   ├── main.ts
│   ├── game/
│   │   ├── input/
│   │   ├── lighting/
│   │   ├── materials/
│   │   ├── player/
│   │   ├── world/
│   │   └── debug/
│   │
│   └── sim/
│
├── tools/
│   └── world-gen/
│
├── public/
│   ├── assets/
│   └── world/
│
├── world/
│
├── assets/
│   └── ledger.json
│
├── docs/
│   ├── GAME_DESIGN.md
│   └── reports/
│
├── tests/
│
├── AGENTS.md
├── package.json
└── README.md

The repository structure will evolve as additional game systems are introduced.

---

World Design and Performance

The world uses procedural generation, streamed terrain and distance-based detail management.

The current world design includes:

- A central high-resolution terrain survey.
- Multiple surrounding geographical regions.
- Streamed terrain and vegetation.
- Procedural water channels.
- Limestone formations and natural landmarks.
- Distance-based level of detail.
- Device-dependent rendering quality.
- Resource pooling and streaming cleanup.

Four quality profiles are available:

Profile| Intended target
Low| Lower-powered mobile devices
Medium| Mainstream mobile devices
High| More capable phones and desktops
Ultra| High-performance desktop systems

These are configuration targets, not guaranteed frame rates.

Performance transparency: automated testing uses browser-based rendering and software-rendered environments in some cases. Passing those tests does not establish real-device GPU performance, thermal stability or visual quality. Physical-device results remain unverified unless explicitly documented.

---

Art Direction

The visual identity of The Unwritten Expanse is built around natural landscapes and atmospheric fantasy.

The intended visual language includes:

- Vast limestone mountains and karst formations.
- Natural forests and vegetation.
- Mist, cloud layers and atmospheric depth.
- Ancient architecture and forgotten ruins.
- Warm lantern light against cool mountain environments.
- Subtle material variation across stone, soil, wood and vegetation.
- A grounded world with a sense of scale and discovery.

Most environmental geometry and materials are generated procedurally.

Characters, creatures, recorded audio and music are designed to support replaceable authored assets.

All external assets must be documented in the asset ledger, including their source, author and licence. Assets must have appropriate permissions for use and redistribution.

---

Development Roadmap

Development follows a 100-step programme divided into ten phases.

Phase| Focus
I| Playable World
II| World Depth
III| Characters and Creatures
IV| Traversal and Feel
V| Combat
VI| Cultivation Systems
VII| Living Society
VIII| Economy and Content
IX| Polish and Quality Assurance
X| Vertical Slice and Release

Each completed stage is documented in "docs/reports/".

The reports record implementation details, verification results, limitations and remaining work. They are the source of truth for development progress.

---

Development Principles

The project follows a few important principles:

1. Game first. The root URL should open directly into the playable world.
2. Mobile matters. Touchscreen gameplay is a core requirement, not an afterthought.
3. Original identity. The world, characters, lore and visual direction must develop their own identity.
4. Performance matters. Rendering and memory budgets are measured and checked.
5. Honest reporting. Implemented, tested and verified features must be distinguished from planned or unverified ones.
6. Documented assets. Every external asset must have a traceable source and appropriate licence.

Before contributing, read "AGENTS.md" for the complete development rules and technical constraints.

---

Licence

The project licence is currently to be determined.

Third-party assets may have separate licences. Their individual licensing information is maintained in the asset ledger.

Do not assume that all assets are covered by the same licence as the source code.

---

Credits

Game design and direction: Manish Talukdar

Project: The Unwritten Expanse

Repository: "github.com/arkvoidai/unwritten-expanse" (https://github.com/arkvoidai/unwritten-expanse)

Built with Babylon.js, TypeScript and open-source development tools, with AI-assisted development.

All original world concepts, lore and creative direction belong to this project, subject to the rights of any separately credited third-party materials.

---

The world remembers what was written. It fears what was erased.
