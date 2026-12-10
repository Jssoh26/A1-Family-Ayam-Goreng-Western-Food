@AGENTS.md

# A1 Family web: notes for Claude

Start by reading `PROJECT_LOG.md`. It is the handoff log: verified business facts, architecture decisions, test status and open items. Then read `SECURITY.md` and `docs/` as needed.

Hard rules for this repository:

- Never invent business information, prices, history, reviews or financial data.
- Never weaken server-side auth, RBAC, the audit log or the financial-immutability guarantees.
- New tables need RLS, the `a1_app` policy and grants (see `docs/DATABASE_SCHEMA.md`). Never edit an applied migration.
- Run lint, typecheck, unit tests and `node scripts/check-sql.mjs` after changes.
- When a local Postgres is available, also run the integration and e2e tests.
- Append a dated entry to `PROJECT_LOG.md` for significant work.
