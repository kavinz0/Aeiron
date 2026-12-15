# Skills audit

Verified on 2026-12-15 by listing the installed skill folders and the session's Skill tool list. "Loaded" means actually invoked in this project via the Skill tool; the others exist but have not been used yet. Commands are typed in Claude Code as shown.

| Skill | Command | Purpose | Loaded | AERION tasks |
|---|---|---|---|---|
| impeccable | `/anthropic-skills:impeccable` | design direction, critique, audit, polish | yes | Phase 1 shell, final visual review |
| frontend-design | `/frontend-design:frontend-design` | distinctive visual identity, plan → review → build | yes | design system, Overview hero |
| ui-ux-pro-max | `/anthropic-skills:ui-ux-pro-max` | UX rules, accessibility, chart guidance search | yes | forms, nav, accessibility checks |
| unslop | `/anthropic-skills:unslop` | remove AI-looking UI, passes for spacing/color/type | yes | every page review before phase close |
| ponytail | `/anthropic-skills:ponytail` | smallest complete change | yes | all coding |
| animated-chart | `/anthropic-skills:animated-chart` | looping chart graphics | yes (read) | only if a promo graphic is wanted; app charts follow dataviz rules |
| threejs-animation | `/anthropic-skills:threejs-animation` | keyframes, mixers, procedural motion | yes | explode/section tweens, flow particles |
| vercel-services, marketplace | `/vercel:vercel-services`, `/vercel:marketplace` | deploy topology, integrations | yes | Services config, Neon Postgres |
| threejs-react-three-fiber | `/anthropic-skills:threejs-react-three-fiber` | R3F patterns | not yet | Phase 3 lab |
| threejs-performance | `/anthropic-skills:threejs-performance` | draw calls, LOD, instancing | not yet | Phase 3 LOD, perf monitor |
| threejs-materials / -lighting / -geometry / -shaders / -interaction | `/anthropic-skills:threejs-*` | materials, lights, geometry, shaders, picking | not yet | Phase 3 cutaway, flow shader, selection |
| dataviz | `/dataviz` | chart form, palette validator | not yet | Phases 4, 5, 7 charts |
| design-system | `/anthropic-skills:design-system` | token architecture | not yet | Phase 1 tokens |
| emil-design-eng | `/anthropic-skills:emil-design-eng` | interaction polish | not yet | Phase 9 polish |
| break-ui | `/anthropic-skills:break-ui` | worst-case data stress test | not yet | Phase 9 QA |
| fix-layout-shift | `/anthropic-skills:fix-layout-shift` | CLS fixes | not yet | Phase 9 QA |
| choreograph, interrupt-ui | `/anthropic-skills:choreograph`, `/anthropic-skills:interrupt-ui` | grouped motion, interruptible animation | not yet | Phase 1 shell motion, Phase 3 camera |
| pdf | `/anthropic-skills:pdf` | PDF creation | not yet | Phase 8 reports |
| superpowers:test-driven-development | `/superpowers:test-driven-development` | tests first | not yet | Phase 4 calculations |
| superpowers:verification-before-completion | `/superpowers:verification-before-completion` | evidence before "done" | not yet | every phase close |
| ponytail-review | `/anthropic-skills:ponytail-review` | code review | not yet | phase close review |
| deep-research | `/anthropic-skills:deep-research` | sourced research | not yet | Phase 7 papers |

Not relevant here (video, Remotion, HyperFrames, founder, widgets, office formats) are installed but excluded.

## Skill-to-task matrix
| Phase | Skills |
|---|---|
| 0 Audit & design | impeccable, frontend-design, ui-ux-pro-max |
| 1 Shell & tokens | design-system, unslop, choreograph |
| 2 Overview & DB | dataviz, ui-ux-pro-max, ponytail |
| 3 3D lab | threejs-react-three-fiber, -performance, -materials, -shaders, -interaction, threejs-animation |
| 4 Workbench & simulation | superpowers:test-driven-development, dataviz |
| 5 Compare | dataviz, unslop |
| 6 Mission Lab | superpowers:test-driven-development, impeccable |
| 7 Research | deep-research, dataviz |
| 8 Notebook & PDF | pdf |
| 9 QA | break-ui, fix-layout-shift, emil-design-eng, ponytail-review, verification-before-completion |
