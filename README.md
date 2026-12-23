# Sunday Slides

A browser tool that turns each Sunday's sermon slide requests into finished ProPresenter slides for Watermark Community Church's Dallas Sunday services.

Every Sunday morning, the listener on Pro 3 reads the communicator's manuscript and writes a request file into the service folder. Sunday Slides loads that file and builds the deck in sermon order: points, scripture one verse per slide, quotes, and on-screen text. Production cues become slide notes. You look it over, fix what needs fixing, and export a `.probundle` with live, editable text on the series theme's own slides.

It's the Sunday counterpart to [porch_slides](https://github.com/kirkmeyers/porch_slides) and follows the same approach: Vite, fully client-side, hosted on GitHub Pages.

## Features

- **Four ways to load requests:** the Load requests button, dragging the `.txt` onto the page, pasting the text into the Paste text box (⌘Enter builds), or a `#outline=` link (the listener's "Open in Sunday Slides" button on Start Here).
- **Scripture the Sunday way:** one verse per slide, no verse numbers in the text, and the passage's full reference (for example, "Acts 27:21-25") on each slide. A verse too tall for the text box is split between sentences. Poetry (Psalms, Proverbs, Job, Song of Solomon, Lamentations) is set in its printed lines, and a poetic verse too tall for the box is split between them; the editor's **Form** menu switches a passage between poetry and prose.
- **Slide-by-slide lists:** a request can list slides directly, as for a Night of Prayer and Worship: `Slide 3: Colossians 1:16 (NASB 1995)`. Each line is one slide holding that whole range, in the translation in its parentheses. A range too long for the box shrinks to fit, by up to 40%, rather than splitting. A `# theme: nopaw` header picks the theme, and `# date:` sets the service date. Paste the list into Paste text.
- **References without verse text:** some communicators' manuscripts give only references (Dave Bruskas's sermon notes). A `Scripture:` entry with no `>` lines gets its passage from Bolls, or from a translation file loaded in Settings, one slide per verse, in the request's translation. The panel notes it once so the operator can check the verse ranges. References are read as manuscripts write them, including "I Thessalonians" and a trailing period ("Romans 14:17.").
- **Checked against the ESV:** on load, each verse is compared with the ESV from the Bolls Bible API.
  - Spacing slips like "brothersand" are fixed.
  - When the manuscript quotes only part of a verse (its start, its end, or partway in after an ellipsis), the words it left off are shown dimmed.
- **Verse ranges:** when a manuscript writes a passage out past the reference typed ("John 1:1-4" with verse 5 in the text), the reference is extended to match, with a note. To change a range yourself, open any of the passage's slides and change **Verses** in the editor. New verses are fetched in the passage's translation, dropped ones lose their slides, the reference updates on every slide, and the slides that stay keep their edits.
- **Half verses:** a verse letter quotes part of a verse. `Mark 5:21-24a` ends with verse 24 up to its first sentence break, and `Mark 5:24b-32` starts with the rest of it. The letter stays in the reference on the slide, and when the text is fetched, the other half of the verse is shown dimmed. Text that starts `24b …` is read as the second half of verse 24.
  - Anything else that differs is flagged, with a side-by-side comparison and a Use ESV text button.
- **Line breaks like the operators make them:** points are balanced over their lines, breaking at phrase boundaries, and scripture avoids ending on a one-word line.
  - In a left-aligned box (Acts – Fall), the last words move down with a line break.
  - In a justified box (Life of Jacob), a line break would leave a short unstretched line in the block. Instead, the text box is made slightly narrower or wider, by up to 5%, staying centered. Back-to-back scripture slides share one width, so the block doesn't change shape from verse to verse. The width chosen is the smallest change that leaves the fewest one-word last lines without making any verse too tall. The export uses the same width.
