import base64
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app as fruitscan_app
from scripts.build_netlify import build_static_site


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SAMPLE_CASES = (
    ("fruit_apel_1796140101859.jpg", "Apel"),
    ("fruit_pisang_1796140102014.jpg", "Pisang"),
    ("fruit_jeruk_1796140102359.jpg", "Jeruk"),
    ("fruit_mangga_1796140102582.jpg", "Mangga"),
    ("fruit_anggur_1796140103296.jpg", "Anggur"),
)
EXPECTED_STAGES = {
    "input",
    "grayscale",
    "blur",
    "edges",
    "segmentation",
    "contour",
}


class ClassificationApiTests(unittest.TestCase):
    def setUp(self):
        self.client = fruitscan_app.app.test_client()

    @patch.dict(os.environ, {}, clear=True)
    @patch(
        "app.classify_fruit_with_gemini",
        side_effect=RuntimeError("Gemini not used in offline tests."),
    )
    def test_bundled_fruit_samples_return_classification_and_stages(
        self, _gemini_mock
    ):
        for filename, expected_category in SAMPLE_CASES:
            with self.subTest(fruit=expected_category):
                image_path = PROJECT_ROOT / "static" / "assets" / "images" / filename
                encoded_image = base64.b64encode(image_path.read_bytes()).decode("ascii")
                response = self.client.post(
                    "/api/classify",
                    json={"image": f"data:image/jpeg;base64,{encoded_image}"},
                )

                self.assertEqual(response.status_code, 200)
                result = response.get_json()
                self.assertEqual(result["category"], expected_category)
                self.assertEqual(
                    set(result["pipeline"]["stages"]), EXPECTED_STAGES
                )
        self.assertEqual(_gemini_mock.call_count, len(SAMPLE_CASES))

    def test_missing_image_returns_bad_request(self):
        response = self.client.post("/api/classify", json={})

        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.get_json())

    def test_pwa_manifest_icons_and_service_worker_are_available(self):
        manifest_response = self.client.get("/manifest.json")
        self.assertEqual(manifest_response.status_code, 200)
        manifest = manifest_response.get_json()
        manifest_response.close()
        self.assertEqual(manifest["display"], "standalone")

        for icon in manifest["icons"]:
            with self.subTest(icon=icon["src"]):
                response = self.client.get(icon["src"])
                self.assertEqual(response.status_code, 200)
                response.close()

        service_worker_response = self.client.get("/sw.js")
        self.assertEqual(service_worker_response.status_code, 200)
        service_worker_response.close()

    def test_netlify_build_creates_site_and_render_api_proxy(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            output_directory = Path(temporary_directory) / "site"
            build_static_site("https://fruitscan-api.onrender.com/", output_directory)

            self.assertTrue((output_directory / "index.html").is_file())
            self.assertTrue((output_directory / "manifest.json").is_file())
            self.assertTrue((output_directory / "sw.js").is_file())
            self.assertTrue(
                (output_directory / "assets" / SAMPLE_CASES[0][0]).is_file()
            )
            redirects = (output_directory / "_redirects").read_text(
                encoding="utf-8"
            )
            self.assertEqual(
                redirects,
                "/api/* https://fruitscan-api.onrender.com/api/:splat 200\n",
            )

    def test_netlify_build_requires_an_https_backend_url(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            with self.assertRaises(ValueError):
                build_static_site("http://localhost:3000", temporary_directory)


if __name__ == "__main__":
    unittest.main()
