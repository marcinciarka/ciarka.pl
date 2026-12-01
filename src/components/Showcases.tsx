import { showcases, type Showcase } from "../content";
import { CONTRACT_DEPLOYED } from "../lib/contractAddress";
import { AuroraShowcaseActions } from "./AuroraShowcaseActions";
import { RecordingPreview } from "./RecordingPreview";

function ShowcaseLinks({ showcase }: { showcase: Showcase }) {
  if (showcase.kind === "aurora") {
    return <AuroraShowcaseActions />;
  }

  if (showcase.status === "in-progress") {
    return (
      <span className="rounded-full border border-glass-border bg-glass px-3 py-1 font-mono text-xs text-muted">
        shipping soon - repos going public
      </span>
    );
  }

  if (showcase.status === "archived") {
    return (
      <p className="max-w-md font-mono text-xs leading-relaxed text-muted">
        {showcase.note}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      {showcase.status === "live" && (
        <a
          href={showcase.liveUrl}
          target="_blank"
          rel="noreferrer"
          data-umami-event="showcase-link"
          data-umami-event-project={showcase.name}
          data-umami-event-target="live"
          className="font-medium text-ember transition-opacity hover:opacity-80"
        >
          Live demo →
        </a>
      )}
      {showcase.repoUrl && (
        <a
          href={showcase.repoUrl}
          target="_blank"
          rel="noreferrer"
          data-umami-event="showcase-link"
          data-umami-event-project={showcase.name}
          data-umami-event-target="github"
          className={
            showcase.status === "source-only"
              ? "font-medium text-ember transition-opacity hover:opacity-80"
              : "text-muted transition-colors hover:text-text"
          }
        >
          GitHub
        </a>
      )}
      {showcase.status === "live" && showcase.npm && (
        <a
          href={showcase.npm.url}
          target="_blank"
          rel="noreferrer"
          data-umami-event="showcase-link"
          data-umami-event-project={showcase.name}
          data-umami-event-target="npm"
          className="rounded-full border border-glass-border bg-glass px-3 py-1 font-mono text-xs text-muted transition-colors hover:text-text"
        >
          {showcase.npm.pkg}
        </a>
      )}
    </div>
  );
}

function ShowcaseCard({
  showcase,
  reversed,
}: {
  showcase: Showcase;
  reversed: boolean;
}) {
  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:gap-14">
      <div className={`order-2 flex-1 ${reversed ? "" : "lg:order-1"}`}>
        <h3 className="font-display text-2xl font-medium tracking-tight text-text sm:text-3xl">
          {showcase.name}
        </h3>
        <p className="mt-1 text-text/80">{showcase.tagline}</p>
        <p className="mt-4 text-muted">{showcase.description}</p>
        <ul className="mt-5 space-y-2">
          {showcase.highlights.map((h) => (
            <li
              key={h}
              className="flex gap-2 items-center text-sm text-text/90"
            >
              <span aria-hidden="true" className="my-1 text-ember">
                ▸
              </span>
              <span>{h}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          {showcase.tech.map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-glass-border bg-glass px-3 py-1 font-mono text-xs text-muted"
            >
              {tech}
            </span>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          {showcase.caseStudyUrl && (
            <a
              href={showcase.caseStudyUrl}
              data-umami-event="case-study"
              data-umami-event-project={showcase.id}
              className="font-medium text-ember transition-opacity hover:opacity-80"
            >
              Read the case study →
            </a>
          )}
          <ShowcaseLinks showcase={showcase} />
        </div>
      </div>
      <div
        className={`relative order-1 flex-1 ${reversed ? "" : "lg:order-2"}`}
      >
        {showcase.recording && showcase.poster ? (
          <RecordingPreview
            src={showcase.recording}
            poster={showcase.poster}
            title={showcase.name}
          />
        ) : showcase.image ? (
          <div className="glass aspect-4/3 w-full overflow-hidden rounded-2xl">
            <img
              src={showcase.image}
              alt={showcase.imageAlt}
              width={800}
              height={600}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

// The one link a small block carries: the write-up if there is one, the
// recording when the live product has gone quiet, otherwise the live site.
export function blockLink(showcase: Showcase): { label: string; href: string } {
  if (showcase.caseStudyUrl) {
    return { label: "Case study", href: showcase.caseStudyUrl };
  }
  if (showcase.status === "archived" && showcase.recording) {
    return { label: "Recording", href: showcase.recording };
  }
  return { label: "Live site", href: showcase.liveUrl ?? "/" };
}

function ShowcaseBlock({ showcase }: { showcase: Showcase }) {
  const link = blockLink(showcase);
  const external =
    !link.href.startsWith("/") || link.href.startsWith("/recordings/");
  return (
    <div className="flex flex-col border-t border-glass-border pt-6">
      <h3 className="font-display text-xl font-medium tracking-tight text-text">
        {showcase.name}
      </h3>
      <p className="mt-1 flex-1 text-sm text-muted">{showcase.tagline}</p>
      <a
        href={link.href}
        target={external ? "_blank" : undefined}
        rel={external ? "noreferrer" : undefined}
        data-umami-event="showcase-link"
        data-umami-event-project={showcase.name}
        data-umami-event-target={link.label.toLowerCase()}
        className="mt-4 self-start font-medium text-ember transition-opacity hover:opacity-80"
      >
        {link.label} →
      </a>
    </div>
  );
}

// Three of the aurora card's four actions (gallery, Basescan, OpenSea) need a
// deployed contract to point at; showing it with those links dead would
// mislead rather than degrade, so the whole card is dropped until deploy.
const visibleShowcases = showcases.filter(
  (showcase) => showcase.kind !== "aurora" || CONTRACT_DEPLOYED,
);

export function Showcases() {
  const [featured, ...rest] = visibleShowcases;
  return (
    <section
      id="showcases"
      aria-labelledby="showcases-heading"
      className="mx-auto max-w-6xl px-6 py-16 sm:py-20"
    >
      <h2
        id="showcases-heading"
        className="font-display text-[clamp(1.75rem,3.5vw,2.75rem)] font-medium tracking-tight text-text"
      >
        Projects
      </h2>
      <div className="mt-16">
        <ShowcaseCard showcase={featured} reversed={false} />
      </div>
      <div className="mt-20 grid gap-x-12 gap-y-10 sm:grid-cols-2">
        {rest.map((showcase) => (
          <ShowcaseBlock key={showcase.id} showcase={showcase} />
        ))}
      </div>
    </section>
  );
}
