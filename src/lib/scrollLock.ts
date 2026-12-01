// Keeps the page from scrolling while the studio or a modal is up, without
// overflow: hidden. Hiding the overflow removes the scrollbar, so the page
// widens and jumps sideways by its width (scrollbar-gutter does not prevent
// that on the root in Chromium). Wheel and touch gestures are cancelled
// unless they start inside a dialog (which may scroll its own content), and
// anything else that moves the page (keys, dragging the scrollbar) is put
// back. Returns the unlock function.
export function lockScroll(): () => void {
  const top = window.scrollY;
  const blockGesture = (e: Event) => {
    if ((e.target as Element).closest?.('dialog, [role="dialog"]')) return;
    e.preventDefault();
  };
  const pin = () => {
    if (window.scrollY !== top) window.scrollTo({ top, behavior: "instant" });
  };
  window.addEventListener("wheel", blockGesture, { passive: false });
  window.addEventListener("touchmove", blockGesture, { passive: false });
  window.addEventListener("scroll", pin);
  return () => {
    window.removeEventListener("wheel", blockGesture);
    window.removeEventListener("touchmove", blockGesture);
    window.removeEventListener("scroll", pin);
  };
}
