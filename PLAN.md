> Historical Phase 1 snapshot. The current verified status is in docs/ACCEPTANCE.md, and the recovery log is in docs/PROGRESS.md. Repository never held a 13-milestone PLAN; ACCEPTANCE.md reconstructs the milestones from MASTER_PROMPT.md.

# Plan

Phase 1 is the visual foundation and homepage, "The Passage of Languages". It is **not finished**: the code is written, but it has not been visually reviewed.

Status: `[x]` done, `[~]` written but not verified in a browser, `[ ]` not built.

## Phase 1

1. **Foundation**
   - [x] Next.js, TypeScript, Tailwind, Three.js, React Three Fiber, Drei, GSAP and Playwright installed
   - [x] Poly Haven materials downloaded, resized and stored in `public/textures`
   - [x] Type check passes
   - [ ] Production build run and result recorded
2. **3D passage**
   - [~] Six vaults, niches, ribs, skylights, portal and courtyard (`geometry.ts`)
   - [~] Daylight, light shafts, dust, water and glazed inscriptions
   - [~] Scroll camera, pointer parallax and niche selection
   - [ ] Confirm that all shaders compile. The first browser run found a syntax error in every custom surface shader; it is fixed, but the scene has not been run since.
   - [ ] Inspect every stop and do at least one visual refinement pass
3. **Graphics settings**
   - [~] Automatic, Standard, Cinematic, adaptive resolution and context-loss recovery
   - [ ] Lightweight images. `public/plates` is empty, so Lightweight and the loading poster show a plain dark background and log 404s.
     Expected files: `stop-0-fa`, `stop-0-en` and `stop-1` to `stop-7`, each as `-wide.webp` and `-tall.webp`.
   - [ ] `scripts/render-plates.mjs`, which `npm run assets:plates` refers to
4. **Homepage sections** (Persian and English)
   - [~] Course finder, language comparison, age groups, class types, FAQ, contact
   - [~] Placement self-assessment, student desk, pronunciation
5. **Quality assurance**
   - [ ] Playwright configuration and tests. `npm run test:e2e` has nothing to run yet.
   - [ ] Layout checks at 390, 768, 1440 and 1920 px, right-to-left and left-to-right
   - [ ] The eight requested screenshots and the scroll recording
   - [ ] Performance measured on a real graphics card

## Needed from the academy

- Phone, email, address and opening hours (`content/academy.ts`)
- The real course list, timetable and fees. `content/courses.ts` generates a sample list.
- Review of the Persian and English copy, including age ranges (`content/copy.ts`)

## Next step

Render the plates once the scene looks right, since they are stills of it. Order: 2, then 3, 4 and 5.

## Asset register

| Asset | Source | Licence | Stored in |
| --- | --- | --- | --- |
| brick_wall_005 | polyhaven.com/a/brick_wall_005 | CC0 | `public/textures` |
| red_brick_03 | polyhaven.com/a/red_brick_03 | CC0 | `public/textures` |
| stone_floor | polyhaven.com/a/stone_floor | CC0 | `public/textures` |
| Vazirmatn, Inter | `@fontsource-variable` packages | OFL | npm |
