# Lessons

The orchestrator adds a line when a review, QA or security finding is a *kind* of mistake that could happen again. When the same kind shows up twice, the tech-lead turns it into a rule (CLAUDE.md, an agent's conventions, or a guard rule) and marks the line `→ rule: <where>`.

| Date | Task | Found by | Kind of mistake | Rule |
|---|---|---|---|---|
| 2026-12-11 | 130 | CI (#142, jsdom 31) | Screen-reader text that relies on a space *inside* an inline `sr-only` span (`Remove<span className="sr-only"> {name}</span>`): the accessible name loses the space where spans are inline. Put the space before the span. | |
