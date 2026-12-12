# From valid classes to usable layouts

The class validator answers two questions: does this input follow the layout grammar, and will the shipped runtime CSS cover its classes? Real content and the host's available space introduce a separate question: does this rendering work?

## A concrete gap

The original README used `minmax(320px, 1fr) 240px`, a `1rem` gap, and a collapse below the `md` container breakpoint. With Tailwind's default theme and a 16px root font, that layout needs at least 576px across two columns but collapses only below 448px. At a 450px container it is valid input and still spills by 126px. The browser check in `examples/demo/e2e/measurement.spec.ts` reproduces this using compiled Tailwind CSS. It also exercises a repair using the `xl` collapse breakpoint at 576px.

A second example is a long name in a growing flex child. `flex-1` alone leaves the child's automatic minimum width in place. Adding `min-w-0` lets it shrink, while host-owned word wrapping makes the content readable. The equivalent minimum-height utility is useful inside constrained vertical flex layouts. Both utilities now belong to the finite runtime class set.

## Separate responsibilities

| Layer | What belongs here |
| --- | --- |
| `validate` | Input shape, layout grammar, variable values, container structure, finite runtime CSS coverage |
| `describe` | A readable account of the emitted layout intent |
| `measureLayout` | Actual element dimensions, excess content on each axis, and computed overflow behavior |
| Host journey | Keyboard use, semantic controls, interactions, contrast, text enlargement, meaningful content and design taste |

Product-specific tastes such as card treatment, brand colors, wording or chart styling do not belong in a layout utility allowlist. A correctly sized empty panel also needs a host check; geometry cannot tell whether the expected work arrived.

## Browser measurements

Import `measureLayout` from `tw-layout-lint/browser` and supply a record of target names and elements. The host controls these names; using `root` and region names makes the results easy to associate with an input. There are no selectors, document scans, observers, logging, automatic retries or DOM mutations inside the library. Importing the module does not read browser globals, and the core entry stays independent of it.

For each target, the result is a discriminated union:

- `measured: true` contains the bounding width and height, plus `x` and `y` measurements. Each axis has `client`, `scroll`, nonnegative `excess`, computed `overflow`, and `behavior`.
- `measured: false` has a `reason`: `missing`, `detached`, or `no-box`. Hidden elements and `display: contents` wrappers have no layout box; their descendants may need separate measurements.

Axis behavior is `fits` when there is no excess, `scrolls` when excess uses `auto` or `scroll`, `clips` for `hidden` or `clip`, and `spills` otherwise. Clipped content can be intentional, as with a preview; scrolling can be the correct behavior for a wide table. These are observations, not error codes or publication decisions.

The measurements use the element's own `clientWidth`/`scrollWidth` and height equivalents, which browsers round to integer CSS pixels. Bounding dimensions can be fractional and include transforms. The API does not detect overlap, ancestor clipping, content outside the reported scroll area, invisible text or focus problems. Run it on ordinary layout boxes after fonts, images and content settle. Repeat after a resize or content change when the host needs another snapshot.

## A useful host loop

1. Emit Tailwind layout classes and call `validate`.
2. Feed diagnostics back to the agent and revise until valid, subject to the host's real cancellation and account limits.
3. Render with the actual host components, content and theme. Measure the root and regions at the embedded panel widths, including both sides of each collapse breakpoint.
4. Include long names, large tables, empty content and enlarged text. Check light and dark themes where the host changes geometry or styling.
5. Repair the cause: track minimums, collapse timing, shrinking, wrapping or an intentional scroll area. Measure the result again.
6. Exercise the interactions and accessibility in the host's real journey before showing the result.

The agent recipe has no fixed attempt count. This library supplies diagnostics and measurements; the caller owns run cancellation, account limits and when the requested work is complete.

## Work still outside this change

This adds a measurement primitive and browser fixtures, not a constraint solver, screenshot judge or general accessibility scanner. React hosts still choose how to reference their elements and when to measure them. Consuming applications must install the dependency, import its runtime CSS and call the validator and browser measurement API. Naming the library in a product specification does not wire it into rendering.
