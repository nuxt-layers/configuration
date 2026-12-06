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
  page: 'min-w-0 w-full bg-fill-floor-default text-pen-floor-default font-sans',
  card: 'w-full min-w-0 border-0! p-step-sm! sm:p-step-md!',
  title: 'mb-step-sm text-2xl font-semibold text-pen-base-default',
  section: 'mt-8 border-t border-edge-base-default pt-6',
  sectionTitle: 'mb-3 text-xl font-semibold text-pen-base-default',
  text: 'text-base wrap-anywhere text-pen-base-default',
  muted: 'text-sm wrap-anywhere text-pen-muted-default',
  stack: 'flex min-w-0 flex-col gap-step-md',
  row: 'flex min-w-0 flex-wrap items-center gap-step-sm',
  label: 'block text-sm font-medium text-pen-base-default',
  input: `mt-1 block min-h-[44px] min-w-0 w-full rounded-md border border-edge-input-default bg-fill-input-default px-3 py-2 text-base text-pen-input-default aria-[invalid=true]:border-edge-error-default ${focus}`,
  fieldset: 'flex min-w-0 flex-col gap-step-md',
  legend: 'min-w-0 wrap-anywhere text-base font-semibold text-pen-base-default',
  checkbox: `size-6 shrink-0 rounded-sm border border-edge-input-default bg-fill-input-default text-pen-input-default ${focus}`,
  // A field's own problem: an error surface of its own, under the field.
  fieldError: 'mt-1 rounded-sm border border-edge-error-default bg-fill-error-default px-2 py-1 text-sm text-pen-error-default',
  radio: `size-6 shrink-0 rounded-full border border-edge-input-default bg-fill-input-default text-pen-input-default ${focus}`,
  hint: 'mt-1 text-sm text-pen-muted-default',
  link: `${linkSurface} ${focus}`,
  // A standalone link uses the preferred 44 CSS px touch target.
  actionLink: `inline-flex min-h-[44px] max-w-full items-center wrap-anywhere ${linkSurface} ${focus}`,
  toolbarAction: `inline-flex min-h-[44px] min-w-0 items-center justify-center gap-step-xs rounded-control border border-edge-base-default bg-fill-base-default px-step-sm py-step-xs text-sm font-medium text-pen-base-default hover:border-edge-base-hover hover:bg-fill-base-hover hover:text-pen-base-hover active:border-edge-base-active active:bg-fill-base-active active:text-pen-base-active ${focus}`,
  list: 'flex flex-col divide-y divide-edge-base-default/50',
  listItem: 'min-w-0 py-step-md',
  definitions: 'grid min-w-0 grid-cols-1 gap-step-sm @min-[40rem]/workspace:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]',
  term: 'min-w-0 wrap-anywhere text-sm font-medium text-pen-muted-default',
  definition: 'min-w-0 wrap-anywhere text-base text-pen-base-default',
  code: 'font-mono text-sm break-all text-pen-base-default',
} as const
