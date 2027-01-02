# SPDX-License-Identifier: GPL-3.0-or-later
# Install, update, start and uninstall the Windows installer as a user would.
# It changes the account it runs on: for CI, not your computer.
#
#   tests/desktop/packages.ps1 -Older SETUP.exe -New SETUP.exe
param([Parameter(Mandatory)][string]$Older, [Parameter(Mandatory)][string]$New)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Setup {
    delegate bool Each(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each each, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr window, int message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);
    // The text of every visible control, "* " before a chosen option.
    public static string[] Texts(IntPtr window) {
        var found = new List<string>();
        EnumChildWindows(window, (child, data) => {
            var text = new StringBuilder(500);
            GetWindowText(child, text, 500);
            if (text.Length > 0 && IsWindowVisible(child))
                found.Add((SendMessage(child, 0xF0, IntPtr.Zero, IntPtr.Zero) == (IntPtr)1 ? "* " : "") + text);
            return true;
        }, IntPtr.Zero);
        return found.ToArray();
    }
    // The text of the program's other windows: a message waiting for an answer.
    public static string[] Messages(uint pid, IntPtr main) {
        var found = new List<string>();
        EnumWindows((window, data) => {
            uint owner; GetWindowThreadProcessId(window, out owner);
            if (owner == pid && window != main && IsWindowVisible(window)) found.Add(string.Join(" | ", Texts(window)));
            return true;
        }, IntPtr.Zero);
        return found.ToArray();
    }
    // The Next, Install or Finish button.
    public static void Next(IntPtr window) { PostMessage(window, 0x111, (IntPtr)1, IntPtr.Zero); }
}
'@
$folder = "$env:LOCALAPPDATA\Roj"
$app = "$folder\roj-desktop.exe"
$saved = "$env:APPDATA\io.github.kanilabs.roj\widgets.json"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$listed = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Roj'
$menu = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Roj.lnk"
$pictures = "$PSScriptRoot/../../build/desktop-shots"
New-Item -ItemType Directory -Force $pictures | Out-Null
$pictures = (Resolve-Path $pictures).Path
$version = (Get-Content -Raw "$PSScriptRoot/../../package.json" | ConvertFrom-Json).version
if ((Test-Path $folder) -or (Test-Path $saved)) { throw 'Roj is in use on this account. Run this test on another one.' }

