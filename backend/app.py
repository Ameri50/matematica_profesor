import io
import logging
import os
import time
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path
from threading import Lock, Thread

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from PIL import Image, UnidentifiedImageError

os.environ.setdefault("NO_ALBUMENTATIONS_UPDATE", "1")
os.environ.setdefault("HF_HUB_OFFLINE", "1")

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "backend" / "models" / "unimernet_tiny"
DIST = ROOT / "dist"
logger = logging.getLogger("mathteacher")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Carga el modelo en segundo plano al arrancar para que la primera fórmula no espere.
    if (MODEL / "unimernet_tiny.pth").is_file():
        Thread(target=warm_up_model, daemon=True, name="warm-up").start()
    yield


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Mathteacher-Request"],
)
app.add_middleware(GZipMiddleware, minimum_size=1024)
inference_lock = Lock()


@app.middleware("http")
async def cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/assets/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith("/icons/") or path.startswith("/mathlive-fonts/"):
        response.headers["Cache-Control"] = "public, max-age=604800"
    elif not path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/api/status")
async def status():
    return {"service": "mathteacher-local", "recognition": "local"}


@lru_cache(maxsize=1)
def recognizer():
    if not (MODEL / "unimernet_tiny.pth").is_file():
        raise RuntimeError("Falta el modelo local. Sigue las instrucciones de instalación.")

    import torch
    from omegaconf import OmegaConf
    from unimernet.models.unimernet.unimernet import UniMERModel
    from unimernet.processors import load_processor

    config = OmegaConf.create({
        "model_config": {"model_name": str(MODEL), "max_seq_len": 256},
        "tokenizer_config": {"path": str(MODEL)},
        "load_pretrained": False,
    })
    model = UniMERModel.from_config(config)
    checkpoint = torch.load(MODEL / "unimernet_tiny.pth", map_location="cpu", weights_only=True)
    model.load_state_dict(checkpoint["model"], strict=True)
    model.eval()
    processor = load_processor("formula_image_eval", OmegaConf.create({"image_size": [192, 672]}))
    return model, processor


@app.post("/api/recognize")
async def recognize(request: Request):
    if request.headers.get("x-mathteacher-request") != "1" or request.headers.get("content-type") != "image/png":
        raise HTTPException(400, "Solicitud no válida.")
    content = bytearray()
    async for chunk in request.stream():
        content.extend(chunk)
        if len(content) > 4_000_000:
            raise HTTPException(413, "La imagen es demasiado grande.")
    try:
        image = Image.open(io.BytesIO(content))
        if image.format != "PNG" or image.width * image.height > 8_000_000:
            raise ValueError("Imagen no compatible.")
        image.load()
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(400, "No se pudo leer la imagen de la fórmula.") from None

    try:
        from starlette.concurrency import run_in_threadpool
        latex = await run_in_threadpool(infer, image)
    except Exception:
        logger.exception("Error del reconocimiento local")
        raise HTTPException(503, "No se pudo ejecutar el modelo local. Revisa la instalación y la consola del servidor.") from None
    if not latex:
        raise HTTPException(422, "No se pudo reconocer una fórmula. Prueba con una fórmula más clara.")
    return {"latex": latex}


def infer(image: Image.Image) -> str:
    import torch
    with inference_lock:
        model, processor = recognizer()
        with torch.inference_mode():
            return model.generate({"image": processor(image).unsqueeze(0)})["pred_str"][0].strip()


def warm_up_model() -> None:
    started = time.monotonic()
    print("Cargando el modelo de reconocimiento…", flush=True)
    try:
        with inference_lock:
            recognizer()
        print(f"Modelo de reconocimiento listo en {time.monotonic() - started:.1f} s.", flush=True)
    except Exception:
        logger.exception("No se pudo precargar el modelo; se intentará al reconocer.")


if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")
if (DIST / "icons").is_dir():
    app.mount("/icons", StaticFiles(directory=DIST / "icons"), name="icons")


@app.get("/{path:path}")
async def frontend(path: str):
    resolved = (DIST / path).resolve()
    if DIST.resolve() not in resolved.parents or not resolved.is_file():
        resolved = DIST / "index.html"
    if not resolved.is_file():
        raise HTTPException(404, "Ejecuta npm run build antes de iniciar el servidor.")
    return FileResponse(resolved)
