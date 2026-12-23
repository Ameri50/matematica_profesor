---
title: MathTeacher Recognition
emoji: 🧮
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
license: apache-2.0
---

# MathTeacher Recognition

Servidor de reconocimiento de fórmulas manuscritas (UniMERNet Tiny) para la
pizarra MathTeacher AI. Expone `GET /api/status` y `POST /api/recognize`, y
clona el repositorio público `Ameri50/matematica_profesor` al compilarse.

## Uso desde la pizarra

1. Espera a que el Space diga **Running** y copia su URL pública, por ejemplo
   `https://USUARIO-NOMBRE.hf.space`.
2. En la pizarra (Vercel o local) abre **Reconocer y graficar** y escribe esa
   URL en **Servidor de reconocimiento**.
3. Pulsa **Reconocer escritura**. La primera petición puede tardar mientras el
   modelo se carga en memoria.

## Aviso

El Space es público y no tiene autenticación: cualquiera que tenga la URL
podría usar el modelo. Si cambias el código del backend en GitHub, pulsa
**Factory rebuild** en el Space para que tome la nueva versión.
