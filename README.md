# MathTeacher AI

Pizarra matemática para profesores, con React, TypeScript, Vite, Tailwind y
Canvas. Permite reconocer una fórmula con UniMERNet local, mostrarla con
MathJax y graficar funciones de una variable con Math.js. El
reconocimiento es una propuesta: revisa siempre el resultado antes de usarlo.
Los trazos originales no se modifican.

## Requisitos y ejecución

Node.js 22.18+ y npm. Desde la raíz:

```sh
npm ci
npm run dev
npm run build
npm run lint
npm test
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
  En la lista de páginas, el botón del lápiz renombra la página actual y el de
  la papelera borra todas las páginas (pide confirmación). El botón del
  encabezado «ESPACIO DE TRABAJO» oculta la barra lateral para ampliar la
  pizarra; el botón «Páginas» que aparece arriba a la izquierda de la pizarra
  la vuelve a mostrar. En pantallas estrechas (tablet en vertical o móvil) la
  barra lateral se abre como un panel deslizante sobre la pizarra y se cierra
  al elegir una página o tocar fuera de ella.
- Guardado automático local en IndexedDB, exportación PNG de la vista visible y
  exportación a PDF con todas las páginas (cada página con todo su contenido).
- Entrada de dibujo limitada al lápiz; el dedo (con cualquier herramienta) y la
  herramienta mano desplazan la pizarra. Depende de que el navegador identifique
  correctamente `pointerType=pen`.
- PWA y caché de la aplicación para trabajar sin conexión tras la primera carga.
  La carga inicial es ligera: el código de reconocimiento matemático se
  descarga en segundo plano cuando el navegador está libre y los módulos de
  importar/exportar se descargan al usarlos por primera vez; después quedan en
  caché para trabajar sin conexión.
- Rendimiento: el guardado local es incremental (solo se escribe la página que
  cambió; las páginas importadas como imagen no se reescriben al escribir
  encima) y la pizarra mantiene una capa en caché con el fondo, la cuadrícula,
  las imágenes y los trazos ya confirmados, de modo que escribir con el lápiz
  solo redibuja el trazo actual.
- Reconocimiento de una fórmula manuscrita o de un diagrama dibujado a mano
  (ejes, rectas, curvas, puntos, figuras) por página, con tu propia clave de
  Google Gemini (gratuita y guardada solo en tu dispositivo; la escritura se
  envía directamente a Google Gemini con tu clave, sin servidores intermedios)
  o con un modelo que se ejecuta en tu computadora si abres la pizarra desde
  ella (el modelo local solo reconoce fórmulas). Por defecto se reconoce solo
  la última fórmula escrita. Si es una fórmula se agregan solos la fórmula y su
  gráfica; si es un diagrama, aunque esté imperfecto o mal hecho, se
  interpreta, se corrige, se explica y se resuelven sus ecuaciones, y se
  agregan la gráfica corregida, las fórmulas y una tarjeta con la explicación
  junto a la escritura; todo se puede corregir o editar antes de volver a
  agregarlo. Además hay gráfica
  automática de
  `y = f(x)`, una expresión de `x` o una ecuación como `2x + 1 = 0` (se
  grafican ambos lados y se marcan las intersecciones como soluciones).
  También grafica ecuaciones con `x` e `y` como `x + y = 0` o `x² + y² = 4`.
  Admite, entre otras, operaciones, potencias, raíces, `sin`, `cos`, `tan`,
  `exp` y `log`.
- Inserción de fórmulas como imágenes vectoriales y gráficas como imágenes en
  la página, con selección para moverlas,
  borrador, deshacer/rehacer y guardado local. La imagen insertada muestra la
  vista inicial; para modificar la función hay que generar otra gráfica.
- Importación local de PDF y Word `.docx` para escribir encima; cada página
  importada se añade a la pizarra como fondo. Las páginas de PDF se guardan
  como imagen PNG de alta resolución (1600 px de ancho) y la vista ajusta la
  página al ancho de la pizarra para leerla bien; desliza el dedo (o usa la
  herramienta mano) para recorrer el resto de la página. Son imágenes, no
  documentos editables. La resolución es manual: no se
  reconocen ni resuelven automáticamente los ejercicios del documento.
- Mover ejercicios de una página importada (PDF o Word): pulsa **Mover
  ejercicio** (tijera), rodea el ejercicio con el lápiz o el dedo y queda
  recortado como una imagen que puedes arrastrar a donde quieras con el mismo
  dedo o el lápiz sin cambiar de herramienta; debajo del recorte aparecen los
  botones **Achicar** y **Agrandar** (y flechas para subir o bajar), y el
  círculo de la esquina también cambia el tamaño manteniendo la proporción. Con
  dos dedos desplazas la página; la zona de origen se rellena en blanco y
  **Deshacer** restaura la página. Las anotaciones hechas con el lápiz encima
  no se recortan con la imagen.
- Vista ampliada y fondos de puntos, cuadrícula, rayas, blanco o papel crema,
  guardados por página.
- Interfaz ordenada con modo claro y oscuro: el botón de luna o sol de la barra
  superior cambia el tema y la elección se recuerda en el dispositivo. La
  superficie de la pizarra (y las páginas importadas) se mantiene clara para que
  la escritura siga siendo legible. En pantallas estrechas la cabecera coloca
  el título arriba y las acciones en una fila aparte, y los botones de
  importar/exportar se muestran solo con icono.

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

## Reconocimiento de escritura

La pizarra, el editor y la gráfica funcionan sin conexión una vez cargada e
instalada la aplicación. El reconocimiento de escritura funciona de dos
maneras.

### Clave personal de Gemini (recomendado, sin instalar nada)

Abre la aplicación en cualquier dispositivo (por ejemplo
<https://matematica-profesor.vercel.app> o la dirección `https://IP:8000` de tu
computadora), pulsa **Reconocer y graficar** y pega tu clave personal de
Google AI Studio en **Clave personal de Gemini**. Cada persona usa su propia
clave, que es gratuita en <https://aistudio.google.com/apikey>. La clave se
guarda solo en el navegador de ese dispositivo y la imagen de la fórmula o del
diagrama se envía directamente a Google Gemini con esa clave; no pasa por
ningún servidor de la aplicación. Si la clave no es válida o se agotó la cuota,
el panel lo indica. El resultado se revisa y corrige igual que con el modelo
local.

