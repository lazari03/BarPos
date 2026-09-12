param(
  [string]$RootDir
)

$ErrorActionPreference = 'SilentlyContinue'

if (-not $RootDir) {
  $RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
}

$runtimeDir = Join-Path $RootDir 'runtime'
$logDir = Join-Path $runtimeDir 'logs'
$serverPidFile = Join-Path $runtimeDir 'barpos-server.pid'
$ngrokPidFile = Join-Path $runtimeDir 'ngrok.pid'
$supervisorPidFile = Join-Path $runtimeDir 'supervisor.pid'
$stopFile = Join-Path $runtimeDir 'supervisor.stop'
$ngrokUrlFile = Join-Path $runtimeDir 'ngrok-url.txt'
$supervisorLog = Join-Path $logDir 'supervisor.log'
$serverOut = Join-Path $logDir 'server.out.log'
$serverErr = Join-Path $logDir 'server.err.log'
$ngrokOut = Join-Path $logDir 'ngrok.out.log'
$ngrokErr = Join-Path $logDir 'ngrok.err.log'

New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
Set-Content -Path $supervisorPidFile -Value ([string]$PID) -NoNewline

function Write-Log {
  param([string]$Message)
  Add-Content -Path $supervisorLog -Value (
    (Get-Date -Format 's') + ' ' + $Message
  )
}

function Read-Pid {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return $null }
  $raw = (Get-Content $Path -ErrorAction SilentlyContinue |
    Select-Object -First 1)
  if (-not $raw) { return $null }
  $value = $raw.ToString().Trim()
  if ($value -match '^\d+$') { return [int]$value }
  return $null
}

function Write-Pid {
  param([string]$Path, [int]$Value)
  Set-Content -Path $Path -Value ([string]$Value) -NoNewline
}

function Clear-File {
  param([string]$Path)
  if (Test-Path $Path) {
    Remove-Item -Force $Path -ErrorAction SilentlyContinue
  }
}

function Get-AliveProcess {
  param([string]$Path)
  $pidValue = Read-Pid $Path
  if (-not $pidValue) { return $null }
  return Get-Process -Id $pidValue -ErrorAction SilentlyContinue
}

function Resolve-Ngrok {
  $cmd = Get-Command ngrok -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $local = Join-Path $RootDir 'ngrok.exe'
  if (Test-Path $local) { return $local }
  return $null
}

function Start-Server {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $null }

  # Clear port 3000 before starting so a stale process never blocks restart
  try {
    $listening = netstat -aon 2>$null | Select-String ":3000 " | Select-String "LISTENING"
    foreach ($line in $listening) {
      $pid3000 = ($line -split '\s+')[-1]
      if ($pid3000 -match '^\d+$') {
        taskkill /F /PID $pid3000 2>$null | Out-Null
      }
    }
  } catch {}
  Start-Sleep -Milliseconds 600

  $env:BARPOS_AUTO_KILL_PORT = '1'
  $proc = Start-Process `
    -FilePath $node.Source `
    -ArgumentList @('src/server.js') `
    -WorkingDirectory $RootDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput $serverOut `
    -RedirectStandardError $serverErr `
    -PassThru
  if ($proc) {
    Write-Pid $serverPidFile $proc.Id
    Write-Log ("Node started PID " + $proc.Id)
  }
  return $proc
}

function Start-Ngrok {
  $ngrok = Resolve-Ngrok
  if (-not $ngrok) { return $null }
  $proc = Start-Process `
    -FilePath $ngrok `
    -ArgumentList @('http', '3000') `
    -WorkingDirectory $RootDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput $ngrokOut `
    -RedirectStandardError $ngrokErr `
    -PassThru
  if ($proc) {
    Write-Pid $ngrokPidFile $proc.Id
    Write-Log ("ngrok started PID " + $proc.Id)
  }
  return $proc
}

function Ensure-Server {
  $proc = Get-AliveProcess $serverPidFile
  if ($proc) { return $proc }
  return Start-Server
}

function Ensure-Ngrok {
  $ngrok = Resolve-Ngrok
  if (-not $ngrok) {
    Clear-File $ngrokPidFile
    return $null
  }
  $proc = Get-AliveProcess $ngrokPidFile
  if ($proc) { return $proc }
  return Start-Ngrok
}

function Update-NgrokUrl {
  if (-not (Get-AliveProcess $ngrokPidFile)) {
    Clear-File $ngrokUrlFile
    return
  }
  try {
    $resp = Invoke-RestMethod `
      -Uri 'http://127.0.0.1:4040/api/tunnels' `
      -TimeoutSec 2
    $tunnel = @($resp.tunnels) |
      Where-Object { $_.public_url -like 'https://*' } |
      Select-Object -First 1
    if ($tunnel -and $tunnel.public_url) {
      Set-Content -Path $ngrokUrlFile `
        -Value $tunnel.public_url `
        -NoNewline
    }
  } catch {}
}

Write-Log 'Supervisor started'

$lastServerStart = [datetime]::MinValue
$restartCooldownSec = 5

try {
  while (-not (Test-Path $stopFile)) {
    $proc = Get-AliveProcess $serverPidFile
    if (-not $proc) {
      $elapsed = ([datetime]::Now - $lastServerStart).TotalSeconds
      if ($elapsed -ge $restartCooldownSec) {
        $lastServerStart = [datetime]::Now
        Start-Server | Out-Null
        Write-Log 'Server was down — restarted'
      }
    }
    Ensure-Ngrok | Out-Null
    Update-NgrokUrl
    Start-Sleep -Seconds 3
  }
} finally {
  Write-Log 'Supervisor stopped'
  Clear-File $supervisorPidFile
}
