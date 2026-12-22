' Route Perch launcher: starts the Electron app with no console window.
Option Explicit
Dim sh, fso, dir, exe, arg
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
exe = dir & "\node_modules\electron\dist\electron.exe"
If Not fso.FileExists(exe) Then
  MsgBox "Electron is not installed yet." & vbCrLf & vbCrLf & "Open a terminal in:" & vbCrLf & dir & vbCrLf & "and run:  npm install", vbExclamation, "Route Perch"
  WScript.Quit 1
End If
sh.CurrentDirectory = dir
sh.Run """" & exe & """ """ & dir & """", 1, False
