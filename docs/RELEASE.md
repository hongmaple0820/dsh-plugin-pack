# 发版与离线分发指南（Release Guide）

本仓库提供**一键浏览器授权发版 + GitHub 云端离线整包 Release** 的双轨流程。你只需要在浏览器里点一次授权，其余（同步市场清单、跑测试、打包校验、按依赖顺序发布、推标签、产出离线整包）全部由脚本完成。

- 核心编排器：[`scripts/release.mjs`](../scripts/release.mjs)
- 更新日志自动化：[`scripts/changelog-draft.mjs`](../scripts/changelog-draft.mjs)
- 离线打包器：[`scripts/pack-offline.mjs`](../scripts/pack-offline.mjs)
- 离线安装向导：[`scripts/offline-setup.mjs`](../scripts/offline-setup.mjs)（随离线整包分发，支持 `BUNDLE-SHA256SUMS.txt` 校验与断网接入）
- 云端 Release：[`.github/workflows/release.yml`](../.github/workflows/release.yml)

---

## 1. 前置条件

| 项目 | 要求 | 检查方式 |
| :--- | :--- | :--- |
| Node.js | **>= 22**（用到原生 ESM、`node:test`） | `node -v` |
| Git | 已在 `main` 分支，且已配置 `origin` | `git status` / `git remote -v` |
| npm 账号 | 有 `@hongmaple0820` scope 的发布权限 | 脚本会引导浏览器授权 |
| 工作区 | **干净**（无未提交改动） | `git status --porcelain` 应为空 |
| 发布源 | 必须 `https://registry.npmjs.org/`（脚本强制，绕开国内只读镜像） | 脚本自动处理 |

> npm 的 `publish` 只认官方源。本机 `.npmrc` 若指向 `registry.npmmirror.com`，脚本会自动带 `--registry=https://registry.npmjs.org/` 覆盖，无需你手动改配置。

---

## 2. 最快用法（三条命令）

### 方式 A：双击运行（推荐，最省事）

在资源管理器打开仓库根目录，**双击 `release.cmd`**。

它会：打开终端 → 同步市场清单 → 跑全量测试 → 打包校验 → **自动弹出浏览器授权页** → 你点一次 `Authorize` → 自动继续发布并推标签。

### 方式 B：PowerShell 一条命令

```powershell
.\release.ps1
```

### 方式 C：只发 npm、不推 Git 标签

```powershell
.\release.ps1 -Mode npm-only
```

> macOS / Linux / Git Bash 用 `./release.sh`，参数同名。

---

## 3. 模式速查表

| `-Mode` | 发 npm | 推 `main` + 打标签 | 产出离线整包 | 用途 |
| :--- | :---: | :---: | :---: | :--- |
| `split`（默认） | ✅ | ✅ | ✅（GitHub 云端） | 正式发版：npm + GitHub Release 全都要 |
| `npm-only` | ✅ | ❌ | ❌ | 只补发 npm，不动 Git |
| `github` | ❌ | ✅ | ✅（GitHub 云端） | 只做离线分发，不发 npm |
| `pack` | ❌ | ❌ | ✅（本地 `dist/offline/`） | 本地打包与离线自检 |
| `verify` | ❌ | ❌ | ❌ | **只读核对** npm 上已发布版本 |

别名：`all` / `ci` → `split`，`npm` / `local` → `npm-only`，`github-only` → `github`，`check` → `verify`。

### 各模式的执行步骤

**`split`（默认）**
0. 校验版本一致性（根 `package.json` = `docs/releases.js` 的 `current` = `CHANGELOG.md` 当前版本标题，子包版本号合法）
1. 同步根目录便携原生插件市场清单（`.antigravity-plugin/`、`.claude-plugin/`、`.agents/plugins/`、`marketplace.json`；本机一键安装同时覆盖 Claude Code / Codex / ZCode / Antigravity / DSH 5 平台原生插件与 WorkBuddy MCP 连接器，默认本地/仓库目录优先）
2. `node test/mount.mjs` → `node test/multi-agent.mjs` → `node test/release.test.mjs`
3. 若存在 `claude` CLI，额外跑 `claude plugin validate .`
4. 校验工作区干净
5. 逐包 `npm pack` 并校验 tarball（必须含 `package.json`、`bin/*` 目标文件；禁止泄漏 `.env` / `daemon.lock` / `*.sqlite3`）
6. 检查 npm 登录态 → 未登录则弹浏览器授权（**你只需点确认**）
7. 按依赖顺序发布（`dsh-agent-pack` 最先；已存在的版本自动跳过）
8. `git push origin main` → 打标签 `agent-pack-v<dsh-agent-pack 版本>` → `git push` 标签
9. GitHub Actions 在 Ubuntu + Windows 跑测试后，上传 10 个离线发行资产

