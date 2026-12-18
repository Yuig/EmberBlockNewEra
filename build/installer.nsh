; Фирменное оформление установщика и деинсталлятора EmberBlock.
; Если сборка NSIS ругнётся на этот файл, уберите строку "include" в package.json (раздел build.nsis):
; установщик останется рабочим, пропадёт только тёмное оформление.

!macro customHeader
  ; тёмный фон шапки и страниц приветствия/завершения, светлый текст
  !ifndef MUI_BGCOLOR
    !define MUI_BGCOLOR "0E0B1B"
  !endif
  !ifndef MUI_TEXTCOLOR
    !define MUI_TEXTCOLOR "EDE8FF"
  !endif
  !ifndef MUI_HEADER_TRANSPARENT_TEXT
    !define MUI_HEADER_TRANSPARENT_TEXT
  !endif
  BrandingText "EmberBlock New Era"
  ShowInstDetails nevershow
  ShowUninstDetails nevershow
  ; тексты приветствия и завершения
  !ifndef MUI_WELCOMEPAGE_TITLE
    !define MUI_WELCOMEPAGE_TITLE "Добро пожаловать в EmberBlock"
  !endif
  !ifndef MUI_WELCOMEPAGE_TEXT
    !define MUI_WELCOMEPAGE_TEXT "Лаунчер Minecraft с помощником Ember AI.$\r$\n$\r$\nУстановка займёт меньше минуты. Ваши миры и сборки не затрагиваются."
  !endif
  !ifndef MUI_FINISHPAGE_TITLE
    !define MUI_FINISHPAGE_TITLE "EmberBlock установлен"
  !endif
  !ifndef MUI_FINISHPAGE_TEXT
    !define MUI_FINISHPAGE_TEXT "Всё готово. Запустите лаунчер и пройдите короткую настройку: ник, цвет, первая сборка."
  !endif
  !ifndef MUI_UNWELCOMEPAGE_TITLE
    !define MUI_UNWELCOMEPAGE_TITLE "Удаление EmberBlock"
  !endif
  !ifndef MUI_UNWELCOMEPAGE_TEXT
    !define MUI_UNWELCOMEPAGE_TEXT "Лаунчер будет удалён с этого компьютера.$\r$\n$\r$\nВаши сборки, миры и настройки останутся в папке данных, их можно удалить вручную."
  !endif
  !ifndef MUI_UNFINISHPAGE_TITLE
    !define MUI_UNFINISHPAGE_TITLE "EmberBlock удалён"
  !endif
  !ifndef MUI_UNFINISHPAGE_TEXT
    !define MUI_UNFINISHPAGE_TEXT "До встречи! Если лаунчер чем-то не устроил, напишите нам."
  !endif
!macroend
