import { useEffect, useState } from "react";
import { contactCopied, contactLinks, identity } from "../content";
import type { ContactLink } from "../content";
import { track } from "../lib/track";
import { CiarkaStamp } from "./CiarkaStamp";
import { buttonPrimary, buttonSecondary } from "./pillClass";

// 24x24 single-path glyphs, currentColor-filled so they inherit link hover.
const ICONS: Record<ContactLink["icon"], string> = {
  telegram:
    "M23.91 3.79 20.3 20.84c-.25 1.21-.98 1.5-2 .94l-5.5-4.07-2.66 2.57c-.3.3-.55.56-1.1.56-.72 0-.6-.27-.84-.95L6.3 13.7l-5.45-1.7c-1.18-.35-1.19-1.16.26-1.75l21.26-8.2c.97-.43 1.9.24 1.53 1.73z",
  discord:
    "M20.32 4.37A19.8 19.8 0 0 0 15.43 2.9a13.9 13.9 0 0 0-.62 1.28 18.3 18.3 0 0 0-5.62 0A13 13 0 0 0 8.56 2.9 19.7 19.7 0 0 0 3.67 4.37 20.3 20.3 0 0 0 .13 18.06a19.9 19.9 0 0 0 6 3.03c.49-.66.92-1.36 1.29-2.1a13 13 0 0 1-2.03-.97l.5-.39a14.2 14.2 0 0 0 12.22 0l.5.39c-.65.38-1.33.7-2.04.97.37.74.8 1.44 1.29 2.1a19.8 19.8 0 0 0 6.01-3.03 20.3 20.3 0 0 0-3.55-13.69ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.95-2.42 2.16-2.42s2.18 1.09 2.16 2.42c0 1.34-.95 2.42-2.16 2.42Zm7.96 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.94-2.42 2.15-2.42s2.18 1.09 2.16 2.42c0 1.34-.94 2.42-2.16 2.42Z",
  linkedin:
    "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM2.4 21.5h5.16V9.75H2.4V21.5Zm7.4-11.75h4.95v1.6h.07c.69-1.24 2.38-2.55 4.9-2.55 5.24 0 6.2 3.3 6.2 7.6v9.1h-5.15v-8.07c0-1.93-.03-4.4-2.75-4.4-2.76 0-3.18 2.09-3.18 4.26v8.21H9.8V9.75Z",
  email:
    "M2 5.5A2.5 2.5 0 0 1 4.5 3h15A2.5 2.5 0 0 1 22 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18.5v-13Zm2.6-.5 7.4 6.1L19.4 5H4.6ZM20 6.9l-7.36 6.06a1 1 0 0 1-1.28 0L4 6.9V19h16V6.9Z",
  github:
    "M12 .5C5.65.5.5 5.65.5 12c0 5.1 3.29 9.42 7.86 10.96.57.1.78-.25.78-.55v-2.15c-3.2.7-3.87-1.37-3.87-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.64 1.58.24 2.75.12 3.04.74.81 1.18 1.84 1.18 3.1 0 4.43-2.69 5.4-5.26 5.69.42.36.78 1.08.78 2.18v3.23c0 .3.2.66.79.55A10.51 10.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z",
  cv: "M6 2h7.2L19 7.8V22H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm7 1.9V8h4.1L13 3.9ZM8 12h8v1.6H8V12Zm0 4h8v1.6H8V16Z",
};

