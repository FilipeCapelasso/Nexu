!macro customUnInstall
  ; Remove a inicialização automática criada pelo aplicativo (somente deste usuário).
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "ClaudeNexus"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "ClaudeNexus"
  ${ifNot} ${isUpdated}
    ; Tarefa do controle total. Só um administrador pode apagar: se este desinstalador não for um, o Windows pergunta.
    ${if} ${FileExists} "$LOCALAPPDATA\ClaudeNexus\administrador"
      nsExec::Exec '"$SYSDIR\schtasks.exe" /Delete /TN ClaudeNexus /F'
      Pop $0
      ${if} $0 != 0
        ExecShellWait "runas" "$SYSDIR\schtasks.exe" "/Delete /TN ClaudeNexus /F" SW_HIDE
      ${endIf}
      Delete "$LOCALAPPDATA\ClaudeNexus\administrador"
    ${endIf}
    ; Sem esta pasta, os avisos configurados no Claude Code deixam de fazer qualquer coisa.
    RMDir /r "$LOCALAPPDATA\ClaudeNexus\avisos"
    ; Em modo silencioso a resposta é NÃO: os dados ficam.
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também seus dados do Claude Nexus (ajustes, histórico, memória e módulo de voz)?" /SD IDNO IDNO nexus_manter
    RMDir /r "$LOCALAPPDATA\ClaudeNexus"
    nexus_manter:
  ${endIf}
!macroend
!macro customInstallMode
  ; Sempre só para o usuário atual: não pede administrador e não mostra a opção "todos os usuários".
  StrCpy $isForceCurrentInstall "1"
!macroend
