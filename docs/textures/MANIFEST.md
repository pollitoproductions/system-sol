# System: Sol — Textures Manifest

Every texture the game uses, gathered Dec 9, 2026, so the game can load them
locally from the repo `docs/` folder instead of fetching them from the web.
Upload this whole folder into the `docs/` folder of the system-sol repo.

## Files

| File | Body / texture | Source | Dimensions | Size (bytes) |
|---|---|---|---|---|
| `sun.jpg` | Sun — surface | Dec 4 photos bundle (Solar System Scope / NASA SDO imagery) | 2048x1024 | 320836 |
| `mercury.jpg` | Mercury — surface | Dec 4 photos bundle (MESSENGER global mosaic) | 2048x1024 | 465108 |
| `venus.jpg` | Venus — surface | Dec 4 photos bundle (Magellan radar / Venus Express) | 2048x1024 | 96511 |
| `earth-day.jpg` | Earth — day map | Dec 4 photos bundle (NASA Blue Marble / Visible Earth) | 2048x1024 | 210527 |
| `earth-clouds.jpg` | Earth — clouds layer | Dec 4 photos bundle (NASA cloud map) | 2048x1024 | 547110 |
| `moon.jpg` | Moon — surface | Dec 4 photos bundle (LRO / Bjorn Jonsson global map) | 2048x1024 | 585946 |
| `mars.jpg` | Mars — surface | Dec 4 photos bundle (Mars Viking / MGS global mosaic) | 2048x1024 | 301086 |
| `jupiter.jpg` | Jupiter — surface | Dec 4 photos bundle (Cassini / Hubble global map) | 2048x1024 | 217986 |
| `saturn.jpg` | Saturn — surface | Dec 4 photos bundle (Cassini global map) | 2048x1024 | 89773 |
| `saturn-rings.png` | Saturn — rings | Dec 4 photos bundle (Cassini ring mosaic) | 2048x125 | 12119 |
| | | *Transparent PNG, 2048x125.* | | |
| `uranus.jpg` | Uranus — surface | Dec 4 photos bundle (Voyager 2) | 2048x1024 | 23292 |
| `neptune.jpg` | Neptune — surface | Dec 4 photos bundle (Voyager 2) | 2048x1024 | 44124 |
| `pluto.jpg` | Pluto — surface | Dec 4 photos bundle (New Horizons global mosaic) | 2048x1024 | 414820 |
| `titan.jpg` | Titan — surface | Dec 4 photos bundle (Cassini global map) | 2048x1024 | 235631 |
| `ceres.jpg` | Ceres — surface | USGS Astrogeology / DLR — Dawn FC Global Mosaic 400m (clear filter, greyscale). S3 mirror of planetarymaps.usgs.gov mosaic. | 2048x1024 | 813021 |
| | | *Greyscale: Ceres is essentially monochromatic; the colour-enhanced HAMO product has false green/yellow polar tints, so the clear-filter mosaic is used.* | | |
| `io.jpg` | Io — surface | USGS — Io global mosaic PIA00319 (Voyager/Galileo). | 2048x872 | 278899 |
| | | *Poles cut in source (2.35:1).* | | |
| `europa.jpg` | Europa — surface | Bjorn Jonsson global map (bjj.mmedia.is), from Galileo/Voyager imagery. | 1800x900 | 288780 |
| `ganymede.jpg` | Ganymede — surface | Bjorn Jonsson global map (bjj.mmedia.is), from Galileo/Voyager imagery. | 1800x900 | 440221 |
| `callisto.jpg` | Callisto — surface | Bjorn Jonsson global map (bjj.mmedia.is), from Galileo/Voyager imagery. | 1800x900 | 526807 |
| | | *Replaces a 1024x498 greyscale USGS preview.* | | |
| `enceladus.jpg` | Enceladus — surface | Dr. Paul Schenk, Lunar and Planetary Institute — Global 3-Color Map of Enceladus (IR3-GRN-UV3), Cassini. Map area cropped out of the map sheet. | 2048x1024 | 1039149 |
| `mimas.jpg` | Mimas — surface | Dr. Paul Schenk, Lunar and Planetary Institute — Global 3-Color Map of Mimas, Cassini. Map area cropped out of the map sheet. | 2048x1024 | 676330 |
| `iapetus.jpg` | Iapetus — surface | Cassini global color map (Schenk/LPI). | 2048x1024 | 611567 |
| `triton.jpg` | Triton — surface | Schenk-derived Voyager 2 global map (USGS Astrogeology WMS layer TRITON_VOYAGER2) — same source the game already uses. | 2048x1024 | 323646 |
| | | *North polar region unmapped (black) in the source mosaic.* | | |
| `bennu.jpg` | Bennu — surface | NASA / OSIRIS-REx — Bennu Global Mosaic 2019-03-19. | 2048x839 | 799094 |
| | | *Poles cut in source (2.44:1); thin lat/lon grid in source.* | | |
| `phobos.jpg` | Phobos — surface | DLR — Phobos Viking Mosaic (DLR control), greyscale. | 2048x1024 | 629599 |
| `vesta.jpg` | Vesta — surface | DLR — Dawn HAMO clear-filter global mosaic (greyscale). | 2048x1024 | 470505 |
| | | *The DLR true-colour mosaic was rejected: its north polar cap is black/unmapped with coloured edge artefacts. Vesta is essentially grey, so the clear-filter mosaic is the faithful choice.* | | |
| `deimos.jpg` | Deimos — surface | NASA Science 3D Resources — Mars-Deimos texture (Viking images, processed at USGS). | 1440x720 | 145181 |
| `charon.jpg` | Charon — surface | USGS Astrogeology — Charon New Horizons LORRI/MVIC Global Mosaic 300m (Jul 2017), greyscale. S3 mirror. | 2048x1024 | 335170 |
| | | *Greyscale (panchromatic) mosaic; south polar region unmapped (black) in the source.* | | |
| `eros.jpg` | Eros (433) — surface | Wikimedia Commons — Eros map by Askaniy (Stooke-based global photomosaic, greyscale). | 1920x960 | 270057 |
| | | *Clean unannotated mosaic; the NASA PIA03117 version carries place-name labels and was not used.* | | |
| `ryugu.jpg` | Ryugu — surface | JAXA DARTS — Sugita 2019 ONC v-band base map (Hayabusa2). | 1440x720 | 303906 |
| `andromeda.jpg` | Andromeda Galaxy (M31) — sky photo | Wikimedia Commons — Adam Evans, Andromeda Galaxy (with h-alpha), CC BY 2.0. Downscaled to 960x631 to match exactly what the game currently embeds. | 960x631 | 251704 |
| | | *This 960x631 file IS the h-alpha version at thumbnail size; see andromeda-h-alpha-3000.jpg for the full-resolution original.* | | |
| `andromeda-h-alpha-3000.jpg` | Andromeda Galaxy (M31) — sky photo, full resolution | Wikimedia Commons — Adam Evans, Andromeda Galaxy (with h-alpha), CC BY 2.0. Full 3000x1971 original. | 3000x1971 | 5125758 |
| | | *Sharper alternative to andromeda.jpg; Brant has not yet approved swapping it in (open question).* | | |
| `ground-water.jpg` | Surface ground tile — water | Pollito planet game ground tile (512x512 seamless). | 512x512 | 91827 |
| `ground-bark.jpg` | Surface ground tile — bark | Pollito planet game ground tile (512x512 seamless). | 512x512 | 82520 |
| `ground-grass.jpg` | Surface ground tile — grass | Pollito planet game ground tile (512x512 seamless). | 512x512 | 48085 |
| `ground-foliage.jpg` | Surface ground tile — foliage | Pollito planet game ground tile (512x512 seamless). | 512x512 | 83699 |
| `ground-rock.jpg` | Surface ground tile — rock (planet game) | Pollito planet game ground tile (512x512 seamless). | 512x512 | 61878 |
| | | *Darker, softer rock; also the planet-game alternative for asteroids — see rock-generation-ship.jpg.* | | |
| `rock-generation-ship.jpg` | Asteroid rock — Generation Ship | Generation Ship ARK-7 game — textures/rock.jpg, the photo the ship loads as rock.jpg for its asteroid belt (and fountain stone). | 512x512 | 83640 |
| | | *RECOMMENDED asteroid texture: sharper and more detailed than the planet-game rock (see note below).* | | |

