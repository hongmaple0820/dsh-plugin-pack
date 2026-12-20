<#
.SYNOPSIS
DSH Plugin Pack 双托管站点部署（GitHub Pages + Cloudflare Pages / 自定义域名）。
#>
param(
  [ValidateSet('github-pages', 'cloudflare', 'both')]
  [string]$Target = 'github-pages',
  [string]$Project = 'dsh-plugin-pack',
  [string]$Domain = '',
  [string]$PagesDomain = '',
  [string]$Dir = '',
  [string]$VerifyUrl = '',
  [switch]$DryRun,
  [switch]$Json,
  [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'
$scriptPath = Join-Path $PSScriptRoot 'scripts\deploy-site.mjs'
if (-not (Test-Path $scriptPath)) {
  Write-Error "Missing deploy script: $scriptPath"
  exit 1
}

$nodeArgs = @($scriptPath, '--target', $Target, '--project', $Project)
if ($Domain)      { $nodeArgs += @('--domain', $Domain) }
if ($PagesDomain) { $nodeArgs += @('--pages-domain', $PagesDomain) }
if ($Dir)         { $nodeArgs += @('--dir', $Dir) }
if ($VerifyUrl)   { $nodeArgs += @('--verify-url', $VerifyUrl) }
if ($DryRun)      { $nodeArgs += '--dry-run' }
if ($Json)        { $nodeArgs += '--json' }
if ($SkipVerify)  { $nodeArgs += '--skip-verify' }

& node @nodeArgs
exit $LASTEXITCODE
