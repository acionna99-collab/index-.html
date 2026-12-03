import base64
import io
import json
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from PIL import Image
import numpy as np

from image_processing import build_image_pipeline

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024
DEFAULT_PORT = 3000
app = Flask(__name__, static_folder="static", template_folder="templates")
app.config["MAX_CONTENT_LENGTH"] = MAX_IMAGE_UPLOAD_BYTES


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"
    return response


@app.route("/api/classify", methods=["OPTIONS"])
def classify_image_options():
    return "", 204


def clamp(value, minimum, maximum):
    return max(minimum, min(maximum, value))


def color_histogram(image):
    """Create a compact hue histogram for offline fruit matching."""
    small = image.copy()
    small.thumbnail((64, 64))
    canvas = Image.new("RGB", (64, 64), "white")
    canvas.paste(small, (0, 0))
    pixels = np.asarray(canvas).astype(np.float32) / 255.0
    maximum = np.max(pixels, axis=2)
    minimum = np.min(pixels, axis=2)
    delta = maximum - minimum
    red, green, blue = pixels[:, :, 0], pixels[:, :, 1], pixels[:, :, 2]
    hue = np.zeros_like(maximum)
    red_max = maximum == red
    green_max = (maximum == green) & ~red_max
    blue_max = ~(red_max | green_max)
    valid = delta > 0
    hue[red_max & valid] = ((green[red_max & valid] - blue[red_max & valid]) / delta[red_max & valid]) % 6
    hue[green_max & valid] = (blue[green_max & valid] - red[green_max & valid]) / delta[green_max & valid] + 2
    hue[blue_max & valid] = (red[blue_max & valid] - green[blue_max & valid]) / delta[blue_max & valid] + 4
    hue = (hue * 60) % 360
    saturation = np.divide(delta, maximum, out=np.zeros_like(delta), where=maximum != 0)
    weights = np.where((saturation > 0.18) & (maximum > 0.20), saturation * maximum, 0)
    histogram, _ = np.histogram(hue, bins=18, range=(0, 360), weights=weights)
    norm = np.linalg.norm(histogram)
    return histogram / norm if norm else histogram


def cosine_similarity(left, right):
    denominator = float(np.linalg.norm(left) * np.linalg.norm(right))
    return float(np.dot(left, right) / denominator) if denominator else 0.0


def compare_with_reference_images(image):
    """Compare the scan with the bundled fruit images and return category similarities."""
    histogram = color_histogram(image)
    references = {
        "Apel": "fruit_apel_1796140101859.jpg",
        "Pisang": "fruit_pisang_1796140102014.jpg",
        "Jeruk": "fruit_jeruk_1796140102359.jpg",
        "Mangga": "fruit_mangga_1796140102582.jpg",
        "Anggur": "fruit_anggur_1796140103296.jpg",
    }
    matches = {}
    image_directory = BASE_DIR / "static" / "assets" / "images"
    for label, filename in references.items():
        reference_path = image_directory / filename
        if not reference_path.is_file():
            continue
        try:
            with Image.open(reference_path) as reference:
                matches[label] = cosine_similarity(
                    histogram,
                    color_histogram(reference.convert("RGB")),
                )
        except (OSError, ValueError):
            continue
    return matches


def decode_image(raw_image):
    """Decode a submitted image data URL or base64 value into RGB pixels."""
    if not isinstance(raw_image, str) or not raw_image.strip():
        raise ValueError("Gambar tidak ditemukan pada permintaan.")
    if raw_image.startswith("data:image"):
        raw_image = raw_image.split(",", 1)[1]
    try:
        decoded = base64.b64decode(raw_image, validate=False)
        return Image.open(io.BytesIO(decoded)).convert("RGB")
    except Exception as exc:
        raise ValueError("Format gambar tidak valid.") from exc


