#!/bin/zsh
# Enciende MathTeacher con HTTPS local para usarlo desde la tablet.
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
if [ ! -d dist/assets ]; then
  echo "Falta la interfaz compilada (dist). Ejecuta: npm ci && npm run build"
  exit 1
fi
if ! command -v mkcert >/dev/null 2>&1; then
  echo "Falta mkcert. Instálalo con: brew install mkcert"
  exit 1
fi

CERT=certs/local-cert.pem
KEY=certs/local-key.pem
mkdir -p certs
mkcert -cert-file "$CERT" -key-file "$KEY" "$IP" "$HOST.local" localhost 127.0.0.1 >/dev/null 2>&1
cp "$(mkcert -CAROOT)/rootCA.pem" certs/mkcert-rootCA.crt

echo "Servidor encendido. En la tablet (misma Wi-Fi) abre:"
echo "  https://$IP:8000"
echo "  https://$HOST.local:8000"
echo "La primera vez instala certs/mkcert-rootCA.crt en la tablet (ver README, sección tablet)."
echo "Deja esta ventana abierta mientras usas la pizarra. Ctrl+C para apagar."
exec backend/.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --ssl-certfile "$CERT" --ssl-keyfile "$KEY"
