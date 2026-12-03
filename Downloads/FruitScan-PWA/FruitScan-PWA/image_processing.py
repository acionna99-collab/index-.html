"""Image preprocessing, foreground detection, and scan-stage serialization."""

import base64

import cv2
import numpy as np

OUTPUT_SIZE = 640


def _clamp(value, minimum, maximum):
    return max(minimum, min(maximum, value))


def encode_stage_image(image):
    """Encode an RGB or grayscale processing stage as a JPEG data URL."""
    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2RGB)
    encoded_bgr = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
    success, encoded = cv2.imencode(".jpg", encoded_bgr)
    if not success:
        raise RuntimeError("Gagal membuat hasil pemrosesan citra.")
    return "data:image/jpeg;base64," + base64.b64encode(encoded.tobytes()).decode("ascii")


def preprocess_image(image):
    """Create grayscale, blur, edge, and HSV-segmentation stages for one image."""
    rgb = cv2.resize(np.asarray(image), (OUTPUT_SIZE, OUTPUT_SIZE))
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    grayscale = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(grayscale, (5, 5), 1.2)

    sobel_x = cv2.Sobel(blurred, cv2.CV_32F, 1, 0, ksize=3)
    sobel_y = cv2.Sobel(blurred, cv2.CV_32F, 0, 1, ksize=3)
    sobel = cv2.convertScaleAbs(cv2.magnitude(sobel_x, sobel_y))
    edges = cv2.threshold(sobel, 55, 255, cv2.THRESH_BINARY)[1]

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    hue, saturation, value = cv2.split(hsv)
    foreground = ((saturation > 42) & (value > 42)).astype(np.uint8) * 255
    kernel = np.ones((5, 5), np.uint8)
    segmentation = cv2.morphologyEx(foreground, cv2.MORPH_OPEN, kernel)
    segmentation = cv2.morphologyEx(segmentation, cv2.MORPH_CLOSE, kernel)

    return {
        "input": rgb,
        "grayscale": grayscale,
        "blur": blurred,
        "edges": edges,
        "segmentation": segmentation,
        "hue": hue,
        "saturation": saturation,
        "value": value,
    }


def detect_fruit_region(segmentation, input_image):
    """Find the largest segmented contour and return its box and preview."""
    contours, _ = cv2.findContours(
        segmentation, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )
    contour = max(contours, key=cv2.contourArea) if contours else None
    if contour is None or cv2.contourArea(contour) <= 900:
        return {"x": 16, "y": 14, "width": 68, "height": 70}, input_image.copy()

    x, y, width, height = cv2.boundingRect(contour)
    bbox = {
        "x": _clamp(round(x / OUTPUT_SIZE * 100), 0, 100),
        "y": _clamp(round(y / OUTPUT_SIZE * 100), 0, 100),
        "width": _clamp(round(width / OUTPUT_SIZE * 100), 0, 100),
        "height": _clamp(round(height / OUTPUT_SIZE * 100), 0, 100),
    }
    preview = input_image.copy()
    cv2.drawContours(preview, [contour], -1, (255, 106, 0), 3)
    cv2.rectangle(preview, (x, y), (x + width, y + height), (255, 106, 0), 4)
    return bbox, preview


def summarize_hsv_colors(hue, saturation, value):
    """Summarize visible HSV color groups used by the offline classifier."""
    color_mask = (saturation > 46) & (value > 50)
    color_pixels = {
        "Merah": int(np.count_nonzero(color_mask & ((hue >= 170) | (hue <= 10)))),
        "Oranye": int(np.count_nonzero(color_mask & (hue > 10) & (hue <= 20))),
        "Kuning": int(np.count_nonzero(color_mask & (hue > 20) & (hue <= 35))),
        "Hijau": int(np.count_nonzero(color_mask & (hue > 35) & (hue <= 82))),
        "Ungu": int(np.count_nonzero(color_mask & (hue >= 130) & (hue < 170))),
    }
    total_pixels = hue.size
    color_pixels["Netral"] = total_pixels - sum(color_pixels.values())
    return [
        {"label": label, "percentage": round(count / total_pixels * 100, 1)}
        for label, count in sorted(
            color_pixels.items(), key=lambda item: item[1], reverse=True
        )[:3]
    ]


def build_image_pipeline(image):
    """Run image stages and return metrics, detected bounds, and visual previews."""
    stages = preprocess_image(image)
    bbox, contour_preview = detect_fruit_region(
        stages["segmentation"], stages["input"]
    )
    hsv_distribution = summarize_hsv_colors(
        stages["hue"], stages["saturation"], stages["value"]
    )

    return {
        "meanLuminance": round(float(np.mean(stages["grayscale"])), 1),
        "edgeDensityPct": round(
            float(np.count_nonzero(stages["edges"]) / stages["edges"].size * 100),
            1,
        ),
        "foregroundAreaPct": round(
            float(
                np.count_nonzero(stages["segmentation"])
                / stages["segmentation"].size
                * 100
            ),
            1,
        ),
        "dominantColorLabel": hsv_distribution[0]["label"],
        "hsvDistribution": hsv_distribution,
        "contourBbox": bbox,
        "stages": {
            "input": encode_stage_image(stages["input"]),
            "grayscale": encode_stage_image(stages["grayscale"]),
            "blur": encode_stage_image(stages["blur"]),
            "edges": encode_stage_image(stages["edges"]),
            "segmentation": encode_stage_image(stages["segmentation"]),
            "contour": encode_stage_image(contour_preview),
        },
    }
