# 参与开源贡献 · Contributing to DSH Plugin Pack

> **Language**: [中文](#中文贡献指南) · [English](#english-contributing-guide)

感谢你对 **DSH Plugin Pack** 的关注！无论是修复 Bug、完善文档与翻译、优化界面交互，还是提交全新的 DeepSeek Harness (DSH) 插件，我们都非常欢迎你的 Pull Request 和 Issue。

---

## 中文贡献指南

### 1. 环境准备

- **Node.js**：`>= 22`（内置 `node:test`、`node:sqlite` 与原生 `fetch`）
- **Git**：用于 Fork、分支管理与提交 PR

### 2. 本地开发流程

```bash
# 1. Fork 本仓库并克隆到本地
git clone https://github.com/<你的用户名>/dsh-plugin-pack.git
cd dsh-plugin-pack

# 2. 创建功能或修复分支
git checkout -b feat/your-feature-name

# 3. 运行根目录挂载闸门验证基线
npm test
```

在本地 DSH 中调试单个插件时，可将 `cordis.patch.yml` 的 `path` 指向仓库中的 `packages/<插件目录>`：

```yaml
plugins:
  - name: '@hongmaple0820/dsh-wxmp'
    path: '<你的本地路径>/dsh-plugin-pack/packages/dsh-wxmp'
```

### 3. 开发与代码规范

1. **零额外运行时依赖**：所有 `packages/*` 插件禁止引入新的第三方 `dependencies`，优先使用 Node 22 内置模块与宿主 React。
2. **中英双语国际化（`zh` / `en`）**：
   - 新增或修改任何 UI 文案时，必须同步更新中文与英文翻译（`locale/zh.json`、`locale/en.json` 以及 `client.js` 内的双语字典）。
   - 确保对应插件的 `test/i18n.test.*` 全部通过。
3. **DSH 原生主题兼容**：样式仅使用 `--dsw-alias-*` 等宿主设计令牌，兼容深色/浅色主题与 `prefers-reduced-motion`。
4. **安全与隐私**：严禁提交任何真实主机 IP、SSH 私钥、密码、Cookie、Webhook Token 或个人本机盘符路径。
5. **整洁测试**：提交 PR 前确保以下校验全部通过：

```bash
npm test
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

### 4. 提交规范（Conventional Commits）

推荐按包名作用域提交：

- `feat(dsh-wxmp): ...`（新功能）
- `fix(dsh-remote): ...`（缺陷修复）
- `docs(site): ...`（文档或静态官网更新）
- `test(dsh-cicd): ...`（测试补充）
- `refactor(dsh-aihot): ...`（代码重构）

### 5. 贡献新插件

如果你想贡献一个新的 DSH 插件包，请参考 [docs/SPEC.md](./docs/SPEC.md)，在 `packages/dsh-<your-plugin>/` 下包含：
- `package.json`（符合 DSH bundle 规范、声明 `files`、`exports`、`icon`）
- `index.js` / `client.js` / `cordis.patch.yml` / `icon.svg`
- `locale/zh.json` & `locale/en.json`
- 双语 `README.md` 与 `test/smoke.mjs` + `test/i18n.test.mjs`
- 并同步更新根目录 `README.md` 与静态官网 `docs/site.js`

---

## English Contributing Guide

Thank you for your interest in **DSH Plugin Pack**! Bug fixes, documentation and translation improvements, UX refinements, and new DeepSeek Harness (DSH) plugins are all warmly welcome via Issues and Pull Requests.

### 1. Prerequisites & Setup

- **Node.js `>= 22`** (uses built-in `node:test`, `node:sqlite`, and native `fetch`)
- Fork the repository, clone locally, and create a branch (`feat/...` or `fix/...`).

### 2. Core Engineering Rules

1. **Zero Extra Runtime Dependencies**: Keep `dependencies` empty inside `packages/*`. Use Node 22 built-ins and host-provided React.
2. **Bilingual Parity (`zh` / `en`)**: Every UI change must keep `locale/zh.json`, `locale/en.json`, and in-plugin bilingual dictionaries in sync and pass `test/i18n.test.*`.
3. **Theme Tokens & Safety**: Style with DSH CSS tokens (`--dsw-alias-*`), respect `prefers-reduced-motion`, and never commit secrets, cookies, real host inventories, or personal drive paths.
4. **Verification Gate**: Run `npm test` (`node test/mount.mjs`) plus the affected package's smoke & i18n test suites before opening your PR.

### 3. Pull Request Checklist

- [ ] Followed Conventional Commits (`feat(pkg): ...`, `fix(pkg): ...`, `docs: ...`)
- [ ] Passed `npm test` and relevant package test suites
- [ ] Updated both Chinese and English copy / documentation where applicable
- [ ] Verified no secrets or personal paths are staged
