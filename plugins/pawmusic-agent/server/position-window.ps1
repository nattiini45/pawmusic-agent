param(
  [string]$Title = "Pawmusic Live",
  [int]$Width = 560,
  [int]$Height = 920,
  [int]$TimeoutSeconds = 12
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public sealed class PawmusicWindowNative
{
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT
  {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int width, int height, uint flags);
}
'@

function Get-VisibleWindows {
  $windows = New-Object System.Collections.ArrayList
  $callback = [PawmusicWindowNative+EnumWindowsProc] {
    param($handle, $param)
    if ([PawmusicWindowNative]::IsWindowVisible($handle)) {
      $rect = New-Object PawmusicWindowNative+RECT
      if ([PawmusicWindowNative]::GetWindowRect($handle, [ref]$rect)) {
        $title = New-Object System.Text.StringBuilder 512
        [void][PawmusicWindowNative]::GetWindowText($handle, $title, $title.Capacity)
        [void]$windows.Add([pscustomobject]@{
          Handle = $handle
          Title = $title.ToString()
          Left = $rect.Left
          Top = $rect.Top
          Right = $rect.Right
          Bottom = $rect.Bottom
        })
      }
    }
    return $true
  }
  [void][PawmusicWindowNative]::EnumWindows($callback, [IntPtr]::Zero)
  return $windows
}

function Get-StepCodeWindow {
  $best = $null
  $bestArea = 0
  foreach ($window in Get-VisibleWindows) {
    $processId = [uint32]0
    [void][PawmusicWindowNative]::GetWindowThreadProcessId($window.Handle, [ref]$processId)
    try { $process = [System.Diagnostics.Process]::GetProcessById([int]$processId) } catch { continue }
    if ($process.ProcessName -ne "StepCode") { $process.Dispose(); continue }
    $area = ($window.Right - $window.Left) * ($window.Bottom - $window.Top)
    if ($area -gt $bestArea) {
      $best = $window
      $bestArea = $area
    }
    $process.Dispose()
  }
  return $best
}

$step = Get-StepCodeWindow
if ($null -eq $step) { exit 2 }

$screen = [System.Windows.Forms.Screen]::FromRectangle([System.Drawing.Rectangle]::new($step.Left, $step.Top, $step.Right - $step.Left, $step.Bottom - $step.Top))
$work = $screen.WorkingArea
$x = $work.Right - $Width
$y = $step.Top
if ($step.Right + 8 + $Width -le $work.Right) {
  $x = $step.Right + 8
} elseif ($step.Left - $Width - 8 -ge $work.Left) {
  $x = $step.Left - $Width - 8
}
if ($y -lt $work.Top) { $y = $work.Top }
if ($y + $Height -gt $work.Bottom) { $y = [Math]::Max($work.Top, $work.Bottom - $Height) }

$deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
while ([DateTime]::UtcNow -lt $deadline) {
  $target = Get-VisibleWindows | Where-Object { $_.Title.Contains($Title) } | Select-Object -First 1
  if ($null -ne $target) {
    if (-not [PawmusicWindowNative]::SetWindowPos($target.Handle, [IntPtr]::Zero, $x, $y, $Width, $Height, 0x0014)) {
      exit 4
    }
    exit 0
  }
  Start-Sleep -Milliseconds 250
}
exit 3