Con Gemini también se leen **diagramas dibujados a mano** (ejes coordenados,
rectas, curvas, puntos, figuras geométricas), aunque estén torcidos,
incompletos o mal hechos: Gemini interpreta la intención, corrige lo que esté
mal y devuelve un título, las ecuaciones corregidas y una explicación breve con
la solución o conclusión. La aplicación agrega junto a los trazos la gráfica
corregida, las fórmulas y una tarjeta con la explicación; en el panel puedes
editar las ecuaciones y pulsar **Agregar corrección a la pizarra** para
reemplazar el resultado. El modelo local de la computadora solo reconoce
fórmulas; si dibujas diagramas y abres la pizarra desde el servidor local,
puedes pegar tu clave de Gemini en **Leer también diagramas dibujados con
Gemini (opcional)**: con clave se usa Gemini, sin clave se usa el modelo local
(todo queda en tu equipo).

### Servidor local en tu computadora (privado, sin enviar nada a Internet)

Si prefieres que el reconocimiento no salga de tu equipo, ejecuta el servidor
local y abre la aplicación desde él: el panel detecta el servidor y usa el
modelo UniMERNet automáticamente, sin pedir clave (solo fórmulas).

Se requiere Python 3.10 o 3.11. El modelo UniMERNet Tiny y su código tienen
licencia Apache 2.0 y no requieren una API de pago. La primera instalación
descarga dependencias y un modelo de aproximadamente 441 MB; se necesita
espacio adicional para Python y PyTorch. El procesamiento es local; no se
envían las imágenes a proveedores externos. El modelo se carga en segundo plano
al iniciar el servidor (unos segundos), de modo que la primera fórmula suele
responder de inmediato; si escribes mientras termina de cargar, esa primera
respuesta puede tardar un poco más. Para instalarlo desde la raíz:

