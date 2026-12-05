# 发版与离线分发指南（Release Guide）

本仓库提供**一键交互式浏览器授权发版 + GitHub 云端离线整包 Release** 双轨流程，无需手工逐包敲命令或修改本地 npm 镜像配置。

## 1. 一键发版入口

| 入口 | 平台 | 说明 |
| :--- | :--- | :--- |
| [release.cmd](../release.cmd) | Windows | 资源管理器直接**双击**运行（默认 `split` 双轨：浏览器授权发 npm + 推标签触发 GitHub 离线整包 Release） |
| [release.ps1](../release.ps1) | Windows PowerShell | 支持 `-Mode`、`-Packages`、`-Tag`、`-DryRun`、`-SkipTests`、`-WaitCi`、`-Otp` 等参数 |
| [release.sh](../release.sh) | macOS / Linux / Git Bash | 等价命令行入口，透传参数至 `scripts/release.mjs` |
| [scripts/release.mjs](../scripts/release.mjs) | 跨平台 Node 22+ | 核心编排器：同步 4 平台原生市场清单 → 跑全量测试与 `claude plugin validate` → 打包并校验 7 个 `.tgz` → 强制官方源 `--auth-type=web` 幂等发布 npm → 推送 `main` 与标签触发 GitHub Release |
| [scripts/pack-offline.mjs](../scripts/pack-offline.mjs) | 跨平台 Node 22+ | 离线整包构建器：生成全部 7 个 `.tgz` + 通用零联网离线整包（`.zip` / `.tar.gz`）+ 独立子进程开机自检 + `SHA256SUMS.txt` |

## 2. 常用一键命令

### 方式 A：默认双轨发版（浏览器授权发 npm + 推送标签交 GitHub 云端发布离线整包）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1
```

> 或直接在资源管理器双击根目录的 `release.cmd`。

### 方式 B：仅补发 npmjs（跳过已发布版本与重复测试，只需点浏览器确认授权）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1 -Mode npm-only -SkipTests
```

### 方式 C：纯 GitHub 离线分发（不发 npm，推标签由 GitHub Actions 自动产出离线整包与全部 `.tgz`）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1 -Mode github
```

### 方式 D：本地离线打包与演练

```powershell
# 仅本地打包离线整包与 7 个 .tgz 到 dist\offline\ 并执行离线开机自检
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1 -Mode pack

# 全流程演练（不执行 npm publish / git push / git tag）
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1 -DryRun

# 仅演练指定子集包
powershell -NoProfile -ExecutionPolicy Bypass -File .\release.ps1 -Packages dsh-agent-pack,dsh-remote -DryRun
```

## 3. 发布顺序与幂等保证

- 脚本始终强制将 **`@hongmaple0820/dsh-agent-pack`** 排在第一位发布，确保依赖它的 4 个独立插件（`dsh-wxmp`、`dsh-aihot`、`dsh-remote`、`dsh-cicd`）安装时依赖已就绪。
- 强制使用 `https://registry.npmjs.org/`（绕开只读国内镜像）并传入 `--auth-type=web`，本机交互窗口遇到 2FA 时只需**按一次回车**在浏览器中一键点确认。
- 每个包发布前都会通过 `npm view` 核对 npmjs（原生支持 scoped 包 `@hongmaple0820/*` 与代理配置），**已存在的版本自动跳过**；中途失败可随时重跑断点续传。
- GitHub Actions（[.github/workflows/release.yml](../.github/workflows/release.yml)）在 `agent-pack-v*` / `v*` 标签推送后自动在 Ubuntu + Windows 双平台跑完单测，再上传全部 **10 个发行资产**（7 个 `.tgz` + 通用 `.zip` + `.tar.gz` + `SHA256SUMS.txt`）到 GitHub Releases。
