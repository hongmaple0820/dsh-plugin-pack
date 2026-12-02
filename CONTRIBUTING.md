# Contributing to DSH Plugin Pack

<p align="center">
  <strong>English</strong> · <a href="./CONTRIBUTING.zh-CN.md">简体中文</a> · <a href="./.github/README.md">README (EN)</a>
</p>

Thank you for your interest in **DSH Plugin Pack**! Bug fixes, documentation & translation improvements, UX refinements, and new DeepSeek Harness (DSH) plugins are all warmly welcome via GitHub Issues and Pull Requests.

---

## 1. Prerequisites & Local Setup

- **Node.js `>= 22`** (uses built-in `node:test`, `node:sqlite`, and native `fetch`)
- **Git**

```bash
# 1. Fork the repository and clone locally
git clone https://github.com/<your-username>/dsh-plugin-pack.git
cd dsh-plugin-pack

# 2. Create a feature or fix branch
git checkout -b feat/your-feature-name

# 3. Verify the baseline mount gate
npm test
```

To test a local package directly in DSH, point `cordis.patch.yml` to `packages/<pkg>`:

```yaml
plugins:
  - name: '@hongmaple0820/dsh-wxmp'
    path: '<path-to-repo>/packages/dsh-wxmp'
```

## 2. Engineering Guidelines

1. **Zero Extra Runtime Dependencies**: Do not add third-party `dependencies` inside `packages/*`. Prefer Node 22 built-ins and host-provided React.
2. **Bilingual Parity (`en` / `zh`)**: Any UI text change must update both English and Chinese copy (`locale/en.json`, `locale/zh.json`, and in-plugin dictionaries) and pass `test/i18n.test.*`.
3. **DSH Theme Compliance**: Use host CSS design tokens (`--dsw-alias-*`) and respect `prefers-reduced-motion`.
4. **Security & Privacy**: Never commit real host IPs, SSH keys, passwords, cookies, webhook tokens, or personal drive paths.

## 3. Verification Gate

Run all affected checks before opening a PR:

```bash
npm test
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

## 4. Commit Convention & Adding a New Plugin

- Follow Conventional Commits (`feat(dsh-wxmp): ...`, `fix(dsh-remote): ...`, `docs(site): ...`, `test(dsh-cicd): ...`).
- When contributing a new plugin under `packages/dsh-<name>/`, follow [docs/SPEC.md](./docs/SPEC.md) and include `package.json`, `index.js`, `client.js`, `cordis.patch.yml`, `icon.svg`, `locale/{en,zh}.json`, bilingual `README.md`, `test/smoke.mjs`, and `test/i18n.test.mjs`, and register it in `README.md`, `README.zh-CN.md`, and `docs/site.js`.