- **Translations:** a translation named in the request file (`Scripture: Romans 8:18 (NIV)`) or the `# translation:` header carries through to the slides. The slide itself shows only the reference; anything other than the ESV is named in the ProPresenter slide and group labels, the grid and the proof sheet, for example "Romans 8:18 (NIV)". In the editor, the Translation picker (ESV, KJV, NKJV, NIV, NIV 84, NASB, NASB 1995, NLT, ASV, CSB, RSV, NET, MSG) switches the whole passage. Text comes from Bolls, or from the manuscript when you switch back to the request file's translation. Bolls doesn't carry the NIV, so NIV verses become "text needed" slides to type into, unless that NIV's translation file is loaded (see below). A loaded translation file is used in place of Bolls.
- **Quotes** use the scripture layout, with the author in the reference box. The request can give the author last (`“…” – Charles Swindoll`) or first (`St. Augustine: “…”`).
- **Lists:** lines after a `Point:` or `Text:` line that have no type of their own continue it, so a list like SOAP stays together. A list (each line starts with a marker such as "S –", "1." or "•") is left-aligned in a box narrowed to its widest line and centered on the bar. That matches how SOAP was set by hand on Nov 29: Sunday Generic's One Line template at 116pt. This also applies to a list typed in the editor.
- **Pictures in the manuscript:** a point or text line ending in "(attached)", like `Emery SOAP Picture (attached)`, becomes a placeholder slide for the image, not words on screen.
- **Cues** (`Cue:` lines) ride along as ProPresenter slide notes on the next slide. From the editor, a cue can become its own text slide or a placeholder slide.
- **Warnings where the operator sees them:**
  - `# flag:` and `# check:` lines from the listener.
  - References the tool adjusted.
  - Verses that need text.
  - Text too tall for its box.
  - These are listed in the left panel and badged on each slide.
- **Grid and editor:** in the grid, click to select, use the arrow keys to move, drag to reorder, press Delete to remove the selected slide (⌘Z undoes it), and double-click or press Enter to open a slide. In the editor, type directly on the slide as in ProPresenter. Enter adds a line break, Option+Enter splits the slide at the cursor, and Dim / undim (⌘D) dims the selected words. You can also merge, delete, and add blank slides.
- **Exports:**
  - **ProPresenter bundle** (`YYYYMMDD - Sunday - LastName.probundle`): live text built from the theme's template slides, with cues as slide notes and the content bar image included.
  - Exports name themselves from the service date and communicator. To choose the name yourself, type it in **Presentation name**; it's used for the bundle, the presentation in ProPresenter, the ZIP and the PNGs, and clears when you load another request.
  - **Transparent PNGs** at 3840×2160, one at a time or all as a ZIP (`YYYYMMDD - Sunday - LastName - 012 acts_27_21-25 v21.png`).
- **Review link** (`#review=`): the whole deck in a link, for a communicator or producer to look over.
- **Proof sheet:** a printable list of every slide, its notes and its warnings.

## Quick start

```bash
npm install
npm run dev
```

Open the address Vite prints, then click **Load sample** to try it. The sample ([reference/sample_requests.txt](reference/sample_requests.txt)) is a short deck of the cases worth checking in a theme: a nameplate, points of one, two, three and four lines (NOPAW, Worship Scripture and Life of Jacob wrap the longer ones to more lines), a short verse with a short reference, a long passage with a long reference, and a quote. Its exports are named `Sample - <theme>`. The sample uses whichever theme is selected, so pick a theme first to preview it.

```bash
npm test         # parser, scripture, layout and export tests
npm run build    # production build in dist/
```

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds and deploys the site on every push to `main`.

1. In the GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main`.

`vite.config.js` sets `base: './'`, so the site works under the repository's Pages path.

## The request file

The listener writes `/Volumes/Video_Team/_Service Prep/Sunday/<YYYYMMDD>_DAL/Sermon content/<YYYYMMDD>_DAL_requests.txt`. The format is defined in [reference/sunday-request-format.md](reference/sunday-request-format.md), and two real examples are in `reference/`.

In short: a header of `# key: value` lines (`service`, `title`, `series`, `communicator`, `translation`, `passage`, plus any `# flag:` lines), then one entry per line in sermon order:

```text
Point: Pray for a miracle
Scripture: Acts 26:12-15
> 12 “In this connection I journeyed to Damascus… 13 At midday, O king, I saw…
# check: Doesn't match ESV closely
Quote: “You have, like no other person…” – Charles Swindoll
Text: There was a time in my life when…
Cue: Show Truman Show poster
```

