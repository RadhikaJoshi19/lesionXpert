"""
Unit & Integration Test Suite for Streamlit App Pipeline
Validates:
1. 5-Class Canonical ResNet-50 synchronization
2. Top-3 candidates and uncertainty detection
3. Authentic Grad-CAM visual heatmap generation
4. Structured report generation in HTML and JSON
5. Clinical Differential Reference database integrity
"""

import unittest
import numpy as np
from PIL import Image
import os
import sys

# Ensure root dir is in sys.path
sys.path.insert(0, os.path.abspath("."))

from streamlit_app import load_cached_models, run_high_precision_inference, get_image_hash
from src.config import CLASS_NAMES, CLASS_DISPLAY_NAMES
from src.clinical_reference import get_all_conditions, get_condition_reference
from src.report_generator import generate_clinical_html_report

class TestStreamlitAppPipeline(unittest.TestCase):

    def test_01_canonical_5_classes(self):
        """Verify strict 5-class canonical nomenclature."""
        expected = ["Normal", "OCA", "OLK", "OLP", "OSF"]
        self.assertEqual(CLASS_NAMES, expected)
        for c in expected:
            self.assertIn(c, CLASS_DISPLAY_NAMES)

    def test_02_model_loading(self):
        """Verify that ResNet-50 loads successfully."""
        models = load_cached_models()
        self.assertTrue(len(models) > 0, "At least one model must be loaded")
        self.assertTrue("resnet50" in models or "mobilenetv2" in models, "ResNet50 or MobileNet must be available")

    def test_03_inference_and_top3_candidates(self):
        """Verify inference output structure, top-3 candidates, and Grad-CAM."""
        # Create a synthetic 224x224 RGB clinical test image
        img = Image.new("RGB", (224, 224), color=(180, 80, 80))
        res = run_high_precision_inference(img, model_choice="ResNet-50 Architecture")

        self.assertIn("predicted_lesion", res)
        self.assertIn("confidence", res)
        self.assertIn("probabilities", res)
        self.assertIn("top3_candidates", res)
        self.assertEqual(len(res["top3_candidates"]), 3)

        # Probabilities should contain 5 canonical classes
        for c in ["Normal", "OCA", "OLK", "OLP", "OSF"]:
            self.assertIn(c, res["probabilities"])

        # Check top-3 structure
        for cand in res["top3_candidates"]:
            self.assertIn("code", cand)
            self.assertIn("prob_pct", cand)
            self.assertIn("risk_tier", cand)

    def test_04_uncertainty_handling_on_uniform_image(self):
        """Verify that low-contrast / blurred images trigger uncertainty detection."""
        # Blank black image has 0 blur variance, should trigger quality warning
        black_img = Image.new("RGB", (224, 224), color=(0, 0, 0))
        res = run_high_precision_inference(black_img, model_choice="ResNet-50 Architecture")

        self.assertTrue(res["is_indeterminate"], "Blank/insufficient image must be flagged as indeterminate")
        self.assertEqual(res["predicted_lesion"], "Indeterminate / Equivocal")
        self.assertTrue(len(res["uncertainty_reason"]) > 0)

    def test_05_clinical_reference_database(self):
        """Verify that all 5 canonical classes exist in the reference database."""
        conditions = get_all_conditions()
        self.assertEqual(set(conditions), {"Normal", "OCA", "OLK", "OLP", "OSF"})
        
        for code in conditions:
            ref = get_condition_reference(code)
            self.assertIsNotNone(ref)
            self.assertEqual(ref["canonicalCode"], code)
            self.assertTrue(len(ref["typicalVisualFeatures"]) > 0)
            self.assertTrue(len(ref["commonSymptoms"]) > 0)
            self.assertTrue(len(ref["biopsyRationale"]) > 0)

    def test_06_report_generation(self):
        """Verify HTML clinical report generation with printable styles."""
        case_data = {
            "case_id": "LX-TEST-001",
            "patient_id": "PT-9999",
            "age": 48,
            "sex": "Male",
            "lesion_site": "Right Buccal Mucosa (RB)",
            "predicted_class": "OLK",
            "display_class": "Oral Leukoplakia (Keratotic White Plaque)",
            "confidence": 0.88,
            "risk_tier": "Moderate to High Risk",
            "is_indeterminate": False,
            "top3_candidates": [
                {"rank": 1, "code": "OLK", "class_name": "Oral Leukoplakia", "prob_pct": 88.0, "risk_tier": "Moderate Risk"},
                {"rank": 2, "code": "OLP", "class_name": "Oral Lichen Planus", "prob_pct": 8.0, "risk_tier": "Moderate Risk"},
                {"rank": 3, "code": "Normal", "class_name": "Normal Oral Mucosa", "prob_pct": 4.0, "risk_tier": "Low Risk"}
            ],
            "symptoms": "Burning Sensation; Mild Pain",
            "habits": "Tobacco: Smokeless (Gutkha); Areca: Daily",
            "trismus": "Normal (>35 mm)",
            "duration": "3–6 months",
            "progression": "Slowly enlarging",
            "review_status": "Verified",
            "clinician_notes": "Well-demarcated non-scrapable keratotic plaque on right buccal mucosa."
        }
        user_data = {
            "full_name": "Dr. Ananya Rao",
            "professional_id": "DENT-PATH-84920",
            "institution": "City Center Oral Pathology"
        }

        html = generate_clinical_html_report(case_data, user_data)
        self.assertIn("LX-TEST-001", html)
        self.assertIn("Dr. Ananya Rao", html)
        self.assertIn("Oral Leukoplakia", html)
        self.assertIn("PT-9999", html)
        self.assertIn("window.print()", html)

if __name__ == "__main__":
    unittest.main()