**`npm-only`**：跳过第 1、8、9 步，只做 5–7 步。

**`github`**：跳过第 5–7 步（不发 npm），只做 1–4、8、9 步。

**`pack`**：跳过第 4、6–9 步，把 7 个 `.tgz` + `.zip` + `.tar.gz`（内含 `BUNDLE-SHA256SUMS.txt`、`offline-setup.mjs`、`install-offline.cmd/.sh`）+ `SHA256SUMS.txt` 输出到 `dist/offline/`，并在子进程里执行校验和与离线开机自检。

### 离线整包断网安装用法

下载并解压 `dsh-plugin-pack-v<ver>-offline.zip`（或 `.tar.gz`）后，无需联网：

```bash
# Windows 双击 install-offline.cmd，或 macOS / Linux 执行 ./install-offline.sh
# 也可直接调用脚本：
node offline-setup.mjs --verify-only --json                       # 仅校验 Node >= 22 与 BUNDLE-SHA256SUMS.txt
node offline-setup.mjs                                            # 交互式断网向导：校验 → 选宿主 → 本地接入 → doctor --offline
node offline-setup.mjs --hosts=auto --bundle=dsh-pack-all --yes --json  # 静默脚本模式（纯 JSON）
```

**`verify`**：只读。逐个 `npm view` 查询，打印「本地版本 vs npm latest vs 是否已发布」的对照表，不打包、不发布、不推 Git。

---

## 4. 只发布指定包

`-Packages` 接受逗号分隔的目录名（`packages/` 下的名字）：

```powershell
# 只发侧栏插件
.\release.ps1 -Mode npm-only -Packages dsh-sidebar-layout

# 发两个包，脚本仍会把 dsh-agent-pack 排到最前
.\release.ps1 -Mode split -Packages dsh-agent-pack,dsh-remote

# macOS / Linux / Git Bash
./release.sh --mode npm-only --packages dsh-sidebar-layout
```

可用的包名：

```
dsh-agent-pack  dsh-wxmp  dsh-sidebar-layout  dsh-user-data-backup
dsh-aihot  dsh-remote  dsh-cicd
```

> ⚠️ `dsh-wxmp`、`dsh-aihot`、`dsh-remote`、`dsh-cicd` 都依赖 `@hongmaple0820/dsh-agent-pack@^0.2.0`。如果 npm 上还没有对应主版本的 `dsh-agent-pack`，单独发这 4 个包会让用户 `npm install` 解析失败。**发版请带上 `dsh-agent-pack`（脚本已自动将其排在首位）。**

---

## 5. 授权流程（你唯一需要动手的地方）

脚本调用 `npm login --auth-type=web --registry=https://registry.npmjs.org/`，终端会打印：

```
Login at:
https://www.npmjs.com/login?next=/login/cli/<uuid>
```

浏览器通常会自动打开；若没有，复制该链接手动打开，登录后在页面点 **Authorize**。

| 情况 | 处理 |
| :--- | :--- |
| 页面显示已登录 | 直接点 `Authorize` 即可 |
| 链接过期（约 15 分钟） | 重新运行脚本，会生成新链接 |
| 账号开了 2FA 且浏览器打不开 | 用 `-Otp 123456` 传入 6 位验证码 |
| 终端提示「不是交互式终端」 | 说明当前是 CI / 后台 / 重定向环境，改用本机终端双击 `release.cmd` |