The listener also writes a worship scripture file each Sunday (`<YYYYMMDD>_DAL_worship_requests.txt`): its title starts "Worship scripture", each song or moment is a cue (`Cue: Song: Cornerstone`, `Cue: Moment: Call to Worship`), and each passage under it is a `Slide N:` line. It loads in the Worship Scripture theme with no nameplate, and exports as `<YYYYMMDD> - Worship Scripture.probundle` with a group per song or moment. See the format doc for the details.

The tool treats that format as the contract. If the tool needs something more, it should come from a new header key or entry type from the listener.

### Opening from a link

`#outline=<payload>` carries a request file, zipped (DEFLATE, one file named `d`) and URL-safe base64 encoded without padding. It uses the same encoding as porch_slides, so the Node example in the [porch_slides README](https://github.com/kirkmeyers/porch_slides#4-load-from-link-outlinepayload) works unchanged; point it at this site's URL. In the browser console, `await encodeOutlineLink(text)` builds one.

## NIV 84 from a local file

The NIV is under copyright, so its text never ships with the site. Each computer that needs the NIV 84 loads it once:

1. Put the NIV 1984 PDF at `reference/NIVBible_1984.pdf`. PDFs and JSON files in `reference/` are gitignored.
2. On a Mac, run:

   ```bash
   npm run niv84 -- reference/NIVBible_1984.pdf
   ```

   This writes `reference/niv84.json`, about 4 MB, and lists anything it couldn't place. It reads the PDF's fonts to find books, chapters and verse numbers, and the page layout to put the two columns in order.
3. In Sunday Slides, open **Settings → Load translation files** and choose `niv84.json`. The browser keeps it (IndexedDB), and NIV 84 then works like any other translation in the picker.

Review links carry the finished slide text, so teammates opening one don't need the file. They only need it to pull NIV 84 text themselves.

The PDF isn't a perfect source, so check NIV 84 slides by eye:
- **Em dashes:** the PDF prints em dashes as hyphens. The converter restores them by rule ("morning—the sixth day", but "seed-bearing" and "twenty-two"), and a few will still be wrong.
- **LORD:** the PDF lost its small caps. LORD is restored where the PDF leaves a clue and in "Sovereign LORD". In the Old Testament, the rest take their case from the ESV verse when both have the same number of "Lord"s; otherwise they stay "Lord".
- **Plain "NIV":** this is the 1984 text. A request for plain "NIV" means the 2011 edition, which still has to be typed in.

## Other translations from ProPresenter

ProPresenter's licensed Bibles (`.rvbible` files) can be turned into translation files in the same shape as `niv84.json`, keyed by book id (1-66), chapter and verse. Like the NIV 84, they're licensed text: they stay on this machine and never ship with the site.

1. Copy the `.rvbible` files off the Pro machine.
2. Run:

   ```bash
   npm run rvbible -- "/path/to/RV Bibles/"*.rvbible
   ```

   This writes one file per translation to `reference/` (or the folder after `--out`), about 4 MB each, and lists any verses it had to combine. Each file uses the translation's code from the Translation picker:

   | File | Translation | Code |
   |---|---|---|
   | `esv.json` | ESV | `ESV` |
   | `niv2011.json` | NIV (2011) | `NIV2011` |
   | `csb.json` | CSB | `CSB17` |
   | `nasb1995.json` | NASB 1995 | `NASB_1995` |
   | `nlt.json` | NLT | `NLT` |
   | `asv.json` | ASV | `ASV` |
   | `nkjv.json` | NKJV | `NKJV` |
   | `msg.json` | The Message | `MSG` |
   | `net.json` | NET | `NET` |
   | `rsv.json` | RSV | `RSV` |
3. In Sunday Slides, open **Settings → Load translation files** and choose any of them; several can be chosen at once. Each is listed in Settings with its verse count and a Remove button, and loading a translation that's already there replaces it.

An `.rvbible` is usually a zipped Digital Bible Library bundle, with one USX file per book. The converter keeps only verse text, as the NIV 84 file does: headings, Psalm titles, acrostic letters, introductions, footnotes and cross-references are left out, and small-caps "Lord" is printed LORD. Older ones, like the RSV, hold a SQLite database of plain verses instead, which the converter also reads.

Things to know when reading the output:
- **Verse counts differ by translation.** Modern translations leave out a few verses that the NKJV and NASB keep (Matthew 17:21, for example), and the CSB prints Acts 24:6–8 as verse 6. These are the translations, not conversion errors.
- **Combined verses:** the NLT prints 24 pairs of verses in Numbers 1–2 as one ("20-21"). The text is kept under the first number, so the second comes back empty.
- **The Message is written in paragraphs,** numbered as ranges ("Psalm 23:1-3"). Each range is kept under its first verse, so only about 13,000 of 31,000 verse numbers have text: Psalm 23:1 returns verses 1–3, and Psalm 23:2 comes back empty. Bolls carries the Message split into single verses, so unless you need ProPresenter's exact text, leave `msg.json` unloaded and let Bolls supply it.
- **The RSV file is repaired by rule.** ProPresenter's RSV uses straight quotes and lost some em dashes, so both are restored by rule; check RSV slides by eye. It also has no James 1:8 (the database runs it into verse 7) or John 7:53.
- **A loaded file comes before Bolls.** Once a translation's file is loaded, its text comes from the file instead of Bolls, and the compare box says "local file". That includes the ESV check on load when `esv.json` is loaded.

## Using the output in ProPresenter

1. Click **ProPresenter bundle** and copy the `.probundle` to the Pro machine.
2. Double-click it, or drag it into ProPresenter, to import the presentation.
3. Each slide uses the series theme's text boxes, so you can still edit text in ProPresenter. Groups follow the request file: one group per scripture passage, point, quote or text entry. Cues are in the slide notes.

The PNG export is a backup. It produces transparent 3840×2160 images that can be dropped onto slides as foreground media.

## Themes

A theme is a folder in `src/themes/`. It holds a copy of the ProPresenter theme file (`Theme.bin`), its image assets, and an `index.js` that says which template slide and text boxes each kind of slide uses, and which bundled web fonts stand in for the theme's fonts. Text box positions, sizes, fonts, alignment, line spacing and colors are read from the theme file itself.

Currently included:
- **Christmas:** the lower thirds for Advent (also called More Than a Story) and Christmas Eve 2026. A request can name it `# theme: christmas`, `advent`, `more than a story` or `christmas eve`. Crimson text over the series art, with the reference in the gold tab above the verse, a Crimson Semibold point, and a New Icon Serif nameplate (licensed, like Gotham). Crimson Text is bundled for Crimson. This series came as an approved deck rather than a theme, so its `Theme.bin` was made from the deck's three slides (see below), and its background art is bundled.
- **Song of Solomon** (January 2027), with **Men’s Night** and **Women’s Night** looks in their own colors. `# series: Song of Solomon` picks the Sunday look; `# theme: men's night` or `women's night` picks the others. Verse text sits above the reference, which is in a hand-drawn frame that widens for a long reference. The text is dark on cream, so the preview switches to a light background and dimmed words are exported see-through. TAY Lennon and Pavilion are licensed fonts: install them, or load the files in Settings. The three looks share one nameplate; its art is fixed, so a long name or title is flagged.
- **202611 Sunday - Life of Jacob** (archived): Gotham text with Acros references above the verse (justified), and a nameplate.
- **202610 Sunday Acts - Fall** (archived): Lato Light text, Oswald SemiBold references.

- **NOPAW:** a DM Serif Text reference over centered Crimson verse text, plus a Neue Haas Grotesk point (licensed, like Gotham). Crimson Text stands in for Crimson Roman when it isn't installed.

- **Sunday Generic:** Archivo text, with point templates by line count.

- **Worship Scripture:** Times New Roman, white on transparent, from the approved deck (`WM Generic/Worship Scripture.probundle`). A worship scripture file always loads in it, and a sermon file never does. A passage under a Song cue is split: the left half carries it and the right half mirrors the left, edits included. It's set in one column when it fits, then in two columns with the divider (it runs from two lines below the top of the text to two lines above its end, as operators used to set it by hand) and one reference across both (broken at the sentence end that keeps the columns closest to even), then in two columns with boxes grown to 1676px tall; past that it's flagged for the operator. A passage under a Moment cue (Call to Worship, Pastoral Moment) is centered; when it's too long, it carries on to as many slides as it needs, each filled to the bottom of the box (it breaks wherever the box is full, not at a verse). Each passage is one justified block; add line breaks by hand in the editor, or set **Form** to Poetry. A reference too wide for its box widens about its center, as Lamentations 3:21-26 was by hand. Its `Theme.bin` holds three of the deck's slides with their sample verses blanked (`pro-to-theme.js --scrub`, see below). Times New Roman comes with macOS and isn't bundled.

The Theme menu remembers the last theme used.

**Archived themes.** A finished series' theme is marked `archived: true` in its `index.js` and renamed year and month first, like the series folders (`202610 Sunday Acts - Fall`), so the archived list sorts by date. Keep its earlier name in `aliases` so requests that use it still work. It moves from the Theme menu's main list to **Archived themes ›** at the bottom, which switches the menu to the old themes (sorted by name), with **‹ Current themes** to go back. A request also loads it when its `# theme:` or `# series:` line names it (for example `# series: Life of Jacob` from the Planning Center plan), and so does a review link made with it. While an archived theme is in use, the menu opens on the archived list. A request picks its theme by `# theme:` first, then by `# series:`; when neither names a theme, the tool keeps the one selected.

**A series that comes as a deck.** When a series is designed as an approved ProPresenter presentation instead of a theme, export it as a bundle, unzip it, and make a theme file from its `.pro`:

```
node scripts/pro-to-theme.js "Christmas Eve 26 L3 - APPROVED.pro" src/themes/christmas/Theme.bin
```

Each slide becomes a template named after its slide label, and the slide's images (copied from the bundle) go in the theme folder's `assets`. Name slides after the output file to keep only those, and add `--scrub` to replace the deck's sample text with placeholders so licensed scripture doesn't land in the repo (Worship Scripture is built this way). When the deck's text boxes aren't named, a layout can pick them by their order among the slide's text boxes (`text: 1, reference: 0`).

**Theme config extras.**
- `textBounds` on a layout moves or resizes its text box from the template's (any of `x`, `y`, `w`, `h`); the preview, line fitting and export all use it. Christmas uses it for a point box tall enough for four lines.
- `referenceBounds` does the same for the reference box. Christmas uses it to match the box in ProPresenter's own theme.
- `moveY` on a layout moves the whole slide (art and text) down by that many pixels, and `textMoveY` moves its text boxes by a different amount; the preview and export both use them. Christmas's nameplate sits 86px lower than the deck, as set in ProPresenter, with its text centered in the panel.
- `text2`, `mirror`, `maxHeight`, `widenReference` and `clear` (Worship Scripture): a second column; boxes that repeat another box's text (`{ 'Bible Text Right': 'text' }`); the tallest the text boxes may grow; a reference that widens to fit; and template text boxes exported empty.
- `referenceFrame` names the image drawn around the reference (or gives the position of a plain shape, front first); with `widenReference` and `referencePad` it widens with a long one, from its center, or to the right with `widenFrom: 'left'` (Sunday Generic's white tab). `artWidth` is the widest line a nameplate's fixed art holds. `dimAlpha` and `previewBg: 'light'` are for themes with dark text on a light background. Song of Solomon uses all of them.
- `metrics` on a font gives its line metrics in ems (`ascent`, `descent`, `lineGap`, from the font's hhea table). ProPresenter counts a font's line gap in every line, but the browser can't see it, so a font with one (Crimson: a quarter of its size) needs this for line spacing to match. With it, Christmas scripture lines sit 135px apart and hold three lines a slide, as in ProPresenter; NOPAW's Crimson verse text is spaced the same way.

**Nameplate.** When the theme has a nameplate slide, the deck starts with one: the communicator's name (the request file's `# communicator:` line, or the Communicator field), with their staff title beneath, from their page on watermark.org (for example [watermark.org/people/wes-butler](https://www.watermark.org/people/wes-butler)). The titles of everyone on [watermark.org/team](https://www.watermark.org/team) are kept in `src/team-titles.js`, since the app can't read watermark.org itself. Someone not listed gets a blank title to type in. Edit it on the slide like any other. To refresh the titles, run `node scripts/team-titles.js`; to add someone new, give their name: `node scripts/team-titles.js "Wes Butler"` (it tries /people/first-last, then last-first). Commit `src/team-titles.js` afterward. The name and title boxes are widened to nearly the full screen so a long title stays on one line. On a nameplate with a plain box behind the text (Sunday Generic, Life of Jacob), the box grows or shrinks around the longest line, with the same padding the template has around its sample text. A nameplate with fixed art (Christmas) can't stretch: when the name or title is wider than the art's text area, the slide is flagged in Check before Sunday and its ProPresenter notes say OPERATOR BUILD, so the operator builds that nameplate by hand. With a theme that has no nameplate, it falls back to the Point layout.

**Licensed fonts.** Free fonts (Lato, Oswald) are bundled. Licensed ones (Gotham and Acros for Life of Jacob, New Icon Serif for Christmas) are never committed or published. Porch Slides handles its fonts the same way. For each theme font, the site uses, in order:
1. **The installed font.** Install it the normal way with Font Book on the computer that builds the slides, and restart Chrome. This is the default.
2. **A font file kept in the browser (backup).** When a font isn't installed, the panel flags it under the Theme menu with a **Load font files** button (also in **Settings → Theme fonts**). Choose the files once (`Gotham-Book.otf`, `Gotham-Light.otf`, `Acros.ttf`) and the browser keeps them (IndexedDB). They're used only for fonts that aren't installed. This also covers Safari, which doesn't let pages use fonts you install, and fonts activated through Adobe Fonts, which browsers can't see.
3. **Otherwise Lato stands in.** The preview's line breaks may differ, but the ProPresenter bundle still names the theme's fonts.

Settings → Theme fonts shows where each font came from: installed, loaded in this browser, or missing. On a development Mac, the files in `reference/fonts/` (gitignored) also work. Where a font is missing, the panel says so, the preview uses Lato and line breaks may differ, but the ProPresenter bundle still names the theme's fonts. A theme declares a licensed font in its `fonts` map with `local` (installed names) and `file` (the name in `reference/fonts/`).

## Project layout

```
index.html, app.js, style.css   UI
src/requests.js                 request file parser
src/bible.js                    references, verse splitting, poetry, Bolls API, ESV comparison
src/local-bibles.js             translation files kept in the browser (NIV 84, ProPresenter Bibles)
src/local-fonts.js              licensed theme font files kept in the browser
src/slides.js                   entries -> slides, automatic line breaks and splits
src/layout.js                   text wrapping, balancing, fitting
src/worship.js                  worship scripture files: Song and Moment cues
src/worship-layout.js           Worship Scripture: columns, mirrored half, taller boxes, poetry/prose
src/render.js                   canvas drawing for the preview and PNGs
src/theme.js                    ProPresenter theme reader
src/propresenter.js             live-text .pro / .probundle export
src/protobuf.js                 small schema-less protobuf reader/writer
src/links.js                    #outline= and #review= links
src/themes/acts-fall/           theme file, content bar, layout config
src/themes/life-of-jacob/       theme file, layout config (nameplate, licensed fonts)
src/themes/worship-scripture/   theme file (three deck slides, sample text blanked), layouts
src/fonts/                      Lato and Oswald (SIL Open Font License)
scripts/niv84.js                NIV 84 PDF -> JSON (macOS; uses scripts/pdf-runs.swift)
scripts/rvbible.js              ProPresenter .rvbible files -> JSON, one per translation
```

## Notes

- Scripture text is quoted from the manuscript, which the listener has already checked against the ESV. The Bolls comparison is a second check. The NIV can't be fetched from Bolls, so NIV passages use the manuscript text unchecked.
- Real manuscripts, service folders and ProPresenter libraries stay out of this repository. Only the sample and the two request files the tests use are committed.

## License

Internal tool for Watermark Community Church.
