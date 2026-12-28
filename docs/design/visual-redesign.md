# Visual redesign: petrol and manila

Tracking document for the visual redesign approved on 2026-12-26. Each step is one task,
written tests first. All five steps are in one pull request so the whole design can be reviewed
together. Update the status table and the log with every change.

## Direction

A _gaveta_ is a drawer. The app is a petrol steel cabinet, folders are its drawers, notes are plain
sheets of paper, and manila yellow marks where you are (current view, tab, note, graph node).

Gaveta is a tool developers read in for hours, so reading comfort wins over decoration:

- Lines of about 68 characters, never more than 80.
- 19px text with 1.7 line height in a serif face already on the system.
- Text contrast between 7:1 and 14:1 on paper. No pure black or white.
- Callouts are a soft tint and a label. Links keep the weight of the text around them.
- Yellow is an accent for location only, never a background for reading.

## Steps

| Task  | Scope                                                                       | Status      |
| ----- | --------------------------------------------------------------------------- | ----------- |
| T3.23 | Palette tokens, note theme, reading styles                                  | In review   |
| T3.24 | Material Symbols icons in place of Lucide, cabinet colours and shell fonts  | In review |
| T3.25 | Layout: cabinet side, folder drawers, note tabs, metadata as tags           | In review |
| T3.26 | Graph nodes as cards, tasks view                                            | In review |
| T3.27 | Reading view: text size, line width, face, and light or dark                | In review |

Task ids continue from T3.22 and still have to be added to `docs/TASKS.md`.

## Log

### T3.23 Palette and reading styles

- Replaced the zinc and indigo tokens with the petrol palette in light and dark.
- Added `--font-reading` and `--color-hairline`. Hairlines only separate content, so the contrast
  test lists them as decorative; `--color-border` still edges controls at 3:1 or more.
- Notes sit on `--color-surface-elevated` (paper); `--color-bg` is the desk behind them.
- `--measure` is in `em`, so the line length holds when the text size changes. The rendered doc view
  adds room for the outline instead of taking it from the text column.
- Dashboard and design notes keep the sans face at 17px and the wide column.
- Dark shadows are cast from the desk colour. They were mixed from the text colour and glowed.
- Primary buttons in the shell use the shared accent instead of a separate indigo.
- `upgradeVaultAssets` now recognises every earlier default theme, so untouched vaults upgrade.

### T3.24 Icons, cabinet colours and shell fonts

- Material Symbols (outlined, weight 400) replace Lucide. Path data is copied in for the icons in
  use, so there is no icon font to load. The logo stays our own.
- Each note type has its own icon as well as its colour.
- Barlow and Barlow Condensed set the shell. Notes keep their own serif.
- `styles/cabinet-tokens.css` holds the shell colours, with a contrast test.

### T3.25 Layout

- The top bar became a petrol cabinet on the left, in every view. Folders are drawers.
- Open notes are folder tabs over a paper sheet. Tags and other names take one line; the form opens
  from a button.
- The note list marks the open note, and tabs follow back and forward.
- On narrow windows the cabinet opens as a panel.

### T3.26 Graph and tasks

- Graph nodes are cards with type icon, title and link count, and they never overlap.
- Zoom buttons, a button to show everything, and keyboard focus that brings a card into view.
- Tasks show open and done counts, dates in the reader's language and priority steps.

### T3.27 Reading view

- "Read" hides everything but the note. Text size, line width, face and paper are remembered.
- The visual editor uses the same reading values.
- Links between notes that carry an `href` open the note. They used to show an error in the frame.
- Merging the steps moved the reading bar above the new cabinet layout and gave "Read" the same
  outline as the buttons beside it.

## Known gaps

- Links to a section inside a note show as disabled rows in the connections column. The links API
  does not return enough to tell them from external links.
- The wide setting in serif is only a little wider than the default, to stay under 80 characters.
- On a phone, a full graph is too small to read until you zoom in.
- A graph line can pass behind a card it does not connect to.
- Closing the tags form drops changes that were not saved.