```sh
python3.11 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
backend/.venv/bin/python backend/download_model.py
npm ci
npm run build
backend/.venv/bin/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

En Windows usa las rutas equivalentes de `backend\.venv\Scripts\python.exe`.
Abre <http://127.0.0.1:8000> en la computadora. Escribe una fórmula, pulsa
**Reconocer y graficar** y después **Reconocer escritura**. Por defecto
(«La última fórmula escrita») se envía al modelo solo el grupo de trazos más
reciente de la página, para que no mezcle fórmulas anteriores; puedes cambiar
a «Toda la página» si lo necesitas. En cuanto la fórmula reconocida es válida,
se agregan solas la fórmula y su gráfica al lado de los trazos reconocidos sin
modificar la escritura. Si el resultado no es correcto, corrígelo en el campo
**Fórmula reconocida (puedes corregirla)** y pulsa **Agregar corrección a la
pizarra**. Si la expresión no se puede graficar (por ejemplo, por
usar símbolos no admitidos), se agrega solo la fórmula y el panel indica el
motivo. Si el resultado no cabe en la
vista, usa la mano o aleja la pizarra. La fórmula insertada es una imagen vectorial:
para modificarla, elimina la imagen y vuelve a agregarla.
El modelo puede equivocarse y no indica confianza; no se debe aceptar su
interpretación sin revisarla. No está diseñado para convertir párrafos. Ejecuta
las pruebas de la API con
`backend/.venv/bin/python -m unittest backend.test_app`.
Para desarrollo, `npm run dev` redirige `/api` al servidor local en el puerto
8000. `npm run preview` no inicia el servidor de reconocimiento.

Para usarlo desde una tablet en la misma red Wi-Fi, con reconocimiento local y
sin enviar nada a Internet, la computadora debe seguir encendida. En macOS, con
[mkcert](https://github.com/FiloSottile/mkcert) instalado (`brew install mkcert`),
ejecuta un solo comando desde la raíz:

```sh
scripts/serve-https.sh
```

El script hace todo lo necesario: compila la interfaz si el código cambió,
cierra servidores anteriores, genera el certificado para la IP Wi-Fi actual y
el nombre `.local` de la computadora, comparte la CA en el puerto 8089, precarga
el modelo de reconocimiento en segundo plano y muestra las direcciones
`https://IP:8000` y `https://NOMBRE.local:8000`. Si la IP de la computadora
cambia, vuelve a ejecutarlo: el certificado se regenera y las direcciones se
muestran actualizadas. Ctrl+C apaga el servidor y la compartición de la CA.

Para que Chrome en la tablet confíe en el certificado, instala una sola vez la
CA local: con el servidor encendido abre en la tablet la dirección
`http://IP:8089/mkcert-rootCA.crt` que muestra el script; luego en Android entra en
Ajustes → Seguridad → Cifrado y credenciales → Instalar un certificado →
Certificado de CA y elige el archivo descargado. Después abre
`https://IP:8000` en Chrome: el panel usa el modelo local automáticamente y no
pide clave. En la tablet abre siempre esa dirección `https://IP:8000`
directamente en Chrome (y opcionalmente «Añadir a pantalla de inicio»). No
expongas este servidor a Internet: no incluye autenticación y otros equipos con
acceso a él podrían usar el modelo. Si solo quieres reconocer desde la tablet
sin encender la computadora, usa la versión de Vercel con tu clave personal de
Gemini. La conexión y el lápiz físico de la tablet todavía requieren pruebas
reales.

## Hugging Face Spaces (no usado por la app)

