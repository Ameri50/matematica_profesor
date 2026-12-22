# MathTeacher AI

Primera fase de una pizarra matemática para profesores, con React, TypeScript,
Vite, Tailwind y Canvas. Esta versión **todavía no incluye IA, reconocimiento
de escritura, cálculos simbólicos ni gráficos**. No interpreta ni modifica la
escritura. Es necesario probar el lápiz real antes de continuar con esas fases.

## Requisitos y ejecución

Node.js 22.12+ o 20.19+ y npm. Desde la raíz:

```sh
npm ci
npm run dev
npm run build
npm run lint
```

Para comprobar la versión instalable y el uso sin conexión, ejecuta
`npm run build && npm run preview` y abre la URL mostrada. La instalación PWA y
el servicio offline requieren HTTPS o localhost. En Android usa un servidor
HTTPS accesible desde la tablet. Abre la página con Chrome y selecciona
«Instalar aplicación» o «Añadir a pantalla de inicio» si está disponible.
La aplicación debe abrirse al menos una vez en línea antes de usarse sin conexión.

## Funcionalidades implementadas

- Dibujar con Pointer Events, color, grosor y presión cuando el navegador la
  reporte; borrador de trazos completos, selección y desplazamiento de trazos.
- Deshacer/rehacer, desplazar y ampliar la vista, cuadrícula y varias páginas.
- Guardado automático local en IndexedDB y exportación PNG de la vista visible.
- Modo «Solo lápiz» para ignorar entradas táctiles de dibujo; la herramienta
  mano permite desplazar con el dedo. Depende de que el navegador identifique
  correctamente `pointerType=pen`; si no lo hace, desactiva el modo.
- PWA y caché de la aplicación para trabajar sin conexión tras la primera carga.

Los datos solo se guardan en el navegador y pueden perderse al limpiar los datos
del sitio, usar modo privado o agotar el almacenamiento. La exportación PNG
guarda únicamente la zona visible y no es una copia editable. No hay
sincronización ni copia de seguridad automática.

## Prueba física pendiente en HONOR Pad X9a

1. Abrir la aplicación en Chrome usando HTTPS y escribir con el lápiz, el dedo
   y el ratón si está disponible. Verificar el indicador de entrada.
2. Comprobar trazos rápidos, presión, lápiz sobre palma y modo «Solo lápiz».
   Ni la presión ni el rechazo de palma están garantizados por el dispositivo.
3. Comprobar borrado, selección, mover, deshacer/rehacer, zoom y páginas.
4. Recargar, comprobar guardado; instalar, abrir en línea y probar sin conexión.
5. Repetir en horizontal y vertical. Esta prueba aún no se ha realizado en
   hardware físico; los eventos simulados no prueban la latencia ni la presión.

## Próximas fases

Reconocimiento matemático real con confirmación de dudas y trazos recuperables,
entrada MathLive, cálculos verificables con SymPy, gráficos, asistente mediante
backend con claves privadas, herramientas docentes y PDF. Estos componentes
requieren decisiones de proveedor y pruebas específicas antes de publicarse.
