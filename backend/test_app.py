import io
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from backend.app import app


class RecognitionApiTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        image = Image.new("RGB", (20, 20), "white")
        stream = io.BytesIO()
        image.save(stream, format="PNG")
        self.image = stream.getvalue()
        self.headers = {"Content-Type": "image/png", "X-Mathteacher-Request": "1"}

    def test_status_identifies_local_service(self):
        response = self.client.get("/api/status")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"service": "mathteacher-local", "recognition": "local"})

    @patch("backend.app.infer", return_value="y=x+1")
    def test_returns_recognized_formula(self, infer):
        response = self.client.post("/api/recognize", content=self.image, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"latex": "y=x+1"})
        infer.assert_called_once()

    def test_rejects_bad_image_and_missing_header(self):
        self.assertEqual(self.client.post("/api/recognize", content=b"bad", headers=self.headers).status_code, 400)
        self.assertEqual(self.client.post("/api/recognize", content=self.image).status_code, 400)

    @patch("backend.app.infer", side_effect=RuntimeError("private details"))
    def test_model_failure_returns_safe_error(self, _infer):
        response = self.client.post("/api/recognize", content=self.image, headers=self.headers)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("private details", response.text)


if __name__ == "__main__":
    unittest.main()