def classify_fruit_offline(image, pipeline_result):
    """Estimate a fruit category from image colors and pipeline measurements."""
    small = image.copy()
    small.thumbnail((64, 64))
    canvas = Image.new("RGB", (64, 64), "white")
    canvas.paste(small, (0, 0))
    pixels = canvas.load()
    scores = {"Apel": 1.0, "Pisang": 1.0, "Jeruk": 1.0, "Mangga": 1.0, "Anggur": 1.0}
    for y in range(64):
        for x in range(64):
            r, g, b = pixels[x, y]
            rn, gn, bn = r / 255.0, g / 255.0, b / 255.0
            maximum = max(rn, gn, bn)
            minimum = min(rn, gn, bn)
            delta = maximum - minimum
            saturation = 0 if maximum == 0 else delta / maximum
            hue = 0.0
            if delta:
                if maximum == rn:
                    hue = ((gn - bn) / delta) % 6
                elif maximum == gn:
                    hue = (bn - rn) / delta + 2
                else:
                    hue = (rn - gn) / delta + 4
                hue *= 60
            if saturation > 0.25 and maximum > 0.16:
                dx = (x - 32) / 32
                dy = (y - 32) / 32
                # Give central, salient pixels more influence in the offline estimate.
                center = max(0.35, 1.2 - (dx * dx + dy * dy) ** 0.5 * 0.6)
                if (hue >= 340 or hue <= 16) and saturation > 0.35:
                    scores["Apel"] += 2.2 * center
                elif 16 < hue <= 36:
                    scores["Jeruk"] += 2.1 * center
                    scores["Mangga"] += 0.9 * center
                elif 36 < hue <= 62:
                    scores["Pisang"] += 2.1 * center
                    scores["Mangga"] += 1.0 * center
                elif 62 < hue <= 145:
                    scores["Mangga"] += 1.7 * center
                elif 260 <= hue < 340:
                    scores["Anggur"] += 2.3 * center

    color_weights = {
        "Merah": {"Apel": 3},
        "Oranye": {"Jeruk": 2, "Mangga": 1},
        "Kuning": {"Pisang": 2, "Mangga": 1},
        "Hijau": {"Mangga": 2},
        "Ungu": {"Anggur": 3},
    }
    for bucket in pipeline_result.get("hsvDistribution", []):
        if not isinstance(bucket, dict):
            continue
        for label, weight in color_weights.get(bucket.get("label"), {}).items():
            try:
                scores[label] += float(bucket.get("percentage", 0)) / 100 * weight
            except (TypeError, ValueError):
                pass

    ranked = sorted(
        ((label, score) for label, score in scores.items()),
        key=lambda item: item[1],
        reverse=True,
    )
    reference_matches = compare_with_reference_images(image)
    if reference_matches:
        for label, similarity in reference_matches.items():
            scores[label] += similarity * 300.0
        ranked = sorted(
            ((label, score) for label, score in scores.items()),
            key=lambda item: item[1],
            reverse=True,
        )
        top_label = max(reference_matches, key=reference_matches.get)
    else:
        top_label = ranked[0][0]
    total = sum(scores.values())
    top_confidence = clamp(ranked[0][1] / total * 145, 76.5, 96.4)
    nutrition = {
        "Apel": ("Apel Merah", "Segar · Tekstur Padat", "52 kkal / 100g", "4.6 mg"),
        "Pisang": ("Pisang Cavendish", "Matang Optimal", "89 kkal / 100g", "8.7 mg"),
        "Jeruk": ("Jeruk Valencia", "Segar · Kaya Sitrus", "47 kkal / 100g", "53.2 mg"),
        "Mangga": ("Mangga Harumanis", "Matang · Manis Tropis", "60 kkal / 100g", "36.4 mg"),
        "Anggur": ("Anggur Merah", "Segar · Kulit Utuh", "69 kkal / 100g", "10.8 mg"),
    }
    fruit_name, freshness, calories, vitamin_c = nutrition[top_label]
    candidates = [{"label": label, "confidence": round(score / total * 145, 1)} for label, score in ranked[:3]]
    candidates[0]["confidence"] = round(top_confidence, 1)
    bbox = pipeline_result["contourBbox"]
    return {
        "detected": True,
        "fruitName": fruit_name,
        "category": top_label,
        "confidence": round(top_confidence, 1),
        "bbox": bbox,
        "freshness": freshness + " (Mode Offline)",
        "calories": calories,
        "vitaminC": vitamin_c,
        "candidates": candidates,
        "isOfflineInference": True,
    }


