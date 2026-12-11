' Restaurant POS launcher (the desktop shortcut runs this).
' Server already running: only opens the browser. Not running: starts it minimized, waits, then opens the browser.
Option Explicit
Const URL = "http://localhost:3002/"
Dim sh, fso, folder, i
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)

Function IsUp()
  Dim h
  IsUp = False
  On Error Resume Next
  Set h = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  h.setTimeouts 1000, 1000, 3000, 3000
  h.open "GET", URL & "login/", False
  h.send
  If Err.Number = 0 Then IsUp = (h.status = 200)
  On Error GoTo 0
End Function

If Not IsUp() Then
  If Not fso.FileExists(folder & "\.next\BUILD_ID") Then
    ' First run: the normal script builds the app and shows its progress
    sh.Run """" & folder & "\start-restaurant.bat""", 1, False
    WScript.Quit
  End If
  sh.CurrentDirectory = folder
  sh.Run "cmd.exe /c title Restaurant POS server (keep open) & npm start", 7, False
  For i = 1 To 60
    WScript.Sleep 1000
    If IsUp() Then Exit For
  Next
  If Not IsUp() Then
    MsgBox "Restaurant POS did not start. Restart the PC and try again, or run start-restaurant.bat to see the error.", 48, "Restaurant POS"
    WScript.Quit 1
  End If
End If
sh.Run URL, 1, False