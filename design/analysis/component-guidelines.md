# Component guidelines

- **Shell:** sidebar (logo, 10 sections, collapse), top bar (breadcrumbs, Cmd+K search, notifications, quick actions, workspace menu). Mobile: drawer.
- **Panel:** title row (14/500) + optional actions; body padding 16. No nested panels deeper than one level.
- **Value:** number in mono + unit + KindMark glyph + grade on hover. Missing = em dash with "not published" tooltip. Never 0.
- **Buttons:** primary (accent fill, 1 per region), secondary (surface-2 + hairline), ghost (text only). Label = verb + noun.
- **Inputs:** label above, unit suffix inside, helper or error text below, server-side validation mirrored.
- **Stepper:** numbered only because the content is a sequence (Mission Lab, Simulation). Shows done/current/todo and lets you go back.
- **Tables:** sticky header, right-aligned numerics, row hover step, keyboard focus ring per row, pagination 25/50/100.
- **Charts:** see visual-direction. Each chart has a caption line: dataset scope, condition, count.
- **Graph:** canvas + list side by side; context panel on select.
- **Dialogs:** confirm destructive actions naming the object; Esc closes; focus trapped.
- **Toasts:** action name in past tense ("Comparison saved").
