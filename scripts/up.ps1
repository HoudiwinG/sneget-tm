# Быстрый запуск FFFM на Windows (нужен Docker Desktop)
Set-Location $PSScriptRoot\..
if (-not (Test-Path .env)) {
  Copy-Item .env.example .env
  Write-Host "Created .env from .env.example"
}
docker compose up -d --build
Write-Host ""
Write-Host "UI:  http://localhost:3030"
Write-Host "API: http://localhost:4000/health"
Write-Host "Логин администратора: см. ADMIN_USERNAME/ADMIN_PASSWORD в .env"
