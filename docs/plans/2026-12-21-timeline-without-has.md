# Timeline: the separator colour without `:has()`

## 1. Goal

Remove the selector that made Chrome restyle whole unrelated subtrees in every app that compiles ui's classes, with the
Timeline looking exactly as before.

Acceptance criteria:

- No rule compiled from ui has a `:has()` followed, through a descendant or child combinator, by a last compound that
  names no id, class, attribute or type (`*`, `:hover`, `:first-child`, `::before`, `:not(…)`).
- An item's separator is primary exactly when the old selector made it so: the element right after the item has
  `data-completed`. That holds for steps that are not consecutive (`1, 3, 5`), reversed steps,
  items rendered by the caller's components, a non-item element in between, a `data-completed` the caller sets, nested
  timelines, and DOM changes React does not re-render (memoised items, a wrapper reordering its children).
- Light and dark look the same as `main`, computed colours and screenshots.
- A guard test keeps the costly shape out of the stylesheet ui gives apps, and out of the CSS ui writes at run time.
- `*:has(> .form-ready-component)` in `src/styles/core.css`: decided with evidence.

No issue: found while tracing a large editor in a consuming app (3,590 elements and 55–65 ms of style recalculation per
key).

## 2. Context

- `TimelineItem` had a class with the variants `has-[+[data-completed]]` and `**`, compiled by Tailwind v4.3.5 to
  `:is(.x:has(+ [data-completed]) *)[data-slot="timeline-separator"]`. `globals.css` has
  `@source "../**/*.{js,ts,tsx}"`, so the rule is in every app's stylesheet, with or without a Timeline on the page.
  An app that has ui as a folder of its own (a git submodule) and uses Tailwind's automatic detection compiles every
  file of ui, docs included, so no file here writes a costly class out whole.
- Measured in Chromium 159 (invalidation tracking): when a `:has()` anchor in the page (an editor root with a rule of
  its own) sees a child list change, Chrome applies the invalidation set shared by every non-subject `:has()` in the
  stylesheet. One rule whose `:has()` is followed by a featureless last compound makes that set "whole subtree". A
  sibling `~ *` and a named last compound (`*[data-x]`, `.b`) do not.
- CSS has no other way to look at the next sibling's state, so the item cannot colour itself from CSS alone.
- `*:has(> .form-ready-component)` is not used in ui; `FormReadyComponent`, a page root in three of the org's apps
  (about 40 places), uses the class. The element it styles is whichever app layout element wraps the page.

## 3. Approach

1. **The class.** The `has-[+[data-completed]]` variant becomes `data-next-completed`, compiled to
   `:is(.x[data-next-completed] *)[data-slot="timeline-separator"]`: same specificity and order, no `:has()`.
2. **The mark, read from the page.** The `Timeline` sets `data-next-completed` on each of its items whose next element
   sibling has `data-completed`: what the selector read, so every case in the goal follows. It reads when it mounts
   (a layout effect, before paint) and again from a `MutationObserver` on its own subtree (child lists and
   `data-completed`; callbacks run before paint). It skips change batches that cannot move an item (edits inside an
   item's content), and the items of a nested Timeline, which marks its own. `TimelineItem` stays as on `main`.
3. **The Timeline's `ref`.** The root needs the element, so the caller's `ref` (which reached the div through the
   spread props) is typed and merged with `useComposedRefs` from `radix-ui/internal` (already a dependency). It runs
   React 19 ref cleanups. That entry is undocumented, and radix-ui's changelog warns that its internal collection
   APIs may change without a major version, so a 1.x minor may change the entry too, and an app could get that
   change on a fresh install before ui's checks do. It is in 1.4.3 (the lowest version
   of the `^1.4.3` range) and in the locked 1.8.1; if it changes, the fallback is a few lines of our own that call
   each ref and its cleanup.
4. **The guard.** `src/test/no-costly-has-selector.test.ts` compiles ui with Tailwind's postcss plugin in a child node
   process, the widest way an app can: automatic detection over the whole repository plus `globals.css`. It parses
   every selector and rejects the shape above; it also checks `themeConfigToCss` for every menu option. Fixtures are
   built at run time, because the compile reads `src/test` too.
5. **`form-ready-component`.** Kept in ui for now: removing it would change the apps' layout. Proposed: each app scopes
   it to its own page container, then ui drops the universal rule in a minor release (Changed).

Custom code: the marking (no library offers a "next sibling has an attribute" observer) and the guard's selector
reader. lightningcss, which ui gets through Tailwind, can parse selectors, but it is not a direct dependency; the
reader handles selector lists, compounds, combinators, functional pseudo-classes and escapes, which is what Tailwind
and lightningcss emit. A cross-check against lightningcss's own parse agreed on every selector of the compile.

## 4. Not in scope

- Rules in the apps' own CSS and in other packages (an editor's own `:has()` anchor), and the `form-ready-component`
  rule in the apps.
- Items portaled outside the Timeline's element, moved out of it by hand, or given another `data-slot`: they are not
  marked, or keep their mark.

## 5. Verification

- Tests that fail on `main`'s `timeline.tsx` and pass after: `timeline-next-completed.test.tsx`,
  `no-costly-has-selector.test.ts`; `timeline-server.test.tsx` checks the server render.
- A Chromium bench with ui's real compiled CSS: per-edit style recalculation and invalidation reasons on `main` and on
  the branch; computed separator colours and screenshots, light and dark, before and after DOM moves.
- jsdom timings with 1,000 items on `main` and on the branch.
- The checks in `AGENTS.md`, CI, and an independent verifier on the final head.
