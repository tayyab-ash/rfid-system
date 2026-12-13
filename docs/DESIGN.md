# Design

Calm, dense and legible for people who use it all day: warm paper neutrals, one color for actions, saffron for highlights, and status colors that only ever mean status. All values are in `client/src/index.css`.

## Colors

| Class | Use |
|---|---|
| `bg-background`, `bg-card` | Page, and the white cards on it |
| `bg-muted` | Sidebar, table headers, wells |
| `bg-hover` | Rows and menu items under the pointer |
| `border`, `border-input` | Dividers and cards; inputs and buttons |
| `text-foreground`, `text-muted-foreground`, `text-subtle` | Text, labels, times and hints |
| `bg-primary`, `bg-primary-hover` | The main button of a page, links, the active tab |
| `bg-accent` with `text-accent-foreground` | Active navigation, selected rows |
| `bg-saffron-soft` with `text-saffron-ink` | Highlights, such as waiting work |
| `success`, `warning`, `destructive`, `info`, each with `-soft` | Status only |
| `bg-chart-1`, `bg-chart-2` | Charts. Fixed, and safe for color-blind people |

The primary and accent colors come from the customer's brand color, with the lightness fixed for contrast. Pine (`#0e6b5c`) is the default.

Themes are Light, Dark, Classic and Match system. Classic is the light page with the dark colors inside the sidebar only: `src/index.css` gives the sidebar the `.dark` values, and `dark:` classes work there too. So the sidebar needs no colors of its own; use the classes above and both themes follow. A color made of other colors, such as `--sidebar: var(--muted)`, must be declared in the `.dark` block as well, or it stays light inside the classic sidebar.

## Type

IBM Plex Sans, and IBM Plex Mono for numbers that people compare (`<Code>`).

| Class | Size | Use |
|---|---|---|
| `text-2xl font-semibold` | 24/32 | Page title, one per page |
| `text-lg font-semibold` | 18/26 | Card title |
| `metric` | 28/34 | The number on a `StatCard` |
| `text-sm` | 14/20 | Body, the default |
| `text-xs` | 13/18 | Secondary lines |
| `overline-label` | 12/16, capitals | Table headers, labels of details |

## Building blocks

Use these instead of styling by hand: `PageHeader` (with `tabs` or `isBand` it becomes a white band), `Tabs`, `StatCard`, `DataTable`, `StatusBadge`, `EditPanel`, `DayChart`, and the class `panel` for a card.

- Spacing follows a 4 px grid. Cards have 24 px padding and are 24 px apart.
- Corners: 4 px badges, 6 px controls, 10 px cards, round for photos.
- Controls are 36 px high, small ones 28 px.
- One primary button per view. No gradients, no emoji, no colored left borders.
- Every control shows the focus ring from `index.css`. Buttons with only an icon need an `aria-label`.
- The gate screen has its own fixed green, red and amber, the same for every customer.
