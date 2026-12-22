<#
.SYNOPSIS
  Creates all Tiyuli Product Spec backlog labels, milestones, and structured GitHub Issues (F01-F13)
  STRICTLY in allavol/Tiyul and adds every issue to https://github.com/users/allavol/projects/6/views/1.
.SAFETY GUARD
  Hard-locked to owner 'allavol', repo 'allavol/Tiyul', and Project #6.
  Aborts immediately if another account/organization is active.
.USAGE
  powershell -ExecutionPolicy Bypass -File scripts/create_github_issues.ps1
  powershell -ExecutionPolicy Bypass -File scripts/create_github_issues.ps1 -DryRun
  powershell -ExecutionPolicy Bypass -File scripts/create_github_issues.ps1 -ExportCsv
#>
param(
  [switch]$DryRun,
  [switch]$ExportCsv
)

$ErrorActionPreference = "Stop"

# === STRICT TARGET LOCK (PERSONAL ACCOUNT ONLY - NEVER TOUCH ANY OTHER ORG) ===
$AllowedOwner  = "allavol"
$Repo          = "allavol/Tiyul"
$ProjectNumber = 6

if (-not $DryRun -and -not $ExportCsv) {
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Error "GitHub CLI ('gh') was not found on PATH. Enable the Antigravity GitHub plugin (signed in ONLY as 'allavol') or install gh CLI."
    exit 1
  }
  $activeLogin = (gh api user --jq ".login" 2>$null).Trim()
  if ($activeLogin -ne $AllowedOwner) {
    Write-Error "SAFETY ABORT: Active GitHub user is '$activeLogin', expected strictly '$AllowedOwner'. No changes were made."
    exit 1
  }
  Write-Host "[SAFETY OK] Verified GitHub account: $activeLogin | Repo: $Repo | Project: #$ProjectNumber" -ForegroundColor Green
}

# 1. Ensure Labels
$labels = @(
  @{ name = "priority:must";   color = "D93F0B"; desc = "MoSCoW: Must-Have for LinkedIn Launch MVP" },
  @{ name = "priority:should"; color = "FBCA04"; desc = "MoSCoW: Should-Have for LinkedIn Launch MVP" },
  @{ name = "priority:could";  color = "0E8A16"; desc = "MoSCoW: Could-Have (R2)" },
  @{ name = "module:MOD-01";   color = "1D76DB"; desc = "MOD-01: Shell, Localization & Navigation" },
  @{ name = "module:MOD-02";   color = "006B75"; desc = "MOD-02: Map Exploration & Site Detail Card" },
  @{ name = "module:MOD-03";   color = "5319E7"; desc = "MOD-03: Conversational AI Hiking Agent" },
  @{ name = "module:MOD-04";   color = "B60205"; desc = "MOD-04: Weather Fusion & Crisis Rerouting" },
  @{ name = "module:MOD-05";   color = "0052CC"; desc = "MOD-05: Analytics, Privacy & QA Audit" },
  @{ name = "module:MOD-06";   color = "24292F"; desc = "MOD-06: GIS Data, Repo Hygiene & CI/CD" },
  @{ name = "size:S";          color = "C2E0C6"; desc = "T-shirt estimate: Small" },
  @{ name = "size:M";          color = "FEF2C0"; desc = "T-shirt estimate: Medium" },
  @{ name = "size:L";          color = "F9D0C4"; desc = "T-shirt estimate: Large" },
  @{ name = "type:epic";       color = "3E4B9E"; desc = "Product Spec Feature / EPIC" }
)

Write-Host "==> Ensuring labels in $Repo..." -ForegroundColor Cyan
if (-not $ExportCsv) {
  foreach ($l in $labels) {
    if ($DryRun) {
      Write-Host "  [DryRun] label: $($l.name)"
    } else {
      gh label create $l.name --repo $Repo --color $l.color --description $l.desc --force | Out-Null
    }
  }
}

# 2. Ensure Milestones
$milestones = @("LinkedIn Launch MVP", "R2")
Write-Host "==> Ensuring milestones in $Repo..." -ForegroundColor Cyan
if (-not $ExportCsv) {
  foreach ($m in $milestones) {
    if ($DryRun) {
      Write-Host "  [DryRun] milestone: $m"
    } else {
      $existing = gh api "repos/$Repo/milestones?state=all" --jq ".[].title" 2>$null
      if ($existing -notcontains $m) {
        gh api "repos/$Repo/milestones" -f title="$m" -f state="open" | Out-Null
      }
    }
  }
}

# 3. Parse and Create F01..F13 from docs/product-spec/07-github-backlog.md
$backlogPath = Join-Path $PSScriptRoot "..\docs\product-spec\07-github-backlog.md"
$raw = Get-Content -Path $backlogPath -Raw -Encoding UTF8