授权成功后脚本会打印 `✓ npm 授权成功: <用户名>` 并自动继续，无需二次确认。

---

## 6. 发布顺序与幂等保证

- **依赖优先**：`dsh-agent-pack` 永远排第一，其余包随后。
- **幂等**：每个包发布前用 `npm view <name>@<version> version` 核对，已存在的版本标记 `[SKIP]` 跳过。
- **断点续传**：中途失败（网络、2FA 超时、CI 排队）直接重跑同一条命令即可，已发布的不会重复发。
- **强制官方源**：所有 npm 命令都带 `--registry=https://registry.npmjs.org/`；`--registry` 参数会经 `validateRegistryUrl` 校验，禁止 `http://` 与内网地址。
- **命令注入防护**：所有子进程都用 `spawnSync` + 显式 argv 数组（`shell: false`），包名、标签名、版本号都先做正则校验。

---

## 7. 发布后核对

### 方式一：命令核对（推荐先跑这个）

```powershell
.\release.ps1 -Mode verify
# 或
node scripts/release.mjs --mode verify
```

输出示例：

```
  package@version                            npm latest  状态
  -----------------------------------------  ----------  ----
  @hongmaple0820/dsh-agent-pack@0.2.0        0.1.0       · 待发布
  @hongmaple0820/dsh-remote@2.10.0           2.9.0       · 待发布
  @hongmaple0820/dsh-sidebar-layout@2.1.0    2.1.0       ✓ 已发布
  @hongmaple0820/dsh-user-data-backup@1.0.0  1.0.0       ✓ 已发布
```

### 方式二：网页核对

| 核对项 | 位置 |
| :--- | :--- |
| npm 包版本 | `https://www.npmjs.com/package/@hongmaple0820/dsh-sidebar-layout` |
| GitHub Release | `https://github.com/hongmaple0820/dsh-plugin-pack/releases` |
| CI 双平台测试 | 仓库 **Actions** → `Release & Offline Bundle` |
| 离线包完整性 | Release 资产应为 10 个：7 个 `.tgz` + `.zip` + `.tar.gz` + `SHA256SUMS.txt` |
| 官网版本号 | `docs/site.js` 中各插件的 `version` 字段与 `package.json` 一致 |

---

## 8. 常见问题（Troubleshooting）

| 现象 | 原因 | 处理 |
| :--- | :--- | :--- |
| `npm error need auth` / `E401` | 未登录或 token 过期 | 重跑脚本走浏览器授权；或 `npm login --auth-type=web --registry=https://registry.npmjs.org/` |
| 发布成功但用户装到旧版本 | 本机 registry 是 `registry.npmmirror.com` | 脚本已强制官方源；用户侧可 `npm i @scope/pkg@latest --registry=https://registry.npmjs.org/` |
| `当前终端不是交互式终端` | 在 CI、后台任务、管道里运行 | 改在本机终端双击 `release.cmd`；或先手动登录一次再跑 |
| 浏览器授权页一直无响应 | 登录进程被终端回收 | 重新运行脚本，保持终端窗口开着直到出现「✓ npm 授权成功」 |
| `当前工作区有未提交改动` | 有改动未 commit | 先 `git commit`；临时可用 `-AllowDirty`（不建议用于正式发布） |
| `当前位于分支 xxx 而非 main` | 不在 `main` 分支 | `git switch main`；或 `-SkipGit` 只发 npm |
| 标签已存在导致推送失败 | 同名 `agent-pack-v*` 已推过 | 用 `-Tag` 指定新标签，或确认该 Release 是否已完成 |
| `git push origin main (exit=128)` / `Failed to connect to github.com port 443` | git 默认不读 Windows 系统代理（如 Clash 的 `127.0.0.1:7897`），而 DNS 已被 fake-ip 劫持到 `198.18.0.x` | 脚本自 v2.1.0 起会自动读取系统代理并注入 git；仍失败时手动执行 `git config --global http.proxy http://127.0.0.1:<端口>`，或关闭 TUN 后确认 `curl -I https://github.com` 可达再重跑 |
| `tarball 校验失败` | 包内缺 `files` 声明的文件 / 泄漏敏感文件 | 检查该包 `package.json` 的 `files`，确保不含 `.env`、`daemon.lock`、`*.sqlite3` |
| GitHub Actions 测试失败 | 某平台（多为 Windows）单测失败 | 本地复现 `node test/mount.mjs` 等，修好后再打新标签 |
| 发布完发现版本号写错 | 已发布版本不可覆盖 | 发补丁版本（如 `2.1.1`）并对旧版 `npm deprecate` |

