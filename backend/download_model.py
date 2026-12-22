from pathlib import Path

from huggingface_hub import snapshot_download

destination = Path(__file__).resolve().parent / "models" / "unimernet_tiny"
snapshot_download(
    "wanderkid/unimernet_tiny",
    revision="3f09ac4b1cd583be47ea20a7d7daef839473028a",
    local_dir=destination,
    allow_patterns=["*.json", "*.pth"],
)
print(f"Modelo instalado en {destination}")
