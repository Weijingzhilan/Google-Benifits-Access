$ErrorActionPreference = 'Stop'

$dest = Join-Path $env:LOCALAPPDATA 'Programs\ProBenefitsNavigator'
$exe = Join-Path $dest 'ProBenefitsNavigator.exe'
$zip = Join-Path $PSScriptRoot 'payload.zip'
$uninstaller = Join-Path $PSScriptRoot 'uninstall.ps1'
$log = Join-Path $env:TEMP 'ProBenefitsNavigator-install.log'

Start-Transcript -Path $log -Force | Out-Null
try {
  Write-Host 'Installing Pro Benefits Navigator...'

  $running = Get-Process -Name 'ProBenefitsNavigator' -ErrorAction SilentlyContinue
  if ($running) {
    Write-Host 'Closing the running app...'
    $running | Stop-Process -Force
    Start-Sleep -Seconds 1
  }

  if (Test-Path -LiteralPath $dest) {
    for ($i = 0; $i -lt 10; $i++) {
      try {
        Remove-Item -LiteralPath $dest -Recurse -Force
        break
      } catch {
        if ($i -eq 9) { throw }
        Start-Sleep -Milliseconds 500
      }
    }
  }
  New-Item -ItemType Directory -Path $dest -Force | Out-Null

  Write-Host 'Extracting application files...'
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  $extracted = $false
  if (Test-Path -LiteralPath $tar) {
    & $tar -xf $zip -C $dest
    $extracted = ($LASTEXITCODE -eq 0)
  }
  if (-not $extracted) {
    Expand-Archive -LiteralPath $zip -DestinationPath $dest -Force
  }
  Copy-Item -LiteralPath $uninstaller -Destination (Join-Path $dest 'uninstall.ps1') -Force
  $package = Get-Content -LiteralPath (Join-Path $dest 'resources\app\package.json') -Raw -Encoding UTF8 | ConvertFrom-Json

  $icon = Join-Path $dest 'resources\app\assets\icon.ico'
  $shell = New-Object -ComObject WScript.Shell

  $startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  $startLink = Join-Path $startMenu 'Pro Benefits Navigator.lnk'
  $shortcut = $shell.CreateShortcut($startLink)
  $shortcut.TargetPath = $exe
  $shortcut.WorkingDirectory = $dest
  $shortcut.IconLocation = $icon
  $shortcut.Description = 'Google AI benefits navigator'
  $shortcut.Save()

  $desktop = [Environment]::GetFolderPath('Desktop')
  if ($desktop) {
    $desktopLink = Join-Path $desktop 'Pro Benefits Navigator.lnk'
    $desktopShortcut = $shell.CreateShortcut($desktopLink)
    $desktopShortcut.TargetPath = $exe
    $desktopShortcut.WorkingDirectory = $dest
    $desktopShortcut.IconLocation = $icon
    $desktopShortcut.Description = 'Google AI benefits navigator'
    $desktopShortcut.Save()
  }

  $uninstallLink = Join-Path $startMenu 'Uninstall Pro Benefits Navigator.lnk'
  $uninstallShortcut = $shell.CreateShortcut($uninstallLink)
  $uninstallShortcut.TargetPath = 'powershell.exe'
  $uninstallShortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $dest 'uninstall.ps1') + '"'
  $uninstallShortcut.IconLocation = $icon
  $uninstallShortcut.Description = 'Uninstall Pro Benefits Navigator'
  $uninstallShortcut.Save()

  $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\ProBenefitsNavigator'
  New-Item -Path $key -Force | Out-Null
  Set-ItemProperty -Path $key -Name 'DisplayName' -Value 'Pro Benefits Navigator'
  Set-ItemProperty -Path $key -Name 'DisplayVersion' -Value $package.version
  Set-ItemProperty -Path $key -Name 'Publisher' -Value 'Local build'
  Set-ItemProperty -Path $key -Name 'InstallLocation' -Value $dest
  Set-ItemProperty -Path $key -Name 'DisplayIcon' -Value $icon
  Set-ItemProperty -Path $key -Name 'UninstallString' -Value ('powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $dest 'uninstall.ps1') + '"')
  Set-ItemProperty -Path $key -Name 'NoModify' -Value 1 -Type DWord
  Set-ItemProperty -Path $key -Name 'NoRepair' -Value 1 -Type DWord

  Write-Host 'Installation complete.'
  try {
    $null = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
      CommandLine = ('"' + $exe + '"')
      CurrentDirectory = $dest
    }
  } catch {
    Start-Process -FilePath $exe -WorkingDirectory $dest
  }
} catch {
  Write-Host ('Installation failed: ' + $_.Exception.Message)
  exit 1
} finally {
  Stop-Transcript | Out-Null
}
