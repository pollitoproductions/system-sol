import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BODIES, BODY_BY_ID, type BodyDef } from "./planets";
import { clearLog, loadLog, saveDiscovery } from "./logStore";
import { ExplorerEngine, type OrbitTilt, type ProximityInfo, type StartLocation, type VelocityInfo, type ViewMode } from "./engine";
import { MiniMap } from "./MiniMap";

type UiMode = "flight" | "map" | "landing" | "surface" | "takeoff";

/**
 * The surface map: a small live plan of the world you're walking,
 * drawn on a 2D canvas each frame from the engine's surfaceNav —
 * you at the centre facing up, the two discovery sites as numbered
 * dots (cyan and amber, matching their light beams), and your
 * shuttle as a white diamond. Bearings turn with you, so "the dot
 * up-left" is always "walk up-left". Display only: it never takes
 * a touch from the walking stick.
 */
function SurfaceMap({ engineRef }: { engineRef: React.RefObject<ExplorerEngine | null> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const eng = engineRef.current;
      if (!canvas || !eng) return;
      const nav = eng.surfaceNav();
      const g = canvas.getContext("2d");
      if (!g || !nav) return;
      const S = 132;
      const C = S / 2;
      const RING = C - 7;
      g.clearRect(0, 0, S, S);
      g.beginPath();
      g.arc(C, C, C - 1, 0, Math.PI * 2);
      g.fillStyle = "rgba(4,6,13,0.78)";
      g.fill();
      g.strokeStyle = "#22314d";
      g.lineWidth = 1;
      g.stroke();
      for (const f of [0.5, 1]) {
        g.beginPath();
        g.arc(C, C, RING * f, 0, Math.PI * 2);
        g.strokeStyle = "rgba(34,49,77,0.7)";
        g.stroke();
      }
      // Bearing 0 plots straight up (the way you face); angular
      // distance scales so ~0.85 rad reaches the rim — both sites
      // start well inside that from any landing.
      const plot = (bearing: number, dist: number) => {
        const d = Math.min(dist / 0.85, 1) * RING;
        return { x: C + Math.sin(bearing) * d, y: C - Math.cos(bearing) * d };
      };
      const home = plot(nav.home.bearing, nav.home.dist);
      g.save();
      g.translate(home.x, home.y);
      g.rotate(Math.PI / 4);
      g.fillStyle = "#eef2ff";
      g.fillRect(-3.4, -3.4, 6.8, 6.8);
      g.restore();
      for (const s of nav.sites) {
        const p = plot(s.bearing, s.dist);
        g.beginPath();
        g.arc(p.x, p.y, s.found ? 4 : 5.5, 0, Math.PI * 2);
        g.fillStyle = s.found
          ? "rgba(143,163,191,0.45)"
          : s.index === 0
            ? "#6fd8e7"
            : "#f2b544";
        g.fill();
        if (!s.found) {
          g.strokeStyle = "rgba(4,6,13,0.9)";
          g.lineWidth = 1.5;
          g.stroke();
        }
        g.fillStyle = "#04060d";
        g.font = "bold 8px monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(s.index + 1), p.x, p.y + 0.5);
      }
      // You: an amber arrow at the centre, pointing the way you face.
      g.beginPath();
      g.moveTo(C, C - 8);
      g.lineTo(C + 5.5, C + 6);
      g.lineTo(C, C + 2.5);
      g.lineTo(C - 5.5, C + 6);
      g.closePath();
      g.fillStyle = "#ffd98a";
      g.fill();
      g.strokeStyle = "#04060d";
      g.lineWidth = 1.2;
      g.stroke();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [engineRef]);
  return (
    <div className="surface-map pointer-events-none absolute right-3 top-full mt-2">
      <canvas
        ref={canvasRef}
        width={132}
        height={132}
        role="img"
        aria-label="Surface map: the two discovery sites and your shuttle, relative to where you stand and face"
        className="block h-[132px] w-[132px]"
      />
      <div className="mt-1 text-center font-mono text-[10px] tracking-[0.25em] text-[#8fa3bf]">
        SURFACE MAP
      </div>
    </div>
  );
}

const WARP_STEPS = [0, 1, 5, 20] as const;

/** The PHOTO CREDITS page: every photograph in the game, grouped by
 *  source, each with the story of the picture and a fact about the
 *  place it shows. Provenance for every entry is in DATA-PLAN.md;
 *  this is the player-facing version of the same record. */
