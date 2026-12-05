param([switch]$OpenBrowser,[switch]$Stop)
$ErrorActionPreference='Stop'
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$executable=Join-Path $workspace 'rebuild\engine\bin\Debug\net10.0\KGame.Rebuild.exe'
$entry='http://127.0.0.1:17658/rebuild/product.html'
$owned=Get-Process -Name 'KGame.Rebuild' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $executable }
if($Stop){foreach($process in $owned){$process | Stop-Process;$process.WaitForExit(5000) | Out-Null};return}
$healthy=$false
try{$health=Invoke-RestMethod 'http://127.0.0.1:17658/api/health' -TimeoutSec 2;$healthy=$health.game -eq 'KGame' -and $health.build -eq 'rebuild61'}catch{}
if($healthy){
  try{$product=Invoke-WebRequest $entry -TimeoutSec 2 -SkipHttpErrorCheck}catch{throw 'Existing preview server cannot serve the product entry. Restart that preview server before retrying; it was not stopped automatically.'}
  if($product.StatusCode -ne 200 -or $product.Content -notmatch 'data-kgame-product="1"'){throw 'Existing preview server uses an older entry route. Restart that preview server before retrying; it was not stopped automatically.'}
}
if(-not $healthy){
  if($owned){throw 'Owned server exists but is not responding. Run this script with -Stop, then retry.'}
  if(-not (Get-Command dotnet -ErrorAction SilentlyContinue)){throw '.NET 10 SDK is required for this local source preview.'}
  $sessionDir=Join-Path $workspace ('output\launch\reference61-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N').Substring(0,8))
  New-Item -ItemType Directory -Path $sessionDir -Force | Out-Null
  Push-Location $workspace
  try{
    & dotnet build 'rebuild/engine/KGame.Rebuild.csproj' --nologo -v quiet *> (Join-Path $sessionDir 'build.log')
    if($LASTEXITCODE -ne 0){throw ('Build failed: '+(Join-Path $sessionDir 'build.log'))}
    $process=Start-Process -FilePath $executable -WorkingDirectory $workspace -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $sessionDir 'server.log') -RedirectStandardError (Join-Path $sessionDir 'server.err')
    @{pid=$process.Id;executable=$executable;url=$entry;startedAt=(Get-Date).ToString('o')} | ConvertTo-Json | Set-Content (Join-Path $sessionDir 'session.json') -Encoding utf8
    for($i=0;$i -lt 50;$i++){
      try{$health=Invoke-RestMethod 'http://127.0.0.1:17658/api/health' -TimeoutSec 1;if($health.build -eq 'rebuild61'){$healthy=$true;break}}catch{}
      Start-Sleep -Milliseconds 100
    }
    if(-not $healthy){throw ('Server did not become ready: '+$sessionDir)}
  }finally{Pop-Location}
}
if($OpenBrowser){Start-Process $entry}
Write-Output $entry
