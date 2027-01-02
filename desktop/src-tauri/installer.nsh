; SPDX-License-Identifier: GPL-3.0-or-later
; Changes to Tauri's Windows installer.
;
; When another version is installed it asks whether to uninstall that first, and
; preselects yes: that forgets "open at login" and offers to delete the widgets.
; Preselect "Do not uninstall" (2) instead.
!define MUI_CUSTOMFUNCTION_GUIINIT PreferUpdate
; Tauri has no hook for functions: this one is only used because it comes after
; the variables and outside the sections.
!macro NSIS_HOOK_PREFINISHPAGE
  Function PreferUpdate
    ReadRegStr $0 HKCU "${UNINSTKEY}" "DisplayVersion"
    ${If} $0 != ""
    ${AndIf} $0 != "${VERSION}"
      StrCpy $ReinstallPageCheck 2
    ${EndIf}
  FunctionEnd
!macroend

; Before they replace or delete the program, the installer and the uninstaller ask to
; close Roj if anything has the file open, even a virus scan that is only reading it,
; and OK would close that program.
; So when Roj itself is not running, first wait up to 10 seconds for the file.
!macro WaitForProgram
  StrCpy $1 0
  ${While} $1 < 40
    ${IfNot} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ${ExitWhile}
    ${EndIf}
    ; Read it (0x80000000), shared with nobody: this works once it is closed everywhere.
    System::Call 'KERNEL32::CreateFile(t "$INSTDIR\${MAINBINARYNAME}.exe", i 0x80000000, i 0, p 0, i 3, i 0, p 0) p .r0'
    ${If} $0 <> -1
      System::Call 'KERNEL32::CloseHandle(p r0)'
      ${ExitWhile}
    ${EndIf}
    nsis_tauri_utils::FindProcess "${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 0 ; it is running
      ${ExitWhile}
    ${EndIf}
    Sleep 250
    IntOp $1 $1 + 1
  ${EndWhile}
!macroend
!macro NSIS_HOOK_PREINSTALL
  !insertmacro WaitForProgram
!macroend
!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro WaitForProgram
!macroend
