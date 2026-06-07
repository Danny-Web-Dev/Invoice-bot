# CLAUDE.md — Personal code style instructions

## Core philosophy
Readable and lean code above all. If it looks heavy, it is wrong.
Small focused files. No file should do more than one thing.

---

## Control flow
- No `else` keyword — ever. Use early returns and guard clauses instead.
- Fail fast at the top of every function. Happy path lives at the bottom.
- Short ternaries are fine. Nested ternaries are not.

```ts
// bad
const greet = (name?: string) => {
  if (name) {
    return `Hello ${name}`
  } else {
    return 'Hello stranger'
  }
}

// good
const greet = (name?: string) => {
  if (!name) return 'Hello stranger'
  return `Hello ${name}`
}

// also good (short ternary)
const greet = (name?: string) => name ? `Hello ${name}` : 'Hello stranger'
```

---

## Syntax
- ES6+ always: arrow functions, destructuring, optional chaining, nullish coalescing
- Named exports only — no default exports unless the framework forces it (e.g. Next.js pages)
- Arrow functions for everything except class methods
- `async/await` over promise chains — never `.then().catch()`
- `const` by default, `let` only when reassignment is needed, never `var`
- Template literals over string concatenation

```ts
// bad
function fetchInvoice(id) {
  return api.get('/invoices/' + id).then(res => res.data)
}

// good
export const fetchInvoice = async (id: string) => {
  const { data } = await api.get(`/invoices/${id}`)
  return data
}
```

---

## Functions
- One responsibility per function
- If a function needs a comment to explain what it does, split it
- Prefer pure functions — side effects at the edges, not the core
- Destructure parameters when there are more than 2

```ts
// bad
const processInvoice = (invoice, upload, notify, retry) => { ... }

// good
const processInvoice = ({ invoice, upload, notify, retry }: ProcessInvoiceParams) => { ... }
```

---

## File structure
- One concept per file — no "utils.ts" dumping grounds
- Co-locate types with the module that owns them
- Index files for re-exports only, never for logic
- File names: kebab-case, singular (`invoice-writer.ts` not `invoiceWriters.ts`)

```
src/
  services/
    vision/
      vision.service.ts      ← logic
      vision.types.ts        ← types owned by this module
      vision.test.ts         ← tests live next to source
    sheets/
      sheets-client.ts
      sheets-writer.ts
      sheets-writer.test.ts
```

---

## TypeScript
- Strict mode always (`"strict": true` in tsconfig)
- No `any` — use `unknown` and narrow, or model it properly
- Prefer `type` over `interface` unless you need declaration merging
- Zod for all external/untrusted data (API responses, env vars, bot messages)
- Infer types from Zod schemas — don't duplicate them manually

```ts
// bad
interface InvoiceData {
  supplierName: string
  totalAmount: number
}

// good
import { z } from 'zod'

export const InvoiceSchema = z.object({
  supplierName: z.string(),
  totalAmount: z.number(),
})

export type InvoiceData = z.infer<typeof InvoiceSchema>
```

---

## Error handling
- Never swallow errors silently
- Typed errors — wrap external errors into domain errors at the boundary
- Guard clauses for validation, try/catch only for genuinely exceptional failures
- Always propagate context when re-throwing

```ts
// bad
try {
  await appendRow(data)
} catch (e) {
  console.log('error')
}

// good
try {
  await appendRow(data)
} catch (cause) {
  throw new Error(`Failed to append invoice row for ${data.invoiceNumber}`, { cause })
}
```

---

## React (when applicable)
- Functional components only
- Custom hooks for any logic that isn't pure render
- Props destructured inline
- No prop drilling past 2 levels — use context or composition
- `useCallback` / `useMemo` only when there is a measurable perf reason

---

## Testing
- Tests live next to source: `foo.test.ts` beside `foo.ts`
- Unit test pure functions directly; mock I/O at the boundary
- Test behaviour, not implementation — don't assert on internals
- One concept per test, descriptive names in plain English
- Prefer `vi.fn()` stubs over full mocks when possible

---

## What to avoid
- `else` blocks
- `any` type
- Default exports (except framework-required)
- Large files (if scrolling feels long, split it)
- Commented-out code
- `.then()` chains
- Magic strings — use a `const` or enum
- Mutating function arguments
- commenting in the code, the code itself should be readable