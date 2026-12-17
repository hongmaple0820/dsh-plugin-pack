---
name: dsh-wxmp
description: WeChat Official Account reader, album/hot-topic curator, daily AI briefing generator, and watch-word radar via MCP tools.
---

# `@hongmaple0820/dsh-wxmp` Agent Skill

Use this skill to read WeChat MP articles, curate albums, track hot topics, manage watch-word alerts, and generate daily AI briefings.

## Login-Free Capabilities (Work Immediately Without QR Scan)
- **`wxmp_discover_hot`**: Fetch cross-platform AI/tech hot trends (bypassing WeChat 200013 rate limits).
- **`wxmp_subscribe_album`** / **`wxmp_discover_album`**: Discover and subscribe to public WeChat article albums without MP admin login.
- **`wxmp_daily_briefing`**: Generate or inspect the daily AI briefing from local articles + hot trends + watch radar.
- **`wxmp_list_subscriptions`** / **`wxmp_read_articles`** / **`wxmp_read_article`**: Query locally synced subscriptions/articles and read full Markdown content.
- **`wxmp_hot_articles`** / **`wxmp_trends`** / **`wxmp_watch_radar`**: Analyze cross-account resonance and manage keyword watch rules.

## Login-Required Capabilities
1. Check `wxmp_login_status` first.
2. If not logged in (`LOGIN_EXPIRED`), ask the user to scan the QR code in the **公众号 / WeChat MP** Workbench tab, OR fall back to the login-free tools above.
3. Once logged in: `wxmp_search_accounts` → `wxmp_subscribe` → `wxmp_sync` → `wxmp_read_articles` → `wxmp_read_article`.

## Rate-Limit & Recovery Handling
- `FREQ_CONTROL` is retryable (`retryable: true`): read cached articles with `wxmp_read_articles` or use album subscriptions / WeRead fallback instead of hammering upstream endpoints.
- Any `wxmp_subscribe`, `wxmp_unsubscribe`, or `wxmp_watch_radar` mutation automatically broadcasts SSE updates so the open Workbench UI refreshes live.
