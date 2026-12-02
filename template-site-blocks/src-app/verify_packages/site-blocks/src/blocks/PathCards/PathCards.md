# PathCards

The main paths through a section: three whole-card links side by side, each a figure beside its title, a sentence and an arrow.

## When to use

- The leading choices of a docs overview, where each choice is a page of its own.

## When not to use

- A guide's two starting points: use `StartPaths`.
- A longer collection of related pages: use `CardTiles`.

## Props

| Prop | Type |
|------|------|
| `items` | `{ figure?, eyebrow?, title, text, link }[]` - `link` is the element the whole card renders as (an anchor or the router's link) with its destination and no children |

## Parts

| Role | Part |
|------|------|
| Card that navigates | kit `Card` with `render={link}` |
| Title | kit `CardTitle` rendered as `h2` |
| Sentence | kit `CardDescription` |
| Eyebrow | kit `Text` (`label`, muted) |
| Figure | a drawing in a decorative slot (144x132; 104x104 under 640px), hidden from assistive technology |

## Layout

Three equal columns with a 24px gap; one column with a 16px gap under 900px. Inside a card the figure sits beside the copy, centred; the copy runs the card's height so the arrow closes it.

## Reproduces

The designer site's docs overview paths (`.docs-paths`): 1304 wide, cards 419x249 at 1440, 350 wide at 390.

## States

Hover and keyboard focus come from the kit `Card` rendered as a link.

## Drawings

The block ships the isometric line drawings of the docs overview's paths in `illustrations/`, one scene per card, drawn for the 144 x 132 figure slot: `ShellScene` (the host shell with its two screens, for "Run Shell + MFE"), `ChangeScene` (the ruled sheet, for "Make your first change") and `KitScene` (the tray of component tiles with one picked, for the UI kit card). Each is a 400 x 320 svg that fills the slot's width; the kit carries no part that draws SVG line art, so the stylesheet paints the kit tokens itself.
