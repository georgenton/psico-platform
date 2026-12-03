---
"@psico/types": minor
---

Eco: qué se puede afirmar de un envío cuando termina. `resultadoDelEnvioEco` lo clasifica en confirmado (llegó `done`), rechazado (un 4xx o una negativa anterior a guardar: `ECO_QUOTA_EXCEEDED`, `ECO_THREAD_NOT_FOUND`) o incierto (todo lo demás, porque el servidor guarda el mensaje antes del primer marco). `buscarEnvioEco` busca el sobre cifrado exacto en la conversación leída y sólo responde «ausente» con la conversación entera; `ECO_ENVIO_INCIERTO` y `ECO_REVISION_DEL_ENVIO` son las frases.
