# SPDX-License-Identifier: GPL-3.0-or-later
# Take the Windows pictures of the README and the guide: the real installer and app
# on a real Windows desktop, on 17 December 2026 like every other picture.
# It installs Roj and changes the clock, the screen and the taskbar of the account
# it runs on: for CI (.github/workflows/windows-pictures.yml), not your computer.
#
#   tests/desktop/pictures.ps1 -Setup SETUP.exe [-Pictures FOLDER]
param([Parameter(Mandatory)][string]$Setup, [string]$Pictures = "$PSScriptRoot/../../build/windows-pictures")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type -ReferencedAssemblies System.Drawing.Primitives @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Screen {
    delegate bool Each(IntPtr window, IntPtr data);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Mode {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device;
        public short Spec, Driver, Size, Extra; public int Fields, X, Y, Turn, Fixed;
        public short Color, Duplex, YResolution, TrueType, Collate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Form;
        public short LogPixels; public int Bits, Width, Height, Flags, Frequency, A, B, C, D, E, F, G, H;
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string device, int mode, ref Mode found);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettings(ref Mode mode, int flags);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int what, out Rect rect, int size);
    [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr window, int x, int y, int w, int h, bool draw);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(int flags, int x, int y, int data, IntPtr extra);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string type, string title);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    public static int Resize(int width, int height) {
        var mode = new Mode(); mode.Size = (short)Marshal.SizeOf(mode);
        EnumDisplaySettings(null, -1, ref mode);
        mode.Width = width; mode.Height = height; mode.Fields = 0x180000;
        return ChangeDisplaySettings(ref mode, 0);
    }
    // Windows complains about the paging file of a test computer after a sign-in.
    // Closing the message opens the settings it is about.
    public static void CloseMessages() {
        foreach (var title in new[] { "System Properties", "Performance Options" }) {
            var window = FindWindow("#32770", title);
            if (window != IntPtr.Zero) Close(window);
        }
    }
    // The first visible window of a process with exactly this title.
    public static IntPtr Find(int pid, string title) {
        var found = IntPtr.Zero;
        EnumWindows((window, data) => {
            uint owner; GetWindowThreadProcessId(window, out owner);
            var text = new StringBuilder(300); GetWindowText(window, text, 300);
            if (owner != pid || !IsWindowVisible(window) || text.ToString() != title) return true;
            found = window; return false;
        }, IntPtr.Zero);
        return found;
    }
    public static System.Drawing.Rectangle Area(IntPtr window) {
        Rect r; DwmGetWindowAttribute(window, 9, out r, 16);
        return System.Drawing.Rectangle.FromLTRB(r.L, r.T, r.R, r.B);
    }
    public static void Move(IntPtr window, int x, int y, int w, int h) { MoveWindow(window, x, y, w, h, true); SetForegroundWindow(window); }
    public static void Point(int x, int y) { SetCursorPos(x, y); }
    public static void RightClick(int x, int y) { SetCursorPos(x, y); mouse_event(8, 0, 0, 0, IntPtr.Zero); mouse_event(16, 0, 0, 0, IntPtr.Zero); }
    public static void Close(IntPtr window) { PostMessage(window, 0x10, IntPtr.Zero, IntPtr.Zero); }
    // The Next, Install or Finish button of an installer.
    public static void Next(IntPtr window) { PostMessage(window, 0x111, (IntPtr)1, IntPtr.Zero); }
}
'@
[void][Screen]::SetProcessDPIAware()
New-Item -ItemType Directory -Force $Pictures | Out-Null
$Pictures = (Resolve-Path $Pictures).Path
$Setup = (Resolve-Path $Setup).Path
$app = "$env:LOCALAPPDATA\Roj\roj-desktop.exe"
$saved = "$env:APPDATA\io.github.kanilabs.roj\widgets.json"
if ((Test-Path $app) -or (Test-Path $saved)) { throw 'Roj is in use on this account. Run this on another one.' }

