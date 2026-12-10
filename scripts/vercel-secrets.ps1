# Adds the two server secrets from .env.local to the Vercel project (Production), stored as sensitive.
# Run it yourself from the project folder:  .\scripts\vercel-secrets.ps1
# Safe to run again: --force replaces a value that is already there.
$root = Split-Path $PSScriptRoot -Parent
foreach ($name in 'OPERATOR_PRIVATE_KEY', 'STAFF_CODE') {
  $line = Get-Content (Join-Path $root '.env.local') | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
  if (-not $line) { Write-Host "$name is missing from .env.local"; continue }
  $value = ($line -split '=', 2)[1].Trim()
  vercel env add $name production --value $value --sensitive --force --yes --cwd $root
}
