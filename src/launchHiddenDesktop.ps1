$ErrorActionPreference = "Stop"

$ExePath = $env:HIDDEN_EXE
$ArgsJson = $env:HIDDEN_ARGS_JSON
$DesktopName = if ($env:HIDDEN_DESKTOP_NAME) { $env:HIDDEN_DESKTOP_NAME } else { "MSRewardsHiddenDesk" }

if ([string]::IsNullOrWhiteSpace($ExePath) -or [string]::IsNullOrWhiteSpace($ArgsJson)) {
  Write-Error "Missing HIDDEN_EXE or HIDDEN_ARGS_JSON"
  exit 1
}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public class HiddenDesktopLauncher {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct STARTUPINFO {
    public int cb;
    public string lpReserved;
    public string lpDesktop;
    public string lpTitle;
    public int dwX;
    public int dwY;
    public int dwXSize;
    public int dwYSize;
    public int dwXCountChars;
    public int dwYCountChars;
    public int dwFillAttribute;
    public int dwFlags;
    public short wShowWindow;
    public short cbReserved2;
    public IntPtr lpReserved2;
    public IntPtr hStdInput;
    public IntPtr hStdOutput;
    public IntPtr hStdError;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct PROCESS_INFORMATION {
    public IntPtr hProcess;
    public IntPtr hThread;
    public int dwProcessId;
    public int dwThreadId;
  }

  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern IntPtr CreateDesktop(
    string lpszDesktop,
    IntPtr lpszDevice,
    IntPtr pDevmode,
    int dwFlags,
    uint dwDesiredAccess,
    IntPtr lpsa
  );

  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool CloseDesktop(IntPtr hDesktop);

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CreateProcess(
    string lpApplicationName,
    string lpCommandLine,
    IntPtr lpProcessAttributes,
    IntPtr lpThreadAttributes,
    bool bInheritHandles,
    uint dwCreationFlags,
    IntPtr lpEnvironment,
    string lpCurrentDirectory,
    ref STARTUPINFO lpStartupInfo,
    out PROCESS_INFORMATION lpProcessInformation
  );

  [DllImport("kernel32.dll")]
  public static extern bool CloseHandle(IntPtr hObject);

  public static int Launch(string desktopName, string cmdLine) {
    IntPtr hDesk = CreateDesktop(desktopName, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero);
    if (hDesk == IntPtr.Zero) {
      return -Marshal.GetLastWin32Error();
    }
    STARTUPINFO si = new STARTUPINFO();
    si.cb = Marshal.SizeOf(si);
    si.lpDesktop = desktopName;
    PROCESS_INFORMATION pi;
    bool ok = CreateProcess(null, cmdLine, IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref si, out pi);
    if (!ok) {
      int err = Marshal.GetLastWin32Error();
      CloseDesktop(hDesk);
      return -err;
    }
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return pi.dwProcessId;
  }
}
"@

function Quote-Arg([string]$a) {
  if ($a -match '[\s"]') {
    return '"' + ($a -replace '"', '\"') + '"'
  }
  return $a
}

$argList = ConvertFrom-Json $ArgsJson
$parts = @((Quote-Arg $ExePath))
foreach ($a in $argList) {
  $parts += (Quote-Arg ([string]$a))
}
$cmdLine = $parts -join ' '

$pidResult = [HiddenDesktopLauncher]::Launch($DesktopName, $cmdLine)
if ($pidResult -le 0) {
  Write-Error ("CreateProcess on hidden desktop failed with Win32 error " + (-$pidResult))
  exit 1
}

Write-Output $pidResult
