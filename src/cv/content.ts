// CV copy for both PDFs. Edit here, then `npm run cv`.
//
// Plain text everywhere: React escapes it, so "&" and "<" are safe.
// "\n" starts a new line inside one sidebar item.

export type Link = { text: string; href?: string };

// A job has either `body` (one paragraph) or `items` (sub-projects shown as a
// two-column list), not both.
export type Job = { dates: string; title: string; org: string } & (
  | { body: string; items?: never }
  | { items: { name: string; body: string }[]; body?: never }
);

export type Project = {
  name: string;
  link: string;
  href: string;
  body: string;
  tags: string[];
};

export type CvContent = {
  file: string;
  name: string;
  role: string[];
  summary: string;
  contact: Link[];
  core: string[];
  skills: { title: string; items: string[] };
  availability: string[];
  education: string[];
  languages: string[];
  experience: Job[];
  projects: Project[];
};

const contact: Link[] = [
  { text: "Warsaw, Poland" },
  { text: "cv@plamka.net", href: "mailto:cv@plamka.net" },
  { text: "github.com/marcinciarka", href: "https://github.com/marcinciarka" },
  {
    text: "linkedin.com/in/marcin-ciarka-942405147",
    href: "https://linkedin.com/in/marcin-ciarka-942405147",
  },
  { text: "telegram / discord: marcinciarka" },
];

const core = [
  "TypeScript · React · Next.js (App Router, RSC)",
  "Node · Bun · PostgreSQL (Prisma, Kysely)",
  "AWS (ECS, Cognito) · Render · Docker · SST",
  "GitHub Actions CI/CD · Turborepo",
  "CSS Modules · Tailwind · WebGL · Web Audio",
];

const availability = ["Remote · CET", "B2B contract", "Available now"];
const education = ["BA, Advertising Photography\nWarszawska Szkoła Reklamy"];
const languages = ["Polish — native · English — professional"];

const softax: Job = {
  dates: "2016 — 2022",
  title: "Full-Stack Engineer",
  org: "Softax",
  body: "Regulated enterprise work: vehicle-leasing applications for a major automotive group, retail banking front-ends for two banks, and their back-office tools.",
};

const jaksietumieszka: Project = {
  name: "Jak się tu mieszka?",
  link: "jaksietumieszka.pl",
  href: "https://jaksietumieszka.pl/",
  body: "Plain-language reports on what living at any address in seven Polish cities is like, built from public data the site keeps its own copies of. Polish, English and Ukrainian. Sole owner; first version in 8 days.",
  tags: ["TypeScript", "React", "MapLibre GL", "Fastify", "SQLite"],
};

const shared = {
  name: "Marcin Ciarka",
  contact,
  core,
  availability,
  education,
  languages,
};

