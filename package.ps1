# Builds the zip to upload to the Chrome Web Store and Microsoft Edge Add-ons.
# Usage: powershell -ExecutionPolicy Bypass -File package.ps1
# Output: dist/seo-tech-analyzer-<version>.zip, with manifest.json at the root.

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

function ConvertTo-EntryName($fullPath) {
  $fullPath.Substring($root.Length).TrimStart('\', '/').Replace('\', '/')
}

# Only what the extension loads at runtime, plus the licences.
$entries = @('manifest.json', 'popup.html', 'popup.css', 'LICENSE')
$entries += Get-ChildItem -Path (Join-Path $root 'js'), (Join-Path $root 'fonts') -File -Recurse |
  ForEach-Object { ConvertTo-EntryName $_.FullName }
$entries += Get-ChildItem -Path (Join-Path $root 'icons') -Filter 'icon-*.png' -File |
  ForEach-Object { ConvertTo-EntryName $_.FullName }

# Every file the manifest, popup.html and popup.css point to must be in the zip.
$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json
$referenced = @($manifest.action.default_popup, $manifest.background.service_worker)
$referenced += $manifest.icons.PSObject.Properties.Value
$referenced += $manifest.action.default_icon.PSObject.Properties.Value
$html = Get-Content (Join-Path $root 'popup.html') -Raw
$referenced += [regex]::Matches($html, '(?:src|href)="([^":#?]+)"') | ForEach-Object { $_.Groups[1].Value }
$css = Get-Content (Join-Path $root 'popup.css') -Raw
$referenced += [regex]::Matches($css, 'url\([''"]?([^''")]+)[''"]?\)') |
  ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ -notmatch '^(data|https?):' }
$missing = $referenced | Where-Object { $_ -and ($entries -notcontains $_) } | Sort-Object -Unique
if ($missing) { throw "Not in the package: $($missing -join ', ')" }

$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$zipPath = Join-Path $dist "seo-tech-analyzer-$($manifest.version).zip"
if (Test-Path $zipPath) { Remove-Item $zipPath }

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($entry in $entries) {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip, (Join-Path $root $entry), $entry, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$size = [math]::Round((Get-Item $zipPath).Length / 1KB)
Write-Output "$zipPath ($($entries.Count) files, $size KB)"
