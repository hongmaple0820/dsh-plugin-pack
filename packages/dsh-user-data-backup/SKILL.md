---
name: dsh-user-data-backup
description: Inspect DSH profile data assets, list local recovery snapshots, test remote sync connectivity, and run SHA-256 verified cloud backups.
---

# `@hongmaple0820/dsh-user-data-backup` Agent Skill

Use this skill to audit local DSH profile backup health, check rollback snapshots, test configured cloud destinations (GitHub / WebDAV / S3), and trigger verified encrypted backups without exposing credentials.

## Available MCP Tools
- **`backup_status`**: Read-only profile asset counts, recovery snapshot count, and remote destination summary (`configured`, `kind`, `target`, schedule, last result). Never returns secrets or tokens.
- **`backup_recoveries`**: Read-only list of local recovery snapshots created prior to restores (ordered newest first, with `operationId`, `createdAt`, `fileCount`, `settingsCount`).
- **`backup_remote_test`**: Test connectivity and read permission of the configured remote target and report existing remote backup item count.
- **`backup_sync_now`**: Export selected components (automatically excluding unencrypted credentials), upload to the configured destination, and verify SHA-256 read-back integrity.

## Recommended Workflow
1. Call `backup_status` first.
2. If `remote.configured === false`, instruct the user to configure a GitHub, WebDAV, or S3 destination in the **Local User Data Backup** panel (tools never modify remote credentials).
3. Before triggering `backup_sync_now`, optionally run `backup_remote_test` to confirm reachability.
4. Before any manual restore/rollback troubleshooting, inspect available rollback points via `backup_recoveries`.
