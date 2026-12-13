param(
  [int]$Port = 8642
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$MimeTypes = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://localhost:$Port/")
$Listener.Prefixes.Add("http://127.0.0.1:$Port/")

# Also try binding wildcard for mobile LAN access if permitted
$LanBound = $false
try {
  $LanListener = New-Object System.Net.HttpListener
  $LanListener.Prefixes.Add("http://+:$Port/")
  $LanListener.Start()
  $Listener.Close()
  $Listener = $LanListener
  $LanBound = $true
} catch {
  $Listener.Start()
}

Write-Host ""
Write-Host "SF6 Pocket server running!" -ForegroundColor Cyan
Write-Host "  Desktop: http://localhost:$Port/" -ForegroundColor Green

if ($LanBound) {
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    Select-Object -ExpandProperty IPAddress
  foreach ($ip in $ips) {
    Write-Host "  Phone (same Wi-Fi): http://$($ip):$Port/" -ForegroundColor Yellow
  }
} else {
  Write-Host "  (For phone LAN access, run as Admin once or host on GitHub Pages / Netlify)" -ForegroundColor DarkGray
}
Write-Host "Press Ctrl+C to stop." -ForegroundColor DarkGray

try {
  while ($Listener.IsListening) {
    $ctx = $Listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath.TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($reqPath)) { $reqPath = 'index.html' }
    $safePath = $reqPath -replace '/', '\'
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $safePath))

    if (-not $fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
      $ctx.Response.StatusCode = 404
      $ctx.Response.Close()
      continue
    }

    $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
    $ctx.Response.ContentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.OutputStream.Close()
  }
} finally {
  $Listener.Stop()
  $Listener.Close()
}
