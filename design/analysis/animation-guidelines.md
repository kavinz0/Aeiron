# Animation guidelines

- One easing: cubic-bezier(.2,.8,.2,1). Durations 120ms (feedback), 200ms (panels), 320ms (camera moves).
- Animate transform and opacity only. No looping decoration, no pulse on non-live elements.
- One entrance per page: content fades and rises 6px, 30ms stagger, max 6 items.
- 3D: camera transitions damped (≈320ms); explode/section interpolate over 400ms; auto-rotate off by default; flow particles conceptual and pausable.
- Numbers that change tween ≤300ms with tabular figures.
- prefers-reduced-motion or the Settings toggle: all of the above become instant; 3D renders on demand only.
