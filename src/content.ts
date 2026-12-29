// All site copy and data in one place. Numbers are commit-verified -
// extracted from GitHub history.

// Single source of truth for baked stats: the same JSON the scheduled
// workflow updates and the client fetches live at runtime.
import baked from "../public/stats.json" with { type: "json" };

export type Identity = {
  greeting: string;
  name: string;
  role: string;
  pitch: string;
  location: string;
  availability: string;
  contactNote: string;
  email: string;
  github: string;
  githubHandle: string;
  telegramHandle: string;
  discordHandle: string;
  linkedin?: string;
  // Not rendered as a contact route - it exists for the JSON-LD `sameAs`, which
  // is how an entity-resolution system learns that these profiles are one
  // person. Verified against the @chainvibe/components maintainer record.
  npmProfile?: string;
  cvUrl?: string;
  siteRepo: string;
};

// Ordered as rendered in the contact section. `icon` keys map to the inline
// SVGs in Contact.tsx; Discord has no public per-username profile URL, so it
// carries a handle to copy instead of an href.
// `accent` marks the two links that carry the most weight for a reader who came
// here to hire: the code and the CV. Contact.tsx renders them as a second,
// highlighted row rather than letting them blend into the handles above.
export type ContactLink = {
  icon: "telegram" | "discord" | "linkedin" | "email" | "github" | "cv";
  label: string;
  value: string;
  href?: string;
  copy?: string;
  accent?: boolean;
};

export const identity: Identity = {
  greeting: "hey, I’m",
  name: "Marcin Ciarka",
  role: "Senior Web3 Full-Stack Engineer",
  pitch:
    "Ten years building for the web, four of them in production DeFi. I take systems from an empty repository to production, then keep them running.",
  location: "Poland · remote (CET)",
  availability:
    "Open to senior and founding-engineer roles - Web3, full-stack, product engineering",
  contactNote:
    "Any of these reach me directly. Email is best if you're sending something with an attachment.",
  email: "cv@plamka.net",
  github: "https://github.com/marcinciarka",
  githubHandle: "marcinciarka",
  telegramHandle: "marcinciarka",
  discordHandle: "marcinciarka",
  linkedin: "https://www.linkedin.com/in/marcin-ciarka-942405147/",
  npmProfile: "https://www.npmjs.com/~marcinciarka",
  cvUrl: "/marcin_ciarka_cv.pdf",
  siteRepo: "https://github.com/marcinciarka/ciarka.pl",
};

export const contactLinks: ContactLink[] = [
  {
    icon: "telegram",
    label: "Telegram",
    value: `@${identity.telegramHandle}`,
    href: `https://t.me/${identity.telegramHandle}`,
  },
  {
    icon: "discord",
    label: "Discord",
    value: identity.discordHandle,
    copy: identity.discordHandle,
  },
  {
    icon: "linkedin",
    label: "LinkedIn",
    value: "marcin-ciarka",
    href: identity.linkedin,
  },
  {
    icon: "email",
    label: "Email",
    value: identity.email,
    href: `mailto:${identity.email}`,
  },
  {
    icon: "github",
    label: "GitHub",
    value: identity.githubHandle,
    href: identity.github,
    accent: true,
  },
  {
    icon: "cv",
    label: "View CV",
    value: "marcin_ciarka_cv.pdf",
    href: identity.cvUrl,
    accent: true,
  },
];

export const contactCopied = "copied";

// Baked fallback for the live stats.json (refreshed by the deploy build).
// Derived from the same public/stats.json the client fetches at runtime -
// no hand-maintained duplicate numbers.
export const bakedStats = baked;

