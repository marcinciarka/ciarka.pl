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
  ai: string[];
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
  { text: "ciarka.pl", href: "https://ciarka.pl" },
  { text: "github.com/marcinciarka", href: "https://github.com/marcinciarka" },
  {
    text: "linkedin.com/in/marcin-ciarka-942405147",
    href: "https://linkedin.com/in/marcin-ciarka-942405147",
  },
  { text: "telegram / discord: marcinciarka" },
];

const core = [
  "TypeScript · React · Next.js (RSC)",
  "Node · Bun · PostgreSQL (Prisma, Kysely)",
  "AWS (ECS, Cognito) · Render · Docker · SST",
  "GitHub Actions CI/CD · Turborepo",
  "CSS Modules · Tailwind · WebGL",
];

const ai = [
  "Claude Code in daily work",
  "Multi-agent workflows, own tooling",
  "MCP servers · custom skills · hooks",
];

const availability = [
  "Remote or Warsaw · CET",
  "B2B or employment contract",
  "Available now",
];
const education = ["BA, Advertising Photography\nWarszawska Szkoła Reklamy"];
const languages = ["Polish — native · English — professional"];

const softax: Job = {
  dates: "2016 — 2022",
  title: "Full-Stack Engineer",
  org: "Softax",
  body: "Regulated, integration-heavy enterprise work. Built vehicle-leasing applications for a major automotive group, covering the multi-step flow from enquiry to signed agreement. Built retail banking front-ends for two banks and the back-office tools their staff used. Owned features through years of maintenance.",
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
  ai,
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
      "Full-stack engineer, 10 years building for the web, the last four shipping production DeFi, including Lazy Summer Earn, which peaked near $200M TVL. I take repositories from empty to production and operate them after launch: auth, admin tooling, data pipelines, CI, and the incidents.",
    skills: {
      title: "EVM",
      items: [
        "viem · wagmi · Safe smart accounts",
        "Tx simulation · Safe batch transactions",
        "Ponder indexers · event backfills",
        "RPC cost: multicall, failover",
        "Aave · Morpho · Spark · Sky",
      ],
    },
    experience: [
      {
        dates: "2022 — Aug 2026",
        title: "Senior Full-Stack Engineer",
        org: "Summer.fi (ex-Oasis.app)",
        items: [
          {
            name: "Lazy Summer Earn",
            body: "Built the app from its first commit in 2024 and worked on it until the 2026 wind-down. Built the static exit app now serving summer.fi.",
          },
          {
            name: "Institutional dashboard",
            body: "Owned it: the UI, Cognito accounts and 2FA, on-chain role and cap admin, a Safe transaction queue with batch export.",
          },
          {
            name: "Production fixes",
            body: "Built maintenance mode during an incident to contain it. Closed a gap that let one institution reach another's data. Fixed vaults showing 0% APY within two hours. Same-night fix when Aave 3.2 broke reads.",
          },
          {
            name: "Code review",
            body: "Reviewed 515 pull requests, about as many as I wrote.",
          },
          {
            name: "Automation",
            body: "Worked on the automation frontend: Stop-Loss, trailing Stop-Loss, partial take-profit. Built the Morpho Blue automation end to end.",
          },
          {
            name: "Platform",
            body: "Worked on the Spark, Sky and Aave V3 on Base integrations. Rewrote the runtime config as a typed generator. Split types out of ~1,500 files to break circular imports.",
          },
          {
            name: "Oasis.app",
            body: "Aave Earn and Multiply frontend, with a one-step open you can simulate without a wallet. Next.js 13 upgrade. Network switcher for the Layer 2 launch.",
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
        body: "Co-founded a self-custodial DeFi app where each user gets their own Safe smart account. It is live, and I maintain it in my spare time. Set up staging seeded from production data: indexer backfill ~60 h to ~20 min. Split unit tests across five runners: ~15 to ~4 min. Measured the market-data pipeline before rebuilding it: 6,204 to 1,206 RPC requests per run. Built a read-only MCP server for AI agents. Developed with AI agents under my review.",
        tags: [
          "TypeScript",
          "PostgreSQL",
          "Ponder",
          "Render",
          "GitHub Actions",
        ],
      },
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
      "Full-stack engineer, 10 years building for the web, the last four in fintech, including a savings app I built that peaked near $200M in assets. I take repositories from empty to production and operate them after launch: auth, admin tooling, data pipelines, CI, and the incidents.",
    skills: {
      title: "Practice",
      items: [
        "CI & test speed (sharded runners)",
        "Real-time data (WebSockets, streaming)",
        "Data pipelines & event indexing",
        "Incident response & hotfixes",
        "Auth & access control (RBAC, MFA)",
      ],
    },
    experience: [
      {
        dates: "2022 — Aug 2026",
        title: "Senior Full-Stack Engineer",
        org: "Summer.fi (ex-Oasis.app)",
        items: [
          {
            name: "Savings product",
            body: "Built the app from its first commit in 2024 and worked on it until the 2026 wind-down. Built the static exit app now serving the main domain.",
          },
          {
            name: "Institutional dashboard",
            body: "Owned it: the UI, AWS Cognito user accounts and two-factor authentication.",
          },
          {
            name: "Production fixes",
            body: "Built maintenance mode during an incident to contain it. Closed a gap that let one client reach another's data. Fixed a zero-yield display bug within two hours. Same-night fix when a lending protocol's upgrade broke reads.",
          },
          {
            name: "Code review",
            body: "Reviewed 515 pull requests, about as many as I wrote.",
          },
          {
            name: "Automation",
            body: "Worked on the risk-automation frontend: stop-loss, trailing stop-loss, partial take-profit. Built one lending protocol's automation end to end.",
          },
          {
            name: "Platform",
            body: "Worked on two lending-protocol integrations and a new network. Rewrote the runtime config as a typed generator. Split types out of ~1,500 files to break circular imports.",
          },
          {
            name: "Core app",
            body: "Frontend for two new product lines, with a one-step open you can simulate before connecting. Next.js 13 upgrade. Network switcher for a multi-network launch.",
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
        body: "Co-founded a self-custodial investing app. It is live, and I maintain it in my spare time. Set up staging seeded from production data: event backfill ~60 h to ~20 min. Split unit tests across five runners: ~15 to ~4 min. Measured the market-data pipeline before rebuilding it: 6,204 to 1,206 API requests per run. Built a read-only MCP server for AI agents. Developed with AI agents under my review.",
        tags: [
          "TypeScript",
          "PostgreSQL",
          "Event indexing",
          "Render",
          "GitHub Actions",
        ],
      },
      jaksietumieszka,
    ],
  },
];
