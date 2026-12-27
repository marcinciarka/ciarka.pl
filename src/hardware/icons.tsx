import type { ReactNode } from "react";

/** Line icons drawn on a 16 x 16 grid, for the keys and the round button. */
export function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const backIcon = <path d="M9.5 3.5L5 8l4.5 4.5" />;
export const playIcon = <path d="M5 3l7.5 5L5 13z" />;
export const pauseIcon = <path d="M5.5 3.5v9M10.5 3.5v9" />;
export const closeIcon = <path d="M4 4l8 8M12 4l-8 8" />;
export const exportIcon = (
  <path d="M8 2v7.5M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11" />
);
export const linkIcon = (
  <path d="M6.5 9.5l3-3M7.5 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4L11.5 8.5M8.5 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4L4.5 7.5" />
);
export const galleryIcon = (
  <path d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" />
);
export const sparkIcon = (
  <path d="M8 1.5c.6 4 2.5 5.9 6.5 6.5-4 .6-5.9 2.5-6.5 6.5-.6-4-2.5-5.9-6.5-6.5 4-.6 5.9-2.5 6.5-6.5z" />
);
export const imageIcon = (
  <path d="M2.5 3h11v10h-11zM2.5 11l3.5-3.5 3 3 2-2 2.5 2.5M10.5 5.9h.01" />
);
export const videoIcon = <path d="M2 4h8.5v8H2zM10.5 7l3.5-2v6l-3.5-2" />;