La carpeta `deploy/huggingface` conserva un `Dockerfile` y un `README.md` para
crear un Space de tipo Docker que ejecuta el servidor de reconocimiento con
HTTPS. La aplicación ya no tiene campo para configurar un servidor remoto: el
reconocimiento sin la computadora se hace con la clave personal de Gemini
(arriba y abajo). Según la documentación vigente de Hugging Face, los Spaces
Docker con CPU requieren plan PRO; las cuentas gratuitas solo pueden hospedar
Spaces Gradio en ZeroGPU (con más de 30 días de antigüedad). El Space es
público y no tiene autenticación. Si cambias el código del backend, vuelve a
compilar el Space (**Factory rebuild**) para que tome la nueva versión.

## Importar documentos y ampliar la pizarra

Pulsa **Importar PDF o Word** y elige un PDF (hasta 40 MB y 60 páginas) o un
archivo `.docx` (hasta 40 MB y unas 30 páginas). No se admiten archivos `.doc`.
El procesamiento se hace en el
navegador; los documentos importados y las anotaciones se guardan en este
dispositivo. La importación puede consumir espacio de almacenamiento, y si
se agota se muestra un error. Los PDF protegidos o dañados pueden no abrirse.
Todas las páginas del documento se añaden como páginas nuevas de la pizarra,
cada una ajustada al ancho de la pizarra; desliza el dedo sobre la página para
recorrerla, usa los botones de zoom (− / +) para acercarla o alejarla y el
lápiz para escribir encima. El botón de restablecer vista vuelve a ajustar la
página al ancho.

Para mover un ejercicio de la página importada, pulsa **Mover ejercicio** en la
barra de herramientas y rodea el ejercicio con el lápiz o el dedo (también
funciona con el ratón). El ejercicio queda recortado como una imagen que puedes
arrastrar con el dedo o el lápiz a cualquier parte de la página, sin cambiar de
herramienta (en **Seleccionar**, el dedo también mueve una imagen si empieza
sobre ella); la zona de origen se rellena de blanco. Para recorrer la página en
modo **Mover ejercicio**, desliza con dos dedos. Para mover otro ejercicio ya
recortado, arrástralo directamente. La imagen seleccionada muestra un marco
discontinuo con un círculo en la esquina inferior derecha para agrandarla o
achicarla manteniendo su proporción, y justo debajo aparecen los botones
**Achicar** y **Agrandar** (más flechas para subir o bajar la imagen).
**Deshacer** devuelve la página y el ejercicio a su sitio original. La
herramienta se oculta en páginas sin documento importado.

Word se convierte a una representación simplificada: el diseño, los saltos de
página, fórmulas de Word y otros objetos pueden cambiar o perderse. Comprueba
siempre el documento original antes de utilizarlo en clase. Las páginas
importadas son imágenes, no documentos editables (no se puede modificar el
texto impreso del PDF o Word); usa el lápiz para escribir encima y la
herramienta mano para moverte. El reconocimiento solo interpreta
los trazos de la página, no el texto impreso del documento.

Usa **Agrandar pizarra** para pasar a pantalla completa (oculta las barras del
navegador cuando el dispositivo lo permite; Esc o **Reducir** para salir). En
ese modo el panel **Reconocer y graficar** se abre como un panel flotante
pequeño sobre la pizarra, que queda a pantalla completa, y arriba a la derecha
están los botones flotantes **Reconocer**, **Importar** y **Reducir**:
**Importar** abre el mismo selector de PDF o Word sin salir de la pantalla
completa. El selector
**Estilo de pizarra** cambia el fondo. El fondo de
un documento importado puede cubrir el estilo. **Exportar PNG** descarga solo
el contenido visible de la página actual; **Exportar PDF** descarga todas las
páginas en un PDF, cada una con todo su contenido. Ninguna exportación sustituye
al archivo original ni es un documento editable.

## Próximas fases

Cálculos simbólicos verificables con SymPy, reconocimiento de varias fórmulas
por página, funciones matemáticas adicionales, asistente, herramientas
docentes y PDF requieren desarrollo y pruebas específicas.
