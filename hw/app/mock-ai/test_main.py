import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

import main


def request(name, attempt=1, **kwargs):
    return main.DetectionRequest(filename=name, image_b64="AA==", attempt=attempt, **kwargs)


class MockTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        delay = patch.object(main, "DELAY_MS", 0)
        delay.start()
        self.addCleanup(delay.stop)

    async def test_counts_and_decoys(self):
        for name, counts in [
            ("r11_w2_p1_a.jpg", (11, 2, 1)),
            ("r0_w0_p0.png", (0, 0, 0)),
            ("prefix_r9_w9_p9.jpg", (12, 1, 1)),
        ]:
            with self.subTest(name=name):
                result = await main.detect(request(name))
                self.assertEqual(result["model"], "trained")
                self.assertEqual(result["answer"], dict(zip(("rbc", "wbc", "plt"), counts)))
                raw = result["raw"]
                self.assertEqual(raw["conf_threshold"], 0.25)
                self.assertEqual(len(raw["boxes"]), sum(counts) + 3)
                for label, n in zip(("RBC", "WBC", "Platelets"), counts):
                    conf = [b["conf"] for b in raw["boxes"] if b["cls"] == label]
                    self.assertCountEqual(conf, [0.9] * n + [0.12])

    async def test_stateless_failures(self):
        for name, attempts in [("poison_fail2.jpg", (1, 2, 3)), ("fail2.png", (1, 2))]:
            for attempt in attempts:
                with self.assertRaises(HTTPException) as error:
                    await main.detect(request(name, attempt))
                self.assertEqual(error.exception.status_code, 500)
        result = await main.detect(request("r1_w2_p3_fail2.jpg", 3, model="baseline"))
        self.assertEqual(result["model"], "baseline")
        self.assertEqual(result["answer"], {"rbc": 1, "wbc": 2, "plt": 3})

    async def test_delay(self):
        with patch.object(main, "DELAY_MS", 150), patch("main.asyncio.sleep") as sleep:
            await main.detect(request("slide.jpg"))
            sleep.assert_awaited_once_with(0.15)

    def test_validation(self):
        for attempt in (0, 4, True, "1"):
            with self.assertRaises(ValidationError):
                request("slide.jpg", attempt)
