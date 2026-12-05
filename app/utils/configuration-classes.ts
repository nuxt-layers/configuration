/**
 * Utility classes from the SemanticPresentationTheme vocabulary (Theme
 * Manager's semantic presentation grammar), shared by the layer's components
 * and alike to Identity's and Authentication's. Kept as literal strings so
 * Tailwind finds them through tailwind.css. Sizes
 * come from Theme Manager's scales too, never Tailwind's defaults.
 *
 * Fill, Pen and Edge of one surface or control share a role and a state, and
 * advance together (hover, active and disabled). Text and borders without a
 * fill of their own sit on the card (fill-base-default). The only exceptions
 * are DELIBERATE_PAIRINGS (app/configuration-pairings.ts), each also listed in docs/contracts.md (§15);
 * tests/presentation.test.ts enforces both.
 */

// The focus indicator is the surrounding card's own edge in its active state,
// so it is judged against the surface it sits on (WCAG 1.4.11).
const focus = 'focus-visible:outline-focus focus-visible:outline-offset-focus focus-visible:outline-edge-base-active'

// Links are link-role surfaces: link pen on link fill, underlined.
const linkSurface = 'rounded-sm bg-fill-link-default px-1 text-pen-link-default underline hover:bg-fill-link-hover hover:text-pen-link-hover active:bg-fill-link-active active:text-pen-link-active'

export const configurationClasses = {
  page: 'min-h-screen bg-fill-floor-default text-pen-floor-default px-4 py-8 font-sans',
  card: 'mx-auto w-full max-w-3xl',
  title: 'mb-4 text-2xl font-semibold text-pen-base-default',
  section: 'mt-8 border-t border-edge-base-default pt-6',
  sectionTitle: 'mb-3 text-xl font-semibold text-pen-base-default',
  text: 'text-base text-pen-base-default',
  muted: 'text-sm text-pen-muted-default',
  stack: 'flex flex-col gap-4',
  row: 'flex flex-wrap items-center gap-3',
  label: 'block text-sm font-medium text-pen-base-default',
  input: `mt-1 block w-full rounded-md border border-edge-input-default bg-fill-input-default px-3 py-2 text-base text-pen-input-default aria-[invalid=true]:border-edge-error-default ${focus}`,
  fieldset: 'flex flex-col gap-4',
  legend: 'mb-2 text-base font-semibold text-pen-base-default',
  checkbox: `size-6 rounded-sm border border-edge-input-default bg-fill-input-default text-pen-input-default ${focus}`,
  // A field's own problem: an error surface of its own, under the field.
  fieldError: 'mt-1 rounded-sm border border-edge-error-default bg-fill-error-default px-2 py-1 text-sm text-pen-error-default',
  radio: `size-6 rounded-full border border-edge-input-default bg-fill-input-default text-pen-input-default ${focus}`,
  hint: 'mt-1 text-sm text-pen-muted-default',
  link: `${linkSurface} ${focus}`,
  // A link standing on its own line: at least 24px tall (WCAG 2.2 target size).
  actionLink: `inline-flex min-h-6 items-center ${linkSurface} ${focus}`,
  list: 'flex flex-col divide-y divide-edge-base-default',
  listItem: 'flex flex-wrap items-center justify-between gap-3 py-3',
  definitions: 'grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3',
  term: 'text-sm font-medium text-pen-muted-default',
  definition: 'text-base text-pen-base-default sm:col-span-2',
  code: 'font-mono text-sm break-all text-pen-base-default',
} as const
