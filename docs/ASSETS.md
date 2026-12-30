# Asset register

| Local source | Origin and handling |
|---|---|
| public/plates | 18 WebP renders from this project's Cinematic scene, two aspect ratios, bilingual entrance and seven shared views. Regenerate with scripts/render-plates.mjs and PLATE_DIR pointing to a review directory. |
| public/textures | Local texture derivatives. scripts/fetch-textures.mjs describes Poly Haven source paths, cache and Sharp transforms. Retain source records and confirm file-by-file provenance before release. |
| public/icons and app/icon.svg | Existing project branding and install icons. Confirm academy approval and device crops before distribution. |
| @fontsource-variable/inter and @fontsource-variable/vazirmatn | Packaged local typefaces. Preserve the distributed license files. |
| components/passage and components/virtual | Procedural geometry, lighting, surfaces and interactive elements in source. |
| tests/e2e | Synthetic test media and demonstration identities. Never use real student evidence in public galleries. |
| tests/fixtures/demo-listening.wav | Synthetic English library-hours announcement for the listening exercise and upload test. Local seeding copies this fixture into the private media directory. Runtime uploads are excluded. |

Local screenshots in cache are QA artifacts, excluded from Git. Teacher photos, real academy profiles and private uploads require separate authorization.