export type Showcase = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  tech: string[];
  // Optional because the aurora's demo lives on this same page (a modal) -
  // there is nowhere else to link out to.
  liveUrl?: string;
  repoUrl?: string;
  npm?: { pkg: string; url: string };
  // "archived": the product behind it was wound down, so the card points at
  // the recording rather than a link that no longer shows the work.
  status: "live" | "source-only" | "in-progress" | "archived";
  // Shown in place of the live link on an archived showcase.
  note?: string;
  recording?: string;
  // Required alongside `recording`, not optional in practice (content.test.ts
  // enforces the pair): the card shows this frame and only fetches the video
  // once the reader opens the player. Without it Safari renders an empty card,
  // because WebKit decodes no frame at preload="metadata". Regenerate with
  // `npm run posters`.
  poster?: string;
  // A still, not a video: the NFT is one frame, and the hero already
  // animates the same shader - a recording here would just repeat it.
  // Rendered at 800x600 (4:3); imageAlt is required alongside it
  // (content.test.ts enforces the pair).
  image?: string;
  imageAlt?: string;
  // Site path of a static case study page, linked from the card.
  caseStudyUrl?: string;
  // Discriminates the entry whose call-to-action opens an in-page modal
  // instead of following liveUrl out to another site.
  kind?: "aurora";
};

export const showcases: Showcase[] = [
  {
    id: "jaksietumieszka",
    name: "Jak się tu mieszka?",
    tagline: "What living at any address in seven Polish cities is like",
    description:
      "Pick any spot in seven Polish cities and get a plain-language report on what living there is like. The facts are spread over many public portals, so the site keeps its own copies of that public data, and a typical report needs no outside request. I designed it and run it alone, and I used AI coding agents for much of the implementation.",
    highlights: [
      "A typical report takes under a second, with no outside request",
      "Walking times follow the street network",
      "Every score is simple arithmetic, and rules write the verdict",
      "First version in 8 days, now in Polish, English and Ukrainian",
    ],
    tech: [
      "TypeScript",
      "React",
      "MapLibre GL",
      "Node.js",
      "Fastify",
      "SQLite",
      "Docker",
    ],
    liveUrl: "https://jaksietumieszka.pl/",
    image: "/case-studies/jaksietumieszka/still.webp",
    imageAlt:
      "A map of Warsaw covered in a colour grid, blue where living conditions score well and red where they score poorly. A side panel ranks districts, with Śródmieście first at 79, then Ochota at 74 and Wola at 71.",
    caseStudyUrl: "/jaksietumieszka/",
    status: "live",
  },
  {
    id: "aurora",
    kind: "aurora",
    name: "Aurora, on-chain",
    tagline: "A generative sky that lives in contract storage",
    description:
      "The shader behind this page's hero, minted as an ERC-721 on Base. Every visitor gets a different sky from a seeded noise field, and the one you're looking at can be captured and written into the contract as bytes - the image is in storage, not on IPFS behind a metadata server.",
    highlights: [
      "Every visitor gets a different seeded sky",
      "Snapshot written on-chain as WebP under 16 kB - no IPFS",
      "One sky per seed, one mint per wallet, enforced in the contract",
      "Live gas estimate priced off the Chainlink ETH/USD feed",
      "My design; AI agents wrote the Solidity contract and the GLSL shader",
    ],
    // Doubles as the "knowsAbout" skill list, so only what Marcin writes himself.
    tech: ["TypeScript", "viem", "Base"],
    image: "/aurora-still.webp",
    imageAlt:
      "A generative aurora sky captured from the Aurora, on-chain shader",
    caseStudyUrl: "/aurora/",
    status: "live",
  },
  {
    id: "supersmooth",
    name: "Supersmooth",
    tagline: "A self-custodial DeFi app I co-founded",
    description:
      "An all-in-one, self-custodial DeFi app: earn, borrow, multiply, loop yields and trade perps, and each user gets their own Safe smart account. I co-founded it.",
    highlights: [
      "Separate staging environment, seeded from production data: indexer backfill ~60 h to ~20 min",
      "Unit tests split across five parallel runners: ~15 min to ~4",
      "Market-data pipeline measured before rebuilding: 6,204 to 1,206 RPC requests per run",
      "Read-only MCP server so AI agents can see rates, portfolios and risk",
    ],
    tech: ["TypeScript", "Next.js", "PostgreSQL", "Ponder", "viem", "Render"],
    liveUrl: "https://supersmooth.fi/",
    status: "live",
  },
  {
    id: "chainvibe",
    name: "ChainVibe",
    tagline: "Multi-tenant on-chain event streaming",
    description:
      "A multi-tenant streaming server and the React package that consumes it. The Bun server watches on-chain events for each customer's config and fans them out over WebSocket and REST, so clients never hit RPC rate limits themselves.",
    highlights: [
      "Per-customer configs, master-key auth and an admin panel",
      "RPC failover and tx-hash dedupe on ingest",
      "Per-minute event counts flushed to Postgres, with Kysely migrations",
      "Published npm package: @chainvibe/components",
    ],
    tech: ["Bun", "viem", "WebSockets", "PostgreSQL", "React", "npm library"],
    liveUrl: "https://chainvi.be/",
    // repo is private - add repoUrl when/if it goes public
    npm: {
      pkg: "@chainvibe/components",
      url: "https://www.npmjs.com/package/@chainvibe/components",
    },
    status: "live",
    recording: "/recordings/chainvibe_web.mp4",
    poster: "/recordings/chainvibe_poster.webp",
  },
  {
    id: "summer-resonance",
    name: "Summer Resonance",
    tagline: "Live DeFi telemetry you can hear",
    description:
      "A real-time dashboard streaming deposit and withdraw events and TVL movement from the Lazy Summer Protocol - then mapping that telemetry to a generative Web Audio soundscape.",
    highlights: [
      "WebSocket event stream with keep-alive + broadcast (Bun server)",
      "TVL easing with BigNumber.js precision math",
      "GPU-accelerated WebGL animation, shader code written by AI",
      "Web Audio API synthesis driven by on-chain events",
    ],
    tech: ["Next.js", "TypeScript", "WebSockets", "Web Audio API"],
    liveUrl: "https://resonance.summer.fi/",
    // repo is private - add repoUrl when/if it goes public
    status: "archived",
    note: "Lazy Summer wound down in 2026, so the live stream is quiet. The recording shows it running on real traffic.",
    recording: "/recordings/resonance_web.mp4",
    poster: "/recordings/resonance_poster.webp",
  },
  {
    id: "optics",
    name: "Optics",
    tagline: "Shader experiments you can tune, link and export",
    description:
      "A small collection of WebGL shaders about light, with physical-looking controls: knobs that click as they turn, for the seed, the time and every setting, and metal keys to play and export. A link holds the whole state, so it opens the same picture for someone else.",
    highlights: [
      "Diffraction bends every wavelength of white light a little differently",
      "Kaleidoscope is an endless zoom that loops without a seam",
      "Afterglow reflects a setting sun or an eclipse in a mountain lake",
      "Filament sends light along ribbons of twisted glass fibres",
      "Crystal turns a polariser over a film of growing crystals",
      "Ringshine moves the sun around a ringed giant planet",
      "Strata bends coloured light through a twisted stack of glass plates",
      "Nave sends sunlight through stained glass into a dark stone hall",
      "1,000 seeds per shader, exported as an image or a looping video at up to 4K",
      "AI agents wrote the shader code",
    ],
    tech: ["TypeScript", "React"],
    liveUrl: "/optics/",
    status: "live",
  },
];

