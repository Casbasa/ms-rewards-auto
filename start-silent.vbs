Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
' Lay duong dan thu muc chua file VBS nay
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Kiem tra moi truong lan dau: neu thieu node_modules hoac headless-shell thi mo run-app.bat
If Not fso.FolderExists(fso.BuildPath(scriptDir, "node_modules")) Or Not fso.FolderExists(fso.BuildPath(scriptDir, "headless-shell")) Then
  WshShell.Run "cmd /c cd /d """ & scriptDir & """ && call run-app.bat", 1, False
  WScript.Quit
End If

' Neu cong 3000 da dang chay thi mo lai giao dien web thay vi khoi dong trung
portCheck = WshShell.Run("powershell -NoProfile -Command ""if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }""", 0, True)
If portCheck = 0 Then
  WshShell.Run "http://localhost:3000", 1, False
  WScript.Quit
End If

' Chay server.js an duoi nen (window style 0 = hidden)
WshShell.Run "cmd /c cd /d """ & scriptDir & """ && node server.js", 0, False

