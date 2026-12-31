# P08 · Luminous Ink Realism

[Art direction and GF index](../art/art-bible.md) · [Visual research](../research/visual-principles.md) · [Artist pack](../art/artist-spec-pack.md) · [Targets](../art/budgets-draft.md) · [Procurement](../art/asset-shopping-list.md) · [Concept policy](../art/concept-policy.md) · [Ledger rules](../art/ledger.md)

The earlier P02–P07 reports describe movement, terrain, light, plants, water and karst. Separate Leaf, history, cast and cultivation VFX catalogues were absent. GAME_DESIGN and the P08 brief anchor these proposals. The sheets are goals for review, not claims that the city or encounters exist. No concept art was generated or fetched.

## Shot index

[GF1 Arrival](../art/frames/GF1.md) · [GF2 Courtyard](../art/frames/GF2.md) · [GF3 Lantern Stair](../art/frames/GF3.md) · [GF4 Waterfall](../art/frames/GF4.md) · [GF5 Nameless City](../art/frames/GF5.md) · [GF6 Inscription Court](../art/frames/GF6.md) · [GF7 Hollowhart](../art/frames/GF7.md) · [GF8 Reckoning](../art/frames/GF8.md)

Open /dev/art-bible for expandable shot sheets and computed contrast. The root starts the game. content/art/palette.json feeds tools/tokens.mjs and src/art. Ink #172629, jade #344E50, mist #F5F6EF, paper #EEEADB, gold #C6AD77, seal #913932, scar #554F64. All 14 permitted text pairs exceed 4.5 to 1, minimum 6.15 rounded. The emitted token CSS adds 112 raw bytes plus the stylesheet request. The TS palette and contrast logic load only on the reference route.

## Evidence

pnpm verify passed 65 unit tests across 11 files, type checking, Vite build and one Playwright reference test. All eight sheets opened without console errors or world requests. Vite still warns about large chunks. The full gameplay regression suite was not rerun. The CI workflow regenerates the world before verification.

tools/asset-check read 10 procedural entries in 1.38 ms excluding process startup. content-schema/AssetLedgerSchema.mjs checks assets/ledger.json against content/art/runtime.json and the file scan. Fixture tests rejected missing licences, forbidden distribution, unverified L3, AI without review, L0 in runtime, public concepts, bad grades, duplicates and absent entries. Current outputs are L2 with UNVERIFIED project rights assumptions. Confirm those before any L3 promotion. Human reviewers must check declarations against actual agreements.

The resumed startup change overlaps Babylon and survey loading. Folded heights plus drainage counts replace a 15.07 MB height and mask download with 6.51 MB. A full survey comparison matched height and all mask bytes. One cold Chromium run per version at 10 Mbps, 70 ms latency and 390 × 780 measured 20.95 s then 16.38 s to game.ready. The updated root accepted a simulated joystick drag of 2.9 m. The loading line uses restrained motion without numbers and respects reduced motion.

## Decisions and dependencies

Set the budget ceiling and choose between commissioning a unified character kit and adapting licensed parts. Request a sample first. Scope includes one hero with two outfits, five principals, eight crowd parts, a boss, three ambient species, twelve plants, six cliff kits, 48 modules, 32 props, twelve material sets, three sky states, 66 clips, 24 effect textures, 48 icons and 91 audio items. No prices or third-party licences assumed.

P12–P19 need approved silhouettes, calibrated lighting, legal clearance, texel-density validation at P13 and measured budgets after P09 and P19. P20 needs locked camera transforms, deterministic weather and approved references. UNVERIFIED items include aesthetic quality, hardware and phone performance, actual external licences and artist handoff quality.