// Answers the hero stat counters: the reader just saw the commit total, this
// section itemises where it went. Deliberately not "N years of shipping" -
// that exact phrasing is all over other engineers' portfolios.
export const workHeading = "Where the commits went";

export type WorkDetail = {
  // Rendered bold as a scannable anchor: the name of the system, not a verb
  // phrase. `text` carries its own leading em dash so the two read as one line.
  lead: string;
  text: string;
};

// Public places a reader can check the claims in an entry. Source only:
// Summer.fi wound down in 2026, so its product URLs show a shutdown notice.
export type WorkLink = { label: string; href: string };

export type WorkEntry = {
  period: string;
  company: string;
  role: string;
  summary: string;
  details: WorkDetail[];
  links?: WorkLink[];
};

export const work: WorkEntry[] = [
  {
    period: "2024 - Aug 2026",
    company: "Lazy Summer Protocol · Summer.fi",
    role: "Senior Full-Stack Engineer",
    summary:
      "The Lazy Summer Earn app and the institutional dashboard next to it. I built the Earn app from its first commit in 2024 and worked on it until the 2026 wind-down. TVL peaked near $200M in October 2025. Across Summer.fi I reviewed 515 of my colleagues' pull requests, about as many as I wrote. Summer.fi wound down in 2026, and the monorepo stays public.",
    links: [
      {
        label: "public monorepo",
        href: "https://github.com/OasisDEX/summerfi-monorepo",
      },
    ],
    details: [
      {
        lead: "Institutional dashboard",
        text: "— owned it: the UI, AWS Cognito user accounts and two-factor authentication.",
      },
      {
        lead: "Maintenance mode",
        text: "— built during a production incident to contain it; it made later incidents easier to handle.",
      },
      {
        lead: "Production fixes",
        text: "— closed a gap that let one institution reach another's data; fixed vaults showing 0% APY within two hours.",
      },
      {
        lead: "Wind-down exit app",
        text: "— a static app now serving summer.fi, so users can withdraw and claim rewards.",
      },
    ],
  },
  {
    period: "Jun 2023 - 2025",
    company: "Summer.fi Pro",
    role: "Senior Full-Stack Engineer",
    summary:
      "The 2023 rebrand of Oasis.app to Summer.fi and the multi-protocol Borrow / Multiply / Earn app after it. I worked on the Spark, Sky and Aave V3 on Base integrations and the 2024 automation frontend, and rewrote the runtime configuration the frontends read.",
    details: [
      {
        lead: "Automation frontend",
        text: "— worked on it in 2024: Stop-Loss, trailing Stop-Loss, partial take-profit; built the Morpho Blue automation end to end.",
      },
      {
        lead: "Runtime configuration",
        text: "— rewrote it as a typed TypeScript/Bun generator published to S3; it later carried maintenance mode and feature switches.",
      },
      {
        lead: "Codebase cleanup",
        text: "— split types out of ~1,500 files to break circular imports, split the app context, added bundle-analysis CI.",
      },
      {
        lead: "Aave 3.2 upgrade",
        text: "— broke e-mode reads; temporary fix and release the same night, refactor within a week.",
      },
    ],
  },
  {
    period: "Sep 2022 - Jun 2023",
    company: "Oasis.app",
    role: "Senior Full-Stack Engineer",
    summary:
      "A Maker-native vault app growing into a multi-protocol one. I joined while Aave was being added and built much of its Earn and Multiply frontend, then moved to platform work: the Next.js 13 upgrade, the Product Hub's data backend and the groundwork for Layer 2.",
    details: [
      {
        lead: "Aave Earn and Multiply",
        text: "— open, manage, adjust and close screens; a one-step open you can simulate without a wallet.",
      },
      {
        lead: "Product Hub data",
        text: "— a server-side cache in Postgres, filled by update handlers for Aave V2, Aave V3 and Maker.",
      },
      {
        lead: "Next.js 13 upgrade",
        text: "— moved the app to Next.js 13, then fixed imports across ~250 files.",
      },
      {
        lead: "Layer 2 groundwork",
        text: "— network switcher, per-network configuration and L2 product cards, used when Optimism launched.",
      },
      {
        lead: "Swap widget",
        text: "— shipped the LI.FI swap widget, with event tracking.",
      },
    ],
  },
  {
    period: "2016 - 2022",
    company: "Softax",
    role: "Full-Stack Engineer",
    summary:
      "Six years at a Polish software house building for enterprise clients - vehicle-leasing applications for a major automotive group, retail banking apps for two banks, and the internal tooling the staff behind them ran on. Regulated, integration-heavy work on systems measured in years, where a wrong number is a compliance problem rather than a bug.",
    details: [
      {
        lead: "Vehicle-leasing applications",
        text: "— the multi-step flows that turn an enquiry into a signed agreement.",
      },
      {
        lead: "Retail banking front-ends",
        text: "— plus the back-office tools the operating teams ran on.",
      },
      {
        lead: "Long-running engagements",
        text: "— features owned across years of maintenance rather than shipped and handed off.",
      },
    ],
  },
];
