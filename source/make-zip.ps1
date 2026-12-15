Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$src    = 'D:\交互式教学网页生成工具\课件作坊-源码\dist\win-unpacked'
$out    = 'D:\交互式教学网页生成工具\课件作坊（v1.0.0）\课件作坊（v1.0.0）-便携版.zip'
$readme = 'D:\交互式教学网页生成工具\课件作坊（v1.0.0）\使用说明.txt'
$prefix = '课件作坊（v1.0.0）/'

# ---- 打包前先查签名：zip 是在 win-unpacked 上打的，这里漏签，zip 里就全是未签名文件 ----
Write-Host '检查待打包文件的签名状态：' -ForegroundColor Cyan
$unsigned = @()
Get-ChildItem $src -Filter *.exe -Recurse -File | ForEach-Object {
    $sig = Get-AuthenticodeSignature $_.FullName
    $mark = if ($sig.Status -eq 'Valid') { '已签名' } else { $sig.Status.ToString() }
    $color = if ($sig.Status -eq 'Valid') { 'Green' } else { 'Yellow' }
    Write-Host ("  {0,-40} {1}" -f $_.Name, $mark) -ForegroundColor $color
    if ($sig.Status -ne 'Valid') { $unsigned += $_.Name }
}
if ($unsigned.Count -gt 0) {
    Write-Host ''
    Write-Host "有 $($unsigned.Count) 个 exe 未签名：$($unsigned -join ', ')" -ForegroundColor Yellow
    Write-Host '现在打出来的 zip 里就是未签名文件。签名完再重跑本脚本。' -ForegroundColor Yellow
    $ans = Read-Host '仍然继续打包？(y/N)'
    if ($ans -ne 'y') { Write-Host '已取消。'; return }
}

if (Test-Path $out) { Remove-Item $out -Force }

$files = Get-ChildItem $src -Recurse -File
Write-Host "待压缩文件数: $($files.Count)"

$fs  = [System.IO.File]::Open($out, [System.IO.FileMode]::Create)
$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false)

$i = 0
foreach ($f in $files) {
    $rel = $f.FullName.Substring($src.Length + 1).Replace('\', '/')
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $f.FullName, ($prefix + $rel),
        [System.IO.Compression.CompressionLevel]::Optimal)
    $i++
    if ($i % 20 -eq 0) { Write-Host "  $i / $($files.Count)" }
}

# 顺带把使用说明放进去
if (Test-Path $readme) {
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $readme, ($prefix + '使用说明.txt'),
        [System.IO.Compression.CompressionLevel]::Optimal)
    Write-Host '已加入 使用说明.txt'
}

$zip.Dispose()
$fs.Dispose()

$info = Get-Item $out
Write-Host ('完成: ' + $info.Name + '  ' + [math]::Round($info.Length / 1MB, 1) + 'MB')