Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

isStartup = False
For Each arg In WScript.Arguments
  If LCase(arg) = "--startup" Then
    isStartup = True
    Exit For
  End If
Next

If Not fso.FolderExists(fso.BuildPath(scriptDir, "node_modules")) Or Not fso.FolderExists(fso.BuildPath(scriptDir, "headless-shell")) Then
  If Not isStartup Then
    WshShell.Run "cmd /c cd /d """ & scriptDir & """ && call run-app.bat", 1, False
  End If
  WScript.Quit
End If

portCheck = WshShell.Run("powershell -NoProfile -Command ""if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }""", 0, True)
If portCheck = 0 Then
  If Not isStartup Then
    WshShell.Run "http://localhost:3000", 1, False
  End If
  WScript.Quit
End If

If isStartup Then
  WshShell.Run "cmd /c cd /d """ & scriptDir & """ && set AUTO_START_LAUNCH=true&& set NO_AUTO_OPEN=true&& node server.js", 0, False
Else
  WshShell.Run "cmd /c cd /d """ & scriptDir & """ && node server.js", 0, False
End If
