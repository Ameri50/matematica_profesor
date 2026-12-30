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
- Reconocimiento de una fórmula manuscrita por página con un modelo que se
  ejecuta en tu computadora (por defecto solo la última fórmula escrita; la
  fórmula y su gráfica se agregan solas junto a la escritura y se pueden
  corregir) y gráfica automática de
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

## Reconocimiento privado en tu computadora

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
interpretación sin revisarla. No está diseñado para convertir párrafos.

El servidor y el modelo deben estar disponibles para reconocer escritura; la
pizarra, el editor y la gráfica funcionan localmente sin conexión una vez
cargada e instalada la aplicación. Ejecuta las pruebas de la API con
`backend/.venv/bin/python -m unittest backend.test_app`.
El sitio estático de Vercel no incluye este servidor Python; ábrela desde el
servidor local para reconocer escritura. La aplicación comprueba que el servicio
exista antes de enviarle los trazos y avisa si no está disponible.
Para desarrollo, `npm run dev` redirige `/api` al servidor local en el puerto
8000. `npm run preview` no inicia el servidor de reconocimiento.

Para usarlo desde una tablet en la misma red Wi-Fi, la computadora debe seguir
encendida. En macOS, con [mkcert](https://github.com/FiloSottile/mkcert)
instalado (`brew install mkcert`), ejecuta un solo comando desde la raíz:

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
`https://IP:8000` en Chrome: el campo **Servidor de reconocimiento** no
aparece porque la aplicación se sirve desde el mismo servidor. En la tablet
abre siempre esa dirección `https://IP:8000` directamente en Chrome (y
opcionalmente «Añadir a pantalla de inicio»): así el reconocimiento se
conecta solo. La versión de Vercel no debe usarse para reconocer desde la
tablet, porque Chrome puede bloquear que una página pública llame a una
dirección de la red local. No expongas este servidor a Internet: no incluye
autenticación y otros equipos con acceso a él podrían usar el modelo. La conexión y el lápiz físico de la
tablet todavía requieren pruebas reales.

Cuando uses la versión alojada en Vercel desde la tablet, abre **Reconocer y
graficar** y escribe en **Servidor de reconocimiento** la dirección HTTPS del
servidor de tu computadora, por ejemplo `https://192.168.1.19:8000`. La
dirección se guarda en la tablet. El certificado HTTPS debe ser válido y
confiado por la tablet; una dirección HTTP no puede usarse desde una página
HTTPS como Vercel por las reglas de seguridad del navegador. Si el navegador
bloquea la conexión (Chrome puede impedir que una página pública hable con la
red local), acepta el permiso de red local del navegador (icono junto a la
dirección → Permisos → Red local → Permitir) o abre directamente
`https://IP:8000` en Chrome: ahí el campo del servidor además desaparece y la
conexión es automática.

## Reconocimiento desde la tablet sin la computadora (Hugging Face Spaces)

La carpeta `deploy/huggingface` contiene un `Dockerfile` y un `README.md`
listos para crear un Space de tipo Docker en
[Hugging Face Spaces](https://huggingface.co/spaces) que ejecuta el servidor de
reconocimiento con HTTPS y sin depender de tu computadora. Nota: según la
documentación vigente de Hugging Face, los Spaces Docker con CPU requieren
plan PRO; las cuentas gratuitas solo pueden hospedar Spaces Gradio en
ZeroGPU (con más de 30 días de antigüedad). Al compilarse
clona el repositorio público y descarga el modelo (~441 MB); en el plan
gratuito (2 vCPU, 16 GB de RAM) la primera petición puede tardar mientras el
modelo se carga en memoria.

1. Crea una cuenta gratuita en huggingface.co y un **New Space** con SDK
   **Docker** (plantilla en blanco).
2. Sube los archivos `Dockerfile` y `README.md` de `deploy/huggingface`.
3. Espera a que el Space termine de compilar y copia su URL pública, por
   ejemplo `https://USUARIO-NOMBRE.hf.space`.
4. En la app (Vercel o local), abre **Reconocer y graficar**, escribe esa URL
   en **Servidor de reconocimiento** y pulsa **Reconocer escritura**.

El Space es público y no tiene autenticación: cualquiera que tenga la URL
podría usar el modelo. Si cambias el código del backend, vuelve a compilar el
Space (**Factory rebuild**) para que tome la nueva versión.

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
pequeño sobre la pizarra, que queda a pantalla completa. El selector
**Estilo de pizarra** cambia el fondo. El fondo de
un documento importado puede cubrir el estilo. **Exportar PNG** descarga solo
el contenido visible de la página actual; **Exportar PDF** descarga todas las
páginas en un PDF, cada una con todo su contenido. Ninguna exportación sustituye
al archivo original ni es un documento editable.

## Próximas fases

Cálculos simbólicos verificables con SymPy, reconocimiento de varias fórmulas
por página, funciones matemáticas adicionales, asistente, herramientas
docentes y PDF requieren desarrollo y pruebas específicas.
