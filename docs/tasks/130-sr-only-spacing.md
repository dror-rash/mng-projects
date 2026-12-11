# Task 130: Accessible names keep their space under jsdom 31 (sr-only text)

- **Status:** in-review
- **Type:** bug
- **Milestone:** none (dependency upkeep, alongside M15)
- **Epic:** none
- **Security review:** no
- **Zone / package:** `apps/dashboard` (13 files: row actions and the home page's week stats)
- **Feature file:** none (no behavior change in a browser; the unit test that failed is the reproduction)
- **Depends on:** nothing. Unblocks Dependabot PR #142 (jsdom 26 → 31). Owner 2026-12-11: "fix the sr-only spacing for jsdom 31".

## Why
Buttons name their record for screen readers with `Remove<span className="sr-only"> {label}</span>`. The accessible-name algorithm trims each element's text and adds a separator only around non-inline elements. jsdom 26 reported every element as `display: block`, so the names came out "Remove Voltage"; jsdom 31 reports `<span>` as inline, so they come out "RemoveVoltage" and `getByRole("button", { name: "Remove Voltage" })` fails (#142's `verify`). The name depends on how an environment computes `display`, so the markup is fragile even though browsers read it correctly today.

## Scope
- In all 17 places, the space moves out of the `sr-only` span into the text before it: `Remove <span className="sr-only">{label}</span>`. The home page's week stats get `{stat.label}{" "}` before `<span className="sr-only">this week</span>`.

## Out of scope
- Merging #142: it goes through CI after this task (Node 22 there; jsdom 31 needs Node ^22.22.2, ^24.15 or ≥26, and this machine has 23.6).

## Acceptance criteria
- [x] No `sr-only` span starts with a space (`git grep 'sr-only"> '` finds nothing); nothing glues text to an `sr-only` span either.
- [x] lint, typecheck and every unit test pass on jsdom 26.
- [ ] CI `verify`, `e2e` and `security` pass (the e2e suite queries these buttons by name in a real browser).
- [ ] #142's `verify` passes after this merges.

## Progress log
- 2026-12-11 – Done in lane 2. jsdom 31 couldn't run locally: Node 23.6 is outside its engine range, and downloading a separate Node binary was refused by the session's permissions, so the jsdom 31 check is #142's CI run.

## Parking lot
- This machine runs Node 23.6 while `.nvmrc` says 22; `scripts/doctor.sh` doesn't check the Node version against `.nvmrc`.
