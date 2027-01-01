<#
.SYNOPSIS
DSH Plugin Pack 一键「发版 + 双托管部署」：先按 R12 CI-First 发版，再同时部署 GitHub Pages 与 Cloudflare Pages。
.DESCRIPTION
- 第一步调用 release.ps1（默认 split，CI-First 防线：等待 CI → 核验 Release 资产 → 发 npm）。
- 第二步调用 deploy-site.ps1 -Target both（两端部署 + 自定义域名 + HTTPS 200 核验）。
- 任一步失败即中止，避免「发了 npm 但站点没更新」。
#>
param(
  [string]$ReleaseMode = 'split',
  [string]$Domain = '',
  [string]$PagesDomain = '',
  [switch]$DeployDryRun,
  [switch]$ReleaseDryRun,
  [switch]$NoWaitCi,
  [switch]$SkipReleaseVerify
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

Write-Host "==> [1/2] 发版 (mode=$ReleaseMode)"
# 必须用哈希表 splatting：PowerShell 的数组 splatting 会把元素按位置传参，
# 数组 @('-Mode', 'split') 会把 '-Mode' 当成 $Mode 的值导致 ValidateSet 失败。
$releaseArgs = @{ Mode = $ReleaseMode }
if ($ReleaseDryRun)     { $releaseArgs['DryRun'] = $true }
if ($NoWaitCi)          { $releaseArgs['NoWaitCi'] = $true }
if ($SkipReleaseVerify) { $releaseArgs['SkipReleaseVerify'] = $true }
& (Join-Path $root 'release.ps1') @releaseArgs
if ($LASTEXITCODE -ne 0) { throw "发版失败，已中止部署。" }

Write-Host "==> [2/2] 双托管部署 (GitHub Pages + Cloudflare Pages)"
$deployArgs = @{ Target = 'both' }
if ($Domain)      { $deployArgs['Domain'] = $Domain }
if ($PagesDomain) { $deployArgs['PagesDomain'] = $PagesDomain }
if ($DeployDryRun) { $deployArgs['DryRun'] = $true }
& (Join-Path $root 'deploy-site.ps1') @deployArgs
if ($LASTEXITCODE -ne 0) { throw "部署失败。" }

Write-Host "==> 发版 + 双托管部署全部完成。"
