# DSH Plugin Pack 一键双轨发版与纯 GitHub 离线分发脚本（Windows PowerShell）
# 用法:
#   .\release.ps1                           # 默认（split）：浏览器一键授权直发 npm + 推标签交 GitHub 云端产出离线整包 Release
#   .\release.ps1 -Mode github              # 纯 GitHub 离线分发（不发 npm）：推标签交 GitHub 产出离线整包 (.zip/.tar.gz) + 7 个 .tgz + SHA256SUMS.txt
#   .\release.ps1 -Mode npm-only            # 仅本地打包并在浏览器一键授权直发 npm，不推 Git 标签
#   .\release.ps1 -Mode pack                # 仅全量检验并打包离线整包到 dist\offline\，不推 Git、不发 npm
#   .\release.ps1 -Mode verify              # 只读核对 npmjs 上各包的 latest 与本地版本发布状态（不发布/不推 Git）
#   .\release.ps1 -DryRun                   # 全流程演练
param(
    [ValidateSet("split", "all", "ci", "github", "github-only", "npm-only", "npm", "local", "pack", "verify", "check")]
    [string]$Mode = "split",
    [string[]]$Packages = @(),
    [string]$Tag = "",
    [switch]$DryRun,
    [switch]$SkipTests,
    [switch]$SkipSync,
    [switch]$SkipGit,
    [switch]$WaitCi,
    [switch]$NoWaitCi,
    [switch]$SkipReleaseVerify,
    [switch]$AllowDirty,
    [switch]$KeepDist,
    [string]$Otp = "",
    [string]$Registry = "https://registry.npmjs.org/"
)

$ErrorActionPreference = "Stop"
$argsList = @("scripts/release.mjs", "--mode", $Mode, "--registry", $Registry)
if ($Packages -and $Packages.Count -gt 0) { $argsList += @("--packages", ($Packages -join ",")) }
if ($Tag)        { $argsList += @("--tag", $Tag) }
if ($DryRun)     { $argsList += "--dry-run" }
if ($SkipTests)  { $argsList += "--skip-tests" }
if ($SkipSync)   { $argsList += "--skip-sync" }
if ($SkipGit)    { $argsList += "--skip-git" }
if ($WaitCi)     { $argsList += "--wait-ci" }
if ($NoWaitCi)   { $argsList += "--no-wait-ci" }
if ($SkipReleaseVerify) { $argsList += "--skip-release-verify" }
if ($AllowDirty) { $argsList += "--allow-dirty" }
if ($KeepDist)   { $argsList += "--keep-dist" }
if ($Otp)        { $argsList += @("--otp", $Otp) }

Push-Location $PSScriptRoot
try {
    & node @argsList
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
