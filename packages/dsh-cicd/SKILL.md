---
name: dsh-cicd
description: Local-first CI/CD pipelines, multi-host deployments, rollbacks, approvals, artifacts CAS, and remote build runners via MCP or non-interactive CLI.
---

# `@hongmaple0820/dsh-cicd` Agent Skill

Use this skill when validating, planning, executing, monitoring, or rolling back CI/CD pipelines, or managing remote build runners.

## Core Closed-Loop Workflow
1. **Discover projects**: Call `cicd_projects` first to obtain valid `project` IDs, paths, and `pipe.yml` availability.
2. **Validate & plan before running**:
   - Call `cicd_validate` after any `pipe.yml` edit (or pass raw `source` to preview before saving with `cicd_pipe_save`).
   - Call `cicd_plan` to preview stages, expanded target hosts, environments, and whether production hosts (`willDeployToProd`) are impacted.
3. **Run safely**:
   - Run `cicd_run` with `{ project, target, dryRun: true }` when verifying logic safely.
   - Live deploys to production hosts require `confirm: "prod"`. Protected environments with approval gates pause with `APPROVAL_REQUIRED` — never self-approve; ask another reviewer to run `cicd_approve`.
4. **Observe & recover**:
   - Poll run status with `cicd_status` and inspect step/job logs with `cicd_logs`.
   - Roll back a failed or unwanted release immediately via `cicd_rollback` (`target` / `releaseId` / `host`).

## Runner Join Token Layer Overlay
- `runners.joinToken` in `cordis.patch.yml` acts as a baseline (`joinTokenSource: "config"`).
- **Never** tell the user to manually edit `cordis.patch.yml` to mint or rotate a runner token.
- Call `cicd_runners` with `action: "rotate_join_token"` to write `<workDir>/runner-join.token` (`joinTokenSource: "override"` or `"file"`), or `action: "reset_join_token"` to delete the local override and restore the config baseline.

## Non-Interactive CLI Usage
```bash
npx dsh-cicd tools --json
npx dsh-cicd call cicd_projects --json '{}'
npx dsh-cicd call cicd_plan --json '{"project":"demo"}'
```
