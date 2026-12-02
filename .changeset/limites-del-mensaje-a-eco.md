---
"@psico/types": minor
---

`ECO_MAX_MESSAGE_CHARS`, `ECO_MAX_CIPHERTEXT_B64` y `ecoMessageLength(text)`: los
límites de tamaño de un mensaje a Eco, en un solo sitio para la API y los clientes.

El cliente tiene que comprobarlos antes de enviar: en la ruta SSE de Eco, el rechazo
del servidor por tamaño no llega como un 400 sino como HTTP 200 con un marco de texto
que el chat no puede leer. `ecoMessageLength` cuenta como el validador de la API —un
emoji cuenta uno y los selectores de variante no cuentan—, así que el cliente nunca
corta un mensaje que el servidor aceptaría ni envía uno que rechazaría.
