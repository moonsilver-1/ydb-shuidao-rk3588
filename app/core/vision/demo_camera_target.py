from __future__ import annotations

import numpy as np
from PIL import Image, ImageFilter


def extract_demo_photo(frame: Image.Image) -> Image.Image | None:
    """Find the four sides of a magenta demo card and straighten its photo."""
    frame = frame.convert("RGB")
    preview = frame.copy()
    preview.thumbnail((320, 320), Image.Resampling.BILINEAR)
    red, green, blue = np.asarray(preview, dtype=np.int16).transpose(2, 0, 1)
    marker = (red >= 105) & (blue >= 95) & (red - green >= 40) & (blue - green >= 36)
    rows, columns = np.nonzero(marker)
    if len(rows) < 40:
        return None

    points = np.column_stack((columns, rows))
    diagonal = columns + rows
    cross_diagonal = columns - rows
    # Pillow's quadrilateral order is upper-left, lower-left, lower-right, upper-right.
    corners = points[[diagonal.argmin(), cross_diagonal.argmin(), diagonal.argmax(), cross_diagonal.argmax()]]
    next_corners = np.roll(corners, -1, axis=0)
    side_lengths = np.linalg.norm(next_corners - corners, axis=1)
    if side_lengths.min() < 32 or side_lengths.max() > side_lengths.min() * 1.8:
        return None

    center = corners.mean(axis=0)
    nearby = np.asarray(Image.fromarray(marker).convert("L").filter(ImageFilter.MaxFilter(3)))
    offsets = np.linspace(0.15, 0.85, 8)[:, None]
    for start, end in zip(corners, next_corners):
        edge = start + offsets * (end - start)
        x, y = np.rint(edge * 0.95 + center * 0.05).astype(np.intp).T
        if np.count_nonzero(nearby[y, x]) < 6:
            return None

    # Keep a two-pixel margin past the border to avoid JPEG color bleeding at small sizes.
    inset = 0.12 + 4 / side_lengths.min()
    inner = corners * (1 - inset) + center * inset
    inner *= np.asarray(frame.size) / np.asarray(preview.size)
    return frame.transform((224, 224), Image.Transform.QUAD, inner.ravel(), Image.Resampling.BICUBIC)
