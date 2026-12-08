param(
  [string]$Dest,
  [switch]$Final
)

$ErrorActionPreference = 'Stop'
$scriptPath = $MyInvocation.MyCommand.Path
if (-not $Dest) {
  $Dest = Split-Path -Parent $scriptPath
}

if (-not $Final) {
  $tempScript = Join-Path $env:TEMP ('pbn-uninstall-' + [guid]::NewGuid().ToString('N') + '.ps1')
  Copy-Item -LiteralPath $scriptPath -Destination $tempScript -Force
  Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $tempScript + '"'),
    '-Final', '-Dest', ('"' + $Dest + '"')
  )
  exit
}

$running = Get-Process -Name 'ProBenefitsNavigator' -ErrorAction SilentlyContinue
if ($running) {
  $running | Stop-Process -Force
  Start-Sleep -Seconds 1
}

$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$desktop = [Environment]::GetFolderPath('Desktop')
$links = @(
  (Join-Path $startMenu 'Pro Benefits Navigator.lnk'),
  (Join-Path $startMenu 'Uninstall Pro Benefits Navigator.lnk')
)
if ($desktop) {
  $links += (Join-Path $desktop 'Pro Benefits Navigator.lnk')
}
foreach ($link in $links) {
  if (Test-Path -LiteralPath $link) {
    Remove-Item -LiteralPath $link -Force
  }
}

$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ProBenefitsNavigator'
if (Test-Path $key) {
  Remove-Item -Path $key -Recurse -Force
}

if (Test-Path -LiteralPath $Dest) {
  for ($i = 0; $i -lt 10; $i++) {
    try {
      Remove-Item -LiteralPath $Dest -Recurse -Force
      break
    } catch {
      if ($i -eq 9) { throw }
      Start-Sleep -Milliseconds 500
    }
  }
}

if (Test-Path -LiteralPath $scriptPath) {
  Remove-Item -LiteralPath $scriptPath -Force
}
