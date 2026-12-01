import { work, workHeading, type WorkEntry } from "../content";
import { useStats } from "../hooks/useStats";

// Open layout, no cards: the period sits in its own column left of the rule,
// the entry reads straight off the page. On narrow screens the period moves
// above the company name and the rule stays on the left edge.
function WorkItem({ entry }: { entry: WorkEntry }) {
  const detailsId = `work-details-${entry.company.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <li className="grid gap-x-10 md:grid-cols-[9rem_1fr]">
      <p className="pt-1.5 pl-6 font-mono text-xs text-muted md:pl-0 md:text-right">
        {entry.period}
      </p>
      <div className="relative border-l border-glass-border pb-14 pl-6 md:pl-10">
        <span
          aria-hidden="true"
          className="absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full bg-ember ring-4 ring-ink"
        />
        <h3 className="font-display text-2xl font-medium tracking-tight text-text">
          {entry.company}
        </h3>
        <p className="mt-1 text-sm text-ember">{entry.role}</p>
        {entry.links && (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {entry.links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                data-umami-event="work-link"
                data-umami-event-href={l.href}
                className="text-muted underline decoration-glass-border underline-offset-4 transition-colors hover:text-ember hover:decoration-ember"
              >
                {l.label} ↗
              </a>
            ))}
          </p>
        )}
        <p className="mt-4 max-w-[68ch] leading-relaxed text-text/75">
          {entry.summary}
        </p>
        <ul id={detailsId} className="mt-5 max-w-[68ch] space-y-2.5">
          {entry.details.map((d) => (
            <li
              key={d.lead}
              className="relative pl-4 text-sm leading-relaxed text-muted before:absolute before:left-0 before:top-[0.6em] before:h-1 before:w-1 before:rounded-full before:bg-ember/80"
            >
              <strong className="font-medium text-text">{d.lead}</strong>{" "}
              {d.text}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export function Work() {
  const stats = useStats();

  return (
    <section
      id="work"
      aria-labelledby="work-heading"
      className="mx-auto max-w-6xl px-6 py-16 sm:py-20"
    >
      <h2
        id="work-heading"
        className="font-display text-[clamp(1.75rem,3.5vw,2.75rem)] font-medium tracking-tight text-text"
      >
        {workHeading}
      </h2>
      <p className="mt-3 font-mono text-sm text-muted">
        {stats.commits.toLocaleString("en-US")} commits ·{" "}
        {stats.pullRequests.toLocaleString("en-US")} pull requests
      </p>
      <ol className="mt-12">
        {work.map((entry) => (
          <WorkItem key={entry.company} entry={entry} />
        ))}
      </ol>
    </section>
  );
}
