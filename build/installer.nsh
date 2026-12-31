!macro customInit
  ; Gracefully stop any background scrcpy or bundled adb server from the existing install dir
  ; so in-place upgrades never hit "file in use" write errors.
  IfFileExists "$INSTDIR\resources\engine\adb.exe" 0 +2
    nsExec::ExecToLog '"$INSTDIR\resources\engine\adb.exe" kill-server'
  nsExec::ExecToLog 'taskkill /F /IM scrcpy.exe'
!macroend

!macro customUnInit
  IfFileExists "$INSTDIR\resources\engine\adb.exe" 0 +2
    nsExec::ExecToLog '"$INSTDIR\resources\engine\adb.exe" kill-server'
  nsExec::ExecToLog 'taskkill /F /IM scrcpy.exe'
!macroend
