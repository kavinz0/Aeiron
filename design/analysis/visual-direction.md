# Visual direction and design system

Character: exact, calm, nocturnal. World: a flight-test control room at night, instrument glass, blueprint ink.

## Color (Kavin's palette; contrast checked against bg-elevated)
| Token | Hex | Use |
|---|---|---|
| --bg | #050A14 | app background |
| --bg-2 | #091321 | sidebar, top bar |
| --surface | #0D1929 | cards, panels |
| --surface-2 | #101F32 | raised panels, inputs, hover |
| --line | rgba(164,179,199,.12) | hairlines |
| --text | #F2F6FC | primary |
| --text-2 | #A4B3C7 | secondary |
| --text-3 | #6D7E94 | muted, axis labels (large/secondary text only) |
| --accent | #168BFF | primary action, selection |
| --cyan | #00D5FF | numerals of interest, active plot series |
| --violet | #876BFF | research/graph, calculated values |
| --amber | #FFB547 | warnings, condition-sensitive values |
| --ok | #3FCF8E | verified / grade A |
| --danger | #FF6B6B | errors, invalid inputs |
Family hues for charts: rocket #168BFF, electric #00D5FF, air-breathing #A4B3C7, conceptual #876BFF.
Rules: no gradients on surfaces, no glow, no glass. Accent on ≤1 control per region.

## Type
Geist (UI), Geist Mono (all numbers and units, tabular), Newsreader kept only for page titles. Scale: 12 / 13 / 14 / 16 / 20 / 28 / 40. Weights 400/500, 600 rare. Sentence case labels.

## Space, grid, size
4px grid. Steps 4 8 12 16 20 24 32 40 56. Sidebar 248 (collapsed 64). Top bar 52. Panel padding 16 (dense) / 20. Controls 32 h (dense) / 36, touch 44 on coarse pointers.

## Radius and elevation
Controls 8, cards 12, panels 14; nested = outer − padding (min 4). Depth from surface steps + hairlines; single shadow `0 8px 24px rgba(0,0,0,.35)` only for popovers/dialogs.

## States
Hover: surface step. Focus: 2px #168BFF ring, 2px offset. Disabled: 40% opacity, no pointer. Loading: skeleton bars in --surface-2. Empty: one sentence + one action. Error: cause + fix + retry.

## Charts
Muted grid (--line), mono tick labels in --text-3, units in axis titles, direct labels when ≤4 series, missing data shown as gaps never zero, condition noted under the chart.

## Icons
lucide-react, 16px, stroke 1.5, color of the text role.
