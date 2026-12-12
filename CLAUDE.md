# CLAUDE.md — Agent rules for this project

These rules apply to every task in this repository. They override default agent behaviour.

## 1. Source of truth
- Read `docs/PRD.md` and `docs/HLD.md` before every task.
- If a decision changes, update the PRD/HLD in the same slice (and say so in the commit body).
- If anything is ambiguous or a decision isn't covered by the PRD/HLD, **STOP and ask**. Don't guess.

## 2. Strict TDD
For each behaviour:
1. **Red** — write the failing test(s) for one behaviour, run them, show the failure output, commit as `test: <behaviour> (red)`.
2. **Green** — write the minimum code to pass, run the full relevant suite, commit as `feat: <behaviour> (green)` (or `fix:` where appropriate).
3. **Refactor** — if useful, refactor with tests still green, commit as `refactor: ...`.

- Never commit failing tests except in the red commit.
- Never write implementation before its test.
- Config/tooling/docs changes that have no behaviour use `chore:`, `build:`, `docs:`, `test:` (infra) as appropriate.

## 3. Commits
- Conventional commits, small and descriptive. The body explains **what and why**.
- **Every commit created by the agent** must end with two empty lines followed by exactly:

  ```
  Co-authored-by: Claude Code <noreply@anthropic.com>
  ```

  and the body must say briefly what the AI did (e.g. "AI wrote the tests and implementation; reviewed by me.").
- Never use `--no-verify`, never rewrite pushed history, never commit `.env` or secrets.

## 4. USER SECTIONS (hard stop protocol)
When a prompt says **"YOUR SECTION"**:

1. Finish and commit all of the agent's own pending work first (with the trailer), so history is clean.
2. Write ONLY the failing tests for the user's section, run them, and commit as `test: <behaviour> (red)` with the trailer. If the section says "no tests", write nothing.
3. NEVER write, paste, or suggest code bodies for the user's implementation. Allowed: file names, function signatures, and at most 5 one-line hints (concepts, not code).
4. Print this banner exactly, filled in, then STOP:

   ```
   ==================== 🧑 YOUR SECTION ====================
   Implement: ...
   Files: ...
   Done when: ...
   Then commit it yourself:  git commit -m "..."
   Reply "committed" when done. I will verify with git log and wait until then.
   =========================================================
   ```

5. Do not run any further task, create files, or commit anything until the user replies. If the user sends a different task first, remind them the section is still open and ask whether to continue anyway.
6. When the user replies "committed": run `git log -3 --format="%h %an %s%n%b"` and the relevant tests. Verify there is a new commit after the red commit, that it has **no** Co-authored-by trailer, and that tests are green. If not, say what's missing and keep waiting. Don't fix the user's code.
7. If the user explicitly asks for help with their section, give the help, and remind them that the resulting commit must carry the Co-authored-by trailer.

## 5. Code style
- TypeScript `strict`, no `any`, small functions, meaningful names.
- Comments only where intent isn't obvious. No dead code.
- SOLID: routes → controllers → services → repositories (see HLD §2); inject dependencies (incl. `Clock`); never call `new Date()` / SQL `NOW()` inside business logic.
- Plain parameterised SQL via `pg`; zod at the HTTP boundary; uniform error format (PRD §5).

## 6. After each slice
- Run lint + typecheck + tests (backend and/or frontend as touched).
- Then push to `origin main`.
