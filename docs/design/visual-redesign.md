# Visual redesign: petrol and manila

Tracking document for the visual redesign approved on 2026-12-26. Each step is one task and one
pull request, written tests first. Update the status table and the log in the same pull request
as the change.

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
| T3.24 | Material Symbols icons in place of Lucide, cabinet colours and shell fonts  | Not started |
| T3.25 | Layout: cabinet side, folder drawers, note tabs, metadata as tags           | Not started |
| T3.26 | Graph nodes as cards, tasks view                                            | Not started |
| T3.27 | Reading view: text size, line width, face, and light or dark                | Not started |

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
