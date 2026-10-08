# WO-036: MCP onboarding docs and connection guide

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-036 | MCP phase | Part A: M4a (after WO-031, WO-032). Part B: M4b (after WO-035) | see milestone | half session per part |

## Goal
Clients can connect an assistant without help, and know what it can and cannot do. In-portal guides, a public connection page and an optional plugin bundle, all copy-linted, carry no secrets and mark vendor steps "verify at build time".

## Context and dependencies
- Read: `MCP.md` §10, §11, §12; `PREAMBLE.md` §6 (banned words); WO-027 (consent flow), WO-033 (opt-in).

## Scope
**In:**
- **Part A (Market Brief MCP):**
  - The portal guide on the Connected assistants page.
  - `docs/clients/connect-market-brief.md`.
  - Generic steps (§11).
  - What the brief is and is not: the label, the meaning of discourse, released versions only.
  - Revoking.
- **Part B (Client MCP):**
  - `docs/clients/connect-client-mcp.md`.
  - What data the assistant sees (views), what it never sees (customer details, other workspaces), and that drafts wait for the Founder and nothing is sent.
  - The opt-in and disclosure, the vendor-region declaration, re-sign-in after a working day, the activity log, and revoking.
- **Vendor sections** for ChatGPT, Claude and Grok, each labelled "verify at build time". The coder checks current vendor documentation when the work order runs and records the date and links in the report. Grok stays "not supported until reviewed" unless OAuth support is confirmed (Q-45).
- **Optional plugin bundle** in `integrations/plugin/`:
  - a manifest, using the schema URL from the technologist review and verified at build time;
  - `mcp.json` with the URL as a variable;
  - one short skill describing when to call which tool and that results are data.
  - No secrets. Not published anywhere.

**Out:** marketplace publishing, vendor accounts, screenshots of real accounts, any price.

## Files and modules to create
- `docs/clients/{connect-market-brief.md,connect-client-mcp.md}`, `apps/web/src/copy/en.ts` (edit: Connected assistants strings)
- `integrations/plugin/{plugin.json,mcp.json,skills/using-hushline.md,README.md}`
- `tests/copy/mcp-guides.test.ts`, `tests/mcp/plugin.test.ts`

## Interfaces and types
```ts
export interface VendorNote { vendor: 'chatgpt' | 'claude' | 'grok'; status: 'verify_at_build_time' | 'verified' | 'not_supported'; checked_on: string | null; steps: string[] }
```

## Steps
1. Write the Part A guide and portal strings, then run copy lint.
2. Write the Part B guide after WO-035, including the plain-language data list generated from the view schemas, so the guide cannot drift from the code.
3. Write the vendor notes with the verification record.
4. Build the plugin bundle and its validation test.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/copy/mcp-guides.test.ts` › `connection guides and portal strings pass copy lint`
- [ ] `tests/copy/mcp-guides.test.ts` › `client guide data list matches the view schemas`
- [ ] `tests/copy/mcp-guides.test.ts` › `every vendor section carries a verification status`
- [ ] `tests/mcp/plugin.test.ts` › `plugin bundle contains no secrets, tokens or real hostnames`
- [ ] `tests/mcp/plugin.test.ts` › `mcp.json references the server url only through a variable`

## Security and privacy notes
- Guides never ask the client to paste tokens anywhere. OAuth sign-in only.
- The guide states that the client's assistant vendor processes data under the client's own terms.

## Definition of done
Global definition, plus: the Founder has read both guides (noted in the report as pending until done).

## Report to return
`PREAMBLE.md` §9, plus: vendor verification dates and sources; anything that could not be verified.
