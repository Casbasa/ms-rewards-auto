Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
' Lay duong dan thu muc chua file VBS nay
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
' Chay server.js an duoi nen (window style 0 = hidden)
WshShell.Run "cmd /c cd /d """ & scriptDir & """ && node server.js", 0, False

