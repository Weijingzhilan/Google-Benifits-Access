$ErrorActionPreference = 'Stop'

$appRoot = Split-Path -Parent $PSScriptRoot
$repoRoot = Split-Path -Parent $appRoot
$electronDist = Join-Path $appRoot 'node_modules\electron\dist'
$buildRoot = Join-Path $appRoot 'build\installer'
$stage = Join-Path $buildRoot 'stage'
$iexpressDir = Join-Path $buildRoot 'iexpress'
$payload = Join-Path $iexpressDir 'payload.zip'
$sed = Join-Path $buildRoot 'package.sed'
$dist = Join-Path $appRoot 'dist'
$target = Join-Path $dist 'ProBenefitsNavigator-Setup.exe'

if (-not (Test-Path -LiteralPath (Join-Path $electronDist 'electron.exe'))) {
  throw 'Electron runtime not found. Run npm install first.'
}
if (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'data\benefits.json'))) {
  throw 'Official data file data/benefits.json not found.'
}

Write-Host 'Cleaning build directory...'
if (Test-Path -LiteralPath $buildRoot) {
  Remove-Item -LiteralPath $buildRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $stage, $iexpressDir, $dist -Force | Out-Null

Write-Host 'Staging Electron runtime...'
Copy-Item -Path (Join-Path $electronDist '*') -Destination $stage -Recurse -Force
$defaultApp = Join-Path $stage 'resources\default_app.asar'
if (Test-Path -LiteralPath $defaultApp) {
  Remove-Item -LiteralPath $defaultApp -Force
}
Rename-Item -LiteralPath (Join-Path $stage 'electron.exe') -NewName 'ProBenefitsNavigator.exe'

Write-Host 'Staging application code...'
$appDest = Join-Path $stage 'resources\app'
New-Item -ItemType Directory -Path $appDest -Force | Out-Null
foreach ($name in @('electron', 'shared', 'renderer', 'assets')) {
  Copy-Item -LiteralPath (Join-Path $appRoot $name) -Destination (Join-Path $appDest $name) -Recurse -Force
}
Copy-Item -LiteralPath (Join-Path $appRoot 'package.json') -Destination (Join-Path $appDest 'package.json') -Force
$dataDest = Join-Path $stage 'resources\data'
New-Item -ItemType Directory -Path $dataDest -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $repoRoot 'data\benefits.json') -Destination (Join-Path $dataDest 'benefits.json') -Force

Write-Host 'Creating payload archive...'
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$tarOk = $false
if (Test-Path -LiteralPath $tar) {
  & $tar -a -c -f $payload -C $stage '.'
  $tarOk = ($LASTEXITCODE -eq 0)
}
if (-not $tarOk) {
  if (Test-Path -LiteralPath $payload) { Remove-Item -LiteralPath $payload -Force }
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $payload -CompressionLevel Optimal
}
if (-not (Test-Path -LiteralPath $payload)) { throw 'Payload archive was not created.' }

$entries = @()
if (Test-Path -LiteralPath $tar) {
  $entries = & $tar -tf $payload
}
if ($entries.Count -gt 0) {
  $forbidden = $entries | Where-Object { $_ -match '(^|/)(fixtures|tests|node_modules|screenshots)(/|$)' }
  if ($forbidden) { throw ('Payload contains forbidden paths: ' + ($forbidden -join ', ')) }
  $hasOfficial = ($entries | Where-Object { $_ -match 'resources/data/benefits\.json$' }).Count -gt 0
  $hasSample = ($entries | Where-Object { $_ -match 'fixtures/ui/benefits\.json$' }).Count -gt 0
  if (-not $hasOfficial -or $hasSample) { throw 'Payload data layout is incorrect.' }
}

Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'install.ps1') -Destination (Join-Path $iexpressDir 'install.ps1') -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination (Join-Path $iexpressDir 'uninstall.ps1') -Force
$installCmd = "@echo off`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -File `"%~dp0install.ps1`"`r`nif errorlevel 1 (`r`n  echo Installation failed. See %TEMP%\ProBenefitsNavigator-install.log`r`n  pause`r`n  exit /b 1`r`n)`r`nexit /b 0`r`n"
Set-Content -LiteralPath (Join-Path $iexpressDir 'install.cmd') -Value $installCmd -Encoding ASCII

Write-Host 'Writing IExpress package definition...'
if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force }
$sedText = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=0
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=%InstallPrompt%
DisplayLicense=%DisplayLicense%
FinishMessage=%FinishMessage%
TargetName=%TargetName%
FriendlyName=%FriendlyName%
AppLaunched=%AppLaunched%
PostInstallCmd=%PostInstallCmd%
AdminQuietInstCmd=%AdminQuietInstCmd%
UserQuietInstCmd=%UserQuietInstCmd%
SourceFiles=SourceFiles

[Strings]
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=$target
FriendlyName=Pro Benefits Navigator
AppLaunched=cmd.exe /c install.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
FILE0="payload.zip"
FILE1="install.cmd"
FILE2="install.ps1"
FILE3="uninstall.ps1"

[SourceFiles]
SourceFiles0=$iexpressDir\
[SourceFiles0]
%FILE0%=
%FILE1%=
%FILE2%=
%FILE3%=
"@
Set-Content -LiteralPath $sed -Value $sedText -Encoding ASCII

Write-Host 'Building self-extracting installer (this can take several minutes)...'
$iexpress = Join-Path $env:SystemRoot 'System32\iexpress.exe'
$process = Start-Process -FilePath $iexpress -ArgumentList '/N', '/Q', $sed -Wait -PassThru
if ($process.ExitCode -ne 0) { throw ('IExpress failed with exit code ' + $process.ExitCode) }
if (-not (Test-Path -LiteralPath $target)) { throw 'Installer executable was not created.' }

$item = Get-Item -LiteralPath $target
Write-Host ('Installer: ' + $item.FullName)
Write-Host ('Size: ' + [math]::Round($item.Length / 1MB, 1) + ' MB')
Write-Host ('Payload: ' + [math]::Round((Get-Item -LiteralPath $payload).Length / 1MB, 1) + ' MB')
