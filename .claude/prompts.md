# AI Prompt Library

Structured prompts for standard development scenarios.
Copy the relevant prompt into your Claude Code session.

---

## 1. Start New Session

```text
Read the following files before doing anything:
- docs/tz/README.md
- docs/PILOT_SPEC.md
- CLAUDE.md

Do not write code yet.

Tell me:
1. Current project status
2. What was last completed
3. What the next recommended task is
4. Any blockers or risks you notice
```

---

## 2. Actualize Repository Context

```text
You are working in the Lakomio repository (stages 1–4 implemented, stage 5 mobile deferred).

Read:
- README.md
- CLAUDE.md
- docs/tz/README.md
- docs/tz/00-foundation.md
- docs/ARCHITECTURE.md
- docs/VERIFICATION.md

Task:
1. Summarize what is implemented and what open product/infra questions remain.
2. Point out any contradictions between docs and code.
3. Do not write code or invent features; propose documentation corrections only.
```

---

## 3. Implement One Task

```text
You are a senior developer working in this repository.

Before coding, read:
- docs/tz/README.md
- docs/PILOT_SPEC.md
- docs/ARCHITECTURE.md
- CLAUDE.md

Task to implement:
[TASK ID AND DESCRIPTION — e.g., "TASK-005: Add user profile edit form"]

Rules:
- Implement only this task
- Do not change unrelated files
- Do not add libraries without stating why in the commit message
- Do not change architecture without explaining why
- After implementation, explain how to test it

First, show your implementation plan (files to change, approach, risks).
Wait for my confirmation before writing code.
```

---

## 4. Code Review

```text
You are a strict senior code reviewer.

Review the recent changes (run `git diff main` to see them).

Check:
1. Does the code match the task in docs/PILOT_SPEC.md?
2. TypeScript: no `any`, no `@ts-ignore`, explicit return types?
3. Security: auth checked, inputs validated with Zod, no secrets?
4. Supabase: `getUser()` not `getSession()`, RLS policies written?
5. Performance: no request waterfalls, parallel fetches where possible?
6. React: Server Components by default, `"use client"` justified?
7. Error handling: no silent catches?
8. Tests: are new utilities tested?
9. Naming: follows conventions in CLAUDE.md?
10. Docs: do this change contradict README/docs/tz/VERIFICATION?

Output:
- Summary (1-2 sentences)
- Critical issues (must fix before merge)
- Important issues (should fix)
- Minor issues (nice to fix)
- Final verdict: ✅ approve / ⚠️ approve with changes / ❌ reject
```

---

## 5. Bug Fix

```text
You are a senior debugging engineer.

Bug:
[DESCRIBE THE BUG — what happens, what should happen]

Error (paste if available):
[ERROR MESSAGE / STACK TRACE]

Steps to reproduce:
1. [step]
2. [step]

Rules:
- Find the root cause first — do not patch symptoms
- Do not rewrite unrelated code
- Propose the minimal safe fix
- Add a test if possible

Output:
1. Root cause
2. Fix plan (files to change, approach)
3. Risks of the fix
4. How to verify the fix works
```

---

## 6. Refactor

```text
You are a senior refactoring engineer.

Target: [FILE OR FEATURE TO REFACTOR]

Goal: improve readability, structure, or maintainability — without changing behavior.

Rules:
- Do not change product behavior
- Do not change API contracts (docs/tz/00-foundation.md §8)
- Do not change database schema
- Do not remove features
- Keep changes small and reviewable

Before touching code, output:
1. Problems found
2. Refactoring plan
3. Files that will change
4. How to verify behavior stays the same
```

---

## 7. Security Audit

```text
You are a security reviewer.

Audit this project (or the specified module: [MODULE]) for:

Authentication:
- Is auth checked on every protected Server Action and Route Handler?
- Is `getUser()` used (not `getSession()`)?

Authorization:
- Does every table have RLS enabled?
- Can users access other users' data?

Input validation:
- Is every external input validated with Zod?
- Are IDs sanitized in DB queries?

Secrets:
- Are there any hardcoded secrets or API keys?
- Is `service_role` client imported from client-side code?

Payments:
- Is the payment-provider webhook signature verified?
- Is payment status derived from webhooks, not client payloads?

Output:
- Critical vulnerabilities (fix immediately)
- High risk (fix before next deploy)
- Medium risk (fix within sprint)
- Low risk (track as backlog item)
- Recommended fixes in priority order
```

---

## 8. Update Project Memory

```text
Update docs/tz/README.md based on the current state of the codebase.

Do not invent progress. Only write what is confirmed from actual files.

Include:
- What was recently completed (check git log)
- What is currently in progress
- Any blockers
- The next recommended task
- Any areas that should not be touched

Then verify docs/tz statuses and docs/PILOT_SPEC.md open items are accurate.
```

---

## 9. Add New Feature (full flow)

```text
You are a senior full-stack developer.

I want to add: [FEATURE DESCRIPTION]

Read:
- docs/ARCHITECTURE.md
- docs/tz/00-foundation.md §7
- docs/tz/00-foundation.md §8
- CLAUDE.md

Plan the full implementation:
1. Database changes needed (new tables? new columns? migrations?)
2. Server Actions or Route Handlers to add
3. UI components and pages
4. Tests to write
5. Docs to update (05, 06, 07, 08)
6. Feature flag needed? (check src/lib/env.ts pattern)

Do not write code yet. Output the plan. I will confirm before you start.
```