export const variants: CvContent[] = [
  {
    ...shared,
    file: "marcin_ciarka_cv.pdf",
    role: ["Senior Full-Stack Engineer", "DeFi & Web3"],
    summary:
      "Full-stack engineer, 10 years building for the web, the last four shipping production DeFi. I take repositories from empty to production and operate them after launch: auth, admin tooling, data pipelines, CI, and the incidents.",
    skills: {
      title: "Web3",
      items: [
        "viem · wagmi · WalletConnect v2",
        "Safe smart accounts · EIP-1559",
        "Ponder indexers · Chainlink feeds",
        "BigNumber.js precision math",
        "Multicall data pipelines",
      ],
    },
    experience: [
      {
        dates: "2022 — Aug 2026",
        title: "Senior Full-Stack Engineer",
        org: "Summer.fi (formerly Oasis.app)",
        items: [
          {
            name: "Lazy Summer Earn",
            body: "Built the app from its first commit in 2024 and worked on it until the 2026 wind-down; TVL peaked near $200M. Built the static exit app now serving summer.fi.",
          },
          {
            name: "Institutional dashboard",
            body: "Owned it: the UI, AWS Cognito user accounts and two-factor authentication.",
          },
          {
            name: "Production fixes",
            body: "Built maintenance mode during an incident to contain it; closed a gap that let one institution reach another's data; fixed vaults showing 0% APY within two hours; same-night fix when Aave 3.2 broke reads.",
          },
          {
            name: "Automation",
            body: "Worked on the automation frontend in 2024: Stop-Loss, trailing Stop-Loss, partial take-profit; built the Morpho Blue automation end to end.",
          },
          {
            name: "Platform",
            body: "Worked on the Spark, Sky and Aave V3 on Base integrations; rewrote the runtime config as a typed generator; split types out of ~1,500 files to break circular imports.",
          },
          {
            name: "Reviews",
            body: "Reviewed 515 colleagues' pull requests, about as many as I wrote.",
          },
          {
            name: "Oasis.app",
            body: "Aave Earn and Multiply frontend, including a one-step open you can simulate without a wallet; Product Hub data backend; Next.js 13 upgrade; network switcher for Layer 2.",
          },
        ],
      },
      softax,
    ],
    projects: [
      {
        name: "Supersmooth",
        link: "supersmooth.fi",
        href: "https://supersmooth.fi/",
        body: "Co-founded a self-custodial DeFi app. Set up a separate staging environment seeded from production data (indexer backfill ~60 h to ~20 min); split unit tests across five runners (~15 to ~4 min); measured the market-data pipeline before rebuilding it (6,204 to 1,206 RPC requests per run); built a read-only MCP server for AI agents.",
        tags: [
          "TypeScript",
          "PostgreSQL",
          "Ponder",
          "Render",
          "GitHub Actions",
        ],
      },
      jaksietumieszka,
      {
        name: "ChainVibe",
        link: "chainvi.be",
        href: "https://chainvi.be/",
        body: "Multi-tenant on-chain event streaming: one server-side WebSocket fanned out to every client, with RPC failover, tx dedupe and Postgres-persisted metrics. Published as @chainvibe/components.",
        tags: ["Bun", "viem", "WebSockets", "PostgreSQL", "React"],
      },
    ],
  },
  {
    ...shared,
    file: "marcin_ciarka_cv_nondefi.pdf",
    role: ["Senior Full-Stack Engineer", "Frontend Architecture & Platform"],
    summary:
      "Full-stack engineer, 10 years building for the web, the last four in fintech. I take repositories from empty to production and operate them after launch: auth, admin tooling, data pipelines, CI, and the incidents.",
    skills: {
      title: "Practice",
      items: [
        "Design systems & component libraries",
        "Real-time data (WebSockets, streaming)",
        "Data pipelines & event indexing",
        "High-precision numeric & financial logic",
        "Auth & access control (RBAC, MFA)",
      ],
    },
    experience: [
      {
        dates: "2022 — Aug 2026",
        title: "Senior Full-Stack Engineer",
        org: "Summer.fi (formerly Oasis.app)",
        items: [
          {
            name: "Savings product",
            body: "Built the app from its first commit in 2024 and worked on it until the 2026 wind-down; assets peaked near $200M. Built the static exit app now serving the main domain.",
          },
          {
            name: "Institutional dashboard",
            body: "Owned it: the UI, AWS Cognito user accounts and two-factor authentication.",
          },
          {
            name: "Production fixes",
            body: "Built maintenance mode during an incident to contain it; closed a gap that let one client reach another's data; fixed a zero-yield display bug within two hours; same-night fix when a partner's upgrade broke reads.",
          },
          {
            name: "Automation",
            body: "Worked on the risk-automation frontend in 2024: stop-loss, trailing stop-loss, partial take-profit; built one lending partner's automation end to end.",
          },
          {
            name: "Platform",
            body: "Worked on two partner integrations and a new network; rewrote the runtime config as a typed generator; split types out of ~1,500 files to break circular imports.",
          },
          {
            name: "Reviews",
            body: "Reviewed 515 colleagues' pull requests, about as many as I wrote.",
          },
          {
            name: "Core app",
            body: "Frontend for two new product lines, including a one-step open you can simulate before connecting; a cached product-data backend; Next.js 13 upgrade; network switcher for a multi-network launch.",
          },
        ],
      },
      softax,
    ],
    projects: [
      {
        name: "Supersmooth",
        link: "supersmooth.fi",
        href: "https://supersmooth.fi/",
        body: "Co-founded a self-custodial investing app. Set up a separate staging environment seeded from production data (event backfill ~60 h to ~20 min); split unit tests across five runners (~15 to ~4 min); measured the market-data pipeline before rebuilding it (6,204 to 1,206 node requests per run); built a read-only MCP server for AI agents.",
        tags: [
          "TypeScript",
          "PostgreSQL",
          "Event indexing",
          "Render",
          "GitHub Actions",
        ],
      },
      jaksietumieszka,
      {
        name: "ChainVibe",
        link: "chainvi.be",
        href: "https://chainvi.be/",
        body: "Multi-tenant live event streaming: one server-side WebSocket fanned out to every client, with failover, dedupe and Postgres-persisted metrics. Published as an npm component library.",
        tags: ["Bun", "WebSockets", "PostgreSQL", "React"],
      },
    ],
  },
];
