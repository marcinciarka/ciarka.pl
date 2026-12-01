// Shared button styles: the hero pair, the top-right aurora controls, the
// showcase actions and the contact buttons all read from here so the control
// surfaces cannot drift apart.
//
// Its own module rather than an export from SkyControls: the showcase card
// needs the string, not the controls, and importing the component for it
// would put SkyControls - and through it AuroraModal, AuroraGallery and
// MintPanel - into the dependency graph of a presentational card that uses
// none of them.
export const buttonPrimary =
  "group inline-flex items-center gap-2 rounded-lg bg-ember px-5 py-3 text-sm font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_24px_-8px_rgba(255,180,84,0.55)] transition-[background-color,box-shadow] hover:bg-[#ffc174] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_28px_-8px_rgba(255,180,84,0.7)]";

export const buttonSecondary =
  "inline-flex items-center gap-2 rounded-lg border border-text/15 bg-ink/50 px-5 py-3 text-sm font-medium text-text backdrop-blur-md transition-colors hover:border-text/35 hover:bg-ink/70";

// Small version of buttonSecondary for the aurora controls. A fixed height,
// not vertical padding, so icon-only and text pills line up in one row.
// Padding is added per variant: two conflicting padding utilities on one
// element resolve by stylesheet order, not class order.
const pillBase =
  "flex h-9 items-center gap-2 rounded-lg border border-text/15 bg-ink/50 text-[0.8125rem] font-medium backdrop-blur-md transition-colors hover:border-text/35 hover:bg-ink/70 hover:text-text disabled:cursor-default disabled:opacity-45 disabled:hover:border-text/15 disabled:hover:bg-ink/50 disabled:hover:text-muted";

export const pillClass = `${pillBase} px-3.5`;

// Square pill for a single icon (✕, play, stop).
export const iconPillClass = `${pillBase} w-9 shrink-0 justify-center`;
