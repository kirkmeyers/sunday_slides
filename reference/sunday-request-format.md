# Sunday request file format

The slide listener on Pro 3 reads the communicator's manuscript each Sunday and writes this file into the service folder on creative.space:

```
/Volumes/Video_Team/_Service Prep/Sunday/<YYYYMMDD>_DAL/Sermon content/<YYYYMMDD>_DAL_requests.txt
```

The Sunday slide tool loads it. It's plain UTF-8 text, one line per entry, in the order things happen in the sermon. Real examples are in `samples/sunday/`.

## Header

Lines starting with `#` come first. Unknown keys are ignored, so new ones can be added later.

```
# format: sunday-requests 1
# service: 2026-10-25
# title: TA- Acts 27 (When Trials Come)
# series: Acts
# communicator: Timothy Ateek
# translation: ESV
# passage: Acts 27
```

| Key | Meaning |
| --- | --- |
| `format` | Always `sunday-requests 1` for this version. |
| `service` | The Sunday's date, `YYYY-MM-DD`. |
| `title`, `series` | From the Planning Center plan. |
| `communicator` | Who's preaching. |
| `translation` | The translation assumed when a scripture line doesn't name one. |
| `passage` | The sermon's main passage, from the manuscript's title line, if it has one. |
| `theme` | Optional. The slide theme to use, by name (`nopaw`, `Christmas`, `Advent`, `Life of Jacob`). Without it, a `series` that names a theme picks it (archived themes included); otherwise the tool keeps the theme it has selected. |
| `date` | Optional. Another name for `service`, for hand-written requests. |

A `# flag:` line can appear anywhere in the header. It's something a person should check, in plain words: `# flag: Check 2 scripture references: Acts 26:1-8, Acts 26:19-20`.

## Entries

Each entry starts with a type and a colon.

| Line | Meaning | Example |
| --- | --- | --- |
| `Point:` | A sermon point. One slide. | `Point: Pray for a miracle` |
| `Scripture:` | A scripture slide (or slides). The reference, with the translation in parentheses when it isn't the header's. A letter after the first or last verse quotes part of it: `a` is the verse up to its first sentence break, `b` the rest. | `Scripture: Acts 26:9-11`, `Scripture: Mark 5:24b-32` |
| `> ` | The verse text, on the lines right after a `Scripture:` line, as the communicator wrote it in the manuscript. Verse numbers stay inline. A verse that starts partway in keeps its letter (`> 24b And a great crowd…`); an ellipsis at the start of a verse means it's quoted partway in. | `> 9 “I myself was convinced…` |
| `Quote:` | A quote. The quote comes first, then ` – ` and who said it. | `Quote: “You have, like no other person…” – Charles Swindoll` |
| `Text:` | Any other on-screen text: a question, a prompt, a list item. One slide. | `Text: There was a time in my life when…` |
| `Slide N:` | One slide in a slide-by-slide list, as for a Night of Prayer and Worship. A reference puts that whole range on one slide (the text shrinks to fit if it's long), in the translation in parentheses. Anything else is a text slide. | `Slide 3: Colossians 1:16 (NASB 1995)` |
| `Cue:` | A production cue at this point in the sermon (pink in TA's manuscripts). Not a slide; it's for the operator, and the tool can turn it into a slide note or a placeholder. | `Cue: Show Truman Show poster` |

Notes for the tool:

- **Scripture text:** the `>` lines are what the manuscript says, already checked against ESV by the listener. A `Scripture:` line may be followed by `# check: …` when it needs a look (`# check: Doesn't match ESV closely`). The tool can use the `>` text as is, or fetch the passage itself by reference.
- **Long passages** come as one entry (Acts 26:1-8 is eight verses). Splitting them across slides is the tool's decision.
- **Blank lines** don't mean anything; skip them.
- **Order** matters: entries, including cues, are in sermon order.

## Worship scripture file

The listener also writes a second file each Sunday for the scripture read or shown during worship, next to the sermon file:

```
/Volumes/Video_Team/_Service Prep/Sunday/<YYYYMMDD>_DAL/Sermon content/<YYYYMMDD>_DAL_worship_requests.txt
```

It uses the same format, with these differences:

- The header has no `communicator` or `passage`. The `title` starts with `Worship scripture – `, which is how the tool knows it's a worship deck.
- `theme` is `Worship Scripture`.
- Each song or moment in the plan is a cue, `Cue: Song: <name>` or `Cue: Moment: <name>`, and the passages under it follow.
- Each passage is a `Slide N:` line with a reference and no verse text; the tool fetches the text.

```
# format: sunday-requests 1
# service: 2026-11-29
# theme: Worship Scripture
# title: Worship scripture – Tyler Moffett - Luke 1
# series: Stand Alone
# translation: ESV

Cue: Moment: Call to Worship
Slide 1: Psalm 77:11-15
Cue: Song: Cornerstone
Slide 2: Philippians 3:7-11
Cue: Song: O Come All Ye Faithful (His Name Shall Be)
Slide 3: Isaiah 9:6-7
Slide 4: Philippians 2:9-11
```

What the tool does with it:

- **No nameplate**, and Communicator is left empty. Loading a sermon file afterward fills it again.
- **Layout by cue.** A passage under a `Moment:` cue (Call to Worship, Pastoral Moment) is centered, and a long one carries on to more slides; one under a `Song:` cue is split, with the right half mirroring the left. Keep the `Moment: ` and `Song: ` prefixes exactly.
- **Groups.** Each song or moment is one group in the ProPresenter file, named without the prefix (`Cornerstone`, `Call to Worship`). The cue stays in the slide notes.
- **Whole chapters** are labeled without verse numbers: `Slide 1: Psalm 117` takes the whole psalm, and `Psalm 134:1-3` (all of it) shows as `Psalm 134`.
- **File name** is `<YYYYMMDD> - Worship Scripture.probundle`.
