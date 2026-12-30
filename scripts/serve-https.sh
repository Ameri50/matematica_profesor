#!/bin/zsh
# Enciende MathTeacher con HTTPS local para usarlo desde la tablet con un solo comando.
set -e
cd "$(dirname "$0")/.."

IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
if [ -z "$IP" ]; then
  echo "No se encontró la IP Wi-Fi. Conéctate a la red Wi-Fi e inténtalo de nuevo."
  exit 1
fi
HOST=$(scutil --get LocalHostName 2>/dev/null || hostname -s)

if [ ! -x backend/.venv/bin/python ]; then
  echo "Falta backend/.venv. Sigue la sección de instalación del README."
  exit 1
fi
if ! command -v mkcert >/dev/null 2>&1; then
  echo "Falta mkcert. Instálalo con: brew install mkcert"
  exit 1
fi
if [ ! -d dist/assets ]; then
  echo "Falta la interfaz compilada (dist). Ejecuta: npm ci && npm run build"
  exit 1
fi

# Compila la interfaz solo si el código cambió desde la última compilación.
if command -v npm >/dev/null 2>&1 && [ -n "$(find src index.html vite.config.ts package.json public -type f -newer dist/index.html -print -quit 2>/dev/null)" ]; then
  echo "Compilando la interfaz…"
  if ! npm run build >/tmp/mathteacher-build.log 2>&1; then
    cat /tmp/mathteacher-build.log
    echo "No se pudo compilar la interfaz."
    exit 1
  fi
fi

CERT=certs/local-cert.pem
KEY=certs/local-key.pem
mkdir -p certs
mkcert -cert-file "$CERT" -key-file "$KEY" "$IP" "$HOST.local" localhost 127.0.0.1 >/dev/null 2>&1
cp "$(mkcert -CAROOT)/rootCA.pem" certs/mkcert-rootCA.crt

# Cierra instancias anteriores para que no dé «address already in use».
pkill -f "uvicorn backend.app:app" 2>/dev/null || true
pkill -f "http.server 8089 .*--directory certs" 2>/dev/null || true
sleep 0.4

CA_PID=""
SERVER_PID=""
cleanup() {
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null || true
  [ -n "$CA_PID" ] && kill "$CA_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# La CA se comparte por HTTP en el puerto 8089 para instalarla en la tablet cuando haga falta.
python3 -m http.server 8089 --bind 0.0.0.0 --directory certs >/dev/null 2>&1 &
CA_PID=$!

backend/.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --ssl-certfile "$CERT" --ssl-keyfile "$KEY" &
SERVER_PID=$!

for _ in {1..50}; do
  if curl -ks -o /dev/null --max-time 1 "https://127.0.0.1:8000/api/status"; then break; fi
  sleep 0.1
done

echo "MathTeacher encendido. En la tablet (misma Wi-Fi) abre directamente:"
echo "  https://$IP:8000"
echo "  https://$HOST.local:8000"
echo "Si la tablet todavía no confía en el certificado, abre una sola vez:"
echo "  http://$IP:8089/mkcert-rootCA.crt"
echo "  e instálalo como CA (Ajustes → Seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA)."
echo "El modelo se carga en segundo plano; la primera fórmula puede tardar unos segundos más."
echo "Deja esta ventana abierta mientras usas la pizarra. Ctrl+C para apagar."

wait $SERVER_PID || true