function Install($setup) {
    $process = Start-Process $setup -ArgumentList '/S' -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "$setup ended with code $($process.ExitCode)" }
}
function Installed { (Get-ItemProperty $listed).DisplayVersion }
function Login { (Get-ItemProperty $run).Roj }
function Save-Screen($name) {
    $area = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $picture = [Drawing.Bitmap]::new($area.Width, $area.Height)
    [Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
    $picture.Save("$pictures/$name.png")
}

Install $Older
if ((Installed) -ne '0.0.1' -or -not (Test-Path $app) -or -not (Test-Path $menu)) { throw 'the older version is not installed' }
'install: ok'

# What a user has by then: widgets, and open at login.
$widgets = '{"language": "ckb", "widgets": [{"id": "1", "kind": "clock", "size": "small", "position": [60, 80]}]}'
New-Item -ItemType Directory -Force (Split-Path $saved) | Out-Null
[IO.File]::WriteAllText($saved, $widgets)
$login = "`"$app`" --at-login"
if (-not (Test-Path $run)) { New-Item $run | Out-Null } # a new account may not have it yet
Set-ItemProperty $run -Name Roj -Value $login
# Just after a login Windows is still starting these programs, in the middle of this test. Switched
# off as in Task Manager, Roj stays listed but Windows does not start it.
$approved = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
if (-not (Test-Path $approved)) { New-Item -Force $approved | Out-Null }
Set-ItemProperty $approved -Name Roj -Type Binary -Value ([byte[]](3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))

# Update through the pages of the installer, taking every default. Another program reads
# the old version meanwhile, as a virus scan does: the installer waits for it.
$reader = [IO.File]::Open($app, 'Open', 'Read', 'Read')
$setup = Start-Process $New -PassThru
try {
    $asked = $false
    $installing = 0
    foreach ($page in 1..80) {
        Start-Sleep 1
        $setup.Refresh()
        if ($setup.HasExited) { break }
        $window = $setup.MainWindowHandle
        if ($window -eq 0) { continue }
        $texts = [Setup]::Texts($window)
        "page ${page}: $($texts -join ' | ')"
        $messages = [Setup]::Messages($setup.Id, $window)
        if ($messages) { Save-Screen 'windows-update-stuck'; throw "the installer stopped to ask: $messages" }
        if ($texts -contains 'Installing' -and ++$installing -eq 4) { $reader.Dispose() }
        if ($texts -match 'uninstall') {
            Save-Screen 'windows-update'
            if (-not ($texts -match '^\* Do not uninstall')) { throw 'the installer wants to uninstall before it updates' }
            $asked = $true
        }
        if ((Installed) -eq $version) { Start-Sleep 2; Save-Screen 'windows-installed'; break }
        [Setup]::Next($window)
    }
    if ((Installed) -ne $version) { Save-Screen 'windows-update-stuck' }
} finally { $reader.Dispose(); if (-not $setup.HasExited) { Stop-Process -Id $setup.Id; $setup.WaitForExit() } }
if ($installing -lt 4) { throw 'the installer did not wait for the program that reads the old version' }
if (-not $asked) { throw 'the installer did not see the older version' }
if ((Installed) -ne $version) { throw "version $(Installed) after the update" }
$bytes = [IO.File]::ReadAllBytes($app)
$machine = [BitConverter]::ToUInt16($bytes, [BitConverter]::ToInt32($bytes, 0x3C) + 4)
$native = @{X64 = 0x8664; Arm64 = 0xAA64}["$([Runtime.InteropServices.RuntimeInformation]::OSArchitecture)"]
if ($machine -ne $native) { throw ('the program is for machine {0:X}, this computer is {1:X}' -f $machine, $native) }
'native program: ok ({0:X})' -f $machine
if ((Get-Content -Raw $saved) -ne $widgets) { throw 'the update changed the widgets' }
if ((Login) -ne $login) { throw 'the update forgot open at login' }
'update: ok'

Remove-Item $saved
# Windows keeps a deleted file in the folder while another program, such as a virus scan, has it open.
foreach ($i in 1..40) { if (-not (Test-Path $saved)) { break }; Start-Sleep -Milliseconds 250 }
if (Test-Path $saved) { throw "$saved is back after deleting it. Running: $((Get-Process roj* | ForEach-Object Path) -join ', ')" }
& "$PSScriptRoot/smoke.ps1" -App $app

# Over a running copy, without questions.
$process = Start-Process $app -ArgumentList '--at-login' -PassThru
Start-Sleep 5
Install $New
if (-not $process.HasExited) { throw 'the installer left the running copy open' }
'update of a running copy: ok'

[IO.File]::WriteAllText($saved, $widgets)
# The uninstaller waits for a program that reads the file too, and leaves it running. Without the
# wait Windows closes that program: not this test, which would end here and count as passed.
$ready = "$pictures/../reading"
Remove-Item $ready -ErrorAction Ignore
$reader = Start-Process pwsh -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', """
    `$file = [IO.File]::Open('$app', 'Open', 'Read', 'Read'); New-Item '$ready'; Start-Sleep 4; `$file.Dispose(); Start-Sleep 300"""
try {
    foreach ($i in 1..120) { if (Test-Path $ready) { break }; Start-Sleep -Milliseconds 250 }
    if (-not (Test-Path $ready)) { throw 'no program reads the file' }
    Start-Process "$folder\uninstall.exe" -ArgumentList '/S' -Wait
    if ($reader.HasExited) { throw 'the uninstaller closed the program that reads the file' }
} finally { if (-not $reader.HasExited) { Stop-Process -Id $reader.Id }; Remove-Item $ready -ErrorAction Ignore }
foreach ($i in 1..60) { if (-not (Test-Path $folder)) { break }; Start-Sleep -Milliseconds 500 }
foreach ($left in $folder, $listed, $menu) { if (Test-Path $left) { throw "$left is still there" } }
if (Login) { throw 'open at login is still set' }
if (-not (Test-Path $saved)) { throw 'the widgets were deleted without asking' }
Remove-Item $saved
'uninstall: ok'
