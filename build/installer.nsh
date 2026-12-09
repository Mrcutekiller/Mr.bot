!macro customInstall
  Delete "$DESKTOP\OpenMausBot.lnk"
  Delete "$SMPROGRAMS\OpenMausBot.lnk"
  RMDir /r "$SMPROGRAMS\OpenMausBot"
!macroend

!macro customUnInstall
  Delete "$DESKTOP\OpenMausBot.lnk"
  Delete "$SMPROGRAMS\OpenMausBot.lnk"
  RMDir /r "$SMPROGRAMS\OpenMausBot"
!macroend
