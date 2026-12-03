---
"@psico/types": minor
"@psico/api-client": patch
---

Eco: qué se puede afirmar de un envío cuando termina. `resultadoDelEnvioEco` lo clasifica en confirmado (llegó `done`), rechazado (un 4xx o una negativa anterior a guardar: `ECO_QUOTA_EXCEEDED`, `ECO_THREAD_NOT_FOUND` o `ECO_PETICION_RECHAZADA`) o incierto (todo lo demás, porque el servidor guarda el mensaje antes del primer marco). `buscarEnvioEco` busca el sobre cifrado exacto en la conversación leída y sólo responde «ausente» con la conversación entera; `ECO_MARGEN_DE_REVISION_MS` es la espera mínima antes de concluirlo. `ecoApi.sendMessage` nombra como `ECO_PETICION_RECHAZADA` el marco de error de texto que Nest escribe cuando la petición falla antes del controlador.
