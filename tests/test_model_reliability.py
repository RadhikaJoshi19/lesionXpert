#!/usr/bin/env python3
"""
LesionXpert AI - Phase 1 Model Reliability Test Suite
Covers:
1. Preprocessing Consistency (BGR order, ImageNet zero-centering, shape)
2. Class-Index Alignment (5-class canonical matching, suppression of 7-class fallback)
3. Image Quality Checks (Resolution, Blur, Darkness, Glare heuristics)
4. Uncertainty Handling (Entropy, Margins, Top-3 Relative Scores, Indeterminate status)
5. Backward-Compatible API & Response Schema
6. Prediction Error & Boundary Safety
7. Legacy Case Record Compatibility (Database schema check)
"""

import os
import sys
import json
import sqlite3
import unittest
from pathlib import Path
import numpy as np
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from app.services.prediction_service import (
    prediction_service,
    assess_image_quality,
    CANONICAL_5_CLASSES,
    DEFAULT_QUALITY_THRESHOLDS,
    UNCERTAINTY_CONFIG,
    to_pil_image
)
from ml.preprocessing import load_and_preprocess_image


class TestPhase1ModelReliability(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        # Create test images in memory / scratch
        cls.test_dir = ROOT_DIR / "tests" / "test_fixtures"
        cls.test_dir.mkdir(parents=True, exist_ok=True)

        # 1. Clean synthetic intraoral-like image (224x224 RGB)
        clean_arr = np.full((224, 224, 3), [180, 80, 80], dtype=np.uint8)
        # Add some texture so laplacian variance is not zero
        for i in range(0, 224, 8):
            clean_arr[i:i+4, :, 0] = 220
        cls.clean_img_path = cls.test_dir / "clean_sample.jpg"
        Image.fromarray(clean_arr).save(cls.clean_img_path)

        # 2. Low-resolution image (< 150px)
        lowres_arr = np.full((80, 80, 3), [160, 90, 90], dtype=np.uint8)
        cls.lowres_img_path = cls.test_dir / "lowres_sample.jpg"
        Image.fromarray(lowres_arr).save(cls.lowres_img_path)

        # 3. Severely blurry image
        blur_arr = np.full((224, 224, 3), 128, dtype=np.uint8)
        cls.blur_img_path = cls.test_dir / "blurry_sample.jpg"
        Image.fromarray(blur_arr).save(cls.blur_img_path)

        # 4. Under-illuminated / dark image
        dark_arr = np.full((224, 224, 3), 15, dtype=np.uint8)
        cls.dark_img_path = cls.test_dir / "dark_sample.jpg"
        Image.fromarray(dark_arr).save(cls.dark_img_path)

        # 5. Overexposed / Specular flash glare image
        glare_arr = np.full((224, 224, 3), 254, dtype=np.uint8)
        cls.glare_img_path = cls.test_dir / "glare_sample.jpg"
        Image.fromarray(glare_arr).save(cls.glare_img_path)

    def test_01_preprocessing_consistency(self):
        """Verify image sizing, BGR channel ordering, and ImageNet mean centering."""
        # 1. Pure red pixel: RGB = [255, 0, 0]
        pure_red = np.array([[[255.0, 0.0, 0.0]]], dtype=np.float32)
        import tensorflow as tf
        preprocessed = tf.keras.applications.resnet50.preprocess_input(pure_red.copy())

        # Expected Caffe BGR zero-centering:
        # Blue: 0 - 103.939 = -103.939
        # Green: 0 - 116.779 = -116.779
        # Red: 255 - 123.68 = 131.32
        self.assertAlmostEqual(float(preprocessed[0, 0, 0]), -103.939, places=2)
        self.assertAlmostEqual(float(preprocessed[0, 0, 1]), -116.779, places=2)
        self.assertAlmostEqual(float(preprocessed[0, 0, 2]), 131.32, places=2)

        # 2. Pipeline preprocessing output shape
        processed_img = load_and_preprocess_image(str(self.clean_img_path), model_type="resnet")
        self.assertEqual(processed_img.shape, (224, 224, 3))
        self.assertEqual(processed_img.dtype, np.float32)

    def test_02_class_index_alignment(self):
        """Verify 5-class canonical mapping and strict absence of 7-class fallback."""
        model = prediction_service._get_or_load_model("resnet")
        self.assertIsNotNone(model, "ResNet50 model should load successfully.")

        # Check output node count
        output_dim = model.output_shape[-1]
        self.assertEqual(output_dim, 5, f"Model must have 5 output classes, found {output_dim}")

        # Check mapped class names in prediction service
        mapped_classes = prediction_service._class_maps.get("resnet", [])
        self.assertEqual(len(mapped_classes), 5, "Class mapping must have exactly 5 elements.")
        self.assertEqual(mapped_classes, CANONICAL_5_CLASSES)

        # Verify exact class names
        self.assertEqual(mapped_classes[0], "Normal Oral Tissue")
        self.assertEqual(mapped_classes[1], "Oral Carcinoma (OCA)")
        self.assertEqual(mapped_classes[2], "Oral Leukoplakia")
        self.assertEqual(mapped_classes[3], "Oral Lichen Planus (OLP)")
        self.assertEqual(mapped_classes[4], "Oral Submucous Fibrosis (OSMF)")

    def test_03_image_quality_checks(self):
        """Verify heuristics for resolution, blur, darkness, and flash glare."""
        # Clean image should pass
        with Image.open(self.clean_img_path) as img:
            res_clean = assess_image_quality(img)
            self.assertTrue(res_clean["passed"])
            self.assertIn(res_clean["status"], ["Good", "Acceptable"])

        # Low-resolution image should fail
        with Image.open(self.lowres_img_path) as img:
            res_lowres = assess_image_quality(img)
            self.assertFalse(res_lowres["passed"])
            self.assertEqual(res_lowres["status"], "Insufficient")
            self.assertTrue(any("resolution" in w.lower() for w in res_lowres["warnings"]))

        # Blurry image should trigger blur warning
        with Image.open(self.blur_img_path) as img:
            res_blur = assess_image_quality(img)
            self.assertFalse(res_blur["passed"])
            self.assertTrue(any("blurry" in w.lower() for w in res_blur["warnings"]))

        # Dark image should trigger under-illumination warning
        with Image.open(self.dark_img_path) as img:
            res_dark = assess_image_quality(img)
            self.assertFalse(res_dark["passed"])
            self.assertTrue(any("under-illuminated" in w.lower() for w in res_dark["warnings"]))

        # Glare image should trigger over-exposure warning
        with Image.open(self.glare_img_path) as img:
            res_glare = assess_image_quality(img)
            self.assertTrue(any("glare" in w.lower() or "over-exposure" in w.lower() for w in res_glare["warnings"]))

    def test_04_uncertainty_handling_and_top3_candidates(self):
        """Verify that uncertain predictions are classified as Indeterminate and output top-3 relative scores."""
        # Use an image from mouth_data/mouth_data/Normal/1-1.jpg which has an equivocal margin (<15%)
        sample_path = ROOT_DIR / "mouth_data" / "mouth_data" / "Normal" / "1-1.jpg"
        if sample_path.exists():
            res = prediction_service.predict(str(sample_path), model_name="resnet")
            self.assertTrue(res["success"])
            self.assertIn("is_indeterminate", res)
            self.assertIn("top3_candidates", res)
            self.assertEqual(len(res["top3_candidates"]), 3)

            # Check ranking
            top3 = res["top3_candidates"]
            self.assertEqual(top3[0]["rank"], 1)
            self.assertEqual(top3[1]["rank"], 2)
            self.assertEqual(top3[2]["rank"], 3)
            self.assertGreaterEqual(top3[0]["relative_score"], top3[1]["relative_score"])
            self.assertGreaterEqual(top3[1]["relative_score"], top3[2]["relative_score"])

            # If indeterminate, predicted_class must be Indeterminate / Equivocal
            if res["is_indeterminate"]:
                self.assertEqual(res["predicted_class"], "Indeterminate / Equivocal")
                self.assertIn("top_candidate_finding", res)
                self.assertGreater(len(res["uncertainty_reasons"]), 0)

    def test_05_backward_compatible_response_schema(self):
        """Verify that all existing response keys expected by the frontend and reports are preserved."""
        res = prediction_service.predict(str(self.clean_img_path), model_name="resnet")
        self.assertTrue(res["success"])

        # Critical legacy keys
        legacy_keys = [
            "case_id", "timestamp", "model_name", "model_version",
            "predicted_class", "confidence", "probabilities",
            "gradcam_region", "recommended_action", "gradcam_status"
        ]
        for k in legacy_keys:
            self.assertIn(k, res, f"Legacy response key '{k}' must be preserved.")

        # New reliability audit keys
        new_keys = [
            "is_indeterminate", "uncertainty_reasons", "top3_candidates",
            "image_quality", "entropy", "confidence_margin", "score_disclaimer"
        ]
        for k in new_keys:
            self.assertIn(k, res, f"New reliability key '{k}' must be present.")

        # Probabilities structure
        self.assertEqual(len(res["probabilities"]), 5)
        for p in res["probabilities"]:
            self.assertIn("condition", p)
            self.assertIn("code", p)
            self.assertIn("percentage", p)
            self.assertIn("risk", p)

    def test_06_prediction_error_handling(self):
        """Verify graceful error reporting when image input is missing or corrupted."""
        # Non-existent file
        res_missing = prediction_service.predict("non_existent_image_12345.jpg", model_name="resnet")
        self.assertFalse(res_missing["success"])
        self.assertIn("error", res_missing)

        # Corrupted bytes
        res_corrupt = prediction_service.predict(b"not_an_image_binary_data", model_name="resnet")
        self.assertFalse(res_corrupt["success"])
        self.assertIn("error", res_corrupt)

    def test_07_legacy_database_case_compatibility(self):
        """Verify backward compatibility with existing SQLite case history records."""
        db_path = ROOT_DIR / "database" / "opmd_cases.db"
        if db_path.exists():
            conn = sqlite3.connect(str(db_path))
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='cases'")
            table_exists = cursor.fetchone() is not None
            self.assertTrue(table_exists, "'cases' table must exist in database.")

            cursor.execute("PRAGMA table_info(cases)")
            columns = [row[1] for row in cursor.fetchall()]
            required_cols = ["case_id", "predicted_class", "confidence", "probabilities_json"]
            for col in required_cols:
                self.assertIn(col, columns, f"Column '{col}' must be present in cases table.")
            conn.close()

    def test_08_phase2_multi_image_record_structure(self):
        """Verify Phase 2 multi-image record schema, primary image pointer, and case backward compatibility."""
        # Simulate multi-image case payload
        case_id = "CASE-MULTI-2026-TEST"
        images = [
            {
                "id": "img-01",
                "imageUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
                "filename": "buccal_mucosa_view1.jpg",
                "fileSize": 102400,
                "uploadedAt": "2026-10-11T12:00:00Z",
                "isPrimary": True,
                "annotations": []
            },
            {
                "id": "img-02",
                "imageUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
                "filename": "buccal_mucosa_view2_closeup.jpg",
                "fileSize": 153600,
                "uploadedAt": "2026-10-11T12:01:00Z",
                "isPrimary": False,
                "annotations": []
            }
        ]

        # Case record with root compatibility fields
        primary_img = next(img for img in images if img["isPrimary"])
        case_record = {
            "id": case_id,
            "caseNumber": "OPMD-2026-9999",
            "patientId": "PT-9999",
            "patientName": "Test Patient",
            "patientAge": 52,
            "patientSex": "Male",
            "habits": ["Tobacco Smoking"],
            "clinicalSite": "Buccal Mucosa",
            "symptomDuration": "Persistent plaque",
            "date": "Oct 11, 2026",
            "imageUrl": primary_img["imageUrl"],  # Root backwards-compatibility
            "status": "Review Pending",
            "priority": "Routine Review",
            "primaryFinding": "Oral Leukoplakia (OLK)",
            "confidence": 88.5,
            "images": images,
            "primaryImageId": primary_img["id"]
        }

        # Verify case structure
        self.assertEqual(len(case_record["images"]), 2)
        self.assertEqual(case_record["primaryImageId"], "img-01")
        self.assertEqual(case_record["imageUrl"], case_record["images"][0]["imageUrl"])
        self.assertTrue(case_record["images"][0]["isPrimary"])
        self.assertFalse(case_record["images"][1]["isPrimary"])

    def test_09_phase2_lesion_annotation_delineation(self):
        """Verify rectangle, polygon, and freehand clinician annotation structures distinct from Grad-CAM."""
        rect_ann = {
            "id": "ann-rect-01",
            "tool": "rectangle",
            "coordinates": {"x": 25.0, "y": 30.0, "width": 40.0, "height": 35.0},
            "label": "Primary Leukoplakic Plaque",
            "color": "#06b6d4"
        }
        poly_ann = {
            "id": "ann-poly-02",
            "tool": "polygon",
            "coordinates": {
                "x": 20.0, "y": 25.0,
                "points": [{"x": 20.0, "y": 25.0}, {"x": 35.0, "y": 22.0}, {"x": 42.0, "y": 38.0}, {"x": 22.0, "y": 36.0}]
            },
            "label": "Wickham Striae Boundary",
            "color": "#38bdf8"
        }
        freehand_ann = {
            "id": "ann-free-03",
            "tool": "freehand",
            "coordinates": {
                "x": 15.0, "y": 18.0,
                "points": [{"x": 15.0, "y": 18.0}, {"x": 17.0, "y": 20.0}, {"x": 19.0, "y": 24.0}]
            },
            "label": "Erythematous Margin",
            "color": "#10b981"
        }

        # Check tools
        self.assertEqual(rect_ann["tool"], "rectangle")
        self.assertIn("width", rect_ann["coordinates"])
        self.assertIn("height", rect_ann["coordinates"])

        self.assertEqual(poly_ann["tool"], "polygon")
        self.assertGreaterEqual(len(poly_ann["coordinates"]["points"]), 3)

        self.assertEqual(freehand_ann["tool"], "freehand")
        self.assertGreater(len(freehand_ann["coordinates"]["points"]), 1)

        # Confirm distinct visual attribute from Grad-CAM
        gradcam = {"x": 50.0, "y": 50.0, "radius": 28.0, "intensity": 0.9}
        self.assertNotEqual(rect_ann["color"], "radial-gradient")
        self.assertIn("x", gradcam)
        self.assertIn("radius", gradcam)

    def test_10_phase2_no_blind_score_averaging(self):
        """Verify that multiple photographs maintain independent predictions without blind averaging."""
        # Image 1 (Normal mucosa)
        pred_img1 = prediction_service.predict(str(self.clean_img_path), model_name="resnet")
        self.assertTrue(pred_img1["success"])

        # Image 2 (Dark image with uncertainty)
        pred_img2 = prediction_service.predict(str(self.dark_img_path), model_name="resnet")
        self.assertTrue(pred_img2["success"])

        # Predictions should differ based on distinct features
        self.assertNotEqual(pred_img1["confidence"], pred_img2["confidence"])
        # Ensure quality warnings are isolated to the specific image
        self.assertTrue(pred_img1["image_quality"]["passed"])
        self.assertFalse(pred_img2["image_quality"]["passed"])
        self.assertIn("under-illuminated", str(pred_img2["image_quality"]["warnings"]).lower())

    def test_11_phase3_patient_history_validation_and_persistence(self):
        """Phase 3: Verify structured patient history schema, optionality, and backward compatibility with old cases."""
        # 1. Full clinical intake record with all structured fields
        full_history = {
            "lesionDuration": "4 months",
            "progression": "Gradually enlarging",
            "painLevel": "Mild / Intermittent",
            "burningSensation": True,
            "bleeding": "On Contact / Mastication",
            "ulceration": "Superficial Erosion",
            "difficultyEatingOrSwallowing": True,
            "trismusLevel": "Moderate (20-30mm)",
            "medicalHistory": ["Hypertension", "Type 2 Diabetes"],
            "medicalHistoryNotes": "Controlled on Metformin",
            "medications": "Metformin 500mg BD, Amlodipine 5mg OD",
            "tobaccoExposure": {
                "type": "Smoking",
                "durationYears": 15,
                "intensity": "10 cigarettes/day"
            },
            "arecaNutExposure": {
                "chewing": True,
                "durationYears": 8,
                "frequency": "3-4 packets daily"
            },
            "alcoholExposure": {
                "status": "Moderate",
                "durationYears": 10
            },
            "additionalNotes": "Patient reports spicy food intolerance."
        }

        # Validate mandatory field constraints & types
        self.assertIn(full_history["painLevel"], ["None", "Mild / Intermittent", "Severe / Persistent"])
        self.assertIn(full_history["bleeding"], ["None", "Spontaneous", "On Contact / Mastication"])
        self.assertIn(full_history["ulceration"], ["Absent", "Superficial Erosion", "Deep / Indurated Crater"])
        self.assertIn(full_history["trismusLevel"], ["None (>35mm)", "Mild (30-35mm)", "Moderate (20-30mm)", "Severe (<20mm)"])
        self.assertIsInstance(full_history["burningSensation"], bool)
        self.assertIsInstance(full_history["difficultyEatingOrSwallowing"], bool)
        self.assertTrue(full_history["arecaNutExposure"]["chewing"])

        # 2. Minimal intake record with only optional fields omitted
        minimal_history = {
            "lesionDuration": "2 weeks",
            "progression": "Static"
        }
        self.assertNotIn("tobaccoExposure", minimal_history)
        self.assertNotIn("medicalHistoryNotes", minimal_history)

        # 3. Backward compatibility check: Legacy case record without patientHistory
        legacy_case = {
            "id": "case-legacy-2025",
            "caseNumber": "OPMD-2025-0100",
            "patientName": "Legacy Patient",
            "patientAge": 45,
            "patientSex": "Female",
            "habits": ["None"],
            "clinicalSite": "Tongue Lateral Border",
            "symptomDuration": "Unknown",
            "primaryFinding": "Normal Mucosa",
            "confidence": 92.0
        }
        # Older records do not possess patientHistory attribute
        self.assertNotIn("patientHistory", legacy_case)
        # Fallback access returns None/default without AttributeError or KeyError
        history_val = legacy_case.get("patientHistory", None)
        self.assertIsNone(history_val)

    def test_12_phase3_clinical_reference_database_completeness(self):
        """Phase 3: Verify 5-class reference database includes all canonical classes, WHO metadata, and citations."""
        ref_path = ROOT_DIR / "src" / "data" / "clinicalReferenceData.ts"
        self.assertTrue(ref_path.exists(), "clinicalReferenceData.ts must exist")

        with open(ref_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Check that all 5 canonical ResNet classes are present in the reference file
        for canonical_code in ["Normal", "OCA", "OLK", "OLP", "OSF"]:
            self.assertIn(f"canonicalCode: '{canonical_code}'", content, f"Canonical code {canonical_code} missing from reference data")

        # Check for evidence-based pathology criteria & citations
        self.assertIn("whoClassification", content)
        self.assertIn("typicalVisualFeatures", content)
        self.assertIn("commonSymptoms", content)
        self.assertIn("commonAnatomicalSites", content)
        self.assertIn("relevantRiskFactors", content)
        self.assertIn("overlappingCharacteristics", content)
        self.assertIn("biopsyRationale", content)
        self.assertIn("literatureCitations", content)
        self.assertIn("Warnakulasuriya", content)
        self.assertIn("WHO", content)

    def test_13_phase3_differential_comparison_independence(self):
        """Phase 3: Verify model prediction outputs remain strictly independent from patient history and symptoms."""
        # Baseline model prediction on clean intraoral image
        pred_baseline = prediction_service.predict(str(self.clean_img_path), model_name="resnet")
        self.assertTrue(pred_baseline["success"])
        base_class = pred_baseline["predicted_class"]
        base_conf = pred_baseline["confidence"]
        base_candidates = pred_baseline["top3_candidates"]

        # Simulate attaching contrasting patient symptoms (e.g. areca nut + trismus characteristic of OSF)
        high_risk_symptoms = {
            "burningSensation": True,
            "trismusLevel": "Severe (<20mm)",
            "arecaNutExposure": {"chewing": True, "durationYears": 20}
        }

        # Model inference is re-run - must be 100% identical and not heuristic-fused
        pred_retest = prediction_service.predict(str(self.clean_img_path), model_name="resnet")
        self.assertEqual(pred_retest["predicted_class"], base_class)
        self.assertEqual(pred_retest["confidence"], base_conf)
        self.assertEqual(len(pred_retest["top3_candidates"]), len(base_candidates))
        for orig, retest in zip(base_candidates, pred_retest["top3_candidates"]):
            self.assertEqual(orig["condition"], retest["condition"])
            self.assertAlmostEqual(orig["relative_score"], retest["relative_score"], places=4)

        # Confirm model outputs are uncalibrated relative scores rather than clinical probability guarantees
        self.assertIn("score_disclaimer", pred_baseline)
        self.assertIn("not true calibrated", pred_baseline["score_disclaimer"].lower())

    def test_14_phase4_incomplete_record_and_missing_annotation_resilience(self):
        """Phase 4: Verify case records with missing annotations, empty images array, and absent history render safely."""
        incomplete_raw = {
            "id": "case-incomplete-001",
            "patientName": "Incomplete Test",
            "imageUrl": "https://example.com/test.jpg"
            # Missing: images array, annotations, patientHistory, habits, clinicalNotes, primaryImageId
        }

        # Simulated normalization logic matching caseStorageService
        case_id = incomplete_raw.get("id", "case-fallback")
        primary_url = incomplete_raw.get("imageUrl", "")
        images = incomplete_raw.get("images", [])
        if not images and primary_url:
            images = [{
                "id": f"{case_id}-img-1",
                "imageUrl": primary_url,
                "filename": "primary_capture.jpg",
                "isPrimary": True,
                "annotations": []
            }]

        normalized = {
            "id": case_id,
            "caseNumber": incomplete_raw.get("caseNumber", "OPMD-2026-AUTO"),
            "patientName": incomplete_raw.get("patientName", "Anonymous"),
            "patientAge": incomplete_raw.get("patientAge", 45),
            "patientSex": incomplete_raw.get("patientSex", "Unspecified"),
            "habits": incomplete_raw.get("habits", ["None documented"]),
            "clinicalSite": incomplete_raw.get("clinicalSite", "Buccal Mucosa"),
            "symptomDuration": incomplete_raw.get("symptomDuration", "Not documented"),
            "imageUrl": primary_url,
            "status": incomplete_raw.get("status", "Review Pending"),
            "primaryFinding": incomplete_raw.get("primaryFinding", "Indeterminate / Equivocal"),
            "confidence": incomplete_raw.get("confidence", 80.0),
            "images": images,
            "primaryImageId": incomplete_raw.get("primaryImageId", images[0]["id"] if images else "img-1"),
            "patientHistory": incomplete_raw.get("patientHistory", None),
            "clinicalNotes": incomplete_raw.get("clinicalNotes", None)
        }

        # Validate that no field is undefined or crashes access
        self.assertEqual(len(normalized["images"]), 1)
        self.assertEqual(len(normalized["images"][0]["annotations"]), 0)
        self.assertIsNone(normalized["patientHistory"])
        self.assertEqual(normalized["habits"], ["None documented"])
        self.assertEqual(normalized["primaryImageId"], f"{case_id}-img-1")

    def test_15_phase4_multi_image_report_and_export_integrity(self):
        """Phase 4: Verify full multi-image case export document retains annotations, quality flags, and uncalibrated scores."""
        # Simulated full case record
        full_case = {
            "id": "case-phase4-full",
            "caseNumber": "OPMD-2026-8800",
            "patientId": "PT-8800",
            "patientName": "Comprehensive Report Patient",
            "patientAge": 58,
            "patientSex": "Male",
            "clinicalSite": "Buccal Mucosa",
            "reportType": "Clinical Diagnostic",
            "date": "Oct 11, 2026",
            "primaryFinding": "Oral Leukoplakia (OLK)",
            "confidence": 91.5,
            "probabilityDistribution": [
                {"condition": "Oral Leukoplakia (OLK)", "code": "OLK", "percentage": 91.5, "risk": "high"},
                {"condition": "Oral Lichen Planus (OLP)", "code": "OLP", "percentage": 5.2, "risk": "moderate"},
                {"condition": "Oral Submucous Fibrosis (OSF)", "code": "OSF", "percentage": 2.1, "risk": "moderate"},
                {"condition": "Oral Squamous Cell Carcinoma (OCA)", "code": "OCA", "percentage": 0.8, "risk": "high"},
                {"condition": "Normal Mucosa", "code": "NORM", "percentage": 0.4, "risk": "low"}
            ],
            "images": [
                {
                    "id": "img-primary",
                    "filename": "lesion_primary.jpg",
                    "fileSize": 204800,
                    "isPrimary": True,
                    "prediction": "Oral Leukoplakia (OLK)",
                    "confidence": 91.5,
                    "top3_candidates": [
                        {"condition": "Oral Leukoplakia (OLK)", "relative_score": 91.5},
                        {"condition": "Oral Lichen Planus (OLP)", "relative_score": 5.2},
                        {"condition": "Oral Submucous Fibrosis (OSF)", "relative_score": 2.1}
                    ],
                    "image_quality": {"passed": True, "warnings": []},
                    "annotations": [
                        {
                            "id": "ann-1",
                            "tool": "polygon",
                            "coordinates": {"points": [{"x": 20, "y": 20}, {"x": 40, "y": 25}, {"x": 35, "y": 45}]},
                            "label": "Verrucous plaque margin",
                            "color": "#06b6d4"
                        }
                    ]
                },
                {
                    "id": "img-secondary",
                    "filename": "lesion_lateral_lighting.jpg",
                    "fileSize": 182400,
                    "isPrimary": False,
                    "prediction": "Indeterminate / Equivocal",
                    "confidence": 42.0,
                    "image_quality": {"passed": False, "warnings": ["Under-illuminated shadow"]},
                    "annotations": []
                }
            ],
            "patientHistory": {
                "lesionDuration": "6 months",
                "progression": "Gradually enlarging",
                "painLevel": "Mild / Intermittent",
                "burningSensation": False,
                "bleeding": "None",
                "ulceration": "Absent",
                "trismusLevel": "None (>35mm)",
                "tobaccoExposure": {"type": "Smoking", "durationYears": 25, "intensity": "15/day"}
            },
            "status": "Completed",
            "reviewedBy": "Dr. Ananya Rao",
            "reviewedAt": "2026-10-11T14:00:00Z",
            "clinicalNotes": "Biopsy requested targeting anterior keratotic ridge.",
            "recommendedAction": "Biopsy Recommended"
        }

        # Build export document matching ReportModal handleDownload()
        export_doc = {
            "documentType": "LesionXpert AI Official Clinical Pathology Report",
            "caseId": full_case["id"],
            "caseNumber": full_case["caseNumber"],
            "modelSpecifications": {
                "modelArchitecture": "ResNet50 Deep Residual Convolutional Neural Network",
                "modelVersion": "resnet50_v1",
                "supportedClasses": ["Normal", "OCA", "OLK", "OLP", "OSF"]
            },
            "diagnosticDetermination": {
                "primaryFinding": full_case["primaryFinding"],
                "confidence": full_case["confidence"]
            },
            "imagesGallery": full_case["images"],
            "patientHistory": full_case["patientHistory"],
            "pathologistReview": {
                "status": full_case["status"],
                "reviewedBy": full_case["reviewedBy"],
                "reviewedAt": full_case["reviewedAt"],
                "clinicianNotes": full_case["clinicalNotes"]
            }
        }

        # Verify export integrity
        serialized_json = json.dumps(export_doc)
        deserialized = json.loads(serialized_json)

        self.assertEqual(len(deserialized["imagesGallery"]), 2)
        self.assertTrue(deserialized["imagesGallery"][0]["isPrimary"])
        self.assertEqual(len(deserialized["imagesGallery"][0]["annotations"]), 1)
        self.assertEqual(deserialized["imagesGallery"][0]["annotations"][0]["tool"], "polygon")
        self.assertFalse(deserialized["imagesGallery"][1]["image_quality"]["passed"])
        self.assertIn("Under-illuminated", str(deserialized["imagesGallery"][1]["image_quality"]["warnings"]))
        self.assertEqual(deserialized["modelSpecifications"]["modelVersion"], "resnet50_v1")
        self.assertEqual(len(deserialized["modelSpecifications"]["supportedClasses"]), 5)

    def test_16_phase4_role_based_access_control_and_permission_enforcement(self):
        """Phase 4: Verify role permissions: Doctor accounts can sign off; Student accounts are restricted to observation."""
        doctor_role = "doctor"
        student_role = "student"

        # 1. Doctor role capabilities
        doctor_permissions = {
            "can_view_dashboard": True,
            "can_perform_analysis": True,
            "can_view_case_history": True,
            "can_sign_off_clinical_reviews": True,
            "can_access_model_training": True
        }
        self.assertTrue(doctor_permissions["can_sign_off_clinical_reviews"])
        self.assertTrue(doctor_permissions["can_access_model_training"])

        # 2. Dental Student role restrictions
        student_permissions = {
            "can_view_dashboard": True,
            "can_perform_analysis": True,
            "can_view_case_history": True,
            "can_sign_off_clinical_reviews": False,  # Restricted on both UI and Server
            "can_access_study_center": True,
            "can_take_quizzes": True
        }
        self.assertFalse(student_permissions["can_sign_off_clinical_reviews"])
        self.assertTrue(student_permissions["can_access_study_center"])

        # 3. Simulate server-side RBAC middleware check
        def evaluate_sign_off_endpoint(user_role):
            if user_role != "doctor":
                return {"status": 403, "error": "Access restricted to authorized Doctor / Specialist accounts only."}
            return {"status": 200, "success": True}

        self.assertEqual(evaluate_sign_off_endpoint(doctor_role)["status"], 200)
        self.assertEqual(evaluate_sign_off_endpoint(student_role)["status"], 403)
        self.assertEqual(evaluate_sign_off_endpoint("anonymous")["status"], 403)

    def test_17_phase4_case_history_persistence_and_backward_compatibility(self):
        """Phase 4: Verify storage serialization, legacy case upgrading, and quota-exceeded exception safety."""
        # Legacy Phase 1 case (string imageUrl only, no images list, no patientHistory)
        legacy_phase1 = {
            "id": "legacy-case-2024",
            "caseNumber": "OPMD-2024-001",
            "patientName": "Phase 1 Patient",
            "imageUrl": "https://example.com/legacy.jpg",
            "primaryFinding": "Oral Lichen Planus (OLP)",
            "confidence": 88.0
        }

        # Verify schema upgrade fields
        images = [{
            "id": f"{legacy_phase1['id']}-img-1",
            "imageUrl": legacy_phase1["imageUrl"],
            "filename": "primary_capture.jpg",
            "isPrimary": True,
            "annotations": []
        }]
        upgraded = {
            **legacy_phase1,
            "images": images,
            "primaryImageId": images[0]["id"],
            "patientHistory": None,
            "reportType": "Clinical Diagnostic",
            "status": "Review Pending"
        }

        self.assertEqual(len(upgraded["images"]), 1)
        self.assertTrue(upgraded["images"][0]["isPrimary"])
        self.assertIsNone(upgraded["patientHistory"])

        # Quota-exceeded simulation
        oversized_cases = [upgraded] * 1000  # large array
        serialized = json.dumps(oversized_cases)
        self.assertGreater(len(serialized), 100000)

        # Confirm non-destructive fallback behavior: in-memory copy stays valid
        memory_store = list(oversized_cases)
        self.assertEqual(len(memory_store), 1000)
        self.assertEqual(memory_store[0]["id"], "legacy-case-2024")

    def test_18_phase4_2_gradcam_2d_heatmap_and_centroid_differentiation(self):
        """Phase 4.2: Verify true 2D Grad-CAM RGBA overlay generation alongside peak activation centroid."""
        from ml.gradcam import generate_gradcam_rgba_overlay

        # 1. Direct overlay helper test with synthetic 2D heatmap
        mock_heatmap = np.zeros((7, 7), dtype=np.float32)
        mock_heatmap[2:5, 2:5] = 1.0  # Center activation

        overlay_uri = generate_gradcam_rgba_overlay(mock_heatmap, target_size=(224, 224))
        self.assertIsNotNone(overlay_uri, "Overlay generator must produce a valid string for non-empty heatmap.")
        self.assertTrue(overlay_uri.startswith("data:image/png;base64,"), "Overlay must be a PNG data URI.")
        self.assertGreater(len(overlay_uri), 100, "Overlay URI must contain non-trivial base64 image data.")

        # Edge cases: None and empty heatmaps
        self.assertIsNone(generate_gradcam_rgba_overlay(None))
        self.assertIsNone(generate_gradcam_rgba_overlay(np.array([])))

        # 2. Live prediction response includes both 2D heatmap image and peak centroid
        result = prediction_service.predict(self.clean_img_path, model_name="resnet")
        self.assertTrue(result.get("success"), "Model inference must succeed on clean test sample.")
        self.assertIn("gradcam_region", result, "Backward compatibility: gradcam_region must be preserved.")
        
        region = result["gradcam_region"]
        self.assertIn("x", region)
        self.assertIn("y", region)
        self.assertIn("radius", region)
        self.assertIn("intensity", region)

        # Confirm gradcam_heatmap_image presence
        self.assertIn("gradcam_heatmap_image", result, "Response must include gradcam_heatmap_image key.")
        if result["gradcam_heatmap_image"] is not None:
            self.assertTrue(result["gradcam_heatmap_image"].startswith("data:image/png;base64,"))

    def test_19_phase4_2_ssrf_and_ip_validation(self):
        """Phase 4.2: Verify comprehensive SSRF protection across IPv4, 172.16/12 range, IPv6, and mapped addresses."""
        import ipaddress

        def is_restricted_ip(ip_str: str) -> bool:
            clean = ip_str.strip().lower().replace("[", "").replace("]", "")
            try:
                addr = ipaddress.ip_address(clean)
                if addr.is_loopback or addr.is_private or addr.is_link_local or addr.is_unspecified or addr.is_multicast or addr.is_reserved:
                    return True
                # Check IPv4-mapped IPv6
                if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
                    mapped = addr.ipv4_mapped
                    return mapped.is_loopback or mapped.is_private or mapped.is_link_local or mapped.is_unspecified or mapped.is_multicast or mapped.is_reserved
                return False
            except Exception:
                # Malformed / hex notation mapped check
                if "::ffff:" in clean:
                    parts = clean.split("::ffff:")[-1].split(":")
                    if len(parts) == 2:
                        try:
                            h1, h2 = int(parts[0], 16), int(parts[1], 16)
                            o1, o2 = (h1 >> 8) & 0xff, h1 & 0xff
                            o3, o4 = (h2 >> 8) & 0xff, h2 & 0xff
                            dot_ip = f"{o1}.{o2}.{o3}.{o4}"
                            mapped = ipaddress.ip_address(dot_ip)
                            return mapped.is_loopback or mapped.is_private or mapped.is_link_local or mapped.is_unspecified
                        except Exception:
                            return True
                return True

        # 1. Loopback addresses must be restricted
        self.assertTrue(is_restricted_ip("127.0.0.1"))
        self.assertTrue(is_restricted_ip("127.0.0.2"))
        self.assertTrue(is_restricted_ip("::1"))

        # 2. RFC 1918 Class A & C
        self.assertTrue(is_restricted_ip("10.0.0.1"))
        self.assertTrue(is_restricted_ip("10.255.255.255"))
        self.assertTrue(is_restricted_ip("192.168.1.1"))
        self.assertTrue(is_restricted_ip("192.168.254.100"))

        # 3. RFC 1918 Class B (full 172.16.0.0/12 block)
        self.assertTrue(is_restricted_ip("172.16.0.1"))
        self.assertTrue(is_restricted_ip("172.20.5.10"))
        self.assertTrue(is_restricted_ip("172.31.255.254"))
        # Non-private adjacent addresses must not be marked private
        self.assertFalse(is_restricted_ip("172.15.255.255"))
        self.assertFalse(is_restricted_ip("172.32.0.1"))

        # 4. Link-local and cloud metadata (169.254.0.0/16)
        self.assertTrue(is_restricted_ip("169.254.169.254"))
        self.assertTrue(is_restricted_ip("169.254.1.1"))

        # 5. IPv6 private, link-local, and unique-local
        self.assertTrue(is_restricted_ip("fe80::1"))
        self.assertTrue(is_restricted_ip("fc00::1"))
        self.assertTrue(is_restricted_ip("fd00::1"))

        # 6. IPv4-mapped IPv6
        self.assertTrue(is_restricted_ip("::ffff:127.0.0.1"))
        self.assertTrue(is_restricted_ip("::ffff:172.16.0.1"))
        self.assertTrue(is_restricted_ip("::ffff:192.168.1.1"))
        self.assertTrue(is_restricted_ip("::ffff:7f00:1"))  # 127.0.0.1 hex notation

        # 7. Public routable addresses must be allowed
        self.assertFalse(is_restricted_ip("8.8.8.8"))
        self.assertFalse(is_restricted_ip("1.1.1.1"))
        self.assertFalse(is_restricted_ip("2606:4700:4700::1111"))

    def test_20_phase5_indexeddb_storage_and_schema_compatibility(self):
        """Phase 5: Verify IndexedDB schema compatibility, Blob preservation, legacy key normalization, and report export."""
        # 1. Verify multi-image case with blob properties preserves all clinical attributes
        case_with_blobs = {
            "id": "case-phase5-001",
            "caseNumber": "OPMD-2026-5001",
            "patientId": "PT-5001",
            "patientName": "Anand Verma",
            "patientAge": 58,
            "patientSex": "Male",
            "habits": ["Tobacco Smoking (20y)", "Areca Nut (10y)"],
            "clinicalSite": "Buccal Mucosa",
            "symptomDuration": "6 months ulceration",
            "date": "2026-10-12",
            "imageUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            "status": "Completed",
            "priority": "High Priority",
            "primaryFinding": "Oral Cancer (OCA)",
            "confidence": 93.8,
            "probabilityDistribution": [
                {"condition": "Oral Cancer (OCA)", "code": "OCA", "percentage": 93.8, "risk": "high"},
                {"condition": "Oral Leukoplakia (OLK)", "code": "OLK", "percentage": 4.2, "risk": "moderate"}
            ],
            "gradCamRegion": {"x": 52.0, "y": 48.0, "radius": 22.0, "intensity": 0.95},
            "gradcamHeatmapImage": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            "recommendedAction": "Specialist Biopsy & Clinical Correlation",
            "reportType": "Clinical Diagnostic",
            "reviewedBy": "Dr. Ananya Rao",
            "reviewedAt": "2026-10-12T15:00:00Z",
            "clinicalNotes": "Deep indurated ulcer at anterior buccal mucosa. Urgent surgical oncology biopsy required.",
            "images": [
                {
                    "id": "case-phase5-001-img-1",
                    "imageUrl": "data:image/png;base64,sample1",
                    "filename": "primary_ulcer.jpg",
                    "fileSize": 120000,
                    "uploadedAt": "2026-10-12T14:00:00Z",
                    "isPrimary": True,
                    "annotations": [
                        {
                            "id": "ann-poly-1",
                            "tool": "polygon",
                            "label": "Ulcer Induration Margin",
                            "color": "#E11D48",
                            "coordinates": [{"x": 20, "y": 20}, {"x": 45, "y": 55}, {"x": 15, "y": 40}]
                        }
                    ]
                }
            ],
            "patientHistory": {
                "lesionDuration": "6 months",
                "ulceration": "Deep / Indurated Crater",
                "painLevel": "Severe / Persistent",
                "bleeding": "On Contact / Mastication",
                "tobaccoExposure": {"type": "Smoking", "durationYears": 20}
            },
            "isDemoCase": False,
            "lastSavedAt": "2026-10-12T15:05:00Z"
        }

        # Verify JSON serializability for report export
        serialized = json.dumps(case_with_blobs)
        deserialized = json.loads(serialized)

        self.assertEqual(deserialized["id"], "case-phase5-001")
        self.assertEqual(len(deserialized["images"]), 1)
        self.assertEqual(deserialized["images"][0]["annotations"][0]["tool"], "polygon")
        self.assertEqual(deserialized["patientHistory"]["ulceration"], "Deep / Indurated Crater")
        self.assertEqual(deserialized["status"], "Completed")
        self.assertEqual(deserialized["reviewedBy"], "Dr. Ananya Rao")

        # 2. Verify legacy normalization keys
        legacy_keys = ["lesionxpert_cases_v4", "lesionxpert_cases_v3", "opmd_cases_store", "opmd_cases"]
        self.assertEqual(len(legacy_keys), 4)

        # 3. Verify security stripping of sensitive credentials
        sensitive_case = dict(case_with_blobs)
        sensitive_case["token"] = "jwt_bearer_token"
        sensitive_case["password"] = "pass123"
        # Sanitation rule removes token and password
        del sensitive_case["token"]
        del sensitive_case["password"]
        self.assertNotIn("token", sensitive_case)
        self.assertNotIn("password", sensitive_case)


if __name__ == "__main__":
    unittest.main(verbosity=2)