const CREDIT_GROUPS: {
  source: string;
  intro: string;
  link?: { label: string; href: string };
  items: { name: string; text: string }[];
}[] = [
  {
    source: "SOLAR SYSTEM SCOPE",
    intro:
      "Solar System Scope builds its texture library from NASA mission imagery and shares it under the CC BY 4.0 licence — free to use, with credit given. This page is that credit, expanded. Twelve of the game's photographs come from this one library.",
    link: { label: "solarsystemscope.com/textures", href: "https://www.solarsystemscope.com/textures/" },
    items: [
      {
        name: "The Sun",
        text: "Our star, wearing a texture built from NASA solar imagery. The Sun holds about 99.8% of all the mass in the solar system — everything you fly to is orbiting the leftovers — and its visible surface runs at roughly 5,500 °C.",
      },
      {
        name: "Mercury",
        text: "The most cratered of the eight planets: Mercury has no real atmosphere to burn up incoming rocks, so billions of years of impacts are all still written on it. It is the smallest planet and the closest to the Sun, yet water ice survives in craters at its poles that sunlight never reaches.",
      },
      {
        name: "Venus",
        text: "Venus wears its atmosphere map — the swirled sulphuric-acid clouds — because that is all any camera in visible light has ever seen of it. The rock underneath, mapped by radar instead, is the hottest ground in the solar system: hot enough to melt lead, under air pressure of about 92 atmospheres — like standing some 900 metres down in an ocean.",
      },
      {
        name: "Earth — day map and clouds",
        text: "Earth gets two photographs: the day map of the land, and a separate cloud layer that drifts over the continents as you watch. Every other photo on this page was taken by a machine somebody here built and sent out — Earth is the only world in the game with anyone looking back.",
      },
      {
        name: "The Moon",
        text: "The familiar face: the dark patches are the maria, plains of lava that flooded ancient impact basins billions of years ago. One of them, the Sea of Tranquility, is where Apollo 11 landed in 1969 — and where you can set down and walk in this game.",
      },
      {
        name: "Mars",
        text: "The red planet's real face, rust-coloured by iron oxide — actual rust — in its dust. Both of the game's Mars discoveries are in this photograph: Olympus Mons, the tallest volcano known, and Valles Marineris, a canyon system that would stretch across the United States.",
      },
      {
        name: "Jupiter",
        text: "Banded clouds of ammonia ice, churned by winds blowing in opposite directions at up to about 540 km/h (335 mph). The Great Red Spot in the southern bands is a storm wider than the whole Earth that has been raging for at least 190 years — and probably much longer.",
      },
      {
        name: "Saturn and its rings",
        text: "Two photographs here: one for the globe, one just for the rings. The rings span some 280,000 km from edge to edge yet are mostly water ice only about ten metres thick in places — proportionally thinner than a sheet of paper — and they may be younger than the dinosaurs.",
      },
      {
        name: "Uranus",
        text: "The sideways planet: Uranus rolls around the Sun tipped 98 degrees, probably knocked over by an ancient collision, so its poles take turns facing the Sun. The pale blue-green calm in its photo is methane haze high in a very cold sky.",
      },
      {
        name: "Neptune",
        text: "The deepest blue world and the windiest place in the solar system: Neptune's storms drive winds past 2,000 km/h. It was found by mathematics before it was ever seen — its position was predicted from wobbles in Uranus's orbit, then seen almost exactly where the numbers said to look.",
      },
    ],
  },
  {
    source: "OMNILUDE COSMOS",
    intro:
      "The Omnilude Cosmos texture set gathers real mission maps of the smaller worlds — the ones the big libraries often skip. Five of the game's photographs come from it.",
    link: { label: "Omnilude Cosmos — source page", href: "https://omnilude.com/fr/compare?objects=titan,saturn" },
    items: [
      {
        name: "Ceres",
        text: "NASA's Dawn spacecraft orbited Ceres — the dwarf planet riding right through this game's asteroid belt — and mapped it whole. The bright spots shining in Occator crater are salts left behind when briny water welled up from below and boiled away into space.",
      },
      {
        name: "Europa",
        text: "The Galileo mission's global mosaic: cream-coloured ice crossed by rust-red cracks called lineae, some running for thousands of kilometres. Under that shell, kept liquid by Jupiter's tidal squeezing, hides a salty ocean with perhaps twice the water of all Earth's seas.",
      },
      {
        name: "Enceladus",
        text: "Cassini's map of Saturn's geyser moon: a cratered north, and in the south the four 'tiger stripes' — warm cracks in the ice that spray ocean water into space, building Saturn's E ring as they go. Cassini flew through the spray and tasted salt: there is an ocean under this ice too.",
      },
      {
        name: "Titan",
        text: "A Cassini-based map of Titan seen through its orange haze — the haze is real, a nitrogen sky thicker than Earth's with methane weather. Titan has rain, rivers and lakes, but the liquid is methane and ethane, and the 'bedrock' shores are water ice hard as granite.",
      },
      {
        name: "Pluto",
        text: "The New Horizons global mosaic, pieced together as the spacecraft swept past in 2015. The bright heart is Sputnik Planitia, a glacier of nitrogen ice bigger than Texas that slowly churns like a lava lamp — and may be the weight that tipped the whole dwarf planet off balance. One caveat, on the record: Pluto's far south lay in winter darkness during the flyby and has never been photographed, so the southern cap of this globe is smeared, duplicated data stretched from the edge of what New Horizons saw — a placeholder, not a portrait.",
      },
    ],
  },
  {
    source: "BJÖRN JÓNSSON",
    intro:
      "Björn Jónsson rebuilds global maps from the original spacecraft images — around a hundred Voyager and Galileo pictures per moon. His mosaics start in black and white and are colourised with the spacecraft's own colour data; where small gaps remain near the poles, they are filled from neighbouring real terrain, as his pages explain. He offers the maps for use with an origin mention — this is it, with thanks.",
    link: { label: "bjj.mmedia.is/data/planetary_maps.html", href: "https://bjj.mmedia.is/data/planetary_maps.html" },
    items: [
      {
        name: "Io",
        text: "The most volcanic world known: some 400 volcanoes repaint Io's sulphur face constantly, so its map is a snapshot of a surface that no longer quite exists. Look for the orange ring around the volcano Pele — fallout from its plume, settled back down around it.",
      },
      {
        name: "Ganymede",
        text: "The largest moon in the solar system — bigger than the planet Mercury — wearing dark, ancient terrain beside bright grooved ice, with ray craters splashed across both. Ganymede is also the only moon known to generate its own magnetic field.",
      },
      {
        name: "Callisto",
        text: "The most heavily cratered world known, its face essentially unchanged for four billion years. The bright concentric rings are Valhalla, the scar of one of the largest impacts in the solar system — in this game you can land and stand inside it.",
      },
    ],
  },
  {
    source: "SPEEDYDELETE TEXTURE ARCHIVE",
    intro: "Two photographs reached the game through the SpeedyDelete texture archive, which keeps NASA texture files available for projects like this one.",
    link: {
      label: "speedydelete.com — the archive's NASA texture files",
      href: "https://speedydelete.com/space/data/textures/nasa/charon.jpg",
    },
    items: [
      {
        name: "Charon",
        text: "Pluto's great moon, photographed by New Horizons in 2015 — but only its northern hemisphere: the south lay in darkness during the flyby and no spacecraft has ever seen it. What the cameras did catch is a canyon system at its equator longer and deeper than the Grand Canyon, and a dark red cap at the north pole that the mission team nicknamed Mordor — the colour is Pluto's own air, escaped, frozen onto Charon's winter pole and cooked by sunlight. The southern hemisphere in this model duplicates that northern terrain, mirrored down across the equator, because there are no photographs of the real south to show.",
      },
      {
        name: "Phobos",
        text: "Mars's lumpy little moon, wearing the Mars Express atlas map: ten sharp HRSC passes stitched into one global mosaic, with three older Viking photographs closing a gap on the trailing side. Stickney — the great crater bite on the Mars-facing side — and the grooves running across the whole moon are both in the photograph. Phobos circles Mars in 7.7 hours, faster than Mars itself turns, so it rises in the west and crosses the sky twice a Martian day.",
      },
    ],
  },
  {
    source: "USGS · NASA/JPL — MAP BY PAUL SCHENK",
    intro:
      "One map's source file is a 287 MB TIFF — far too big for any game to carry as-is — so the copy the game carries was made from it at a working size. It is public-domain USGS work — 'please cite authors' — so here is the citation, with the strangest story on this page.",
    link: {
      label: "USGS Astrogeology — Triton Voyager 2 Global Color Mosaic",
      href: "https://astrogeology.usgs.gov/search/map/triton_voyager_2_global_color_mosaic_600m",
    },
    items: [
      {
        name: "Triton",
        text: "Voyager 2 is the only spacecraft ever to visit Triton — a single flyby in 1989 that photographed only the southern hemisphere of Neptune's great moon while its north lay in winter darkness, where no spacecraft has ever seen it. Paul Schenk assembled those photographs into the USGS global mosaic: the wrinkled 'cantaloupe terrain', the frosty equator and the pink south polar cap — stained by nitrogen frost and sunlight — are all real. The northern hemisphere in this model duplicates that southern terrain, mirrored up across the equator, because there are no photographs of the real north to show. Triton itself is a captured world from the Kuiper Belt, circling Neptune backwards, with geysers of nitrogen gas erupting through its ice.",
      },
    ],
  },
  {
    source: "WIKIMEDIA COMMONS",
    intro:
      "Four worlds wear maps shared through Wikimedia Commons — public-domain mission imagery, hosted where anyone may use it. The game carries its own copy of each one; Iapetus's original is so large that its copy was made from the Commons 3,840-pixel-wide version rather than the full-size file. A fifth Commons picture hangs in the sky itself — the Andromeda Galaxy, below.",
    items: [
      {
        name: "Vesta",
        text: "Dawn spent a year orbiting Vesta and photographed it some 2,500 times from its high mapping orbit; the USGS stitched those frames into the global mosaic this globe wears. The giant basin filling the south is Rheasilvia — about 500 km wide and 19 km deep on a world only about 525 km across, with one of the tallest central peaks known. One caveat, on the record: the far north lay in polar shadow and was never fully photographed, so the cap at the top of this globe is terrain mirrored up from just below it, standing in for ground Dawn's cameras never saw.",
      },
      {
        name: "Mimas",
        text: "Cassini's map of the Death Star moon, published by NASA in 2017: the sharpest portrait of Mimas ever assembled, with older Voyager photographs filling the gaps. Herschel crater glares from one side of it — about 130 km wide, a full third of the moon it sits on.",
      },
      {
        name: "Iapetus",
        text: "A colour map of the two-tone moon, built from Cassini and Voyager photographs: a leading face black as coal, a trailing face of bright ice, and the 1,300 km equatorial ridge running about a third of the way round its equator like the seam on a walnut. One caveat, on the record: this map is among the least complete here — Cassini essentially finished the other great icy moons, but a few areas of Iapetus were still unmapped when its tour ended.",
      },
      {
        name: "Bennu",
        text: "The sharpest map ever made of any world: 2,155 OSIRIS-REx photographs stitched into one global mosaic at 5 cm per pixel. It is the very map the team used to choose Nightingale crater as the sampling site (Osprey was the backup) — and the images behind it counted more than 200 boulders larger than 10 m on a rubble pile only about 500 metres wide — the largest of them 58 m across.",
      },
      {
        name: "The Andromeda Galaxy",
        text: "Not a world in the game but a photograph in its sky: Adam Evans's picture of M31 (CC BY 2.0), a Wikimedia Commons featured picture, composited among the painted stars at the galaxy's real place — RA 0h 42m 44s, Dec +41° 16′ — with its bright core, its dust lanes, and both companion galaxies, M32 close under the core and M110 out to the north-west. Andromeda is the nearest big galaxy to our own, some 2.5 million light-years away, and the farthest thing the naked eye can see; open the map and look toward the Andromeda constellation to find its name beside it.",
      },
    ],
  },
  {
    source: "NASA PLANETARY DATA SYSTEM — MAP BY PHIL STOOKE",
    intro:
      "Two more maps come out of the same Stooke collection. Eros's source file is a 39 MB JPEG in the PDS Small Bodies archive, so the game carries a copy shrunk down from it; Deimos's mosaic comes as a USGS Astrogeology basemap file. The citation the archive asks for: “Stooke, P., Stooke Small Bodies Maps V3.0. MULTI-SA-MULTI-6-STOOKEMAPS-V3.0. NASA Planetary Data System, 2015.”",
    link: {
      label: "sbnarchive.psi.edu — the Stooke small bodies map guide",
      href: "https://sbnarchive.psi.edu/pds3/multi_mission/MULTI_SA_MULTI_6_STOOKEMAPS_V3_0/document/00_map_guide.html",
    },
    items: [
      {
        name: "Eros",
        text: "NEAR Shoemaker spent a year orbiting Eros and took more than 160,000 photographs of it; Phil Stooke assembled them into this global photomosaic. The original is 14,400 pixels wide — the game carries a copy shrunk down from it. Eros was the first asteroid ever orbited, and the first ever landed on: NEAR touched down in February 2001. The wide pale saddle across the middle is Himeros, a depression some 10 km wide on a body just 34 km long.",
      },
      {
        name: "Deimos",
        text: "Mars's outer moon, wearing Phil Stooke's global photomosaic: Viking Orbiter photographs as the backbone, Mars Express's Super Resolution Channel alone covering about 70% of the surface, and sharp HiRISE images patched in where they help. The sources were taken decades apart at very different sharpness, so the map is mixed-resolution with visible seams where they meet — it is still a real photograph of the whole moon, which is more than most small moons get. Deimos itself is the smooth one: a deep blanket of dust has filled its craters in, the largest crater is only about 3 km wide, and bright patches of pale dust shine some 30% brighter than the ground around them.",
      },
    ],
  },
  {
    source: "HARVARD DATAVERSE — MAP BY HIRATA AND TEAM",
    intro:
      "One more archive map: the controlled global mosaic of Ryugu from Hayabusa2's ONC camera, published as open research data by the team that built it — over 8,300 photographs, controlled into a single map of the whole asteroid.",
    link: { label: "doi.org/10.7910/DVN/WW3IH0 — the Ryugu mosaic dataset", href: "https://doi.org/10.7910/DVN/WW3IH0" },
    items: [
      {
        name: "Ryugu",
        text: "A spinning top of dark rubble, mapped end to end by Japan's Hayabusa2 — the game carries a shrunk copy of the published 3,600-pixel mosaic. The bright boulder near the south pole is Otohime, the largest single rock on the asteroid. Hayabusa2 landed on Ryugu twice, fired an impactor into it to blast out a fresh crater, and carried samples home to Earth.",
      },
    ],
  },
  {
    source: "THE GROUND UNDER YOUR FEET",
    intro:
      "When you land, the ground itself is photographic too — six real photos, tiled under your boots. One more photograph rides out in the belts, on every tumbling rock.",
    items: [
      {
        name: "Grass, foliage, rock, water and bark",
        text: "Five of the ground tiles — grass, pine foliage, rock, liquid water and furrowed bark — come from the maker's own earlier planet game, Vocabulario Español, reused here: grass for Earth's fields, foliage and bark for its pine trees, rock for the rocky worlds and their boulders, water for Earth's seas and its blue-marble lake.",
      },
      {
        name: "The belt rocks",
        text: "Every rock in the asteroid belt and the Kuiper belt wears the same granite texture, reused from the maker's earlier game Generation Ship, where it was the rock of that world. It is sharper than the rocky ground tile below, so it reads as stone even on a tumbling boulder seen from far off.",
      },
      {
        name: "The ice tile",
        text: "The cracked ice under your boots on Europa, Enceladus and Pluto is an aerial photograph of Lake Baikal in Siberia — the deepest lake on Earth — its frozen surface split into white fractures, photographed by Cavan Images. Each world tints it its own way: pale and warm on Europa, brightest white-blue on Enceladus, dimmer cream on Pluto.",
      },
    ],
  },
];

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ExplorerEngine | null>(null);
  const queryClient = useQueryClient();

  const [started, setStarted] = useState(false);
  // The start card's two choices, applied by START EXPLORING via
  // the engine's applyStartOptions: the camera (first-person
  // cockpit / third-person chase) and the starting place (already
  // in orbit around Earth / the Earth–Moon observation point).
  // The defaults are the game's long-standing open — cockpit,
  // in orbit — so a player who just taps START gets that. The
  // camera choice is also the menu's pending camera before the
  // first start (see toggleMenuViewMode), and a pre-start WARP TO
  // applies it while letting the warp destination replace the
  // starting place.
  const [startView, setStartView] = useState<ViewMode>("first");
  const [startLocation, setStartLocation] = useState<StartLocation>("orbit");
  const [mode, setMode] = useState<UiMode>("flight");
  const [constellationsOn, setConstellationsOn] = useState(true);
  const [proximity, setProximity] = useState<ProximityInfo | null>(null);
  const [orbitInfo, setOrbitInfo] = useState<{ available: BodyDef | null; captured: BodyDef | null }>({
    available: null,
    captured: null,
  });
  // The body whose ORBIT TILT chooser is open (null = chooser shut).
  // Tapping ORBIT no longer captures at once: it opens the chooser,
  // and only picking FLAT / TILTED / POLAR / APPROACH TRAJECTORY
  // engages the capture, in the plane the player picked — the
  // approach-trajectory pick being the same capture the O key
  // (left as it was) engages with no pick at all.
  const [orbitPick, setOrbitPick] = useState<BodyDef | null>(null);
  const [target, setTarget] = useState<{ body: BodyDef } | null>(null);
  const [velocity, setVelocity] = useState<VelocityInfo>({ speedKms: 0, sunKms: 0, anchoring: false });
  const [warp, setWarp] = useState<number>(1);
  const [card, setCard] = useState<{ body: BodyDef; method: "orbit" } | null>(null);
  const [lookSteer, setLookSteer] = useState<"steer" | "look">("steer");
  // The engine now opens in the cockpit (first person, captured
  // in an equatorial orbit around Earth — see engine.ts), and its
  // onViewModeChange keeps this state honest from there.
  const [viewMode, setViewMode] = useState<ViewMode>("first");
  const [surfaceBody, setSurfaceBody] = useState<BodyDef | null>(null);
  const [surfaceFound, setSurfaceFound] = useState(0);
  const [foundCard, setFoundCard] = useState<{ body: BodyDef; index: number } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Body id whose ABOUT dropdown box is open in the prompt box
  // (null = dropdown shut, so the box stays at its compact height
  // and the view ahead stays clear).
  const [blurbFor, setBlurbFor] = useState<string | null>(null);
  const [volume, setVolumeState] = useState(1);
  const [liteMode, setLiteModeState] = useState(false);
  // The STEER/LOOK toggle fires on pointerdown (so it answers while
  // the other thumb is still holding the thrust stick); this stamp
  // lets the trailing click event know it already fired.
  const toggleStamp = useRef(0);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Pin the game root to the VISUAL viewport — the rectangle the
  // player actually sees — and keep it pinned as that rectangle
  // moves. CSS sizes (100dvh, 100%) resolve against the LAYOUT
  // viewport; in a phone WebView, landscape above all, the two can
  // disagree (browser chrome coming and going, the host shell's
  // scrollable wrapper, a viewport that settles a beat after
  // rotation). When they do, the game is drawn into the
  // wrong-shaped box — the scene stretches flat — while taps are
  // hit-tested in visual coordinates and land beside the buttons
  // they were aimed at: the two complaints always arrived together
  // because they are one bug. Sizing the root from visualViewport
  // (position AND size, re-applied on its resize and scroll) makes
  // the drawn frame and the hit frame the same frame by
  // construction — the canvas the engine refits every frame and
  // every button live inside this one box. The 100dvh inline style
  // stays as the fallback for the first paint and for any browser
  // without a visualViewport.
  useEffect(() => {
    const el = rootRef.current;
    const vv = window.visualViewport;
    if (!el || !vv) return;
    let raf = 0;
    const apply = () => {
      el.style.left = `${vv.offsetLeft}px`;
      el.style.top = `${vv.offsetTop}px`;
      el.style.width = `${vv.width}px`;
      el.style.height = `${vv.height}px`;
    };
    const onChange = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    };
    apply();
    vv.addEventListener("resize", onChange);
    vv.addEventListener("scroll", onChange);
    window.addEventListener("orientationchange", onChange);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", onChange);
      vv.removeEventListener("scroll", onChange);
      window.removeEventListener("orientationchange", onChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      } else {
        const p = document.documentElement.requestFullscreen?.();
        if (p) void p.catch(() => {});
      }
    } catch {
      // Fullscreen unsupported (e.g. iPhone Safari for non-video content):
      // the layout already fills the visible screen via 100dvh sizing.
    }
  }, []);

  // The log loads and saves through logStore: server-backed in the
  // artifact, browser-storage on the static live site, where there is
  // no server to reach. Either way a save never surfaces an error —
  // discovering something should never be answered with a red banner.
  const log = useQuery({ queryKey: ["log"], queryFn: loadLog, retry: false });
  const logged = new Map(
    (log.data?.discoveries ?? []).map((d) => [d.bodyId, d] as const),
  );

  const record = useMutation({
    mutationFn: (args: { bodyId: string; method: "landed" | "orbit" }) =>
      saveDiscovery(args),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["log"] }),
  });
  const reset = useMutation({
    mutationFn: () => clearLog(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["log"] });
      setConfirmReset(false);
    },
  });

  const recordRef = useRef(record.mutate);
  recordRef.current = record.mutate;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: ExplorerEngine;
    try {
      engine = new ExplorerEngine(canvas, {
      onProximity: (info) => setProximity(info),
      onOrbitInfo: (info) => setOrbitInfo(info),
      onVelocity: (info) => setVelocity(info),
      onTarget: (body) => {
        // No distance readout anywhere: a number like "240M km" only
        // invites scale-checking a compressed system can't win. The
        // course is the body's name; the flying is by eye.
        setTarget((prev) =>
          prev?.body.id === body?.id ? prev : body ? { body } : null,
        );
      },
      onEnterSurface: (body, foundCount) => {
        setMode("surface");
        setSurfaceBody(body);
        setSurfaceFound(foundCount);
        setFoundCard(null);
      },
      onDiscoveryFound: (body, index, foundCount) => {
        setSurfaceFound(foundCount);
        setFoundCard({ body, index });
        // Reaching the first discovery site on foot is what logs the body.
        if (foundCount === 1) {
          recordRef.current({ bodyId: body.id, method: "landed" });
        }
      },
      onLookSteerChange: (m) => setLookSteer(m),
      onViewModeChange: (m) => setViewMode(m),
      onError: (m) => setErrorMsg(m),
      });
    } catch (err) {
      // No WebGL: say so plainly instead of a silent black screen.
      setErrorMsg(
        err instanceof Error ? err.message : "The game could not start on this device.",
      );
      return;
    }
    engineRef.current = engine;
    // No course is set at spawn: the target ring (and the mini-map
    // course line) only appear once the player actually sets a
    // course, so the opening Earth-and-Moon shot stays clean.
    setVolumeState(engine.getVolume());
    setLiteModeState(engine.getLiteMode());
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const eng = useCallback(() => engineRef.current, []);

  // Bodies already logged by landing keep their discoveries found on
  // a revisit; the engine reads this when building the surface.
  useEffect(() => {
    const landed = (log.data?.discoveries ?? [])
      .filter((d) => d.method === "landed")
      .map((d) => d.bodyId);
    engineRef.current?.setLoggedLanded(landed);
  }, [log.data]);

  // The tilt chooser only lives while its body is still the capture
  // on offer: a capture engaging, or the body dropping out of both
  // the approach range and capture range, shuts it rather than
  // leaving a stale picker floating on the flight view.
  useEffect(() => {
    if (!orbitPick) return;
    if (orbitInfo.captured) {
      setOrbitPick(null);
      return;
    }
    if (proximity?.body.id !== orbitPick.id && orbitInfo.available?.id !== orbitPick.id) {
      setOrbitPick(null);
    }
  }, [orbitPick, proximity, orbitInfo]);

  const openMap = () => {
    // Respect an engine refusal (mid-landing/takeoff/surface): the
    // HUD must never claim map mode the engine is not in.
    if (eng()?.enterMap()) setMode("map");
  };
  const closeMap = () => {
    eng()?.exitMap();
    setMode("flight");
  };
  // Closing the log always disarms the reset confirm: reopening it
  // later must not present a live TAP AGAIN — ERASE button.
  const closeLog = () => {
    setLogOpen(false);
    setConfirmReset(false);
  };
  const pickTarget = (id: string) => {
    eng()?.setTargetById(id);
    const b = BODY_BY_ID[id];
    if (b) setTarget({ body: b });
    // Picking a world only marks it as the course target — on the
    // free map the camera never moves on a pick; the player zooms
    // wherever they point the pinch.
  };

  /** The map's bottom list is a toggle: tapping the world that is
   *  already marked un-marks it, so the selection never locks the
   *  player in — they can clear the course and keep looking around
   *  the map freely. (Other course-setters — the log's SET COURSE,
   *  warp — always set; only this list toggles.) */
  const toggleTarget = (id: string) => {
    if (target?.body.id === id) {
      eng()?.setTargetById(null);
      setTarget(null);
    } else {
      pickTarget(id);
    }
  };

  /** WARP TO: jump the shuttle straight to a world and make it the
   *  course target, from wherever the player is — flying, on the
   *  map, or standing on another world's surface. Before the first
   *  START it is also a way INTO the game (the player's call,
   *  Dec 11): opening the menu from the start screen, picking a
   *  world in the discovery log (or warping to a marked target),
   *  and tapping WARP TO starts the flight right there instead of
   *  dropping the player back on the start card at the new world.
   *  The warp destination replaces the start card's starting
   *  place, but the chosen camera still applies, and audio
   *  unlocks on the tap just as it does on START EXPLORING — so
   *  the arrival is exactly "started normally, then warped". */
  const doWarp = (id: string) => {
    if (!started) {
      eng()?.unlockAudio();
      eng()?.setViewMode(startView);
      setViewMode(startView);
      setStarted(true);
    }
    eng()?.warpTo(id);
    pickTarget(id);
    setSurfaceBody(null);
    setFoundCard(null);
    setCard(null);
    setOrbitPick(null);
    setBlurbFor(null);
    setMode("flight");
    setMenuOpen(false);
    closeLog();
  };

  // The menu's camera button names the camera the player will
  // actually get. Once flying, that is the engine's live view;
  // before the first start, the engine is still parked in its
  // opening cockpit shot, so the button names — and toggles —
  // the pending start-card choice instead. Either way there is
  // one chosen perspective: pick third person on the start card
  // and the menu says so, flip it in the menu and the start card
  // (and a pre-start warp) honor the flip.
  const menuViewMode = started ? viewMode : startView;
  const toggleMenuViewMode = () => {
    if (started) {
      eng()?.toggleViewMode();
    } else {
      setStartView(startView === "first" ? "third" : "first");
    }
  };

  const doLand = () => {
    if (!proximity) return;
    // Land on the body the card names, not whatever is nearest by the
    // time the tap lands (Earth and the Moon are often in range at once).
    setOrbitPick(null);
    if (eng()?.beginLanding(proximity.body.id)) setMode("landing");
  };
  // Scan or land to learn (the player's line, Dec 11): every world
  // in range can be scanned from orbit for its facts — the giants
  // and Venus because landing is impossible, the landable worlds
  // because nobody should have to land to learn. Scanning logs the
  // body as scanned; landing later still works, and a body already
  // logged by landing keeps its LANDED badge; landing after a scan
  // upgrades the badge to LANDED in both stores.
  const doScan = () => {
    if (!proximity) return;
    setOrbitPick(null);
    record.mutate({ bodyId: proximity.body.id, method: "orbit" });
    setCard({ body: proximity.body, method: "orbit" });
  };
  const doOrbit = () => {
    if (!proximity) return;
    // Orbit the body the card names — the Moon included, even with
    // Earth nearby (the engine captures the named body, not a target).
    // But first the tilt chooser: the capture only engages once the
    // player picks the plane.
    setOrbitPick(proximity.body);
  };
  const chooseOrbitTilt = (tilt: OrbitTilt) => {
    if (!orbitPick) return;
    eng()?.engageOrbit(orbitPick.id, tilt);
    setOrbitPick(null);
  };
  const doTakeoff = () => {
    if (!eng()?.takeOff()) return;
    setFoundCard(null);
    setSurfaceBody(null);
    setMode("takeoff");
    // Only complete the takeoff if nothing else (warp, map, a new
    // landing) has taken over the mode in the meantime.
    window.setTimeout(
      () => setMode((prev) => (prev === "takeoff" ? "flight" : prev)),
      2800,
    );
  };

  // Hold-buttons (ANCHOR, JUMP) track the pointer that pressed them:
  // a second finger touching, leaving, or lifting must not release a
  // hold the first finger is still making (and vice versa).
  const holdPointer = useRef(new Map<string, number>());
  const holdProps = (key: string, set: (on: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      if (holdPointer.current.has(key)) return;
      holdPointer.current.set(key, e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // capture is a nicety, not a requirement
      }
      set(true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (holdPointer.current.get(key) !== e.pointerId) return;
      holdPointer.current.delete(key);
      set(false);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (holdPointer.current.get(key) !== e.pointerId) return;
      holdPointer.current.delete(key);
      set(false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // RUN does double duty. Hold it to sprint — and keep holding while
  // sliding your finger off the button onto the right side of the
  // screen, and the same touch steers: the drag hands over to the
  // engine's surface look, so one thumb runs and aims at once. The
  // button captures its pointer, so leaving the button never ends
  // the sprint; only lifting the finger does.
  const runDrag = useRef<{ id: number; x: number; y: number; steering: boolean } | null>(null);
  const runProps = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // capture is a nicety, not a requirement
      }
      runDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, steering: false };
      eng()?.setSprint(true);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = runDrag.current;
      if (!d || e.pointerId !== d.id) return;
      if (!d.steering) {
        const r = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX >= r.left && e.clientX <= r.right &&
          e.clientY >= r.top && e.clientY <= r.bottom
        ) {
          d.x = e.clientX;
          d.y = e.clientY;
          return;
        }
        d.steering = true;
      }
      eng()?.addSurfaceLook(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX;
      d.y = e.clientY;
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (runDrag.current?.id === e.pointerId) runDrag.current = null;
      eng()?.setSprint(false);
    },
    onPointerCancel: () => {
      runDrag.current = null;
      eng()?.setSprint(false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  const totalDiscoveries = BODIES.reduce((n, b) => n + b.discoveries.length, 0);
  const foundDiscoveries = BODIES.reduce(
    (n, b) => n + (logged.has(b.id) ? b.discoveries.length : 0),
    0,
  );

  const inFlight = mode === "flight";
  // The scan-results card is a bottom sheet: while it is open, the approach
  // bar, orbit banner, and flight buttons all stand down so nothing stacks
  // on top of it or hides behind it.
  const showApproach = inFlight && proximity && started && !card;

  // Velocity readout, Generation Ship style: plain numbers, always
  // on while flying, plus the state word that answers the pilot's
  // real question — am I moving, and do I need the anchor? The
  // numbers are real km/s (the flight itself is unchanged, only the
  // reading is true-scale). The headline number is the speed
  // relative to the Sun — drifting along with Earth reads ≈ 29.8
  // km/s, Mercury ≈ 47.4, Neptune ≈ 5.4 — EXCEPT while an orbit is
  // held: the Sun number swings wildly around a world as its own
  // motion adds to and subtracts from the shuttle's, so in orbit
  // the headline becomes the steady speed relative to the world
  // being circled, and the Sun number rides on the same line beside
  // it, labelled. The label above the headline always names the
  // frame it is relative to. The AT REST / ANCHORED checks read the
  // Sun number: stopped against the Sun is stopped, whichever frame
  // the headline is showing.
  const fmtKms = (v: number) =>
    v >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1);
  const velText = fmtKms(velocity.speedKms);
  const sunText = fmtKms(velocity.sunKms);
  const velState = orbitInfo.captured
    ? { text: `◎ MATCHED — ORBITING ${orbitInfo.captured.name.toUpperCase()}`, cls: "text-[#6fd8e7]" }
    : velocity.anchoring
      ? velocity.sunKms < 0.05
        ? { text: "⚓ ANCHORED", cls: "text-[#7ee2a0]" }
        : { text: "⚓ ANCHORING — KILLING SPEED", cls: "text-[#f2b544]" }
      : velocity.sunKms < 0.05
        ? { text: "● AT REST", cls: "text-[#7ee2a0]" }
        : { text: "● DRIFTING — HOLD ANCHOR TO STOP", cls: "text-[#f2b544]" };

  // The approach buttons — LAND / SCAN, ORBIT, RELEASE, ABOUT — are
  // rendered TWICE: once in the prompt box's button row (the layout
  // landscape and desktop keep) and once in a stack under the ☰ MENU
  // button (where the portrait phone layout puts them, in the space
  // the range header used to hold). CSS alone decides which copy
  // shows — see .prompt-btns-menu and the portrait media query in
  // the style block — so both copies call the same handlers and
  // either one drives the same flight.
  const approachButtons = proximity ? (
    <>
      {/* Scan or land to learn: a landable world offers BOTH — LAND
          filled amber as the headline act, SCAN outlined beside it
          for the facts without the touchdown. A world nobody can
          land on offers SCAN alone, filled cyan. */}
      {proximity.body.landable && (
        <button
          type="button"
          aria-label={`Land on ${proximity.body.name}`}
          onClick={doLand}
          className="shrink-0 bg-[#f2b544] px-2.5 py-1.5 font-mono text-[12px] font-bold tracking-wide text-[#04060d]"
        >
          ▼ LAND
        </button>
      )}
      <button
        type="button"
        aria-label={`Scan ${proximity.body.name} from orbit`}
        onClick={doScan}
        className={
          proximity.body.landable
            ? "shrink-0 border border-[#6fd8e7]/70 px-2.5 py-1.5 font-mono text-[12px] font-bold tracking-wide text-[#6fd8e7]"
            : "shrink-0 bg-[#6fd8e7] px-2.5 py-1.5 font-mono text-[12px] font-bold tracking-wide text-[var(--on-accent)]"
        }
      >
        ◎ SCAN
      </button>
      {orbitInfo.captured?.id !== proximity.body.id && (
        <button
          type="button"
          aria-label={`Enter orbit around ${proximity.body.name}`}
          onClick={doOrbit}
          className="shrink-0 border border-[#6fd8e7]/60 px-2 py-1.5 font-mono text-[10px] tracking-wide text-[#6fd8e7]"
        >
          {/* Short label, on purpose: the header right
              above names the body, and the long
              "◎ ORBIT EARTH FIRST" wording wrapped to
              a second row at portrait width and pushed
              the box below the mini-map's bottom line.
              The aria-label keeps the full sentence. */}
          ◎ ORBIT
        </button>
      )}
      {orbitInfo.captured?.id === proximity.body.id && (
        <button
          type="button"
          aria-label={`Release orbit around ${proximity.body.name}`}
          onClick={() => eng()?.releaseOrbit()}
          className="shrink-0 border border-[#22314d] px-2 py-1.5 font-mono text-[10px] tracking-wide text-[#c6d2e4]"
        >
          RELEASE
        </button>
      )}
      <button
        type="button"
        aria-label={`About ${proximity.body.name}`}
        aria-expanded={blurbFor === proximity.body.id}
        onClick={() =>
          setBlurbFor(blurbFor === proximity.body.id ? null : proximity.body.id)
        }
        className="shrink-0 border border-[#22314d] px-2 py-1.5 font-mono text-[10px] tracking-wide text-[#c6d2e4]"
      >
        ABOUT {blurbFor === proximity.body.id ? "▴" : "▾"}
      </button>
    </>
  ) : null;

  // In the portrait phone layout the prompt box's own button row is
  // hidden (the buttons live under the MENU button instead), so
  // when the box would hold nothing else — no ABOUT dropdown open,
  // no different-body orbit line — it is bare and hides too, rather
  // than floating as an empty bordered box under the top bar.
  const promptBoxBare =
    !!showApproach &&
    !orbitPick &&
    blurbFor !== proximity?.body.id &&
    !(orbitInfo.captured && orbitInfo.captured.id !== proximity?.body.id);

  return (
    <div
      ref={rootRef}
      className="fixed left-0 top-0 h-full w-full overflow-hidden bg-[#04060d] text-[#eef2ff] select-none"
      style={{ height: "100dvh" }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-label="Solar system flight view" />

      {/* ---------- cockpit frame (first person) ---------- */}
      {/* You are sitting IN the shuttle: the engine hides the ship
          and puts the camera at the canopy, and this frame is the
          cockpit around you — a dashboard sill along the bottom
          with a lit centre line, and the canopy struts at the
          lower corners. Pure dressing: pointer-events-none, and
          it stands down whenever the chase camera is back on, a
          card is open, or you're on foot / on the map. */}
      {viewMode === "first" && inFlight && started && !card && (
        <div className="cockpit-overlay pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="cockpit-strut cockpit-strut-l" />
          <div className="cockpit-strut cockpit-strut-r" />
          <div className="cockpit-dash">
            <div className="cockpit-dash-line" />
          </div>
        </div>
      )}

      {/* ---------- top bar: mini map · speedometer · menu ---------- */}
      {/* One cluster across the top of the flight view: the mini-map
          on the left, the velocity readout (the speedometer) flexing
          beside the ☰ MENU button in a column next to it, and —
          wrapping onto its own full-width row underneath — the one
          prompt box that carries the approach and orbit controls
          (see the prompt box below). The log, full screen, time
          warp, and discoveries count used
          to sit in a stack under the MENU button, but the player
          asked for them off the flight screen entirely: they live
          only in the menu's FLIGHT DECK section now, so this ☰ MENU
          button is the one way in. (In map mode the map panel owns
          the top of the screen and carries its own ☰ MENU button
          under ✕ FLY; on the surface the surface HUD has its own
          MENU.) */}
      <div className="hud-topbar pointer-events-none absolute inset-x-3 top-6 flex flex-wrap items-start gap-2 pt-safe pl-safe pr-safe">
        {/* Before the first START, the start card's overlay covers
            the whole screen and would swallow every tap — so until
            then the mini-map wrapper lifts itself above that
            overlay (relative + z-30): the corner map stays tappable
            on the start screen, and tapping it opens the full map
            without starting the flight (the player's ask, Dec 10 —
            "just go map mode"). The rest of the start overlay keeps
            blocking the canvas, so a stray drag on the backdrop
            can't steer the parked shuttle behind the card. Once the
            game starts the wrapper drops back to its plain stacking
            and nothing about the flight HUD changes. */}
        <div className={`hud-minimap w-[104px] shrink-0 ${!started && !menuOpen ? "relative z-30" : ""}`}>
          {/* Kept mounted (hidden) in map/surface modes: unmounting
              destroyed its WebGL context and remounting allocated a
              new one on every map close — the iPhone crash. Hidden,
              it draws nothing and the context survives. */}
          <div className={mode === "map" || mode === "surface" ? "hidden" : undefined}>
            <>
              <MiniMap
                engineRef={engineRef}
                targetId={target?.body.id ?? null}
                onOpen={openMap}
                disabled={mode === "landing" || mode === "takeoff"}
              />
              {/* The first / third person toggle used to sit right
                  underneath the map; the player asked for it off the
                  flight screen entirely — it lives in the menu's
                  FLIGHT DECK section now, with full screen, lite
                  mode, time warp and volume. */}
            </>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="hud-top-row flex items-start gap-2">
            {/* Velocity readout: the Generation Ship's always-on nav
                number. Space has no drag, so without this the only
                way to tell you're drifting is watching the stars
                crawl — now the number and the DRIFTING / ANCHORED
                state say it outright. The box flexes into whatever
                room the map and the MENU button leave it, so a long
                state word wraps inside the box instead of pushing
                either neighbour around. It is deliberately slim —
                tight padding, a one-step-smaller number — so the
                top band stays shallow and the prompt box below it
                gets the view back sooner. Inside, the pieces ride
                ONE line side by side on every screen — board,
                desktop, phone browser and the app's WebView alike
                (the .hud-velocity rules in the style block; only
                the sizes step between layouts, never the shape) —
                so the box stays one line tall everywhere and no
                piece can pile up or slide behind the prompt box. */}
            {started && inFlight && !card && (
              <div
                className="hud-velocity min-w-0 flex-1 border border-[#22314d] bg-[#04060d]/80 px-2 py-1 text-center"
                role="status"
                aria-label={
                  orbitInfo.captured
                    ? `Velocity ${velText} kilometres per second relative to ${orbitInfo.captured.name}; ${sunText} kilometres per second relative to the Sun — ${velState.text}`
                    : `Velocity ${velText} kilometres per second relative to the Sun — ${velState.text}`
                }
              >
                <div className="vel-main">
                  <div className="vel-label font-mono text-[10px] leading-tight tracking-widest text-[#8fa3bf]">
                    VELOCITY — REL. TO {orbitInfo.captured ? orbitInfo.captured.name.toUpperCase() : "THE SUN"}
                  </div>
                  <div
                    className="vel-num font-mono text-base font-bold leading-tight text-[#6fd8e7]"
                    style={{ textShadow: "0 0 10px rgba(111,216,231,0.55)" }}
                  >
                    {velText} <span className="text-[11px] font-normal">km/s</span>
                  </div>
                  <div className={`vel-state font-mono text-[9px] leading-tight ${velState.cls}`}>
                    {velState.text}
                  </div>
                </div>
                {/* While an orbit is held, the Sun-relative speed
                    rides on the same line beside the headline number
                    (the player's ask) — the headline itself has
                    become the steady speed around the world below. */}
                {orbitInfo.captured && (
                  <div className="vel-sun">
                    <div className="vel-sun-label font-mono text-[10px] leading-tight tracking-widest text-[#8fa3bf]">REL. TO THE SUN</div>
                    <div className="vel-sun-num font-mono text-sm font-bold leading-tight text-[#eef2ff]">
                      {sunText} <span className="text-[10px] font-normal">km/s</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            {/* Right stack: the ☰ MENU button, and in the dead
                space underneath it — the taller velocity box leaves
                that corner empty — the range header. The player
                wrote "in range of …" by hand into exactly that spot
                on a screenshot: "IN LANDING RANGE OF Earth" (with
                the ◎ IN ORBIT tag when the shuttle holds that
                world) lives there, right-aligned under the
                button, and the prompt box below is left holding
                only its buttons. The header wears its OWN overlay
                box — the same border and dark glass as the
                velocity box — because as bare text it sat straight
                on the bright face of the world below and could not
                be read; boxed, it reads anywhere. The box is
                deliberately NARROW (9px label, 13px name, 8px
                orbit tag): every pixel it takes comes out of the
                velocity box beside it, and a wide first version
                squeezed that box until its number wrapped and its
                state line stacked five high — the whole column
                towered past the map. In short landscape the header
                rides inside the prompt box on its single line
                instead, and this copy hides (see .prompt-header-*
                in the style block).
                PORTRAIT PHONES (the portrait media query in the
                style block): the player retired this header box
                there — being in landing range is already
                understood from the velocity box reading MATCHED —
                ORBITING and the LAND button being there — so the
                box hides and the approach buttons stack under the
                MENU button in its place (the .prompt-btns-menu
                stack below). HORIZONTAL layouts retire it too
                now (the @media (orientation: landscape) pass in
                the style block): same reasoning, and there the
                box also shrank the MENU button whenever it
                appeared — the button now stays full size alone
                in the stack. Only a big portrait screen still
                shows this copy. */}
            <div className={`hud-right-stack ml-auto flex shrink-0 flex-col items-end gap-1 ${!started && !menuOpen ? "relative z-30" : ""}`}>
              {/* The MENU button is here from the very start (the
                  player's call, Dec 10 — reversing an earlier
                  hide-until-start): players can open the menu
                  before START EXPLORING and set the volume, camera
                  and everything else first. Before the first START
                  the stack lifts itself above the start card's
                  overlay (relative + z-30, the same trick the
                  mini-map wrapper uses) so the button is actually
                  tappable on the start screen; the lift stands
                  down while the menu itself is open, so the menu
                  covers the corner cleanly and closing it returns
                  to the start screen untouched. */}
              {mode !== "surface" && mode !== "map" && (
                <button
                  type="button"
                  aria-label="Open menu"
                  onClick={() => setMenuOpen(true)}
                  className="hud-menu-btn pointer-events-auto border border-[#22314d] bg-[#04060d]/80 px-3 py-1.5 font-mono text-[12px] tracking-widest text-[#eef2ff]"
                >
                  ☰ MENU
                </button>
              )}
              {showApproach && (
                <div className="prompt-header-menu border border-[#22314d] bg-[#04060d]/85 px-1.5 py-1 text-right shadow-[0_0_18px_rgba(0,0,0,0.6)]">
                  <div
                    className={`whitespace-nowrap font-mono text-[9px] leading-tight ${
                      proximity.body.landable ? "text-[#f2b544]" : "text-[#6fd8e7]"
                    }`}
                  >
                    {proximity.body.landable ? "IN RANGE OF" : "IN SCAN RANGE OF"}
                  </div>
                  <div className="flex flex-wrap items-baseline justify-end gap-x-1.5">
                    <span className="text-[13px] font-semibold leading-tight">
                      {proximity.body.name}
                    </span>
                    {orbitInfo.captured?.id === proximity.body.id && (
                      <span className="whitespace-nowrap font-mono text-[8px] tracking-wide text-[#6fd8e7]">
                        ◎ IN ORBIT
                      </span>
                    )}
                  </div>
                </div>
              )}
              {/* The approach buttons' second home: a stack under
                  the MENU button, shown only in the portrait phone
                  layout (CSS: .prompt-btns-menu), where it takes
                  the retired range header's place. The column is
                  only as wide as the widest button, so the buttons
                  stack one per row, each stretched to the column's
                  width, under the MENU button they belong with. */}
              {showApproach && (
                <div className="prompt-btns-menu pointer-events-auto flex-col items-stretch gap-1">
                  {approachButtons}
                </div>
              )}
            </div>
          </div>

      {/* ---------- top prompt box: approach + orbit, ONE box ---------- */}
      {/* Everything about the world in range — and the orbit the
          shuttle is holding — lives in ONE box now. Before, the
          approach bar and the orbit banner were two separate boxes
          squeezed into the top bar's narrow right-hand column, and
          in portrait that column starved them: "IN LANDING RANGE"
          wrapped to three lines, the body's name truncated to "E…",
          and the ABOUT blurb filled the whole box. So the box now
          wraps onto its own full-width row under the mini-map /
          velocity row (the top bar wraps), giving it the whole
          screen width in portrait: the range label sits on one line
          beside the body's full name, and LAND / SCAN, ORBIT,
          RELEASE and ABOUT share one button line inside the same
          box — LAND and RELEASE side by side when the shuttle is
          orbiting the very world in range. ABOUT opens a dropdown
          box: a framed panel that drops open under the buttons,
          inside the same box, holding the body's description — not
          a menu, and the blurb never inflates the box until it's
          asked for. The header has since moved OUT of the box in
          portrait: "IN LANDING RANGE OF Earth" now reads in the
          dead space under the ☰ MENU button (see the right stack
          above), so the line where the header used to sit is ALL
          buttons — LAND / RELEASE / ABOUT share one even row
          (the .prompt-btns rule in the style block) and the box,
          one button-row tall, ends at the mini-map's bottom line
          instead of hanging below it. Short landscape lifts the
          box out of the flow into the band right of the shrunk
          mini-map, under the velocity readout, and there the
          header rides inside the box again, on the SAME line as
          the buttons — one wrapping row instead of two (see
          .prompt-header-* and the media query in the style
          block). PORTRAIT PHONES: the player retired the range
          header and moved this box's button row up under the
          ☰ MENU button (see the right stack above), so there the
          row hides and the box itself only appears when it still
          has something to say — the ABOUT dropdown, the
          different-body orbit line, or the ORBIT prompt;
          otherwise it is bare and hides too (the .prompt-box-bare
          class, set in the render above). Landscape and desktop
          keep the box exactly as it was. */}
      {inFlight && started && !card && (showApproach || orbitInfo.captured || orbitInfo.available || orbitPick) && (
        <div className="hud-prompt-row pointer-events-none w-full">
          <div
            className={`prompt-box pointer-events-auto w-full max-w-xl border bg-[#04060d]/90 px-3 py-1.5 shadow-[0_0_24px_rgba(0,0,0,0.6)] ${
              showApproach && proximity.body.landable
                ? "border-[#f2b544]/60"
                : "border-[#6fd8e7]/60"
            } ${promptBoxBare ? "prompt-box-bare" : ""}`}
          >
            {/* The ORBIT TILT chooser: tapping ORBIT opens this
                instead of capturing at once — the player picks the
                plane (flat / tilted / polar, or the approach
                trajectory they flew in on) and only then does the
                capture engage, in that plane. It rides at the top
                of this box, above whichever section summoned it,
                and CANCEL just shuts it. */}
            {orbitPick && (
              <div className="prompt-wide">
                <div className="font-mono text-[10px] tracking-widest text-[#6fd8e7]">
                  ◎ CHOOSE ORBIT TILT — {orbitPick.name.toUpperCase()}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-label={`Enter a flat, equatorial orbit around ${orbitPick.name}`}
                    onClick={() => chooseOrbitTilt("flat")}
                    className="border border-[#6fd8e7]/60 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-[#6fd8e7]"
                  >
                    FLAT — EQUATORIAL
                  </button>
                  <button
                    type="button"
                    aria-label={`Enter a tilted orbit around ${orbitPick.name}`}
                    onClick={() => chooseOrbitTilt("tilted")}
                    className="border border-[#6fd8e7]/60 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-[#6fd8e7]"
                  >
                    TILTED 45°
                  </button>
                  <button
                    type="button"
                    aria-label={`Enter a polar orbit around ${orbitPick.name}`}
                    onClick={() => chooseOrbitTilt("polar")}
                    className="border border-[#6fd8e7]/60 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-[#6fd8e7]"
                  >
                    POLAR
                  </button>
                  <button
                    type="button"
                    aria-label={`Enter orbit around ${orbitPick.name} at your approach trajectory`}
                    onClick={() => chooseOrbitTilt("approach")}
                    className="border border-[#6fd8e7]/60 px-2.5 py-1.5 font-mono text-[11px] font-bold tracking-wide text-[#6fd8e7]"
                  >
                    APPROACH TRAJECTORY
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel entering orbit"
                    onClick={() => setOrbitPick(null)}
                    className="border border-[#22314d] px-2.5 py-1.5 font-mono text-[11px] tracking-wide text-[#c6d2e4]"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            )}
            {showApproach && (
              <>
                <div className="prompt-header-inline flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span
                    className={`whitespace-nowrap font-mono text-[10px] tracking-widest ${
                      proximity.body.landable ? "text-[#f2b544]" : "text-[#6fd8e7]"
                    }`}
                  >
                    {proximity.body.landable ? "IN RANGE OF" : "IN SCAN RANGE OF"}
                  </span>
                  <span className="text-base font-semibold leading-tight">
                    {proximity.body.name}
                  </span>
                  {orbitInfo.captured?.id === proximity.body.id && (
                    <span className="whitespace-nowrap font-mono text-[10px] tracking-widest text-[#6fd8e7]">
                      ◎ IN ORBIT
                    </span>
                  )}
                </div>
                <div className="prompt-btns flex flex-wrap items-center gap-1.5">
                  {approachButtons}
                </div>
                {blurbFor === proximity.body.id && (
                  <div className="prompt-wide mt-2 border border-[#22314d] bg-[#0b1220] px-3 py-2">
                    <p className="text-sm leading-snug text-[#c6d2e4]">
                      {proximity.body.blurb}
                    </p>
                    {/* A parent world's moon course-setters live in
                        the dropdown, under the blurb: as extra buttons
                        on the resting row they wrapped to a second row
                        and pushed the box below the mini-map's bottom
                        line (the old Saturn/Titan button did exactly
                        that). In the opened dropdown — which only
                        exists while the player is reading about the
                        world — they cost the resting layout nothing. */}
                    {BODIES.filter((m) => m.parent === proximity.body.id).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-label={`Set course for ${m.name}`}
                        onClick={() => pickTarget(m.id)}
                        className="mt-2 mr-2 border border-[#6fd8e7]/60 px-2 py-1.5 font-mono text-[10px] tracking-wide text-[#6fd8e7]"
                      >
                        ITS MOON {m.name.toUpperCase()} IS LANDABLE — SET COURSE →
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Orbiting a DIFFERENT body than the one in range: its
                status and RELEASE ride in the same box, on their own
                line under the approach section. (Orbiting the body
                in range is handled above — the ◎ IN ORBIT tag in the
                header and RELEASE on the button line.) */}
            {orbitInfo.captured && orbitInfo.captured.id !== proximity?.body.id && (
              <div
                className={`prompt-wide flex flex-wrap items-center gap-x-2.5 gap-y-1 ${
                  showApproach ? "mt-1.5 border-t border-[#22314d] pt-1.5" : ""
                }`}
              >
                {/* Sized to hold ONE line at portrait width —
                    text and RELEASE side by side. At 11px with
                    wide tracking the pair wrapped, the box grew a
                    second row, and its bottom slipped a few pixels
                    below the mini-map's bottom line. */}
                <span className="font-mono text-[10px] tracking-wide text-[#6fd8e7]">
                  ◎ IN ORBIT — {orbitInfo.captured.name.toUpperCase()}
                </span>
                <button
                  type="button"
                  aria-label={`Release orbit around ${orbitInfo.captured.name}`}
                  onClick={() => eng()?.releaseOrbit()}
                  className="border border-[#22314d] px-2 py-1 font-mono text-[10px] tracking-widest text-[#c6d2e4]"
                >
                  RELEASE
                </button>
              </div>
            )}

            {/* In capture range of a world but not yet close enough
                for the approach section: the enter-orbit prompt,
                carried by the same box. */}
            {!orbitInfo.captured && orbitInfo.available && !showApproach && !orbitPick && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {/* One button carries the whole prompt — "◎ ORBIT
                    — EARTH" — with no separate label line
                    beside it: at portrait width the label and the
                    button wrapped onto two lines, the box grew a
                    second row, and its bottom hung below the
                    mini-map's bottom line. One line keeps this
                    state inside the band like every other. */}
                <button
                  type="button"
                  aria-label={`Enter orbit around ${orbitInfo.available.name}`}
                  onClick={() => setOrbitPick(orbitInfo.available)}
                  className="border border-[#6fd8e7]/60 px-3 py-1.5 font-mono text-[11px] font-bold tracking-widest text-[#6fd8e7]"
                >
                  ◎ ORBIT — {orbitInfo.available.name.toUpperCase()}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
        </div>
      </div>

      {/* ---------- landing status ---------- */}
      {mode === "landing" && (
        <div className="absolute inset-x-0 top-[22%] flex justify-center">
          <div className="border border-[#22314d] bg-[#04060d]/85 px-4 py-2 font-mono text-[13px] tracking-widest text-[#6fd8e7]">
            DESCENDING…
          </div>
        </div>
      )}
      {mode === "takeoff" && (
        <div className="absolute inset-x-0 top-[22%] flex justify-center">
          <div className="border border-[#22314d] bg-[#04060d]/85 px-4 py-2 font-mono text-[13px] tracking-widest text-[#6fd8e7]">
            LIFTOFF…
          </div>
        </div>
      )}

      {/* ---------- flight controls (Generation Ship layout) ---------- */}
      {inFlight && started && !card && (
        <>
          {/* The STEER/LOOK toggle shows in both views: the cockpit
              keeps the same drag choice as the chase view. */}
          <button
            type="button"
            aria-label={lookSteer === "steer" ? "Drag steering on — tap to switch drag to look mode" : "Look mode on — tap to switch drag to steering"}
            aria-pressed={lookSteer === "steer"}
            onPointerDown={(e) => {
              // Fire on the way DOWN, not on click: while the other
              // thumb holds the thrust stick, a tap that has to wait
              // for pointer-up + click can be swallowed — the switch
              // has to answer mid-thrust. The stamp keeps the
              // trailing click from toggling straight back; a
              // keyboard "click" (no pointerdown) still works.
              e.preventDefault();
              toggleStamp.current = Date.now();
              eng()?.toggleLookSteer();
            }}
            onClick={() => {
              if (Date.now() - toggleStamp.current > 500) eng()?.toggleLookSteer();
            }}
            className="ctl-round ctl-second right-[104px]"
          >
            {lookSteer === "steer" ? "STEER" : "LOOK"}
          </button>
          <button
            type="button"
            aria-label="Anchor — hold to kill your speed"
            {...holdProps("anchor", (on) => eng()?.setBrake(on))}
            className="ctl-round right-4"
          >
            ANCHOR
          </button>
        </>
      )}

      {/* ---------- surface controls ---------- */}
      {mode === "surface" && surfaceBody && (
        <>
          {/* The surface status readout runs across the very top as a
              full-width bar, flush with the top edge — its background
              extends under the notch while the text clears the
              safe-area inset (see .surface-banner in the style block)
              — instead of a card floating below a strip of sky. The
              two lines sit side by side when the width allows and
              wrap, centred, when it doesn't. */}
          <div className="absolute inset-x-0 top-0">
            <div className="surface-banner flex flex-wrap items-baseline justify-center gap-x-3 border-b border-[#22314d] bg-[#04060d]/85 px-3 py-2 pl-safe pr-safe text-center">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">
                ON THE SURFACE — {surfaceBody.name.toUpperCase()}
              </div>
              <div className="font-mono text-[11px] text-[#8fa3bf]">
                {surfaceFound >= 2
                  ? "BOTH DISCOVERIES FOUND"
                  : `FOLLOW THE BEAMS — OR THE MAP · ${surfaceFound}/2 DISCOVERIES · SPACE / JUMP TO HOP`}
              </div>
            </div>
            {/* The surface actions ride in the band directly under the
                status bar — one row, TAKE OFF + MENU + LOG — instead of
                the bottom-left corner, where the stack sat under the
                round JUMP/RUN buttons and crowded them at phone widths.
                While the discovery card is open it stands down — the
                card carries its own TAKE OFF and LOG buttons. */}
            {!foundCard && (
              <div className="flex gap-2 px-3 pt-2 pl-safe pr-safe">
                <button
                  type="button"
                  aria-label={`Take off from ${surfaceBody.name}`}
                  onClick={doTakeoff}
                  className="border border-[#f2b544] bg-[#04060d]/85 px-3 py-2 font-mono text-[12px] font-bold tracking-widest text-[#f2b544]"
                >
                  ▲ TAKE OFF
                </button>
                <button
                  type="button"
                  aria-label="Open menu"
                  onClick={() => setMenuOpen(true)}
                  className="border border-[#22314d] bg-[#04060d]/85 px-3 py-2 font-mono text-[12px] tracking-widest text-[#c6d2e4]"
                >
                  ☰ MENU
                </button>
                <button
                  type="button"
                  aria-label="Open discovery log"
                  onClick={() => setLogOpen(true)}
                  className="border border-[#22314d] bg-[#04060d]/85 px-3 py-2 font-mono text-[12px] tracking-widest text-[#c6d2e4]"
                >
                  ▤ LOG
                </button>
              </div>
            )}
            {/* The surface map hangs in the upper right, just under
                this band (top-full = below the banner and the button
                row, however tall they wrap) — clear of the JUMP/RUN
                buttons at the bottom right and of the walking view's
                centre. It renders inside the band so its top edge
                always tracks the band's bottom edge. */}
            <SurfaceMap engineRef={engineRef} />
          </div>
          <button
            type="button"
            aria-label="Jump — hold to hop"
            {...holdProps("jump", (on) => eng()?.setJump(on))}
            className="ctl-round ctl-second right-[104px]"
          >
            JUMP
          </button>
          <button
            type="button"
            aria-label="Sprint — hold to run; slide off the button to steer while running"
            {...runProps}
            className="ctl-round right-4"
          >
            RUN
          </button>
        </>
      )}

      {/* ---------- surface discovery card ---------- */}
      {mode === "surface" && foundCard && (
        <div className="hud-stack absolute inset-x-0 flex justify-center px-3 pl-safe pr-safe">
          <div className="w-full max-w-md border border-[#6fd8e7]/50 bg-[#04060d]/94 px-4 py-4">
            <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">
              ▽ DISCOVERY LOGGED — {surfaceFound}/2 ON {foundCard.body.name.toUpperCase()}
            </div>
            <div className="mt-1.5 text-base font-semibold text-[#ffd98a]">
              {foundCard.body.discoveries[foundCard.index]?.title}
            </div>
            <p className="mt-0.5 text-sm leading-relaxed text-[#c6d2e4]">
              {foundCard.body.discoveries[foundCard.index]?.text}
            </p>
            <div className="mt-3 flex gap-2">
              {surfaceFound >= 2 ? (
                <>
                  <button
                    type="button"
                    aria-label={`Take off from ${foundCard.body.name}`}
                    onClick={doTakeoff}
                    className="flex-1 bg-[#f2b544] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#04060d]"
                  >
                    ▲ TAKE OFF
                  </button>
                  {/* Both discoveries logged — but leaving is a
                      choice, not an eviction: the player can close
                      the card and keep walking the surface. TAKE OFF
                      stays in the top band whenever they want it. */}
                  <button
                    type="button"
                    aria-label="Keep exploring the surface"
                    onClick={() => setFoundCard(null)}
                    className="flex-1 border border-[#6fd8e7]/60 px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#6fd8e7]"
                  >
                    KEEP EXPLORING
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label="Keep exploring the surface"
                  onClick={() => setFoundCard(null)}
                  className="flex-1 bg-[#6fd8e7] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#04060d]"
                >
                  KEEP EXPLORING
                </button>
              )}
              <button
                type="button"
                aria-label="Open discovery log"
                onClick={() => setLogOpen(true)}
                className="border border-[#22314d] px-4 py-3 font-mono text-sm tracking-widest text-[#c6d2e4]"
              >
                LOG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- start card ---------- */}
      {/* The card stands down while the full map is open, so the
          map can be browsed before the first START (from the card's
          own OPEN THE MAP button, or by tapping the corner
          mini-map, which lifts itself above this overlay until the
          game starts). Closing the map lands back here, because
          `started` is still false. */}
      {!started && mode !== "map" && (
        <div className="absolute inset-0 overflow-y-auto bg-gradient-to-t from-[#04060d] via-transparent to-transparent">
          {/* Top padding on phones is the mini-map's berth: the
              corner map floats at top-6 and stands 104px tall, so
              the card starts below its bottom edge (24 + 104 + a
              small gap) instead of sliding underneath it. The card
              is also shorter than it was — trimmed copy and, on
              phones, smaller choice buttons below — so on most
              phones the whole card fits under the map without
              scrolling; on short screens it scrolls, top first,
              rather than hiding its title behind the map. */}
          <div className="flex min-h-full items-start justify-center px-4 pb-6 pt-[140px] pb-safe pl-safe pr-safe lg:items-center lg:pt-4">
          <div className="start-card w-full max-w-md border border-[#22314d] bg-[#04060d]/92 px-4 py-4 lg:px-5 lg:py-5">
            <div className="font-mono text-[11px] tracking-[0.3em] text-[#6fd8e7]">DEEP SPACE NAVIGATION</div>
            <h1 className="mt-1 font-mono text-2xl font-bold tracking-wide">SYSTEM: SOL</h1>
            <p className="mt-1.5 text-[13px] leading-snug text-[#c6d2e4] lg:mt-2 lg:text-sm lg:leading-relaxed">
              27 worlds in their real order, each wearing a real spacecraft
              photograph, each hiding two discoveries. Scan or land to learn — scan any world from
              orbit for its facts, or set down where you can and walk to its
              discoveries on foot. Or tap the corner map and just zoom in —
              no flying needed.
            </p>
            {/* Short version of the scale note (player's call, Dec
                10): the full note — real order, layout and
                directions; distances, sizes and speeds compressed;
                the Sun drawn Jupiter-sized; time warp — lives in
                small print in the log panel, and stays the only full
                statement. This line up front covers the start card's
                own claim in the space the trimmed intro freed. */}
            <p className="mt-2 font-mono text-[11px] leading-relaxed tracking-wider text-[#8fa3bf] lg:mt-3">
              REAL ORDER AND LAYOUT; DISTANCES, SIZES AND SPEEDS COMPRESSED TO FIT ONE MAP — THE SUN IS DRAWN JUPITER-SIZED.
            </p>
            <p className="mt-2 font-mono text-[11px] leading-relaxed tracking-wider text-[#8fa3bf] lg:mt-3">
              CONTROLS & FULL BRIEFING: IN THE ☰ MENU, TOP RIGHT.
            </p>
            {/* The two starting choices: camera and starting
                place. Each is a pair of buttons; the picked one
                fills cyan, the way the menu's toggles do. START
                EXPLORING below applies both at once. */}
            {/* The choice buttons run a step smaller on phones
                (the player's call, Dec 10): tighter padding and
                type below the lg breakpoint — so a phone on its
                side gets the compact size too — full size again
                on desktop and the board. Together with the
                trimmed copy above, the shorter card is what buys
                the mini-map its clear berth at the top. */}
            <div className="mt-3 lg:mt-4">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">CAMERA</div>
              <div className="mt-1 grid grid-cols-2 gap-1.5 lg:mt-1.5" role="group" aria-label="Choose first or third person">
                <button
                  type="button"
                  aria-label="First person — cockpit view"
                  aria-pressed={startView === "first"}
                  onClick={() => setStartView("first")}
                  className={`border px-2 py-1.5 font-mono text-[11px] font-bold tracking-widest lg:px-3 lg:py-2.5 lg:text-[12px] ${
                    startView === "first"
                      ? "border-[#6fd8e7] bg-[#6fd8e7] text-[#04060d]"
                      : "border-[#22314d] text-[#c6d2e4]"
                  }`}
                >
                  1ST PERSON
                  <span className="block text-[9px] font-normal leading-tight tracking-wider lg:mt-0.5 lg:text-[10px]">COCKPIT VIEW</span>
                </button>
                <button
                  type="button"
                  aria-label="Third person — chase view"
                  aria-pressed={startView === "third"}
                  onClick={() => setStartView("third")}
                  className={`border px-2 py-1.5 font-mono text-[11px] font-bold tracking-widest lg:px-3 lg:py-2.5 lg:text-[12px] ${
                    startView === "third"
                      ? "border-[#6fd8e7] bg-[#6fd8e7] text-[#04060d]"
                      : "border-[#22314d] text-[#c6d2e4]"
                  }`}
                >
                  3RD PERSON
                  <span className="block text-[9px] font-normal leading-tight tracking-wider lg:mt-0.5 lg:text-[10px]">CHASE VIEW</span>
                </button>
              </div>
            </div>
            <div className="mt-2.5 lg:mt-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">STARTING PLACE</div>
              <div className="mt-1 grid grid-cols-2 gap-1.5 lg:mt-1.5" role="group" aria-label="Choose starting place">
                <button
                  type="button"
                  aria-label="Start in orbit around Earth"
                  aria-pressed={startLocation === "orbit"}
                  onClick={() => setStartLocation("orbit")}
                  className={`border px-2 py-1.5 font-mono text-[11px] font-bold tracking-widest lg:px-3 lg:py-2.5 lg:text-[12px] ${
                    startLocation === "orbit"
                      ? "border-[#6fd8e7] bg-[#6fd8e7] text-[#04060d]"
                      : "border-[#22314d] text-[#c6d2e4]"
                  }`}
                >
                  ◎ IN ORBIT
                  <span className="block text-[9px] font-normal leading-tight tracking-wider lg:mt-0.5 lg:text-[10px]">AROUND EARTH</span>
                </button>
                <button
                  type="button"
                  aria-label="Start at the observation point for Earth and the Moon"
                  aria-pressed={startLocation === "observation"}
                  onClick={() => setStartLocation("observation")}
                  className={`border px-2 py-1.5 font-mono text-[11px] font-bold tracking-widest lg:px-3 lg:py-2.5 lg:text-[12px] ${
                    startLocation === "observation"
                      ? "border-[#6fd8e7] bg-[#6fd8e7] text-[#04060d]"
                      : "border-[#22314d] text-[#c6d2e4]"
                  }`}
                >
                  ◉ OBSERVATION POINT
                  <span className="block text-[9px] font-normal leading-tight tracking-wider lg:mt-0.5 lg:text-[10px]">EARTH & THE MOON</span>
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#8fa3bf] lg:mt-1.5 lg:text-[12px] lg:leading-relaxed" role="status">
                {startLocation === "orbit"
                  ? "You start circling Earth — the orbit holds you for one lap of home before you head out."
                  : "You start back from Earth and the Moon, both in view — no orbit holding you, free to fly."}
              </p>
            </div>
            <button
              type="button"
              aria-label="Start exploring"
              onClick={() => {
                eng()?.unlockAudio();
                eng()?.applyStartOptions(startView, startLocation);
                setViewMode(startView);
                setStarted(true);
              }}
              className="mt-3 w-full bg-[#f2b544] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#04060d] lg:mt-4 lg:py-3.5"
            >
              ▶ START EXPLORING
            </button>
            {/* Map mode without the game: the full system chart,
                openable before the first flight. Closing it (✕ BACK)
                returns to this card untouched — the map itself
                starts nothing, though warping from its menu does
                (see doWarp). */}
            <button
              type="button"
              aria-label="Open the system map before starting"
              onClick={openMap}
              className="mt-2 w-full border border-[#31527a] px-4 py-2.5 font-mono text-[13px] font-bold tracking-widest text-[#6fd8e7] lg:py-3"
            >
              ◈ OPEN THE MAP
              <span className="mt-0.5 block text-[10px] font-normal tracking-wider text-[#8fa3bf]">OR TAP THE CORNER MAP — NO FLYING, JUST LOOK & MARK A WORLD</span>
            </button>
            <p className="mt-2 font-mono text-[10px] tracking-widest text-[#8fa3bf]">
              © 2026–2027 Brant Fuller
            </p>
          </div>
          </div>
        </div>
      )}

      {/* ---------- full-screen map ---------- */}
      {mode === "map" && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {/* Chart-room dressing: a hairline frame and a soft
              vignette over the 3D chart, so the map reads as an
              instrument you're looking into. Purely decorative —
              pointer-events-none, and the canvas below takes every
              gesture. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_rgba(111,216,231,0.14),inset_0_0_140px_rgba(2,8,20,0.6)]"
          />
          <div className="flex items-stretch justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+1.75rem)] pl-safe pr-safe">
            {/* min-w-0 on the panel: at phone width the panel's
                unwrappable button row would otherwise hold the row
                at full content width and shove the ✕ / MENU stack
                off the right edge (the probe caught ✕ BACK 13 px
                past a 390 px viewport) — the panel may shrink, its
                descriptions wrap, and its button row wraps. */}
            <div className="pointer-events-auto min-w-0 border border-[#31527a] bg-[#04060d]/85 px-3 py-2 shadow-[0_0_28px_rgba(111,216,231,0.12)] backdrop-blur-[2px]">
              <div className="flex items-baseline gap-2 whitespace-nowrap">
                <span className="font-mono text-[13px] leading-none font-bold tracking-[0.22em] text-[#6fd8e7]">◈ SYSTEM MAP</span>
              </div>
              <div className="map-desc mt-1.5 text-[12px] leading-snug text-[#c6d2e4]">
                Drag to look · pinch or scroll to zoom where you point · tap a world to mark it.
              </div>
              <div className="map-desc mt-1 text-[12px] leading-snug text-[#8fa3bf]">
                Locked onto a world? Tap it again in the list below to clear the mark and look around freely.
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-label="Zoom map in one step"
                  onClick={() => eng()?.zoomMapStep("in")}
                  className="min-h-8 border border-[#22314d] px-2.5 py-1 font-mono text-[15px] font-bold text-[#c6d2e4]"
                >
                  +
                </button>
                <button
                  type="button"
                  aria-label="Zoom map out one step"
                  onClick={() => eng()?.zoomMapStep("out")}
                  className="min-h-8 border border-[#22314d] px-2.5 py-1 font-mono text-[15px] font-bold text-[#c6d2e4]"
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="Recenter map"
                  onClick={() => eng()?.resetMapView()}
                  className="min-h-8 border border-[#22314d] px-2.5 py-1 font-mono text-[12px] font-bold tracking-widest text-[#c6d2e4]"
                >
                  ⌖ RECENTER
                </button>
                <button
                  type="button"
                  aria-label="Toggle constellations on the map"
                  aria-pressed={constellationsOn}
                  onClick={() => {
                    const next = !constellationsOn;
                    setConstellationsOn(next);
                    eng()?.setShowConstellations(next);
                  }}
                  className={`min-h-8 border px-2.5 py-1 font-mono text-[12px] font-bold tracking-widest ${
                    constellationsOn
                      ? "border-[#6fd8e7] text-[#6fd8e7]"
                      : "border-[#22314d] text-[#8fa3bf]"
                  }`}
                >
                  ✦ CONSTELLATIONS {constellationsOn ? "ON" : "OFF"}
                </button>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <button
                type="button"
                aria-label={started ? "Close map and fly" : "Close map and return to the start screen"}
                onClick={closeMap}
                className="pointer-events-auto whitespace-nowrap bg-[#f2b544] px-4 py-3 font-mono text-[13px] font-bold tracking-widest text-[#04060d]"
              >
                {started ? "✕ FLY" : "✕ BACK"}
              </button>
              {/* The map panel's MENU button follows the same
                  rule as the flight HUD's: here from the start,
                  so the pre-start map (opened from the start
                  screen) offers the menu too — volume and settings
                  before the first flight. */}
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMenuOpen(true)}
                className="pointer-events-auto border border-[#22314d] bg-[#04060d]/80 px-3 py-2 font-mono text-[12px] tracking-widest text-[#eef2ff]"
              >
                ☰ MENU
              </button>
            </div>
          </div>
          <div className="pointer-events-auto flex gap-1.5 overflow-x-auto px-3 pb-4 pb-safe pl-safe pr-safe">
            {BODIES.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-label={
                  target?.body.id === b.id
                    ? `Clear course for ${b.name}`
                    : `Set course for ${b.name}`
                }
                aria-pressed={target?.body.id === b.id}
                onClick={() => toggleTarget(b.id)}
                className={`shrink-0 border px-3 py-2.5 font-mono text-[12px] tracking-wider backdrop-blur-[2px] ${
                  target?.body.id === b.id
                    ? "border-[#6fd8e7] bg-[#6fd8e7] text-[#04060d]"
                    : "border-[#22314d] bg-[#04060d]/85 text-[#c6d2e4]"
                }`}
              >
                {b.name}
                {logged.has(b.id) ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---------- orbital scan card ---------- */}
      {card && mode !== "map" && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center px-3 pb-4 pb-safe pl-safe pr-safe">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto border border-[#6fd8e7]/50 bg-[#04060d]/94 px-4 py-4">
            <div className="flex items-baseline justify-between">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">
                ◎ SCAN — LOGGED
              </div>
              <div className="font-mono text-[11px] text-[#8fa3bf]">
                {logged.size}/{BODIES.length}
              </div>
            </div>
            <h2 className="mt-1 text-xl font-semibold">{card.body.name}</h2>
            {card.body.hazard && (
              <p className="mt-1 text-[13px] leading-relaxed text-[#f2b544]">{card.body.hazard}</p>
            )}
            <div className="mt-2 space-y-2.5">
              {card.body.discoveries.map((d) => (
                <div key={d.title}>
                  <div className="text-sm font-semibold text-[#ffd98a]">{d.title}</div>
                  <p className="text-sm leading-relaxed text-[#c6d2e4]">{d.text}</p>
                </div>
              ))}
            </div>
            {card.body.landable && (
              <p className="mt-2.5 text-[13px] leading-relaxed text-[#8fa3bf]">
                Scanned from orbit — you can still land and walk to both
                discoveries on foot whenever you like.
              </p>
            )}
            <div className="mt-3 flex gap-2">
              {card.body.landable && proximity?.body.id === card.body.id && (
                <button
                  type="button"
                  aria-label={`Land on ${card.body.name}`}
                  onClick={() => {
                    setCard(null);
                    doLand();
                  }}
                  className="bg-[#f2b544] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#04060d]"
                >
                  ▼ LAND
                </button>
              )}
              <button
                type="button"
                aria-label="Continue flying"
                onClick={() => setCard(null)}
                className="flex-1 bg-[#6fd8e7] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#04060d]"
              >
                CONTINUE FLYING
              </button>
              <button
                type="button"
                aria-label="Open discovery log"
                onClick={() => setLogOpen(true)}
                className="border border-[#22314d] px-4 py-3 font-mono text-sm tracking-widest text-[#c6d2e4]"
              >
                LOG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- menu panel: target + how to fly ---------- */}
      {menuOpen && (
        <div
          className="absolute inset-0 z-10 overflow-y-auto bg-[#04060d]/97 px-4 pt-[calc(env(safe-area-inset-top,0px)+2rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pl-safe pr-safe"
          onClick={(e) => {
            // Tap outside the menu column (the dimmed surround, or the
            // gaps between sections) closes the menu.
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <div
            className="mx-auto max-w-lg"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMenuOpen(false);
            }}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">NAVIGATION</div>
                <h2 className="mt-0.5 font-mono text-xl font-bold">MENU</h2>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="border border-[#22314d] px-3 py-2 font-mono text-[13px] text-[#c6d2e4]"
              >
                ✕ CLOSE
              </button>
            </div>

            {/* The discovery log sits at the very top of the menu,
                above TARGET and ABOUT THIS GAME — it's the mission
                record players check most. */}
            <div className="mt-4 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">DISCOVERY LOG</div>
              <div className="mt-2 font-mono text-[12px] tracking-widest text-[#8fa3bf]">
                {foundDiscoveries}/{totalDiscoveries} DISCOVERIES · {logged.size}/{BODIES.length} BODIES LOGGED
              </div>
              <button
                type="button"
                aria-label="Open discovery log"
                onClick={() => {
                  setMenuOpen(false);
                  setLogOpen(true);
                }}
                className="mt-3 w-full border border-[#22314d] px-4 py-3 text-left font-mono text-[13px] tracking-widest text-[#eef2ff]"
              >
                ▤ OPEN DISCOVERY LOG
              </button>
            </div>

            <div className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">TARGET</div>
              {target ? (
                <>
                  <div className="mt-1 text-lg font-semibold">{target.body.name}</div>
                  <button
                    type="button"
                    aria-label={`Point ship at ${target.body.name}`}
                    onClick={() => {
                      eng()?.aimAtTarget();
                      setMenuOpen(false);
                    }}
                    className="mt-3 w-full border border-[#6fd8e7]/60 px-4 py-3 font-mono text-[13px] tracking-widest text-[#6fd8e7]"
                  >
                    ◎ POINT AT IT
                  </button>
                  <button
                    type="button"
                    aria-label={`Warp to ${target.body.name}`}
                    onClick={() => {
                      doWarp(target.body.id);
                      setMenuOpen(false);
                    }}
                    className="mt-2 w-full border border-[#f2b544]/70 px-4 py-3 font-mono text-[13px] font-bold tracking-widest text-[#f2b544]"
                  >
                    ⚡ WARP TO IT
                  </button>
                </>
              ) : (
                <p className="mt-1 text-sm leading-relaxed text-[#c6d2e4]">
                  No course set. Tap the mini-map (top left) to open the system map and pick a
                  world, or set a course from the discovery log.
                </p>
              )}
            </div>

            {/* Full screen, lite mode, the first / third person
                toggle, time warp, and volume live ONLY here, in the
                menu's FLIGHT DECK — they were removed from the flight
                screen so the view stays clean while flying. (The
                discovery log has its own section at the top of the
                menu.) */}
            <div className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">FLIGHT DECK</div>
              <button
                type="button"
                aria-label={isFullscreen ? "Exit full screen" : "Go full screen"}
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
                className="mt-2 w-full border border-[#22314d] px-4 py-3 text-left font-mono text-[13px] tracking-widest text-[#eef2ff]"
              >
                ⛶ {isFullscreen ? "EXIT FULL SCREEN" : "FULL SCREEN"}
              </button>
              {/* Lite mode: for a slow classroom board that steps
                  frame by frame. It changes nothing but the
                  resolution the 3D view is drawn at (and the scene
                  target's anti-aliasing samples) — same game, same
                  flight, same controls — so the board's GPU has
                  far fewer pixels to push each frame. */}
              <button
                type="button"
                aria-label={
                  liteMode
                    ? "Lite mode on — tap to turn it off"
                    : "Lite mode off — tap to turn it on for a slow board"
                }
                aria-pressed={liteMode}
                onClick={() => {
                  const next = !liteMode;
                  setLiteModeState(next);
                  eng()?.setLiteMode(next);
                }}
                className={`mt-2 w-full border px-4 py-3 text-left font-mono text-[13px] tracking-widest ${
                  liteMode
                    ? "border-[#6fd8e7] bg-[#6fd8e7] font-bold text-[#04060d]"
                    : "border-[#22314d] text-[#eef2ff]"
                }`}
              >
                {liteMode ? "▣ LITE MODE — ON" : "▢ LITE MODE — OFF"}
              </button>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#8fa3bf]">
                For a slow classroom board: the same game drawn at a lower resolution
                so it can keep up. Flight, worlds and controls don't change.
              </p>
              {/* First / third person: one tap sits you in the
                  cockpit, the next puts you back behind the shuttle.
                  It names the view you ARE in, like the STEER/LOOK
                  button names its mode — or, before the first start,
                  the pending camera you have chosen on the start
                  card, which this button then flips (menuViewMode).
                  It used to sit under the corner map on the flight
                  screen; the player asked for it here in the FLIGHT
                  DECK instead. */}
              <button
                type="button"
                aria-label={
                  menuViewMode === "first"
                    ? "Cockpit view on — tap to switch to third person chase view"
                    : "Chase view on — tap to switch to first person cockpit view"
                }
                aria-pressed={menuViewMode === "first"}
                onClick={toggleMenuViewMode}
                className={`mt-2 w-full border px-4 py-3 text-left font-mono text-[13px] tracking-widest ${
                  menuViewMode === "first"
                    ? "border-[#6fd8e7] bg-[#6fd8e7] font-bold text-[#04060d]"
                    : "border-[#22314d] text-[#eef2ff]"
                }`}
              >
                {menuViewMode === "first" ? "1ST PERSON — COCKPIT VIEW" : "3RD PERSON — CHASE VIEW"}
              </button>
              <div className="mt-3 flex items-center gap-3">
                <span className="font-mono text-[11px] tracking-widest text-[#8fa3bf]">TIME WARP</span>
                <div className="flex overflow-hidden border border-[#22314d] font-mono text-[12px]" role="group" aria-label="Time warp">
                  {WARP_STEPS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-label={w === 0 ? "Pause time" : `Time warp ${w}×`}
                      aria-pressed={warp === w}
                      onClick={() => {
                        setWarp(w);
                        eng()?.setTimeWarp(w);
                      }}
                      className={`px-3 py-2 ${warp === w ? "bg-[#6fd8e7] text-[#04060d]" : "text-[#8fa3bf]"}`}
                    >
                      {w === 0 ? "❚❚" : `${w}×`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="font-mono text-[11px] tracking-widest text-[#8fa3bf]">VOLUME</span>
                <input
                  type="range"
                  aria-label="Sound volume"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(volume * 100)}
                  onChange={(e) => {
                    const v = e.currentTarget.valueAsNumber / 100;
                    setVolumeState(v);
                    eng()?.setVolume(v);
                  }}
                  className="min-w-0 flex-1 accent-[#6fd8e7]"
                />
                <span className="w-10 text-right font-mono text-[12px] text-[#8fa3bf]">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>

            {/* The full briefing lives here in the menu, not on the
                home screen: the start card keeps only a short about
                and the Start button, so the first thing a player
                sees is the system itself, not a wall of text. The
                photo credits get their own page (the PHOTO CREDITS
                panel below), opened from the button here, so every
                photograph has room for its story. */}
            <div className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">ABOUT THIS GAME</div>
              <p className="mt-2 text-sm leading-relaxed text-[#c6d2e4]">
                The planets are out there in their real order, on compressed orbits — they won't wait in a line
                for you, and the system is huge: your shuttle is a speck next to even the
                Moon, from one planet the next is a tiny disc, and crossing the system
                takes real flying. Fly out, catch each world, and log what's unique about
                it. Scan or land to learn: scan any world from orbit for its facts,
                or — where landing is survivable — set down and walk to its
                discoveries on foot. The giants and Venus are scan-only. One
                drive, no drag in space — and a gravity anchor to stop you.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#c6d2e4]">
                Every sphere wears a real spacecraft photograph, from NASA, ESA
                and JAXA missions. Where no spacecraft has ever seen a
                hemisphere, the seen half is duplicated to fill it — and that
                world's credit says so plainly. Every photograph is credited,
                one by one, on its own page.
              </p>
              <button
                type="button"
                aria-label="Open photo credits"
                onClick={() => {
                  setMenuOpen(false);
                  setCreditsOpen(true);
                }}
                className="mt-3 w-full border border-[#22314d] px-4 py-3 text-left font-mono text-[13px] tracking-widest text-[#eef2ff]"
              >
                🖼 PHOTO CREDITS — EVERY PHOTO, EXPLAINED
              </button>
            </div>

            <div className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">CONTROLS — HOW TO FLY</div>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[#c6d2e4]">
                <li>· LEFT STICK / W S — thrust forward and back</li>
                <li>· DRAG or RIGHT STICK — steer (STEER mode) or look around (LOOK mode); tap the round button bottom right to switch — the same choice works in the cockpit (1ST PERSON) too</li>
                <li>· ANCHOR — it's a gravity anchor: hold it and it kills your speed; the VELOCITY readout (top center) shows it falling to zero</li>
                <li>· VELOCITY (top center, between the map and the menu) — if it isn't 0.0 you're drifting: there's no drag in space, so hold ANCHOR until it reads ANCHORED</li>
                <li>· No drag in space: you coast until you drop the anchor</li>
                <li>· TAP THE MAP (top left) — swing the whole system in 3D, pick a target, and zoom right in on any world, not just the Sun</li>
                <li>· 1ST / 3RD PERSON (in the menu's FLIGHT DECK) — tap it to sit in the cockpit and fly from the pilot's seat, tap again for the chase view behind the shuttle</li>
                <li>· Get close to any world — planet or moon — then ◎ ORBIT: the shuttle matches its speed and circles it. Scan or land to learn: ◎ SCAN logs a world's facts from orbit, ▼ LAND sets you down to walk to its discoveries</li>
                <li>· Entering orbit, you pick the tilt — FLAT (equatorial), TILTED, or POLAR — and the capture flies that plane: a polar lap runs straight over the poles, down one side and up the opposite one. Real satellites do fly near-polar paths, but this capture isn't copying any one real satellite's orbit</li>
                <li>· Or pick APPROACH TRAJECTORY in the same chooser to enter orbit along the line you flew in on — the capture keeps the plane of your approach instead of a preset tilt. The O key does that same approach capture straight away, with no chooser</li>
                <li>· SET COURSE (discovery log or map) marks a world with a pulsing ring and draws your course line on the corner map — or skip the flight: ⚡ WARP TO in the log jumps you straight there</li>
                <li>· SOUND — the engine hum and thruster burn are made live; the volume slider is in the FLIGHT DECK above</li>
                <li>· Time warp (in the menu's FLIGHT DECK) speeds up or pauses the planets' orbits</li>
              </ul>
            </div>

            <div className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">CONTROLS — ON FOOT</div>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[#c6d2e4]">
                <li>· LEFT STICK / WASD — walk · DRAG — look around</li>
                <li>· SPACE / JUMP — hop (floatier on small worlds) · RUN — hold to sprint</li>
                <li>· Keep holding RUN and slide your finger off it to steer while you run</li>
                <li>· Each discovery is marked by a light beam — most are the real landform itself, the mountain, canyon or crater; a few mark a story instead, like where a probe came down. The SURFACE MAP (upper right) shows where both sites and your shuttle are</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ---------- photo credits panel ---------- */}
      {creditsOpen && (
        <div className="absolute inset-0 z-10 overflow-y-auto bg-[#04060d]/97 px-4 pt-[calc(env(safe-area-inset-top,0px)+2rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pl-safe pr-safe">
          <div className="mx-auto max-w-lg">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">MISSION IMAGERY</div>
                <h2 className="mt-0.5 font-mono text-xl font-bold">PHOTO CREDITS</h2>
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#8fa3bf]">
                  Every world in this game wears a real spacecraft photograph — from
                  NASA, ESA and JAXA missions; no paintings, no artist's impressions.
                  Where a hemisphere has never been photographed, the seen half is
                  duplicated to fill it, and that world's entry below says so plainly.
                  Each one is credited below, with the story of the picture and a fact
                  or two about the place it shows. Everything else you
                  see — the painted stand-in each sphere wears while its photo loads, the
                  shuttle's brushed metal — the game generates itself.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo credits"
                onClick={() => setCreditsOpen(false)}
                className="border border-[#22314d] px-3 py-2 font-mono text-[13px] text-[#c6d2e4]"
              >
                ✕ CLOSE
              </button>
            </div>

            {CREDIT_GROUPS.map((group) => (
              <div key={group.source} className="mt-3 border border-[#22314d] bg-[#0b1220] px-4 py-3">
                <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">{group.source}</div>
                <p className="mt-2 text-sm leading-relaxed text-[#c6d2e4]">{group.intro}</p>
                {group.link && (
                  <a
                    href={group.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      // In the offline app's WebView a plain link can
                      // navigate the game itself away with no way
                      // back. Open externally; if the host refuses a
                      // new window, stay in the game.
                      e.preventDefault();
                      window.open(group.link!.href, "_blank", "noopener,noreferrer");
                    }}
                    className="mt-1.5 inline-block font-mono text-[11px] tracking-wider text-[#6fd8e7] underline"
                  >
                    {group.link.label}
                  </a>
                )}
                <div className="mt-3 space-y-3">
                  {group.items.map((item) => (
                    <div key={item.name}>
                      <div className="text-[15px] font-semibold text-[#eef2ff]">{item.name}</div>
                      <p className="mt-0.5 text-sm leading-relaxed text-[#c6d2e4]">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------- discovery log panel ---------- */}
      {logOpen && (
        <div className="absolute inset-0 z-10 overflow-y-auto bg-[#04060d]/97 px-4 pt-[calc(env(safe-area-inset-top,0px)+2rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] pl-safe pr-safe">
          <div className="mx-auto max-w-lg">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[11px] tracking-[0.25em] text-[#6fd8e7]">MISSION RECORD</div>
                <h2 className="mt-0.5 font-mono text-xl font-bold">DISCOVERY LOG</h2>
                <p className="mt-1 font-mono text-[12px] text-[#8fa3bf]">
                  {logged.size} OF {BODIES.length} BODIES · {foundDiscoveries} OF {totalDiscoveries} DISCOVERIES
                </p>
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#8fa3bf]">
                  ◎ SET COURSE marks a world: a pulsing ring circles it, and the corner map
                  draws your course line to it — then you fly there yourself. ⚡ WARP TO skips
                  the flight and puts you right in front of it.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close discovery log"
                onClick={closeLog}
                className="border border-[#22314d] px-3 py-2 font-mono text-[13px] text-[#c6d2e4]"
              >
                ✕ CLOSE
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {BODIES.map((b) => {
                const entry = logged.get(b.id);
                return (
                  <div key={b.id} className="border border-[#22314d] bg-[#0b1220] px-4 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-base font-semibold">
                        <span
                          className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle"
                          style={{ backgroundColor: `#${b.color.toString(16).padStart(6, "0")}` }}
                        />
                        {b.name}
                        <span className="ml-2 font-mono text-[10px] tracking-widest text-[#8fa3bf]">
                          {b.kind === "moon"
                            ? `MOON OF ${b.parent?.toUpperCase()}`
                            : b.kind === "dwarf"
                              ? "DWARF PLANET"
                              : b.kind === "protoplanet"
                                ? "PROTOPLANET"
                                : b.kind === "asteroid"
                                  ? "ASTEROID"
                                  : b.kind === "comet"
                                    ? "COMET"
                                    : "PLANET"}
                        </span>
                      </div>
                      <div className="shrink-0 font-mono text-[11px] tracking-widest">
                        {entry ? (
                          <span className="text-[#6fd8e7]">{entry.method === "landed" ? "▽ LANDED" : "◎ SCANNED"}</span>
                        ) : (
                          <span className="text-[#5f718c]">NOT VISITED</span>
                        )}
                      </div>
                    </div>
                    {entry ? (
                      <div className="mt-2 space-y-2">
                        {b.discoveries.map((d) => (
                          <div key={d.title}>
                            <div className="text-sm font-semibold text-[#ffd98a]">{d.title}</div>
                            <p className="text-sm leading-relaxed text-[#c6d2e4]">{d.text}</p>
                          </div>
                        ))}
                        <div className="font-mono text-[10px] text-[#5f718c]">
                          LOGGED {new Date(entry.discoveredAt).toLocaleDateString()}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-sm text-[#8fa3bf]">
                        {b.landable
                          ? "Scan or land to learn what's unique about this world."
                          : "Too hostile to land — get close and scan it from orbit."}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-label={`Set course for ${b.name}`}
                        onClick={() => {
                          pickTarget(b.id);
                          closeLog();
                          if (mode === "map") closeMap();
                        }}
                        className="border border-[#22314d] px-3 py-1.5 font-mono text-[11px] tracking-widest text-[#6fd8e7]"
                      >
                        ◎ SET COURSE
                      </button>
                      <button
                        type="button"
                        aria-label={`Warp to ${b.name}`}
                        onClick={() => {
                          doWarp(b.id);
                          closeLog();
                        }}
                        className="border border-[#f2b544]/70 px-3 py-1.5 font-mono text-[11px] font-bold tracking-widest text-[#f2b544]"
                      >
                        ⚡ WARP TO
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                aria-label="Return to Earth"
                onClick={() => {
                  eng()?.returnToEarth();
                  eng()?.setTargetById(null);
                  setTarget(null);
                  setSurfaceBody(null);
                  setFoundCard(null);
                  setMode("flight");
                  closeLog();
                }}
                className="border border-[#22314d] px-4 py-2.5 font-mono text-[12px] tracking-widest text-[#c6d2e4]"
              >
                ⌂ RETURN TO EARTH
              </button>
              {confirmReset ? (
                <button
                  type="button"
                  aria-label="Confirm reset of discovery log"
                  onClick={() => reset.mutate()}
                  className="bg-[#b3402e] px-4 py-2.5 font-mono text-[12px] font-bold tracking-widest text-white"
                >
                  TAP AGAIN — ERASE ALL {logged.size} ENTRIES
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Reset discovery log"
                  onClick={() => setConfirmReset(true)}
                  className="border border-[#22314d] px-4 py-2.5 font-mono text-[12px] tracking-widest text-[#8fa3bf]"
                >
                  RESET LOG
                </button>
              )}
            </div>
            <p className="mt-4 font-mono text-[10px] leading-relaxed tracking-wider text-[#5f718c]">
              ORBITS: REAL ORDER, LAYOUT AND DIRECTIONS; DISTANCES, SIZES AND SPEEDS
              COMPRESSED SO THE WHOLE SYSTEM FITS ONE MAP. THE SUN IS DRAWN THE SAME
              SIZE AS JUPITER. TIME WARP CHANGES HOW FAST THE PLANETS TRAVEL.
            </p>
          </div>
        </div>
      )}

      {/* ---------- error banner ---------- */}
      {errorMsg && (
        <div className="absolute inset-x-0 top-24 flex justify-center px-4 pl-safe pr-safe">
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setErrorMsg(null)}
            className="max-w-md border border-[#b3402e] bg-[#2a0f0a]/95 px-4 py-2.5 text-left text-sm text-[#ffb4a2]"
          >
            {errorMsg} (tap to dismiss)
          </button>
        </div>
      )}

      <style>{`
        /* Generation Ship flight buttons: big circles in the bottom-right. */
        .ctl-round {
          position: absolute;
          bottom: calc(20px + env(safe-area-inset-bottom, 0px));
          width: 72px; height: 72px;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          border: 1px solid rgba(255,255,255,0.30);
          background: rgba(11,18,32,0.72);
          color: #eef2ff;
          font-family: ui-monospace, monospace;
          font-size: 13px; font-weight: 700; letter-spacing: 0.04em;
          touch-action: none;
          -webkit-user-select: none; user-select: none;
          z-index: 6;
          /* iPhone landscape hitbox fix (the Slope / Dash fix): with
             viewport-fit=cover the page extends into the notch /
             home-indicator insets, and in the WebView a button drawn
             inside an inset zone doesn't tap where it looks. Every
             edge-pinned control therefore stands off by the safe-area
             insets — margin here, *-safe padding on the bars and
             panels — so the visible button and its hitbox coincide. */
          margin-right: env(safe-area-inset-right, 0px);
        }
        .ctl-round:active { background: #6fd8e7; color: #04060d; }

        /* Prompt stacks (surface discovery card) float
           just above the round buttons: button height + gap. */
        .hud-stack { bottom: calc(104px + env(safe-area-inset-bottom, 0px)); }

        /* The flight prompt box wraps onto its own full-width row
           under the mini-map / velocity row (the top bar wraps), so
           it needs no positioning of its own in the base layout —
           the row gives it the whole screen width in portrait.
           Short landscape lifts it out of the flow instead: see
           .hud-prompt-row in the media query below. */

        /* Portrait packing: the box's one line is ALL buttons now
           (the header moved under the MENU button), so the buttons
           share that line EVENLY — equal flex shares, Tetris-style,
           no ragged gaps — and the box stands a single button-row
           tall, ending at the mini-map's bottom line. Each button's
           label stays on ONE line inside its share (nowrap, tighter
           side padding): a squeezed share used to snap "▼ LAND"
           onto two lines and grow the whole box past the map's
           bottom edge. The labels themselves shrank to fit the
           shares — "◎ ORBIT" for the orbit button (the header
           names the body), no ⓘ glyph on ABOUT — and Saturn's
           Titan course-setter moved into the ABOUT dropdown, so
           no resting button needs a second row. Landscape undoes
           the flex in the media query below: there the buttons
           keep their natural widths on the header's own line. */
        .prompt-btns > button {
          flex: 1 1 0;
          text-align: center;
          white-space: nowrap;
          padding-left: 6px;
          padding-right: 6px;
          /* Tames the buttons' own tracking-widest: at portrait
             width the letter-spacing alone was enough to push
             the third button onto a second row. */
          letter-spacing: 0.02em;
        }

        /* The range header exists twice in the DOM: one copy under
           the MENU button (.prompt-header-menu), one inside the
           prompt box (.prompt-header-inline). The base layout
           shows the under-MENU copy, so the in-box copy hides
           here; the short-landscape media query below flips which
           one shows, because there the box rides up beside the
           mini-map and its one line carries the header with the
           buttons. Portrait phones hide the under-MENU copy (the
           approach buttons stack there instead), every horizontal
           layout hides it too (the state already reads in the
           velocity and prompt boxes, and the box shrank the MENU
           button), so in practice the under-MENU copy only ever
           shows on a big portrait screen. */
        .prompt-header-inline { display: none; }

        /* The approach buttons also live in a stack under the
           MENU button (.prompt-btns-menu), but that stack stays
           hidden in the base layout: landscape and desktop keep
           the buttons in the prompt box's row. The portrait media
           query at the end of this sheet flips all three for
           portrait phones. */
        .prompt-btns-menu { display: none; }

        /* The velocity readout is ONE line on every screen (the
           player's ask, Dec 8): the label, the headline number,
           the state word and the Sun block all sit side by side —
           the shape the classroom board has always shown. This
           used to be a desktop-landscape-only treatment: everywhere
           else the pieces stacked in a column, and on the player's
           iPhone (short landscape) the stack ran so tall that the
           Sun number slid down behind the prompt box and was lost.
           Making the line the BASE layout — nowrap, with the
           passes below only changing how big the pieces are, never
           the shape — keeps the box identical on the board, the
           desktop, the phone browser and the app's WebView (the
           layout keys off viewport size and orientation only,
           which a WebView reports the same way). The compact
           landscape passes size the pieces so the whole line,
           labels included, fits phone widths; wrapping survives
           only where no size could hold the line — a portrait
           phone's narrow column and mid-width windows — and there
           it wraps between whole pieces, never mid-piece: the
           number and the Sun number never break. */
        .hud-velocity {
          display: flex;
          flex-wrap: nowrap;
          align-items: baseline;
          justify-content: center;
          column-gap: 16px;
          row-gap: 2px;
        }
        .hud-velocity .vel-main {
          display: flex;
          flex-wrap: nowrap;
          align-items: baseline;
          justify-content: center;
          column-gap: 10px;
          row-gap: 2px;
        }
        .hud-velocity .vel-num { white-space: nowrap; }
        .hud-velocity .vel-sun {
          display: flex;
          align-items: baseline;
          gap: 8px;
          border-left: 1px solid #22314d;
          padding-left: 16px;
        }
        .hud-velocity .vel-sun-num { white-space: nowrap; }

        /* The surface status bar is flush with the top edge, so its
           text needs the notch clearance in its own top padding:
           the bar's background runs to the very top of the screen
           and the readout sits below the safe-area inset. (This
           unlayered rule beats the Tailwind py-2 top padding.) */
        .surface-banner { padding-top: calc(8px + env(safe-area-inset-top, 0px)); }

        /* The surface map hangs at the upper right under the top
           band; like the round buttons it stands off the right
           safe-area inset so it never tucks under a notch. */
        .surface-map { margin-right: env(safe-area-inset-right, 0px); }

        /* The cockpit frame (first person): a dashboard sill along
           the bottom of the view with a lit centre line, and canopy
           struts rising at the lower corners — the inside of the
           shuttle around the pilot's view. It sits under the round
           flight buttons (z 5 vs their 6) and never takes a touch. */
        .cockpit-overlay { z-index: 5; }
        .cockpit-dash {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          bottom: 0;
          width: min(600px, 82%);
          height: 60px;
          background: linear-gradient(to top, rgba(3,6,12,0.94) 30%, rgba(10,17,30,0.82) 72%, rgba(10,17,30,0));
          border-top: 2px solid rgba(111,216,231,0.28);
          border-top-left-radius: 50% 100%;
          border-top-right-radius: 50% 100%;
        }
        .cockpit-dash-line {
          width: 128px; height: 3px;
          margin: 15px auto 0;
          background: #6fd8e7;
          box-shadow: 0 0 10px rgba(111,216,231,0.8), 0 0 26px rgba(111,216,231,0.4);
          opacity: 0.85;
        }
        .cockpit-strut {
          position: absolute;
          bottom: 34px;
          width: 16px; height: 36%;
          background: linear-gradient(to top, rgba(3,6,12,0.88), rgba(3,6,12,0));
          border-radius: 8px;
        }
        .cockpit-strut-l { left: 4.5%; transform: rotate(16deg); transform-origin: bottom center; }
        .cockpit-strut-r { right: 4.5%; transform: rotate(-16deg); transform-origin: bottom center; }

        /* Big screens — a desktop monitor or the classroom board,
           where the display sits in one fixed shape all day: the
           velocity box flexes wide there, and its three stacked
           lines left most of the box empty (the player's note from
           the board). On a big screen the readout lays out side by
           side instead — the headline number's group on the left,
           the Sun-relative speed beside it while an orbit is held —
           with every line a step larger, so the box reads as
           filled. The side-by-side shape itself is now the base
           layout at every size (see .hud-velocity above, Dec 8);
           this pass only steps the sizes up and widens the gaps.
           The short-landscape pass below comes later in this
           sheet and still wins wherever it applies. */
        @media (min-width: 900px) and (min-height: 600px) {
          .hud-velocity {
            align-items: center;
            column-gap: 30px;
            row-gap: 4px;
            padding: 10px 20px;
          }
          .hud-velocity .vel-label { font-size: 12px; }
          .hud-velocity .vel-num { font-size: 30px; }
          .hud-velocity .vel-state { font-size: 12px; }
          .hud-velocity .vel-sun {
            border-left: 1px solid #22314d;
            padding-left: 30px;
          }
          .hud-velocity .vel-sun-label { font-size: 12px; }
          .hud-velocity .vel-sun-num { font-size: 22px; }
          /* Stagger: the player doesn't want the HUD boxes' edges
             all lined up flush like a spreadsheet. On the big
             screen the mini-map drops a step below the velocity
             box's top line (so their top and bottom edges no
             longer coincide), the prompt box steps in from the
             left edge it used to share with the velocity box, and
             the range header steps in from the right edge it used
             to share with the MENU button above it. Each box
             keeps its place in the layout — only the shared
             edges break. PORTRAIT only in effect: the landscape
             pass below undoes all three offsets, because in the
             wide shape the player wants the top boxes back on a
             common line. */
          .hud-minimap { transform: translateY(10px); }
          .prompt-box { margin-left: 26px; }
          .prompt-header-menu { margin-right: 20px; }
        }

        /* Desktop landscape — the classroom board in its wide
           shape: the velocity box flexes very wide there, and its
           three stacked lines (the REL. TO label, the number, the
           DRIFTING / ANCHORED state) left most of that width
           empty. In landscape EVERYTHING in the box rides on ONE
           line (the player's ask, Dec 7): the headline
           group baseline-aligned so the big number sits naturally
           between its label and the state word, and the Sun block
           beside it flattened onto the same line too — its label
           and number side by side behind the divider, not stacked
           — so the whole readout fills the box across rather than
           down. The row may still wrap on a merely-wide window (a
           long state word beside the Sun block), but on a board
           everything fits on the one line. Since Dec 8 the one
           line is the base layout on every screen (see
           .hud-velocity above); this pass only widens the gaps a
           step and pins every piece to one line of its own, so on
           the board nothing ever breaks mid-piece.
           The same landscape pass lines the top boxes up on a
           common line (the player's ask, Dec 7): the stagger
           above is a portrait-board treatment, so here the
           mini-map's drop, the prompt box's step in from the left
           and the range header's step in from the right are all
           undone — in the wide shape the top boxes share one top
           line and one pair of side lines, straight across. */
        @media (orientation: landscape) and (min-width: 900px) and (min-height: 600px) {
          .hud-velocity .vel-main {
            column-gap: 18px;
          }
          .hud-velocity .vel-label { white-space: nowrap; }
          .hud-velocity .vel-num { white-space: nowrap; }
          .hud-velocity .vel-sun {
            gap: 12px;
          }
          .hud-velocity .vel-sun-label { white-space: nowrap; }
          .hud-velocity .vel-sun-num { white-space: nowrap; }
          .hud-minimap { transform: none; }
          .prompt-box { margin-left: 0; }
          .prompt-header-menu { margin-right: 0; }
        }

        /* Compact landscape — phone-width landscape windows (the
           player's iPhone, in the browser and in the app's WebView
           alike) and small desktop landscape windows: the whole
           board line still rides side by side, labels included,
           sized down until it fits. Two steps: under 900px wide
           the pieces step down once; under 810px (an iPhone mini
           or SE on its side) they step down again and the labels'
           letter-spacing closes up, which is what buys the last
           of the room. The short-landscape pass below still
           slims the box's padding for short screens. */
        @media (orientation: landscape) and (max-width: 899px) {
          .hud-velocity { column-gap: 10px; }
          .hud-velocity .vel-main { column-gap: 7px; }
          .hud-velocity .vel-label { font-size: 8px; letter-spacing: 0.05em; }
          .hud-velocity .vel-num { font-size: 14px; }
          .hud-velocity .vel-sun { gap: 6px; padding-left: 10px; }
          .hud-velocity .vel-sun-label { font-size: 8px; letter-spacing: 0.05em; }
          .hud-velocity .vel-sun-num { font-size: 12px; }
        }
        @media (orientation: landscape) and (max-width: 810px) {
          .hud-velocity { column-gap: 8px; }
          .hud-velocity .vel-main { column-gap: 6px; }
          .hud-velocity .vel-label { font-size: 7px; letter-spacing: 0; }
          .hud-velocity .vel-num { font-size: 13px; }
          .hud-velocity .vel-state { font-size: 8px; }
          .hud-velocity .vel-sun { gap: 5px; padding-left: 8px; }
          .hud-velocity .vel-sun-label { font-size: 7px; letter-spacing: 0; }
          .hud-velocity .vel-sun-num { font-size: 11px; }
        }

        /* Mid-width big screens (900–1199px): the stepped-up type
           in the big-screen pass is sized for a board, and at
           these widths the full line at that size is wider than
           the box the map and MENU button leave it — so here,
           alone among the wide layouts, the row may wrap between
           its whole pieces rather than spill. From 1200px up the
           line always fits and never wraps. */
        @media (min-width: 900px) and (max-width: 1199px) {
          .hud-velocity { flex-wrap: wrap; }
          .hud-velocity .vel-main { flex-wrap: wrap; }
        }

        /* Every other horizontal layout — the desktop and the
           Promethean board in their in-flow top band, and any
           landscape window the passes either side of this one
           don't cover — gets the same two treatments the player
           asked for in horizontal mode. The ☰ MENU button fills
           its corner to the velocity box's height: the right
           stack stretches to the top row's height (the velocity
           box keeps its own size) and the button grows to fill
           the stack. The range header under the button is
           retired in horizontal too (the player's ask, matching
           portrait): the orbit / landing-range state already
           reads in the velocity box and the prompt box, and the
           header box only shrank the MENU button when it
           appeared — so the button is alone in the stack and
           takes the velocity box's whole height in every state.
           And the prompt box centres on its full-width line, in
           every state: the lone ◎ ORBIT button and the
           LAND / RELEASE / ABOUT line alike. This pass sits
           after the desktop-landscape pass so its auto margins
           win over that pass's margin-left: 0 (and over the
           big-screen stagger further up); the short-landscape
           pass below repositions the row outright and centres
           the box itself. Portrait keeps its own pass at the
           end of this sheet. */
        @media (orientation: landscape) {
          .hud-right-stack { align-self: stretch; }
          .hud-menu-btn {
            flex: 1 1 auto;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .prompt-header-menu { display: none; }
          .prompt-box { margin-left: auto; margin-right: auto; }
        }

        /* Short landscape screens — a phone on its side is only
           ~360–430px tall. At full size the HUD spends that height
           like a portrait screen (104px mini-map, a three-line
           velocity box, 72px buttons, stacks floating 104px up) and
           the flight view is squashed into the slit left between
           them: everything reads crunched and flattened. This pass
           shrinks the chrome, not the world — smaller map and
           buttons, the velocity box down to one line (number,
           state word and Sun number side by side), tighter stacks
           — so the view gets its height back.
           Portrait and tall screens are untouched. */
        @media (orientation: landscape) and (max-height: 500px) {
          .hud-topbar { top: 12px; }
          .hud-minimap { width: 92px; }
          .hud-minimap button { width: 92px; height: 92px; }
          /* …but the view toggle under the map is NOT the map: it
             keeps its little pill height under the shrunk map. */
          .hud-minimap .hud-view-toggle {
            width: 92px; height: auto; min-height: 26px;
            font-size: 9px; letter-spacing: 0.03em;
            padding: 4px 2px; margin-top: 4px;
            white-space: nowrap;
          }
          .cockpit-dash { height: 38px; }
          .cockpit-dash-line { margin-top: 9px; }
          .cockpit-strut { height: 28%; bottom: 22px; }
          .hud-velocity { padding-top: 4px; padding-bottom: 4px; column-gap: 10px; }
          /* Short landscape rides the same ONE line as every
             other screen (Dec 8) — every piece the board shows,
             labels included, side by side; the compact landscape
             passes above size the pieces to the phone's width.
             One line also keeps the box a single line tall, so
             the Sun number can no longer slide down behind the
             prompt box the way the old stacked box let it. */
          .hud-velocity .vel-main { column-gap: 8px; }
          .hud-velocity .vel-num { font-size: 14px; }
          .hud-velocity .vel-sun { padding-left: 10px; }
          .ctl-round {
            width: 56px; height: 56px;
            font-size: 11px;
            bottom: calc(12px + env(safe-area-inset-bottom, 0px));
          }
          .ctl-second { right: 80px; }
          .hud-stack { bottom: calc(76px + env(safe-area-inset-bottom, 0px)); }
          /* Landscape: the prompt box leaves the flow and sits in
             the band directly under the velocity readout — its
             top edge at the bar's 12px offset plus the one-line
             velocity box's ~34px (36px from the bar's own top
             edge, plus the top safe-area inset the bar's content
             clears). The band used to start right of the shrunk
             mini-map; it now spans the full width and centres the
             box on the screen (see the rule). One box there holds
             everything, so the single line is all the height the
             prompts spend. */
          .hud-prompt-row {
            position: absolute;
            top: calc(36px + env(safe-area-inset-top, 0px));
            /* The band spans the full width now and the box
               centres in the middle of the screen on its line
               (the player's ask) — whichever state the box is in:
               the lone ◎ ORBIT button or the LAND /
               RELEASE / ABOUT line. It sits below the velocity
               readout, clear of the shrunk map beside it on all
               but the narrowest screens. */
            left: 0;
            right: env(safe-area-inset-right, 0px);
            width: auto;
            display: flex;
            justify-content: center;
          }
          /* Horizontal: the ☰ MENU button fills its corner the
             same way it does in portrait — the right stack
             stretches to the top row's height (the slimmed
             velocity box beside it, which keeps its own size) and
             the button grows to fill the stack, its label
             centred. In this pass the range header rides inside
             the prompt box, so the button is alone in the stack
             and takes the velocity box's whole height. */
          .hud-right-stack { align-self: stretch; }
          .hud-menu-btn {
            flex: 1 1 auto;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          /* Landscape: the buttons ride on the SAME line as the
             header text instead of dropping to a second row — the
             box becomes one wrapping row, so "IN LANDING RANGE
             Earth ◎ IN ORBIT" and LAND / RELEASE / ABOUT sit side
             by side and the box spends a single line of height.
             The ABOUT dropdown box and the different-body orbit
             line (.prompt-wide) still take their own full-width
             rows underneath when they appear. The buttons slim a
             step so the shared line stays compact. */
          .prompt-box {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            column-gap: 10px;
            row-gap: 6px;
            /* The box hugs its contents instead of stretching the
               band's full width: when the only thing in it is the
               lone ◎ ENTER ORBIT button, a full-width box left a
               big empty bordered rectangle to the button's right.
               fit-content sizes the box to its widest line (the
               header + buttons row when the approach section is
               showing), still capped by the max-w-xl utility and
               by the band itself, wrapping as before when a line
               doesn't fit. */
            width: fit-content;
          }
          .prompt-box > div { margin-top: 0; }
          .prompt-box > .prompt-wide { flex-basis: 100%; }
          .prompt-box button { padding-top: 6px; padding-bottom: 6px; }
          /* Landscape flips the header copies: the one inside the
             box shows on its single line; the under-MENU copy
             hides (the box's band would run into it). */
          .prompt-header-menu { display: none; }
          .prompt-header-inline { display: flex; }
          /* On the shared landscape line the buttons keep their
             natural widths — the portrait even-fill would stretch
             them across the whole band. */
          .prompt-btns > button { flex: 0 0 auto; }
          .map-desc { display: none; }
          .start-card { max-width: 620px; padding: 14px 18px; }
          .surface-banner { padding-top: calc(6px + env(safe-area-inset-top, 0px)); padding-bottom: 6px; }
          /* Landscape: the surface map shrinks like the flight
             mini-map, so the upper right spends less of the short
             screen. The canvas scales down; its drawing is a plan
             view, so it stays legible. */
          .surface-map canvas { width: 92px; height: 92px; }
        }

        /* Portrait phones — the layout in the player's screenshot:
           the range header box under the ☰ MENU button is retired
           (being in landing range is already understood from the
           velocity box reading MATCHED — ORBITING and the LAND
           button being there), and the approach buttons move up
           into its place as a stack under the MENU button. The
           prompt box's own button row hides, and the box itself
           hides whenever it would be left empty (the
           .prompt-box-bare class) — it still appears for the
           ABOUT dropdown, the different-body orbit line, and the
           ORBIT prompt. Wide and landscape screens are
           untouched: this pass needs BOTH portrait orientation
           and a phone-narrow width, so the desktop top band and
           the short-landscape band above keep their header and
           their in-box button row exactly as they were. */
        @media (orientation: portrait) and (max-width: 899px) {
          /* Portrait phones are the one layout where the velocity
             line cannot ride side by side: the box shares its row
             with the mini-map and the MENU column and ends up
             narrower than any readable size for the full line.
             There the pieces wrap between whole pieces inside the
             box (the base layout is nowrap everywhere else); the
             numbers themselves still never break. */
          .hud-velocity { flex-wrap: wrap; }
          .hud-velocity .vel-main { flex-wrap: wrap; }
          .hud-velocity .vel-sun { flex-wrap: wrap; }
          .prompt-header-menu { display: none; }
          /* The ☰ MENU button fills its corner here (the player's
             ask): at its natural size it was a short strip at the
             top of the right-hand column while the velocity box
             beside it ran much taller, leaving the corner under
             it empty. So in portrait the right stack stretches to
             the top row's height — the height of the velocity box
             beside it, which keeps its own size — and stretches
             its children to the column's width, and the MENU
             button grows to take whatever height the stack leaves
             it above the approach buttons, a step larger, with
             its label centred in the filled space. When the
             approach buttons are away the button takes the whole
             column height on its own. (Horizontal layouts fill
             the button the same way — see the landscape passes
             above.) */
          .hud-right-stack { align-self: stretch; align-items: stretch; }
          .hud-menu-btn {
            flex: 1 1 auto;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            padding: 10px 18px;
          }
          .prompt-btns-menu { display: flex; }
          .prompt-btns-menu > button {
            padding-top: 5px;
            padding-bottom: 5px;
            text-align: center;
          }
          .prompt-box .prompt-btns { display: none; }
          .prompt-box.prompt-box-bare { display: none; }
        }
      `}</style>
    </div>
  );
}