> **不要用 `npm unpublish` 修发布**：24 小时后不可撤回，且会让已安装用户解析失败。正确做法是发补丁版本 + `npm deprecate`。

---

## 9. 许可证与元数据检查（发版前自检）

每个子包都必须满足（否则 npm 页面缺信息、合规审计不通过）：

```jsonc
{
  "license": "SEE LICENSE IN LICENSE",
  "author": "hongmaple <2496155694@qq.com> (https://scale-os.hongmaple.top/)",
  "homepage": "https://hongmaple0820.github.io/dsh-plugin-pack/",
  "repository": { "type": "git", "url": "git+https://github.com/hongmaple0820/dsh-plugin-pack.git", "directory": "packages/<name>" },
  "files": ["...", "LICENSE"]
}
```

并确认 `packages/<name>/LICENSE` 存在（内容与根 `LICENSE` 的 Community License v2.0 一致）。

一键自查：

```powershell
node -e "const fs=require('fs');for(const d of fs.readdirSync('packages')){const p='packages/'+d+'/package.json';if(!fs.existsSync(p))continue;const j=JSON.parse(fs.readFileSync(p,'utf8'));console.log(d.padEnd(22),'v'+j.version,'license='+(j.license||'(缺失)'),'LICENSE='+fs.existsSync('packages/'+d+'/LICENSE'));}"
```

---

## 10. 更新日志自动化

[`scripts/changelog-draft.mjs`](../scripts/changelog-draft.mjs) 从 git 提交记录（Conventional Commits）生成 Keep a Changelog 草稿，并在发版前校验版本号与 `package.json` 一致。

```bash
# 预览草稿（默认取最近一个 git tag 之后的提交；可用 --from / --last 缩小范围）
npm run changelog:draft
node scripts/changelog-draft.mjs --last 10

# 写入 CHANGELOG.md：插入到最新已发布版本之前，并同步头部版本与日期
npm run changelog:write

# 发版前只读校验（release.mjs 与 release:check 会自动执行）
npm run changelog:check
```

提交类型映射：`feat` → 新增 / Added，`fix` / `revert` → 修复 / Fixed，其余（`docs` / `chore` / `refactor` 等）→ 变更 / Changed；重复条目自动去重。`--version` 必须与根 `package.json` 一致，否则脚本直接报错，避免写错版本标题。写入前请先升级 `package.json` 与 `docs/releases.js` 的 `current`，再运行 `npm run changelog:write && npm run docs:pages`。

---

## 11. 双托管部署（GitHub Pages + Cloudflare Pages）

官网 `docs/` 是零构建静态站，可**同时**发布到两个托管方：

| 托管方 | 角色 | 访问入口（对外域名） | 发布工作流 |
| :--- | :--- | :--- | :--- |
| Cloudflare Pages | 自定义域名主站 | **https://dsh.hongmaple.top/** | `.github/workflows/deploy-cloudflare-pages.yml`（push main / 手动触发） |
| GitHub Pages | 镜像站（主站不可达时的备用入口） | **https://hongmaple0820.github.io/dsh-plugin-pack/** | `.github/workflows/pages.yml`（push main 自动触发） |

本项目自定义域名为 **`dsh.hongmaple.top`**（`hongmaple.top` 的子域名，DNS 加一条 `CNAME dsh → dsh-plugin-pack.pages.dev` 即可），绑定在 Cloudflare 主站；GitHub Pages 镜像保持默认 `github.io` 地址，不另绑域名。**两个入口同时在官网页脚展示**（标为「站点入口（双站互备）」），任一托管方故障时用户仍可从另一入口访问，避免失联；文档中的「官网 / 文档」链接统一指向主站，镜像地址在同一段落并列给出。

