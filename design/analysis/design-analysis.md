# Design analysis

## Provided images

**Orion flight control (P1).** Layout is a classic ops display: chronological events on the left, the vehicle in the middle with body axes drawn on it, grouped telemetry (trajectory, attitude, propulsion, separation) on the right. Numbers are monospaced, cyan, right-aligned, always with units. Green appears only next to nominal states. Strength: you can read the vehicle state in one glance. Weakness for us: it is a live-ops screen; AERION is analysis, so the right column becomes specs and derived values with provenance instead of live telemetry.

**AERION concept boards (P2, P3).** Useful as a map of the product: overview with quick stats and activity, 3D engine lab with mode tabs, workbench calculator plus charts, mission stepper with Earth/Moon, knowledge graph, compare radar with insights, report preview. Problems: glow on everything, saturated blue turbofan, stats that look real but are invented. We keep the information architecture and drop the effects and the numbers.

**Simulation hub (P4).** Strong workflow framing (Setup → Simulation → Post-process → Reports) and a velocity field with a colorbar. Lesson: a stepper makes long tasks legible, and any colored field needs a labeled scale. We will not imply CFD fidelity we don't have; our "flow" view is conceptual and labeled as such.

## Patterns that recur across references
1. Navigator left, object center, inspector right (Open MCT, Fluent, P1).
2. Stacked series share one time or x axis (Open MCT).
3. Limits and warnings are bands and icons, not recolored numbers (Open MCT gauges).
4. Modes of one model rather than separate pages (NASA GRC turbofan buttons).
5. Quiet chrome, one accent, content carries color (Linear, Raycast).
6. Command palette as primary navigation for power users (Raycast).

## What AERION does differently
Every number carries its provenance mark (kind, condition, grade). That is the signature, carried from v1. Nothing in the references does this; it is the reason the product exists.
