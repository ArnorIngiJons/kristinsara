# Check a GitHub token for the admin Worker without printing it.
#   powershell -ExecutionPolicy Bypass -File tools\check_token.ps1
# Paste the token (github_pat_...) when asked; input is hidden. If GitHub accepts
# it, the token is put on the clipboard, ready to paste into Cloudflare.
$repo = 'ArnorIngiJons/kristinsara'

$secure = Read-Host 'Limdu GitHub-tokann (github_pat_...) og yttu a Enter' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$token = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)) -replace '\s', ''
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

Write-Host "Lengd: $($token.Length) stafir, byrjar a: $($token.Substring(0, [Math]::Min(11, $token.Length)))"
if ($token -notmatch '^(github_pat_|ghp_)') {
    Write-Host 'Thetta er ekki GitHub-toki (a ad byrja a github_pat_).' -ForegroundColor Red
    exit 1
}

$headers = @{ Authorization = "Bearer $token"; 'User-Agent' = 'token-check'; Accept = 'application/vnd.github+json' }
try {
    $r = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo" -Headers $headers
    Write-Host "OK: tokinn virkar fyrir $($r.full_name)." -ForegroundColor Green
    Set-Clipboard -Value $token
    Write-Host 'Tokinn er kominn a klippibordid. Cloudflare: GITHUB_TOKEN -> Rotate -> Ctrl+V -> Deploy.'
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    switch ($code) {
        401 { Write-Host 'GitHub hafnar tokanum (401): hann er rangur, utrunninn eda var endurnyjadur. Bua tharf til nyjan.' -ForegroundColor Red }
        404 { Write-Host 'Tokinn virkar en hefur ekki adgang ad repoinu (404): veldu kristinsara undir Repository access.' -ForegroundColor Red }
        default { Write-Host "Villa: $code $($_.Exception.Message)" -ForegroundColor Red }
    }
    exit 1
}