部署脚本 `scripts/deploy-site.mjs` 支持 `--target github-pages|cloudflare|both`：
- `--domain` **专指 Cloudflare 主站**自定义域名（本项目固定 `dsh.hongmaple.top`）；`--pages-domain` 单独给 GitHub Pages 镜像写 `docs/CNAME`。**双端不要把同一个域名绑到两端**（会冲突）。
- 两端**统一通过 GitHub Actions 工作流触发**（`gh workflow run`）：Cloudflare 端触发 `deploy-cloudflare-pages.yml`，由远端 `wrangler-action` 完成部署 + 域名绑定 + HTTPS 核验；**不再依赖本机 `cf` / `wrangler` CLI 的版本与登录态**（本机 `cf` v0.15+ 已无 `cf pages deploy` 子命令，且 Windows 下 npm 的 `.cmd` shim 会触发 `spawnSync cf ENOENT`）。脚本保留 `detectCloudflareTool()` 仅作本地工具自检提示。
- 实发后对各目标 URL 做 HTTPS 200 核验；`--dry-run` 只打印计划、不写 `CNAME`、不触发工作流。

前置条件：安装 [gh CLI](https://cli.github.com/) 并 `gh auth login`（两端部署只需它）；首次启用 Cloudflare Actions 部署需先初始化 Secrets（见下）。本机**无需**安装 `cf` / `wrangler`。

一键命令（把 `<project-root>` 换成仓库实际路径；Windows PowerShell）：

```powershell
# 预览双端部署计划（不写盘、不触发 CI）
powershell -NoProfile -ExecutionPolicy Bypass -File "<project-root>\deploy-site.ps1" -Target both -Domain dsh.hongmaple.top -DryRun -Json

# 仅 GitHub Pages 镜像（默认 github.io 地址）
powershell -NoProfile -ExecutionPolicy Bypass -File "<project-root>\deploy-site.ps1" -Target github-pages

# 仅 Cloudflare Pages 主站（自定义域名 dsh.hongmaple.top）
powershell -NoProfile -ExecutionPolicy Bypass -File "<project-root>\deploy-site.ps1" -Target cloudflare -Domain dsh.hongmaple.top

# 双端同时部署
powershell -NoProfile -ExecutionPolicy Bypass -File "<project-root>\deploy-site.ps1" -Target both -Domain dsh.hongmaple.top

# 一键「发版 + 双端部署」（先按 CI-First 发版，再部署两端，任一步失败即中止）
powershell -NoProfile -ExecutionPolicy Bypass -File "<project-root>\release-and-deploy.ps1" -Domain dsh.hongmaple.top
```

macOS / Linux / Git Bash：`sh "<project-root>/deploy-site.sh" --target both --domain dsh.hongmaple.top`；或 `node "<project-root>/scripts/deploy-site.mjs" --target both --domain dsh.hongmaple.top --dry-run`。

### 初始化 Cloudflare Actions Secrets（首次部署必做）

`wrangler` OAuth 授权缺少「Create API Token」权限，因此采用一次性 Custom API Token + PyNaCl 加密写入 Actions Secrets：

```powershell
# 只演练（校验 GitHub 权限 + 公钥 + 加密，绝不上传）
cmd /c "<project-root>\scripts\setup-secrets.cmd" --dry-run --json

# 真实初始化（自动写两项 Secrets 并触发部署工作流）
cmd /c "<project-root>\scripts\setup-secrets.cmd"
```

Token 来源二选一：① 若当前终端已设 `$env:CLOUDFLARE_API_TOKEN`，脚本**优先复用该环境变量**（不回显、不经 argv），无需再次粘贴；② 否则脚本进入隐藏输入提示。没有 Token 时挂载/部署均无法进行。

> 注意：`setup-secrets.cmd` / `deploy-site.cmd` / `release-both.cmd` 是批处理文件，须用 `cmd /c`（或 PowerShell 调用运算符 `&`）执行；**不要**用 `powershell -File`，它只接受 `.ps1`。`.ps1` 文件才用 `powershell -NoProfile -ExecutionPolicy Bypass -File`。也可绕过包装器直接 `node "<project-root>\scripts\setup-secrets.mjs"`。

Token 最小权限：`Account → Cloudflare Pages → Edit`（必需）、`Account → Account Settings → Read`（必需）、`Zone → DNS → Edit` / `Zone → Zone → Read`（绑定自定义域名时需要）。域名 `dsh.hongmaple.top` 已作为工作流默认值内置；`gh workflow run` 传入的 `-f domain=<fqdn>` 优先级最高，其次是仓库 Variables `CLOUDFLARE_PAGES_DOMAIN`，最后回退默认值。**Cloudflare 工作流缺少 Secrets 时直接失败退出，不会静默跳过。**

### 域名挂载与证书生效（bind-domain）

若站点已部署到 `dsh-plugin-pack.pages.dev`，但自定义域名 `dsh.hongmaple.top` 尚未挂载 / TLS 握手失败，用 `scripts/bind-domain.mjs` 直接调 Cloudflare API 完成挂载——**Token 只从环境变量读取，不经命令行参数、不回显**：

```powershell
# 只打印挂载计划（不调用 API、不改 DNS、无需 Token）
cmd /c "<project-root>\scripts\bind-domain.cmd" --dry-run --json

# Token 设到当前会话环境变量（Pages:Edit + Account Settings:Read；加 Zone:Read + DNS:Edit 可自动建 CNAME）
$env:CLOUDFLARE_API_TOKEN = "<你的 Cloudflare API Token>"
# 执行幂等挂载：绑定域名 + 自动建/修正 CNAME(Proxied) + HTTPS 200 验收
node "<project-root>\scripts\bind-domain.mjs"

# 仅验收（可脱离 Token 单独运行）
node "<project-root>\scripts\bind-domain.mjs" --verify-only https://dsh.hongmaple.top
```

脚本行为：① 校验 Token 并自动识别 Account ID（可用 `--account-id` 或 `CLOUDFLARE_ACCOUNT_ID` 指定）；② Pages 域名幂等绑定（已绑则跳过）；③ DNS 区 `hongmaple.top` 下 `CNAME dsh → dsh-plugin-pack.pages.dev`（Proxied、ttl 1），缺失则建、错误则修正，遇到非 CNAME 记录为防误覆盖而跳过；④ HTTPS 200 验收（带重试）。手动等价操作：Cloudflare Dashboard → Workers & Pages → `dsh-plugin-pack` → Custom domains → 添加 `dsh.hongmaple.top`，并在 DNS 加上述 CNAME（橙云代理、SSL `Full strict`），等待证书 Active。

> 若本机 curl/node 实测 TLS 握手失败，先确认是否为**本机代理问题**——同时对 `https://dsh-plugin-pack.pages.dev/` 做基线探测；若基线也失败，则是代理/网络问题而非域名未绑定，应换用可直连 Cloudflare API 的网络环境再执行挂载或验收。

### CI-First 发版顺序（R12）

`release.mjs` 在 `split` / `github` 模式下默认为：本地轻量预检 → 推 Tag 触发 CI → **默认等待云端绿灯**（缺 `gh` CLI 拒绝盲发 npm）→ 拉取 Release 的 `SHA256SUMS.txt` 核验 `REQUIRED_RELEASE_ASSETS` 全量资产（缺项 / 404 阻断）→ 最后发 npm。仅 `--no-wait-ci` / `--skip-release-verify` 可应急跳过（不推荐），`release.ps1` 对应 `-NoWaitCi` / `-SkipReleaseVerify`。

---

## 12. 文件职责

| 文件 | 职责 |
| :--- | :--- |
| [`release.cmd`](../release.cmd) | Windows 双击入口，转调 `release.ps1` |
| [`release.ps1`](../release.ps1) | Windows 参数层（`-Mode` / `-Packages` / `-Tag` / `-DryRun` …） |
| [`release.sh`](../release.sh) | macOS / Linux / Git Bash 入口，透传参数 |
| [`scripts/release.mjs`](../scripts/release.mjs) | 编排器：版本校验 → 市场同步 → 测试 → 打包校验 → 授权 → 发布 → 推标签 |
| [`scripts/changelog-draft.mjs`](../scripts/changelog-draft.mjs) | 从提交记录生成 CHANGELOG 草稿；发版前校验版本号与 `package.json` 一致 |
| [`scripts/publish-npm.mjs`](../scripts/publish-npm.mjs) | 受保护的 npm-only 快捷入口（拒绝 `--mode` / `--skip-tests` 等越权参数） |
| [`scripts/pack-offline.mjs`](../scripts/pack-offline.mjs) | 7 个 `.tgz` + `.zip` + `.tar.gz`（含 `BUNDLE-SHA256SUMS.txt` 与离线向导）+ `SHA256SUMS.txt` + 离线自检 |
| [`scripts/offline-setup.mjs`](../scripts/offline-setup.mjs) | 离线整包内断网安装与校验向导（`--verify-only` / 交互向导 / `--yes --json`） |
| [`test/release.test.mjs`](../test/release.test.mjs) | 发版脚本自测（参数解析、tarball 校验、更新日志草稿与版本校验、离线包校验和与断网接入、标签校验、R12 CI-First 与资产核验） |
| [`deploy-site.ps1` / `.sh` / `.cmd`](../deploy-site.ps1) | 双托管部署入口（Windows PowerShell / sh / cmd） |
| [`release-and-deploy.ps1` / `.cmd`](../release-and-deploy.ps1) | 一键「发版 + 双端部署」 |
| [`scripts/deploy-site.mjs`](../scripts/deploy-site.mjs) | 双托管部署编排器：`--target` / `--domain` / `--pages-domain` / `--dry-run` / HTTPS 200 核验 |
| [`scripts/setup-secrets.mjs`](../scripts/setup-secrets.mjs) | Cloudflare Actions Secrets 初始化（GCM admin 校验 + 隐藏输入 + PyNaCl 加密 + 触发部署） |
| [`scripts/bind-domain.mjs`](../scripts/bind-domain.mjs) | 自定义域名一键挂载：Token 只走环境变量、幂等绑定 Pages 域名 + 自动建/修正 CNAME + `--verify-only` 验收 |
| [`scripts/deploy-site.test.mjs`](../scripts/deploy-site.test.mjs) / [`scripts/setup-secrets.test.mjs`](../scripts/setup-secrets.test.mjs) / [`scripts/bind-domain.test.mjs`](../scripts/bind-domain.test.mjs) | 部署、Secrets 与域名挂载脚本零依赖单测 |
| [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) / [`deploy-cloudflare-pages.yml`](../.github/workflows/deploy-cloudflare-pages.yml) | 两端静态站 CI：GitHub Pages 镜像 + Cloudflare Pages 主站（缺 Secrets 失败退出 + 域名绑定 + HTTPS 核验） |

---

## 13. 修订记录

| 版本 | 变更 |
| :--- | :--- |
| v2.4.0 | R12 CI-First 发版防线（默认等 CI + Release 资产核验）+ 双托管部署（GitHub Pages 镜像 + Cloudflare Pages 自定义域名）+ Cloudflare Secrets 一键初始化 + `dual-deploy` 门禁 |
| v2.3.0 | 离线整包内嵌 `BUNDLE-SHA256SUMS.txt` 与断网引导向导 `offline-setup.mjs`（`install-offline.cmd/.sh`），支持零网络 SHA-256 自检、篡改拦截与 14 宿主本地接入 |
| v2.2.0 | 新增 `scripts/changelog-draft.mjs`（更新日志草稿生成 / 写入 / 发版前版本一致性校验），接入 `release.mjs`、`release:check` 与 `prerelease` |
| v2.1.0 | 新增 `-Mode verify` 只读核对；授权流程加强（非交互终端提前报错、15 分钟超时、失败给出可执行指引）；**git 自动继承 Windows 系统代理**（修复 `git push` exit=128）；补充 LICENSE / 元数据自检与排查表；`dsh-sidebar-layout` 升至 2.1.0 |
| v2.0.0 | 双轨发版：npm 浏览器授权 + GitHub 云端离线整包；幂等发布与断点续传 |