function Save-Area($name, [Drawing.Rectangle]$area) {
    $area.Intersect([Windows.Forms.Screen]::PrimaryScreen.Bounds)
    $picture = [Drawing.Bitmap]::new($area.Width, $area.Height)
    [Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
    $picture.Save("$Pictures/windows-$name.png")
    "windows-$name.png $($area.Width)x$($area.Height)"
}
# Without the right end, where Windows writes "Test Mode" on a test computer.
function Save-Screen($name) { Save-Area $name ([Drawing.Rectangle]::new(0, 0, 1160, 768)) }
function Save-Window($name, $window) {
    $area = [Screen]::Area($window)
    $area.Inflate(24, 24)
    Save-Area $name $area
}
function Wait-Window($process, $title) {
    foreach ($i in 1..100) {
        $window = [Screen]::Find($process.Id, $title)
        if ($window -ne 0) { return $window }
        Start-Sleep -Milliseconds 200
    }
    throw "no window called $title"
}
function Close-Messages { foreach ($i in 1..15) { [Screen]::CloseMessages(); Start-Sleep -Milliseconds 200 } }
function Set-Look([int]$light) {
    $colors = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
    Set-ItemProperty $colors -Name AppsUseLightTheme -Value $light -Type DWord
    Set-ItemProperty $colors -Name SystemUsesLightTheme -Value $light -Type DWord
    Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name HideIcons -Value 1 -Type DWord
    Get-Process explorer -ErrorAction Ignore | Stop-Process -Force
    Start-Sleep 6
    if (-not (Get-Process explorer -ErrorAction Ignore)) { Start-Process explorer; Start-Sleep 6 }
    Close-Messages
    (New-Object -ComObject Shell.Application).MinimizeAll()
}
# The pages keep the settings, so they are set there, as the Settings page does.
function Set-Settings($values) {
    $script = @'
const [port, values] = process.argv.slice(2);
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
await new Promise(done => socket.addEventListener('open', done));
const expression = `localStorage.setItem('roj-app-settings', ${JSON.stringify(values)}); new BroadcastChannel('roj-app').postMessage('settings'); location.reload()`;
socket.send(JSON.stringify({id: 1, method: 'Runtime.evaluate', params: {expression}}));
await new Promise(done => socket.addEventListener('message', done));
socket.close();
'@
    $file = "$env:TEMP\roj-settings.mjs"
    [IO.File]::WriteAllText($file, $script)
    node $file 9333 ($values | ConvertTo-Json -Compress)
    if ($LASTEXITCODE -ne 0) { throw 'cannot change the settings' }
}
# Start Roj with these widgets, in this language.
function Start-Roj($language, $widgets) {
    New-Item -ItemType Directory -Force (Split-Path $saved) | Out-Null
    [IO.File]::WriteAllText($saved, (@{language = ''; widgets = @($widgets)} | ConvertTo-Json -Depth 5))
    Close-Messages
    $process = Start-Process $app -ArgumentList '--at-login' -PassThru
    foreach ($i in 1..100) { if ((Get-Content -Raw $saved) -notmatch '"language":\s*""') { break }; Start-Sleep -Milliseconds 200 }
    Start-Sleep 2
    Set-Settings @{locale = $language}
    foreach ($i in 1..100) { if ((Get-Content -Raw $saved) -match "`"language`":\s*`"$language`"") { break }; Start-Sleep -Milliseconds 200 }
    if ((Get-Content -Raw $saved) -notmatch "`"language`":\s*`"$language`"") { throw "Roj is not in $language" }
    Start-Sleep 3
    [Screen]::Point(683, 5)
    $process
}
function Stop-Roj($process) {
    Stop-Process -Id $process.Id; $process.WaitForExit()
    Start-Sleep 2
    Remove-Item $saved
}

# WebView2 reads this for an administrator, and ignores the environment.
$debug = 'HKLM:\Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
New-Item $debug -Force | Out-Null
Set-ItemProperty $debug -Name 'roj-desktop.exe' -Value '--remote-debugging-port=9333'
Stop-Service vmictimesync, w32time -Force -ErrorAction Continue
"screen: $([Screen]::Resize(1366, 768))"
Start-Sleep 3
"$([Windows.Forms.Screen]::PrimaryScreen.Bounds)"
$real = Get-Date
$clock = [Diagnostics.Stopwatch]::StartNew()
try {
    Set-Date '2026-12-17T10:30:00' | Out-Null
    Set-Look 1

    # The installer, page by page, taking every default.
    $process = Start-Process $Setup -PassThru
    try {
        $window = Wait-Window $process 'Roj Setup'
        Start-Sleep 2
        Save-Window 'install' $window
        foreach ($page in 1..60) {
            if (Test-Path "$env:LOCALAPPDATA\Roj\uninstall.exe") { break }
            [Screen]::Next($window)
            Start-Sleep 1
        }
        Start-Sleep 5
        [Screen]::Next($window)
        Start-Sleep 2
        Save-Window 'installed' $window
    } finally { if (-not $process.HasExited) { Stop-Process -Id $process.Id; $process.WaitForExit() } }
    if (-not (Test-Path $app)) { throw 'Roj is not installed' }

    $widgets = @(
        @{id = '1'; kind = 'today'; size = 'medium'; position = @(24, 40)}
        @{id = '2'; kind = 'upcoming'; size = 'medium'; position = @(24, 226)}
        @{id = '3'; kind = 'countdown'; size = 'medium'; position = @(24, 462)}
        @{id = '4'; kind = 'clock'; size = 'medium'; opacity = 70; position = @(380, 40)}
        @{id = '5'; kind = 'converter'; size = 'medium'; position = @(380, 226)}
        @{id = '6'; kind = 'month'; size = 'large'; position = @(736, 40)}
    )
    $roj = Start-Roj 'en' $widgets
    Save-Screen 'widgets'

    [Screen]::RightClick(194, 125)
    Start-Sleep 2
    Save-Area 'menu' ([Drawing.Rectangle]::new(0, 16, 560, 420))
    [Windows.Forms.SendKeys]::SendWait('{ESC}')
    Start-Sleep 1

    # A second start opens the page to add widgets.
    Start-Process $app -Wait
    $window = Wait-Window $roj 'Roj'
    [Screen]::Move($window, 240, 24, 860, 690)
    Start-Sleep 2
    Save-Window 'page' $window
    Stop-Roj $roj

    # Over another window.
    $note = "$env:TEMP\Notes.txt"
    [IO.File]::WriteAllText($note, "Newroz`r`n`r`n- Invite the family`r`n- Buy candles`r`n- Find the red dress`r`n")
    $roj = Start-Roj 'en' @(@{id = '1'; kind = 'today'; size = 'medium'; onTop = $true; position = @(370, 150)}
        @{id = '2'; kind = 'month'; size = 'large'; position = @(736, 40)})
    $notepad = Start-Process notepad $note -PassThru
    $window = Wait-Window $notepad 'Notes.txt - Notepad'
    [Screen]::Move($window, 24, 40, 640, 520)
    Start-Sleep 2
    Save-Screen 'on-top'
    Stop-Process -Id $notepad.Id
    Stop-Roj $roj

    Set-Look 0
    $roj = Start-Roj 'ckb' $widgets
    Save-Screen 'widgets-dark-ckb'
    Stop-Roj $roj
} finally {
    Save-Screen 'last'
    Set-Date ($real + $clock.Elapsed) | Out-Null
}
