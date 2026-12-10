// Client bundle for the space.
//
// Bundling is owned by the SDK so every space produces an identical
// production-mode React bundle. See @hatch/space-sdk/build for the
// canonical Bun.build() configuration (entrypoint, outdir, NODE_ENV
// define, asset naming, tailwind plugin).

import { cp } from "node:fs/promises";
import { buildClient } from "@hatch/space-sdk/build";

await buildClient();

// Textures ship verbatim as a folder: the game loads every
// photograph by the stable relative path textures/<filename> (see
// client/src/textures.ts), so the built site must hold a real
// textures/ folder with the original filenames. Copy
// client/textures/ into the build output untouched: same 37 files,
// same names, no hashing. This folder is the same one uploaded to
// the repo's docs/textures/, so the built page and the repo agree
// on where every texture lives.
//
// (textures.ts ALSO imports each file, so the bundler emits a
// hashed copy under assets/ as well. That copy is only a fallback
// for the Muse preview, whose serve manifest covers bundler
// output alone and never this hand-copied folder; the stable path
// above stays the primary source everywhere. See textures.ts.)
await cp("./client/textures", "./client/dist/textures", {
  recursive: true,
});