**Total: 38 files, 17,345,912 bytes (16.5 MB).**

## Rock textures — which is sharper?

Two rock photos are included. For asteroids, use **`rock-generation-ship.jpg`** (the
Generation Ship rock): side-by-side at 512x512 it is visibly crisper and more
detailed — warm tan granite with coarse grain and high-contrast speckle — and it
measures about 2.9x sharper (Laplacian variance 2584 vs 904). The planet-game
rock (`ground-rock.jpg`) is a darker grey slate, softer, and its mirror-tiled
seamless construction leaves a visible symmetric (kaleidoscope-like) pattern that
would read as unnatural on a lumpy asteroid. `ground-rock.jpg` stays as the
planet-game ground tile, where it already serves.

Note: the Generation Ship game itself also has a procedural fallback rock texture
(a 256x256 canvas speckle drawn by `makeRockTexture()`), used only if `rock.jpg`
fails to load. The file included here is the real `rock.jpg` photo, which is what
the ship actually shows when the file is present.

## Could NOT be obtained

- **`ground-ice.jpg` (surface ground tile — ice): NOT INCLUDED.** No ice ground tile
  exists in the local sources. `~/workspace/planet-textures/` holds water, bark,
  grass, foliage and rock tiles only, and the planet game has no ice ground tile
  (its only "ice" is the Ice Bolt weapon, a procedural canvas texture, not a ground
  photo). If the game needs an ice surface tile, one will have to be made or found
  from another source.

## Notes

- No single file is over 25 MB (GitHub web-upload limit). Largest file is
  `andromeda-h-alpha-3000.jpg` at 5,125,758 bytes.
- All sphere maps are equirectangular (2:1) except where noted (Io, Bennu — poles
  cut in the source; Deimos, Ryugu — 1440x720).
- Greyscale maps (Ceres, Phobos, Vesta, Charon, Eros) are genuine: those bodies are
  essentially monochromatic in the source mosaics, or the only global mosaic
  available is the clear-filter/panchromatic one.
- The sky starfield/constellations and the shuttle brushed-metal skin are procedural
  (painted/generated in code), not photo files, so they are not in this folder.
