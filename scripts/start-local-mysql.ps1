$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$mysqlRoot = Join-Path $projectRoot '.runtime/mysql'
$server = [IO.Path]::GetFullPath((Join-Path $mysqlRoot 'mysql-8.4.13.1-winx64/bin/mysqld.exe'))
$config = Join-Path $mysqlRoot 'my.ini'
if (-not (Test-Path -LiteralPath $server) -or -not (Test-Path -LiteralPath $config)) {
    throw 'Native MySQL lokal belum disiapkan. Gunakan Docker sesuai README untuk instalasi baru.'
}
$listener = Get-NetTCPConnection -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
    $owner = Get-Process -Id $listener.OwningProcess -ErrorAction Stop
    if ($owner.Path -ne $server) { throw 'Port 3307 dipakai proses lain; tidak ada proses dihentikan.' }
    Write-Output 'MySQL proyek sudah aktif di 127.0.0.1:3307.'
    exit 0
}
$process = Start-Process -FilePath $server -ArgumentList ('--defaults-file="' + $config + '"') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    $process.Refresh()
    if ($process.HasExited) { throw 'MySQL gagal start. Periksa .runtime/mysql/mysql-error.log secara lokal.' }
    $ready = Get-NetTCPConnection -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($ready -and (Get-Process -Id $ready.OwningProcess -ErrorAction Stop).Path -eq $server) {
        Write-Output 'MySQL proyek siap di 127.0.0.1:3307.'
        exit 0
    }
    Start-Sleep -Seconds 1
}
throw 'MySQL belum siap setelah 30 detik; periksa log lokal.'
