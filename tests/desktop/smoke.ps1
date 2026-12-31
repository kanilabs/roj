# SPDX-License-Identifier: GPL-3.0-or-later
# Start the real desktop app on Windows and check its windows: they exist, stand
# where they were saved, are drawn, and are above or below others as chosen.
# smoke.sh is the same test for Linux.
#
#   tests/desktop/smoke.ps1 [-App EXE] [-Pictures FOLDER]
param(
    [string]$App = "$PSScriptRoot/../../desktop/src-tauri/target/release/roj-desktop.exe",
    [string]$Pictures = "$PSScriptRoot/../../build/desktop-shots"
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Win {
    delegate bool Each(IntPtr window, IntPtr data);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Rect point);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window, int how);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    // Minimise the windows of other programs that have a button for it, without activating another.
    public static void Aside(uint pid) {
        EnumWindows((window, data) => {
            uint owner; GetWindowThreadProcessId(window, out owner);
            if (owner != pid && IsWindowVisible(window) && !IsIconic(window) && (GetWindowLong(window, -16) & 0x20000) != 0)
                ShowWindowAsync(window, 7);
            return true;
        }, IntPtr.Zero);
    }
    // "x,y WxH" of every visible window with a size, front to back, and whether it is on top.
    public static System.Collections.Specialized.OrderedDictionary Of(uint pid) {
        var found = new System.Collections.Specialized.OrderedDictionary();
        EnumWindows((window, data) => {
            uint owner; GetWindowThreadProcessId(window, out owner);
            if (owner != pid || !IsWindowVisible(window)) return true;
            Rect size, at = new Rect();
            GetClientRect(window, out size); ClientToScreen(window, ref at);
            if (size.R > 0 && size.B > 0)
                found[at.L + "," + at.T + " " + size.R + "x" + size.B] = (GetWindowLong(window, -20) & 8) != 0;
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
'@
[void][Win]::SetProcessDPIAware()
New-Item -ItemType Directory -Force $Pictures | Out-Null
$Pictures = (Resolve-Path $Pictures).Path

# Windows has no way to give the app another settings folder, so never touch one in use.
$env:ROJ_NOW = '2026-12-17T10:30'
$folder = "$env:APPDATA\io.github.kanilabs.roj"
$saved = "$folder\widgets.json"
if (Test-Path $saved) { throw "Roj is in use on this account: $saved exists. Run this test on another account." }
New-Item -ItemType Directory -Force $folder | Out-Null
[IO.File]::WriteAllText($saved, @'
{"language": "", "widgets": [
  {"id": "1", "kind": "today", "size": "medium", "onTop": true, "position": [60, 80]},
  {"id": "2", "kind": "month", "size": "medium", "onTop": false, "position": [440, 80]},
  {"id": "3", "kind": "upcoming", "size": "medium", "position": [60, 300]},
  {"id": "4", "kind": "countdown", "size": "medium", "layer": "below", "position": [60, 540]},
  {"id": "5", "kind": "clock", "size": "small", "opacity": 60, "locked": true, "position": [800, 80]},
  {"id": "6", "kind": "converter", "size": "medium", "position": [440, 440]}]}
'@)

function Save-Screen($name) {
    $area = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $picture = [Drawing.Bitmap]::new($area.Width, $area.Height)
    $canvas = [Drawing.Graphics]::FromImage($picture)
    $canvas.CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
    $picture.Save("$Pictures/$name.png")
    $picture
}

# Another window would cover the widget that stays below other windows.
(New-Object -ComObject Shell.Application).MinimizeAll()
Start-Sleep 1
$empty = Save-Screen 'windows-before'

# What is wrong with the widget at "x,y WxH" in a picture of the screen, or nothing.
function Get-Problem($screen, $at) {
    $x, $y, $w, $h = [int[]]($at -split '[, x]')
    $colours = [Collections.Generic.HashSet[int]]::new()
    $changed = $false
    for ($i = 10; $i -lt $w - 10; $i += 2) {
        for ($j = 10; $j -lt $h - 10; $j += 2) {
            $colour = $screen.GetPixel($x + $i, $y + $j).ToArgb()
            [void]$colours.Add($colour)
            if ($colour -ne $empty.GetPixel($x + $i, $y + $j).ToArgb()) { $changed = $true }
        }
    }
    if (-not $changed) { "the widget at $at is not on the screen: is another window over it?" }
    elseif ($colours.Count -le 20) { "the widget at $at is blank" }
}

$process = Start-Process $App -ArgumentList '--at-login' -PassThru
try {
    $loaded = $false
    foreach ($i in 1..300) {
        if ($process.HasExited) { throw "the app ended with code $($process.ExitCode)" }
        # The pages report their language after they have drawn.
        $loaded = (Get-Content -Raw $saved) -match '"language": "ckb"'
        if ($loaded -and [Win]::Of($process.Id).Count -ge 6) { break }
        Start-Sleep -Milliseconds 200
    }
    [Win]::Aside($process.Id)
    Start-Sleep 2
    $screen = Save-Screen 'windows-widgets'
    $windows = [Win]::Of($process.Id)
    foreach ($at in $windows.Keys) { "$at on top: $($windows[$at])" }
    if (-not $loaded) { throw 'the pages did not load' }

    $expected = @{'60,80 340x170' = $true; '440,80 340x340' = $false; '60,300 340x220' = $false
        '60,540 340x170' = $false; '800,80 170x170' = $false; '440,440 340x220' = $false}
    foreach ($at in $expected.Keys) {
        if (-not $windows.Contains($at)) { throw "no widget at $at" }
        if ($windows[$at] -ne $expected[$at]) { throw "the widget at $at has the wrong place in the stack" }
        # The ARM runner opens a prompt to install WSL at any moment, over the widgets.
        $waited = [Diagnostics.Stopwatch]::StartNew()
        while ($problem = Get-Problem $screen $at) {
            if ($waited.Elapsed.TotalSeconds -gt 30) { throw $problem }
            [Win]::Aside($process.Id)
            Start-Sleep 1
            $screen.Dispose()
            $screen = Save-Screen 'windows-widgets'
        }
    }
    if ($windows.Count -ne 6) { throw "expected 6 windows, found $($windows.Count)" }
    if (@($windows.Keys)[-1] -ne '60,540 340x170') { throw 'the widget for below other windows is not behind the others' }

    # The app and its web processes, in MB, without what they share.
    $all = Get-CimInstance Win32_Process
    $family = @($process.Id)
    do { $before = $family.Count; $family = @($family + ($all | Where-Object { $family -contains $_.ParentProcessId }).ProcessId | Select-Object -Unique) } while ($family.Count -gt $before)
    $memory = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $family -contains $_.IDProcess } | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB
    "memory: $([int]$memory) MB in $($family.Count) processes"
    if ($memory -gt 300) { throw "the widgets use $([int]$memory) MB, more than 300" }

    # Starting it again opens the widgets page in the running copy.
    Start-Process $App -Wait
    foreach ($i in 1..50) { if ([Win]::Of($process.Id).Count -eq 7) { break }; Start-Sleep -Milliseconds 200 }
    Start-Sleep 2
    [void](Save-Screen 'windows-page')
    if ([Win]::Of($process.Id).Count -ne 7) { throw 'a second start did not open the widgets page' }
    'desktop smoke test: ok'
} finally {
    if (-not $process.HasExited) { Stop-Process -Id $process.Id; $process.WaitForExit() }
    Remove-Item $saved -ErrorAction SilentlyContinue
}
