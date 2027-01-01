<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Deployment source

- Production HRMS is the `8sots-hrms` Vercel project at `hrms.8sots.com.tw`. Its Git source is `shxck888/8sots`, branch `main`, root directory `hrms`.
- The repository root contains the separate public restaurant website. Preserve its files when updating HRMS. Some local workspaces contain only the HRMS subtree at their root; never push that layout over the repository root or stage its apparent website deletions.
- Keep production fixes committed under `hrms/` in GitHub. Do not leave CLI-only releases ahead of the deployment source. Use an isolated checkout when the local index contains unrelated changes.
- Preserve `vercel.json`'s `ignoreCommand` and `scripts/ignore-unaffected-build.mjs`. Website-only commits must skip HRMS builds; missing Git history and explicit redeployments must still build.
- See `docs/deployment-source.md` for verification and release steps. Never commit `.env.local`, credentials, build outputs or database dumps.
