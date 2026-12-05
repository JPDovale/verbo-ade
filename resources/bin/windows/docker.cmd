@echo off
rem O docker dos sandboxes do Verbo ADE: repassa o comando, como veio, ao servidor do app, que o
rem leva as copias dos composes do sandbox e roda o docker de verdade. As rotas ficam com o servidor.
setlocal
set ELECTRON_RUN_AS_NODE=1
"%VERBO_RUNTIME%" "%VERBO_ENTRY%" containers %*
exit /b %ERRORLEVEL%
