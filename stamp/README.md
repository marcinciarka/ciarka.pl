# ciarka.pl stamp

The mark that goes on every solo project: "ciarka.pl" in raised dots, with
"a ciarka.pl project" as small text below. It links to https://ciarka.pl.

![A ciarka.pl project](../public/stamp/full-auto.svg)

"Ciarki" is Polish for goosebumps. The small dots are the skin, and the large
dots are the bumps that spell the name.

## Use it

Everything about adding it to a project is in
[stamp.txt](../public/stamp.txt), served at https://ciarka.pl/stamp.txt and
linked from llms.txt. In any session, on any machine:

> Add the stamp from https://ciarka.pl/stamp.txt to the footer.

That file holds the current code, the colour table, the names of the images and
the rules. It is generated, so edit `instructions.mjs`.

## Files

- `stamp.mjs` - the source: letter shapes, dot sizes, cuts, colours and motion.
- `instructions.mjs` - the text of stamp.txt and the list of served files.
- `generate.mjs` - writes `public/stamp.txt` and `public/stamp/`.
- `readability.mjs` - draws the stamp at real sizes and reads it back with OCR.
- `stamp.test.mjs` - runs with the site's tests: served files are current,
  contrast, dots do not merge.
- `tagline.mjs`, `tagline.json` - the tagline as an outline (Familjen Grotesk
  Bold). Only needed when the wording or font changes. This is the only part
  that uses the packages in this folder.

## Change it

In the project root:

```bash
npm run stamp              # after any change here
npm run stamp:readability  # after a change of shape, size or colour
npm test
```

Both stamp commands need `brew install librsvg tesseract`.

## Readability

OCR has to read the name and the tagline exactly, in all nine colours.

|                     | Old stamp     | Now        |
| ------------------- | ------------- | ---------- |
| Name and tagline    | from 208px    | from 160px |
| Name only (compact) | did not exist | from 72px  |

The old stamp was measured in three colours. The mark is one letter, so OCR
says little about it and it is not tested.

## Decisions so far

- The line is "a ciarka.pl project": the domain, not the full name.
- It should read as a stamp of quality, not as a line of text with a link.
- The dots spell the name themselves. In an earlier version a dotted "c" stood
  next to the full line, and the two did not fit together. The mark is that "c"
  alone, only for places too small for the name.
- The tagline is only small text below the dots.
- No "open to work" in the stamp. That belongs on ciarka.pl only.
- Solo projects only.
- The pointer sets the background dots on fire, in the letter colour, so the
  name is hidden in the flames on purpose. Flames grow outwards
  like roots or comic flames. 8 visible dot sizes and 20 steps a second give it an 8-bit look. Tried and rejected: a shiver across the whole
  stamp on hover, a smooth bulge or dent with springs, and a separate colour
  under the pointer, and fire that rose like gas. Dots that only swelled near the pointer were the step
  before the fire.
- The faster the pointer moves, the bigger the fire: a thin trail of embers when
  slow, long thick flames on a swipe.
- Only movement feeds the fire. Under a resting pointer it burns out and nothing
  runs, apart from one small sparkle every few seconds while the stamp is on
  screen. Fire that kept burning under a still pointer was rejected.
- On ciarka.pl it is a dim slate. Amber stays reserved for links and buttons
  there.
- Projects keep their own copy instead of loading it from ciarka.pl, so a
  problem here cannot break them. The revision in the first line of each file
  shows whether a copy is current.

## Where it is used

- ciarka.pl, at the very end of the home page (`Footer` in
  `src/components/Contact.tsx`): the wordmark cut in a dim slate on a darker
  strip. It stays fixed to the bottom of the screen and the page scrolls away to
  uncover it. The background dots fill the strip, smaller
  towards the sides, and the name rises half a
  second after it is uncovered. It links to the top of the page. `npm run stamp` also writes the
  site's own copy of the component, `src/components/CiarkaStamp.tsx`.
- ChainVibe, in the site footer. It still has the first version.

## Earlier designs

The other seven dot versions, the first round (round seal, postage stamp,
rubber stamp, hallmarks, oval) and previews in different footers are in
`scratch/ciarka-stamp/designs.html`. The wording options are in
`scratch/ciarka-stamp/signature-lines.html`, and the first version's code is in
`scratch/ciarka-stamp/v1/`. `scratch/` is not in git, so all of
it exists only on this machine. The designs are also private pages:
[designs](https://claude.ai/artifact/EdwXzVpTe98snXUBaZ558V),
[wording](https://claude.ai/artifact/7BF9G42kdxNT4wgPDoGq7j).