function Icon({ name }: { name: ContactLink["icon"] }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

// The four handles are plain icon links; GitHub and the CV (the `accent`
// links) use the hero's button styles, the CV as the primary one. The handle
// itself sits in the title/aria-label.
const LINK_PLAIN =
  "group inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-ember";

function tileClass(link: ContactLink) {
  if (!link.accent) return LINK_PLAIN;
  return link.icon === "cv" ? buttonPrimary : buttonSecondary;
}

function ContactTile({ link }: { link: ContactLink }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const tile = tileClass(link);

  const body = (
    <>
      <Icon name={link.icon} />
      <span>{copied ? contactCopied : link.label}</span>
    </>
  );

  // Discord exposes no per-username profile URL, so that tile copies the handle.
  if (!link.href) {
    return (
      <button
        type="button"
        title={link.value}
        aria-label={`Copy ${link.label} handle ${link.value}`}
        onClick={() => {
          navigator.clipboard?.writeText(link.copy ?? link.value);
          setCopied(true);
          track("contact-copy", { channel: link.icon });
        }}
        className={tile}
      >
        {body}
      </button>
    );
  }

  // mailto: hands off to the mail client - a _blank target there just leaves
  // an empty tab behind, so only real URLs open in a new page.
  const external = !link.href.startsWith("mailto:");

  return (
    <a
      href={link.href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      title={link.value}
      aria-label={`${link.label}: ${link.value}`}
      // Attributes rather than an onClick: the tracker picks these up itself,
      // and a handler here would race the navigation on the mailto tile.
      data-umami-event="contact-click"
      data-umami-event-channel={link.icon}
      className={tile}
    >
      {body}
    </a>
  );
}

export function Contact() {
  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="mx-auto max-w-6xl px-6 py-16 sm:py-20"
    >
      <div className="lg:grid lg:grid-cols-2 lg:items-center lg:gap-14">
        <div>
          <h2
            id="contact-heading"
            className="font-display text-[clamp(1.75rem,3.5vw,2.75rem)] font-medium tracking-tight text-text"
          >
            Let&rsquo;s build something.
          </h2>
          <p className="mt-4 max-w-md text-muted">{identity.contactNote}</p>
          {/* Visible as text so it can be copied into an ATS or a forwarded
              note without a mail client opening. */}
          <a
            href={`mailto:${identity.email}`}
            data-umami-event="contact-click"
            data-umami-event-channel="email-text"
            className="mt-4 inline-block font-mono text-lg text-ember underline decoration-ember/40 underline-offset-4 transition-colors hover:decoration-ember"
          >
            {identity.email}
          </a>
          <p className="mt-6 font-mono text-sm text-muted">
            {identity.availability}
          </p>
          <p className="mt-6 font-mono text-sm text-muted">
            {identity.location}
          </p>
        </div>
        {/* Split on the data's `accent` flag rather than on array index, so
            reordering contactLinks cannot break the layout. */}
        <div className="mt-8 flex flex-col gap-6 lg:mt-0 lg:items-end">
          <div className="flex flex-wrap gap-3">
            {contactLinks
              .filter((link) => link.accent)
              .map((link) => (
                <ContactTile key={link.icon} link={link} />
              ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {contactLinks
              .filter((link) => !link.accent)
              .map((link) => (
                <ContactTile key={link.icon} link={link} />
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer>
      <p className="mx-auto max-w-6xl px-6 pb-12 pt-6 text-xs text-muted">
        {identity.name} ·{" "}
        <a
          href={`mailto:${identity.email}`}
          className="underline decoration-dotted underline-offset-2 transition-colors hover:text-ember"
        >
          {identity.email}
        </a>{" "}
        · Thanks for stopping by.{" "}
        <a
          href={identity.siteRepo}
          target="_blank"
          rel="noreferrer"
          data-umami-event="footer-repo"
          className="underline decoration-dotted underline-offset-2 transition-colors hover:text-ember"
        >
          This site is open source
        </a>
        , and its test suite runs in CI before every deploy.
      </p>
      {/* The page's signature, uncovered by the end of the page: the stamp is
          fixed to the bottom of the screen, and clip-path shows it only through
          this box. Its background dots fill the box. The height is 15 rows of
          them (one row is 26.85 / 1000 of the stamp's width), so no row is cut
          in half. The name rises half a second after the box has opened. */}
      <div
        data-ciarka-reveal="500"
        className="relative h-[calc(min(36rem,100vw-3rem)*0.4028)] bg-[#03050a] [clip-path:inset(0)]"
      >
        <div className="fixed inset-x-0 bottom-0 flex h-[inherit] items-center justify-center px-6">
          {/* A link to ciarka.pl would do nothing here, so it goes to the top.
              Browsers do not scroll to a fixed element on Tab, hence onFocus. */}
          <CiarkaStamp
            cut="wordmark"
            href="#top"
            aria-label="ciarka.pl, back to top"
            data-umami-event="footer-stamp"
            onFocus={(e) => {
              if (e.currentTarget.matches(":focus-visible"))
                e.currentTarget
                  .closest("footer")
                  ?.scrollIntoView({ block: "end" });
            }}
            className="w-full max-w-xl text-[#535e78] [&>svg]:overflow-visible"
          />
        </div>
        {/* The page's shadow on the strip below it. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-10 border-t border-glass-border bg-linear-to-b from-black/60 to-transparent"
        />
      </div>
    </footer>
  );
}
