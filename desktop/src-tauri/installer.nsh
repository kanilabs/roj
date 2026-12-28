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
