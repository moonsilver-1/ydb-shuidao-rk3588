"""Bundle runtime files from the current checkout for transfer to an ARM64 board."""
import argparse
import hashlib
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    required = ["web/dist/index.html", "app/models/best_cls.onnx", "app/models/best_cls.pt",
                "app/models/yolo26n_cls_best.pt", "app/models/yolov8n_cls_best.pt",
                "web/dist/demo-images/healthy_1.jpg", "稻病检测演示图片集/healthy_1.jpg"]
    for name in required:
        if not (ROOT / name).is_file():
            raise SystemExit(f"Missing required file: {name}")
    files = {ROOT / name for name in required}
    for pattern in ("app/**/*.py", "app/services/farm_site.json", "app/ui/static/*", "app/ui/templates/*", "web/dist/assets/*",
                    "web/dist/fonts/*", "web/dist/images/*", "web/dist/demo-images/*.jpg", "稻病检测演示图片集/*.jpg", "scripts/rk3588/*.sh",
                    "scripts/rk3588/*.py", "scripts/rk3588/requirements_rk3588.txt",
                    "scripts/rk3588/README.md", "scripts/rk3588/board.env.example", "app/models/best_cls.rknn", "classes.txt"):
        files.update(path for path in ROOT.glob(pattern) if path.is_file())
    sums = []
    target = args.output.resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as staging:
        archive = Path(staging) / "release.zip"
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as out:
            for path in sorted(files):
                name = path.relative_to(ROOT).as_posix()
                data = path.read_bytes()
                if path.suffix == ".sh":
                    data = data.replace(b"\r\n", b"\n")
                out.writestr("riceguard/" + name, data)
                sums.append(f"{hashlib.sha256(data).hexdigest()}  {name}\n")
            out.writestr("riceguard/SHA256SUMS", "".join(sums))
        archive.replace(target)
    print(f"{len(sums)} files -> {target}")


if __name__ == "__main__":
    main()
