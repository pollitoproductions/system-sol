// Client bundle for the space.
//
// Bundling is owned by the SDK so every space produces an identical
// production-mode React bundle. See @hatch/space-sdk/build for the
// canonical Bun.build() configuration (entrypoint, outdir, NODE_ENV
// define, asset naming, tailwind plugin).

import { cp } from "node:fs/promises";
import { buildClient } from "@hatch/space-sdk/build";

await buildClient();

// Textures ship verbatim, never through the bundler: the game loads
// every photograph by the stable relative path textures/<filename>
// (see client/src/textures.ts), so the built site must hold a real
// textures/ folder with the original filenames — an imported image
// would be renamed with a content hash into assets/ instead. Copy
// client/textures/ into the build output untouched: same 37 files,
// same names, no hashing. This folder is the same one uploaded to
// the repo's docs/textures/, so the built page and the repo agree
// on where every texture lives.
await cp("./client/textures", "./client/dist/textures", {
  recursive: true,
});