$issuesMeta = @(
  @{ id = "F01"; title = "F01: ניקוי אבטחת CI והזרקת סודות נקייה"; labels = "type:epic,module:MOD-06,priority:must,size:S"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F02"; title = "F02: ניקוי קוד מת, רכיבי מורשת וקובצי מוקאפ בשורש"; labels = "type:epic,module:MOD-06,priority:must,size:M"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F03"; title = "F03: דיוק תת-אזור מכתשים + תיקון חיתוך תגיות RTL בצ'אט"; labels = "type:epic,module:MOD-03,priority:must,size:M"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F04"; title = "F04: מתג שפה מלא עברית (RTL) ↔ אנגלית (LTR) ומצב דמו למגייסים (?lang=en)"; labels = "type:epic,module:MOD-01,priority:must,size:L"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F05"; title = "F05: מיתוג צרכני נקי + השלמת סינון כל 6 האזורים בסרגל העליון"; labels = "type:epic,module:MOD-01,priority:must,size:S"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F06"; title = "F06: שילוב Google Analytics 4 מבוסס הסכמה (Opt-In Pill) ומעקב משפך ללא PII"; labels = "type:epic,module:MOD-05,priority:must,size:M"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F07"; title = "F07: כיסוי ויזואלי ל-129/129 אתרים בכרטיסיית האתר (תמונה מאומתת + Hero אזורי)"; labels = "type:epic,module:MOD-02,priority:must,size:M"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F08"; title = "F08: טעינה עצלה (Lazy-Load) ל-Web Worker הסמנטי בפתיחת הצ'אט הראשונה"; labels = "type:epic,module:MOD-03,priority:must,size:S"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F09"; title = "F09: מרכז בטיחות AI ידידותי למשפחות (שדרוג AgentOperationsModal דו-לשוני)"; labels = "type:epic,module:MOD-04,priority:should,size:S"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F10"; title = "F10: עדכון README לפורטפוליו LinkedIn, וידוא 4 סוויטות ופריסה חיה ב-GitHub Pages"; labels = "type:epic,module:MOD-06,priority:must,size:M"; milestone = "LinkedIn Launch MVP" },
  @{ id = "F11"; title = "F11: פירוק קבצי סוכן מונוליטיים לתתי-מודולים"; labels = "type:epic,module:MOD-03,priority:could,size:L"; milestone = "R2" },
  @{ id = "F12"; title = "F12: השלמת צילומים אמיתיים ל-75 אתרים ותרגום תיאורים מלא לאנגלית"; labels = "type:epic,module:MOD-02,priority:could,size:L"; milestone = "R2" },
  @{ id = "F13"; title = "F13: שמירת מועדפים מקומית ושיתוף מסלול מוכן לוואטסאפ"; labels = "type:epic,module:MOD-01,priority:could,size:M"; milestone = "R2" }
)

Write-Host "==> Processing $($issuesMeta.Count) structured GitHub Issues for $Repo -> Project #$ProjectNumber ($AllowedOwner)..." -ForegroundColor Cyan
$csvRows = @()
foreach ($item in $issuesMeta) {
  $pattern = "(?s)### $($item.id):[^\r\n]+\r?\n(.*?)(?=\r?\n---\r?\n|\r?\n</div>|$)"
  $m = [regex]::Match($raw, $pattern)
  if (-not $m.Success) {
    Write-Warning "Could not extract body for $($item.id)"
    continue
  }
  $body = $m.Groups[1].Value.Trim()
  if ($ExportCsv) {
    $csvRows += [PSCustomObject]@{
      Title     = $item.title
      Body      = $body
      Labels    = $item.labels
      Milestone = $item.milestone
    }
  } elseif ($DryRun) {
    Write-Host "  [DryRun] Issue: $($item.title) | repo=$Repo | project=$AllowedOwner#$ProjectNumber | bodyChars=$($body.Length)"
  } else {
    $tmpFile = [System.IO.Path]::GetTempFileName()
    [System.IO.File]::WriteAllText($tmpFile, $body, [System.Text.UTF8Encoding]::new($false))
    try {
      $issueUrl = (gh issue create --repo $Repo --title $item.title --body-file $tmpFile --label $item.labels --milestone $item.milestone).Trim()
      Write-Host "  Created: $issueUrl" -ForegroundColor Green
      if ($issueUrl -match "^https://github\.com/allavol/Tiyul/issues/\d+$") {
        $projResult = gh project item-add $ProjectNumber --owner $AllowedOwner --url $issueUrl 2>&1
        if ($LASTEXITCODE -eq 0) {
          Write-Host "    -> Added to https://github.com/users/$AllowedOwner/projects/$ProjectNumber/views/1" -ForegroundColor DarkCyan
        } else {
          Write-Host "    -> Issue created in allavol/Tiyul (Project #$ProjectNumber link skipped: OAuth token lacks 'project' scope)" -ForegroundColor Yellow
        }
      }
    } finally {
      Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue
    }
  }
}

if ($ExportCsv) {
  $csvOut = Join-Path $PSScriptRoot "..\docs\product-spec\github-issues-import.csv"
  $csvRows | Export-Csv -Path $csvOut -NoTypeInformation -Encoding UTF8
  Write-Host "Exported $($csvRows.Count) issues to $csvOut" -ForegroundColor Green
}

Write-Host "Done!" -ForegroundColor Green
