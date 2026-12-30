<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Ferasat Pajouh

Read `PLAN.md` first. It separates what is verified from what is only written.

## Structure

- `app/(fa)` and `app/(en)/en`: two root layouts, so each language gets its own `lang` and `dir`. Both render `components/HomePage.tsx`.
- `components/passage`: the 3D journey. `layout.ts` holds dimensions and each vault's character, `geometry.ts` builds meshes, `materials.ts` holds shaders, `Rig.tsx` moves the camera, `Journey.tsx` connects scroll, settings and fallbacks.
- `components/sections` and `components/ui`: the lower homepage, header and dialogs.
- `content`: all copy, words, courses and contact details. `lib`: state, graphics detection, speech and saved desk.

## Conventions

- Every visible string goes in `content/copy.ts`, in both languages. Use logical CSS properties (`ms-`, `ps-`, `start-`).
- Never apply letter spacing to Persian text; it breaks joined letters.
- Colours are tokens in `app/globals.css`.
- Per-frame values live in the mutable `journey` object, not React state.

## Decisions

- The passage has 8 stops: entrance, six levels, courtyard. The camera, rail and still images all share that index.
- Daylight is computed in the shaders. The one real light is the sun, whose shadow map is baked in the first frames.
- Brick patterns are drawn in the vault shader, not modelled as separate bricks.
- In shader strings, a preprocessor line such as `#endif` must be followed by a newline.
- `three` stays below 0.188 because `postprocessing` requires it.
- Automatic never picks Cinematic, because of its larger download.
- Missing contact details stay `null` and are not shown. Do not invent them.
- The student desk uses `localStorage` only; there are no accounts.
