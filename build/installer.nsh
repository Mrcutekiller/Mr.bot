!macro customInstall
  ; Remove shortcuts and the Start menu folder created by older installers.
  Delete "$DESKTOP\OpenMausBot.lnk"
  Delete "$SMPROGRAMS\OpenMausBot.lnk"
  RMDir /r "$SMPROGRAMS\OpenMausBot"
!macroend

!macro customUnInstall
  ; Also remove legacy shortcuts when an older install is uninstalled.
  Delete "$DESKTOP\OpenMausBot.lnk"
  Delete "$SMPROGRAMS\OpenMausBot.lnk"
  RMDir /r "$SMPROGRAMS\OpenMausBot"
!macroend
