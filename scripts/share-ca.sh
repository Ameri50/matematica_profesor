#!/bin/zsh
# Comparte el certificado CA de mkcert por HTTP para descargarlo en la tablet.
set -e
cd "$(dirname "$0")/.."

IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
if [ -z "$IP" ]; then
  echo "No se encontró la IP Wi-Fi."
  exit 1
fi
if [ ! -f certs/mkcert-rootCA.crt ]; then
  echo "Falta certs/mkcert-rootCA.crt. Ejecuta primero scripts/serve-https.sh."
  exit 1
fi

echo "En la tablet abre: http://$IP:8089/mkcert-rootCA.crt"
echo "Nota: scripts/serve-https.sh ya comparte la CA automáticamente en el puerto 8089."
echo "Se descargará el certificado; luego instálalo como CA (ver README, sección tablet)."
echo "Ctrl+C para cerrar cuando termine la descarga."
exec python3 -m http.server 8089 --bind 0.0.0.0 --directory certs
