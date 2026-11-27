# Telegram Export Viewer - starts the local server and the app window
param(
    [string]$Root,          # folder containing the exports (default: ..\DataExport or the last one chosen)
    [int]$Port = 47615,
    [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

$cfgDir = Join-Path $env:LOCALAPPDATA 'TelegramExportViewer'
New-Item -ItemType Directory -Force $cfgDir | Out-Null
$cfg = Join-Path $cfgDir 'root.txt'

if (-not $Root -and (Test-Path $cfg)) { $Root = (Get-Content $cfg -Raw -Encoding UTF8).Trim() }
if (-not $Root -or -not (Test-Path $Root)) { $Root = Join-Path (Split-Path $here -Parent) 'DataExport' }

function Test-Running([int]$p) {
    try {
        $r = Invoke-RestMethod -Uri "http://localhost:$p/api/ping" -TimeoutSec 2
        return $r.app -eq 'tgviewer'
    } catch { return $false }
}

function Find-Browser {
    $cands = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    )
    foreach ($c in $cands) { if ($c -and (Test-Path $c)) { return $c } }
    return $null
}

function Open-App([string]$url) {
    $browser = Find-Browser
    if ($browser) {
        $profDir = Join-Path $cfgDir 'browser'
        $bargs = @("--app=$url", "--user-data-dir=`"$profDir`"", '--no-first-run', '--no-default-browser-check', '--window-size=1280,860')
        return Start-Process -FilePath $browser -ArgumentList $bargs -PassThru
    }
    Start-Process $url | Out-Null
    return $null
}

# Already running? Just open another window.
if (Test-Running $Port) {
    if (-not $NoBrowser) { Open-App "http://localhost:$Port/" | Out-Null }
    return
}

if (-not ('TgViewerServer' -as [type])) {
    Add-Type -TypeDefinition (Get-Content (Join-Path $here 'server.cs') -Raw -Encoding UTF8)
}

$started = $false
for ($i = 0; $i -lt 10 -and -not $started; $i++) {
    try { [TgViewerServer]::Start((Join-Path $here 'app'), $Root, $cfg, $Port); $started = $true }
    catch { $Port++ }
}
if (-not $started) { throw 'Unable to start the local server.' }

$url = "http://localhost:$Port/"
Write-Host "Telegram Export Viewer running at $url"
Write-Host "Exports folder: $Root"

$proc = $null
if (-not $NoBrowser) { $proc = Open-App $url }

# Keep running while the window is open (browser process) or the page keeps pinging.
$t0 = Get-Date
while ($true) {
    Start-Sleep -Seconds 2
    $procAlive = $proc -and -not $proc.HasExited
    $sinceStart = ((Get-Date) - $t0).TotalSeconds
    $last = [TgViewerServer]::LastPing
    $pingAge = if ($last -eq [DateTime]::MinValue) { [double]::MaxValue } else { ([DateTime]::UtcNow - $last).TotalSeconds }
    if ($procAlive) { continue }
    if ($sinceStart -lt 90) { continue }
    if ($pingAge -lt 150) { continue }
    break
}
[TgViewerServer]::Stop()
