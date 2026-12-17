param([ipaddress]$Address = '192.168.50.3')
$ErrorActionPreference = 'Stop'
chcp 65001 > $null
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUNBUFFERED = '1'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()

# Keep the private key outside the checkout, sealed to this Windows account.
# Nothing is installed in a system or browser trust store.
$ip = $Address.IPAddressToString
if ($Address.AddressFamily -ne 'InterNetwork' -or [ipaddress]::IsLoopback($Address)) {
    throw 'Select the IPv4 address of a local network adapter'
}
$dir = Join-Path $env:LOCALAPPDATA 'QianliYujian\TLS'
[void][IO.Directory]::CreateDirectory($dir)
$sealed = Join-Path $dir "$ip.dpapi"
$leaf = Join-Path $dir "$ip.cer"
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$renew = $true
if ([IO.File]::Exists($sealed) -and [IO.File]::Exists($leaf)) {
    $public = [Security.Cryptography.X509Certificates.X509Certificate2]::new($leaf)
    $renew = $public.NotAfter -le (Get-Date).AddDays(1)
    $public.Dispose()
}
if ($renew) {
    $rsa = [Security.Cryptography.RSA]::Create(2048)
    try {
        $req = [Security.Cryptography.X509Certificates.CertificateRequest]::new(
            "CN=$ip", $rsa, [Security.Cryptography.HashAlgorithmName]::SHA256,
            [Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $names = [Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
        $names.AddIpAddress($Address)
        $req.CertificateExtensions.Add($names.Build())
        $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false,$false,0,$true))
        $uses = [Security.Cryptography.OidCollection]::new()
        [void]$uses.Add([Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.1'))
        $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension]::new($uses,$false))
        $now = [DateTimeOffset]::UtcNow
        $cert = $req.CreateSelfSigned($now.AddMinutes(-5), $now.AddDays(180))
        $pfx = $cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx)
        [IO.File]::WriteAllBytes($sealed, [Security.Cryptography.ProtectedData]::Protect($pfx,$null,$scope))
        [IO.File]::WriteAllBytes($leaf, $cert.RawData)
        $cert.Dispose()
    } finally {
        $rsa.Dispose()
    }
} else {
    $pfx = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($sealed),$null,$scope)
}
Write-Host "Certificate  $leaf"
Write-Host "SHA-256      $((Get-FileHash -LiteralPath $leaf -Algorithm SHA256).Hash)"
# Pass the identity over a private pipe. Avoid putting it in arguments or logs.
[Convert]::ToBase64String($pfx) | node (Join-Path $PSScriptRoot 'serve-lan.mjs') $ip
exit $LASTEXITCODE
