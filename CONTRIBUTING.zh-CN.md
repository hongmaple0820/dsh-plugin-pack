# 参与开源贡献 · DSH Plugin Pack

<p align="center">
  <a href="./CONTRIBUTING.md">English</a> · <strong>简体中文</strong> · <a href="./README.zh-CN.md">简体中文 README</a>
</p>

感谢你对 **DSH Plugin Pack** 的关注！无论是修复 Bug、完善文档与中英翻译、优化界面交互，还是提交全新的 DeepSeek Harness (DSH) 插件，我们都非常欢迎你的 Issue 与 Pull Request。

---

## 1. 环境准备与本地开发

- **Node.js `>= 22`**（使用内置 `node:test`、`node:sqlite` 与原生 `fetch`）
- **Git**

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

## 2. 开发与代码规范

1. **零额外运行时依赖**：所有 `packages/*` 插件禁止引入新的第三方 `dependencies`，优先使用 Node 22 内置模块与宿主 React。
2. **中英双语国际化（`en` / `zh`）**：新增或修改任何 UI 文案时，必须同步更新英文与中文翻译（`locale/en.json`、`locale/zh.json` 及前端词典）并确保 `test/i18n.test.*` 全部通过。
3. **DSH 原生主题兼容**：样式仅使用 `--dsw-alias-*` 等宿主设计令牌，兼容深浅主题与 `prefers-reduced-motion`。
4. **安全与隐私**：严禁提交真实主机 IP、SSH 私钥、密码、Cookie、Webhook Token 或个人本机盘符路径。

## 3. 提交 PR 前全量自检

```bash
npm test
node --test packages/dsh-wxmp/test/*.mjs
node packages/dsh-remote/test/smoke.mjs && node --test packages/dsh-remote/test/i18n.test.mjs
node packages/dsh-cicd/test/smoke.mjs && node --test packages/dsh-cicd/test/i18n.test.mjs
node packages/dsh-aihot/test/smoke.mjs && node --test packages/dsh-aihot/test/i18n.test.mjs
node packages/dsh-sidebar-layout/test/smoke.mjs && node --test packages/dsh-sidebar-layout/test/i18n.test.mjs
npm --prefix packages/dsh-user-data-backup test
```

## 4. 提交规范与新增插件

- 使用 Conventional Commits（如 `feat(dsh-wxmp): ...`、`fix(dsh-remote): ...`、`docs(site): ...`、`test(dsh-cicd): ...`）。
- 若贡献新插件，请参考 [docs/SPEC.md](./docs/SPEC.md) 在 `packages/dsh-<name>/` 下提供完整清单、双语 `locale/{en,zh}.json`、`README.md`、`test/smoke.mjs` 与 `test/i18n.test.mjs`，并同步更新 `README.md`、`README.zh-CN.md` 和静态官网 `docs/site.js`。