def classify_fruit_with_gemini(image, pipeline_result):
    """Request fruit classification from Gemini Vision."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY belum tersedia.")
    try:
        from google import genai
        from google.genai import types
    except ImportError as exc:
        raise RuntimeError("Paket google-genai belum terpasang.") from exc

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=92)
    prompt = (
        'Identifikasi buah yang benar-benar tampak pada foto, bukan sekadar '
        'menebak dari warna. Jika foto memuat layar atau kolase, periksa gambar '
        'buah yang terlihat di layar dan abaikan perangkat serta latar belakang. '
        'Klasifikasikan sebagai "Apel", "Pisang", "Jeruk", "Mangga", "Anggur", '
        'atau "Lainnya". Jika objek tidak jelas, pilih "Lainnya" dan confidence '
        'rendah. Jawab JSON dengan field '
        "detected, fruitName, category, confidence, bbox {x,y,width,height}, "
        "freshness, calories, vitaminC, dan candidates."
    )
    evidence = {
        key: value for key, value in pipeline_result.items() if key != "stages"
    }
    prompt += f"\nBukti pipeline: {evidence}"
    client = genai.Client(api_key=api_key)
    last_error = None
    for model in ("gemini-2.5-flash", "gemini-2.0-flash"):
        try:
            response = client.models.generate_content(
                model=model,
                contents=[
                    prompt,
                    types.Part.from_bytes(data=buffer.getvalue(), mime_type="image/jpeg"),
                ],
            )
            text = (response.text or "{}").strip()
            parsed = json.loads(text.replace("```json", "").replace("```", "").strip())
            bbox = parsed.get("bbox", {})
            x = clamp(float(bbox.get("x", 18)), 2, 85)
            y = clamp(float(bbox.get("y", 18)), 2, 85)
            width = clamp(float(bbox.get("width", 64)), 12, 98 - x)
            height = clamp(float(bbox.get("height", 64)), 12, 98 - y)
            confidence = float(parsed.get("confidence", 0))
            if 0 < confidence <= 1:
                confidence *= 100
            return {
                "detected": bool(parsed.get("detected")),
                "fruitName": parsed.get("fruitName") or "Buah Tidak Dikenal",
                "category": parsed.get("category") or "Lainnya",
                "confidence": clamp(confidence, 0, 99.9),
                "bbox": {"x": x, "y": y, "width": width, "height": height},
                "freshness": parsed.get("freshness") or "Kondisi baik",
                "calories": parsed.get("calories") or "—",
                "vitaminC": parsed.get("vitaminC") or "—",
                "candidates": parsed.get("candidates", [])[:3],
            }
        except Exception as exc:
            last_error = exc
            time.sleep(0.25)
    raise RuntimeError("Gagal melakukan klasifikasi Gemini.") from last_error


@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "templates/index.html")


@app.route("/static/<path:filename>")
def static_files(filename):
    return send_from_directory(app.static_folder, filename)


@app.route("/assets/<path:filename>")
def asset_files(filename):
    return send_from_directory(BASE_DIR / "static" / "assets" / "images", filename)


@app.route("/api/classify", methods=["POST"])
def classify_image_request():
    """Run image processing and return fruit classification plus visual stages."""
    payload = request.get_json(silent=True) or {}
    try:
        image = decode_image(payload.get("image"))
    except ValueError as exc:
        return jsonify(error=str(exc)), 400
    if not os.getenv("GEMINI_API_KEY"):
        return jsonify(
            error="Klasifikasi AI belum diaktifkan. Admin perlu mengatur GEMINI_API_KEY di backend."
        ), 503
    pipeline_result = build_image_pipeline(image)
    try:
        result = classify_fruit_with_gemini(image, pipeline_result)
    except RuntimeError:
        return jsonify(
            error="Model AI online gagal memproses gambar. Coba lagi dengan foto buah yang lebih jelas."
        ), 503
    result["pipeline"] = pipeline_result
    return jsonify(result)


@app.route("/manifest.json")
def manifest():
    return send_from_directory(app.static_folder, "manifest.json")


@app.route("/sw.js")
def service_worker():
    return send_from_directory(app.static_folder, "sw.js")


@app.route("/<path:filename>")
def public_files(filename):
    public_dir = BASE_DIR / "public"
    candidate = public_dir / filename
    if candidate.is_file():
        return send_from_directory(public_dir, filename)
    return send_from_directory(BASE_DIR, "templates/index.html")


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", str(DEFAULT_PORT))),
        debug=False,
    )
