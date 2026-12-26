// stamp.txt, the page other sessions read, and the list of files served with
// it. The code in it comes straight from stamp.mjs, so it is always current.
import { COLOURS, CUTS, html, react, svg } from "./stamp.mjs";

const URL = "https://ciarka.pl";

const colourRows = Object.entries(COLOURS)
  .map(([k, c]) => `| ${k} | ${c.ground} | ${c.dots} | ${c.text} | ${c.note} |`)
  .join("\n");

const instructions = () => `# The ciarka.pl stamp

> The maker's mark on projects by Marcin Ciarka: "ciarka.pl" raised out of the
> skin in dots, with "a ciarka.pl project" below. It links to https://ciarka.pl.
> "Ciarki" is Polish for goosebumps, and the dots catch fire under the pointer.

These are instructions for a coding agent adding the stamp to a project. The
code below is generated from the source, so it is the current version. The first
line of each file carries a revision. If a project already has a stamp with
another revision, or none, replace the whole file.

## Download it, do not retype it

The files hold long drawing data, and one wrong digit breaks a letter.

    curl -fsSO ${URL}/stamp/CiarkaStamp.tsx      # React
    curl -fsSO ${URL}/stamp/full.html            # plain HTML, also compact.html, mark.html
    curl -fsSO ${URL}/stamp/full-ink.svg       # image, see the names below

Without network access from the shell, copy the code from the end of this file
exactly as it is. Do not reformat the numbers, and do not redraw the stamp.
Keep the files in the project. Do not load them from ciarka.pl at runtime.

## Pick the form

1. React project: \`CiarkaStamp.tsx\`. One file, no CSS file, no dependencies.
2. Any other web page: paste \`full.html\` where the stamp goes.
3. README, email, or anywhere that only takes images: an SVG.
4. Game engines, native apps, slides, small screens: a PNG.

## Pick the cut

| Cut | Shows | Use from | For |
| --- | --- | --- | --- |
| full | name, skin and tagline | ${CUTS.full.minWidth}px wide | the default: site footers, credits, READMEs |
| wordmark | name and skin | ${CUTS.wordmark.minWidth}px wide | ciarka.pl only, never on a project |
| compact | the name only | ${CUTS.compact.minWidth}px wide | tight footers, toolbars, phone screens |
| mark | the letter c | ${CUTS.mark.minWidth}px wide | icons and avatars, next to other text that says ciarka.pl |

Full, wordmark and compact are tested to be readable at those widths in every colour
below. Never go smaller, switch to the next cut instead. The mark is a single
letter, so its width is a judgement and not a test result. 208px is a good
width for the full cut.

## React

    <CiarkaStamp className="w-52 text-amber-400" />
    <CiarkaStamp cut="compact" className="w-28" />

- Width comes from \`className\` or \`style\`. Height follows.
- The dots take the text colour around them. Give it the project's own accent.
  If the site has its own colour for links, set the colour on the stamp itself.
- One optional CSS variable, \`--ciarka-text\`, gives the tagline its own colour.
- All link props work (\`target\`, \`rel\`, \`onClick\`, data attributes).
- TypeScript and React 17 or newer. In a JavaScript project remove the types.

## Plain HTML

The same variable works: \`style="width:208px;color:#ffb454;--ciarka-text:#ffffff"\`.
For several stamps on one page, keep one copy of the style and script blocks,
after the last stamp. If the site's security policy blocks inline scripts, the
stamp stays still and the link still works.

## Images

There are images of the full, compact and mark cuts.

    ${URL}/stamp/{cut}-{colour}.svg          transparent
    ${URL}/stamp/{cut}-{colour}-plate.svg    on its own rounded ground

Replace .svg with .png for PNG (640px wide, mark 512px). On a photo, a gradient
or any ground you do not control, use a plate.

    ${URL}/stamp/{cut}-auto.svg              dark on light pages, light on dark ones
    ${URL}/stamp/{cut}-auto-animated.svg     the same, and the name rises once on load

The auto files exist only as SVG and follow the visitor's system setting, not a
theme switch on the page.

Images are not links by themselves. In a README:

    <a href="https://ciarka.pl"><img src="full-auto.svg" width="208" alt="A ciarka.pl project"></a>

## Colours

| Name | Ground | Dots | Tagline | For |
| --- | --- | --- | --- | --- |
${colourRows}

A project with its own accent colour should use that. The dots need a contrast
of at least 3:1 against the ground and the tagline at least 4.5:1.

## Motion

- Scrolled to for the first time: the skin is bare, then the name rises from
  left to right.
  Full-page screenshot tools that never scroll can catch it before it rises.
- Pointer: it sets the background dots on fire, 8-bit style. Flames branch out from
  it in all directions, in the same colour as the letters, so the name disappears in them and comes
  back as they burn out. This is intended. It works from the start, also before
  the name has risen. The faster the pointer moves, the
  bigger the flames. Only movement feeds the fire: under a resting pointer it
  burns out within a second and stops.
- At rest: one background dot sparkles for a moment every few seconds while the
  stamp is on screen. Nothing runs in between.
- The compact cut and the mark have no background dots, so they do not react to
  the pointer or sparkle.
- Keyboard focus shows the site's own focus outline.
- Visitors who prefer reduced motion get a still stamp. Do not override that.

## Rules

- Only on projects Marcin made alone.
- Keep the link to https://ciarka.pl and the label "A ciarka.pl project".
- One stamp per page, in the footer or the credits.
- Do not change the wording, stretch it, outline it or add effects.
- Do not add "open to work" or contact details to it.
- Leave free space around it of at least the height of the tagline.

## Check your work

- Look at the page at 360px and at desktop width: the tagline can be read.
- Scroll to the stamp, move the pointer across it, and reach it with the Tab key.
- With reduced motion on, nothing moves and the name is visible.

## Code: CiarkaStamp.tsx

\`\`\`tsx
${react()}\`\`\`

## Code: full.html

\`\`\`html
${html("full")}\`\`\`
`;

/** Every text file, by its path under public/. */
export function textFiles() {
  const files = {
    "stamp.txt": instructions(),
    "stamp/CiarkaStamp.tsx": react(),
    // The copy this site uses: Vite does not import code from public/.
    "../src/components/CiarkaStamp.tsx": react(),
  };
  for (const cut of Object.keys(CUTS)) {
    files[`stamp/${cut}.html`] = html(cut);
    if (cut === "wordmark") continue;
    files[`stamp/${cut}-auto.svg`] = svg({ cut });
    files[`stamp/${cut}-auto-animated.svg`] = svg({ cut, animated: true });
    for (const colour of Object.keys(COLOURS)) {
      files[`stamp/${cut}-${colour}.svg`] = svg({ cut, colour });
      files[`stamp/${cut}-${colour}-plate.svg`] = svg({
        cut,
        colour,
        plate: true,
      });
    }
  }
  return files;
}
