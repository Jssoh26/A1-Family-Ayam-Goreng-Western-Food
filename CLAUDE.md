@AGENTS.md

# A1 Family web: notes for Claude

Start by reading `handover.md`: current state, decisions, failed attempts, legal status, open issues. The owner requires it to be read before, and updated during, every piece of work (add to it; never replace its history with a summary). Then read `PROJECT_LOG.md`, the detailed history with verified business facts and architecture decisions, and `SECURITY.md` and `docs/` as needed.

Hard rules for this repository:

- Never invent business information, prices, history, reviews or financial data.
- Never weaken server-side auth, RBAC, the audit log or the financial-immutability guarantees.
- New tables need RLS, the `a1_app` policy and grants (see `docs/DATABASE_SCHEMA.md`). Never edit an applied migration.
- Run lint, typecheck, unit tests and `node scripts/check-sql.mjs` after changes.
- When a local Postgres is available, also run the integration and e2e tests.
- Update `handover.md` as you work, and append a dated entry to `PROJECT_LOG.md` for significant work.
- This repository is public: no secrets, personal details or unpublished addresses in any file.
