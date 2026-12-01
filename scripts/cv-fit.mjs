// One-page check for the CV. `.page` is a fixed A4 box with overflow hidden,
// so copy that runs long is clipped in the PDF without any error. The probe
// measures how far the content overflows once fonts have loaded, and writes it
// to <body data-overflow>, where `chrome --dump-dom` can read it back.

export const FIT_PROBE = `<script>
document.fonts.ready.then(() => {
  const page = document.querySelector(".page");
  document.body.dataset.overflow = String(page.scrollHeight - page.clientHeight);
});
</script>`;

export function withFitProbe(html) {
  return html.replace("</body>", `${FIT_PROBE}</body>`);
}

export function parseOverflow(dom) {
  const match = dom.match(/data-overflow="(-?\d+)"/);
  if (!match) throw new Error("fit probe did not run");
  return Number(match[1]);
}
