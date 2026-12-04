---
"@psico/types": patch
"@psico/api-client": patch
---

Documenta cómo se pagina un hilo de Eco: la primera página de
`GET /api/eco/threads/:id` son los mensajes más recientes, `cursor` es el más
antiguo que ya tienes y `hasMore` dice si quedan más antiguos. Sin cambios de
forma: `EcoThreadResponse` y `ecoApi.getThread` siguen igual.
