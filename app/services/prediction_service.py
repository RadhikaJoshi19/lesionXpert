#!/usr/bin/env python3
"""
LesionXpert AI - Unified Clinical Model Prediction Service (Phase 1 Reliable)
Supports ResNet50 and MobileNetV2 with:
1. Strict 5-Class Index Mapping Synchronization (Normal, OCA, OLK, OLP, OSF).
2. Non-destructive Image Quality Assessment (Resolution, Blur, Lighting, Glare).
3. Uncertainty Quantification (Prediction Entropy, Margin Analysis, Low Confidence).
4. Top-3 Differential Candidate Presentation with Relative Model Scores.
5. Fully Backward-Compatible Clinical Response Schema.
"""

import os
import sys
import json
import io
import datetime
from pathlib import Path
from typing import Dict, Any, Optional, Tuple, List
import numpy as np
from PIL import Image, ImageOps
import cv2

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT_DIR))

from ml.preprocessing import load_and_preprocess_image, IMG_SIZE_DEFAULT

# Canonical 5 Diagnostic Categories for ResNet50 and MobileNetV2
CANONICAL_5_CLASSES = [
    "Normal Oral Tissue",
    "Oral Carcinoma (OCA)",
    "Oral Leukoplakia",
    "Oral Lichen Planus (OLP)",
    "Oral Submucous Fibrosis (OSMF)"
]

RISK_MAP = {
    "Oral Leukoplakia": "high",
    "Oral Submucous Fibrosis (OSMF)": "high",
    "Oral Lichen Planus (OLP)": "moderate",
    "Oral Carcinoma (OCA)": "high",
    "Normal Oral Tissue": "low",
    "Indeterminate / Equivocal": "moderate",
    # Legacy / alias keys
    "Normal": "low",
    "OCA": "high",
    "OLK": "high",
    "OSF": "high"
}

CODE_MAP = {
    "Oral Leukoplakia": "OLK",
    "Oral Submucous Fibrosis (OSMF)": "OSMF",
    "Oral Lichen Planus (OLP)": "OLP",
    "Oral Carcinoma (OCA)": "OCA",
    "Normal Oral Tissue": "NORM",
    "Indeterminate / Equivocal": "IND",
    "Normal": "NORM",
    "OCA": "OCA",
    "OLK": "OLK",
    "OSF": "OSMF"
}

# Configurable Image Quality Heuristics (Initial non-clinical thresholds)
DEFAULT_QUALITY_THRESHOLDS = {
    "min_dimension": 150,
    "blur_threshold": 60.0,
    "darkness_threshold": 30.0,
    "brightness_threshold": 235.0,
    "max_glare_ratio": 0.15
}

# Configurable Uncertainty Quantification Criteria
UNCERTAINTY_CONFIG = {
    "min_confidence_threshold": 0.50,   # Top score < 50% flags uncertainty
    "min_margin_threshold": 0.15,       # (Top1 - Top2) < 15% flags equivocal finding
    "max_entropy_threshold": 0.75       # Normalized Shannon Entropy > 0.75 flags high ambiguity
}

SCORE_CALIBRATION_DISCLAIMER = (
    "Model scores represent relative convolutional feature alignment across the 5 trained "
    "benchmark categories, not true calibrated epidemiological disease probabilities. "
    "External smartphone photographs have not been independently clinically validated. "
    "Clinical examination and histopathological biopsy remain the diagnostic gold standard."
)


def assess_image_quality(pil_image: Image.Image, thresholds: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Evaluates clinical intraoral photograph quality against configurable thresholds.
    Flags poor resolution, motion blur, under-illumination, and specular flash glare.
    """
    cfg = {**DEFAULT_QUALITY_THRESHOLDS, **(thresholds or {})}
    width, height = pil_image.size
    np_img = np.array(pil_image)

    if np_img.ndim == 3:
        gray = cv2.cvtColor(np_img, cv2.COLOR_RGB2GRAY)
    else:
        gray = np_img

    # 1. Resolution Check
    resolution_ok = (width >= cfg["min_dimension"]) and (height >= cfg["min_dimension"])

    # 2. Blur / Sharpness Check (Variance of Laplacian)
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    blur_score = float(laplacian.var())
    sharpness_ok = blur_score >= cfg["blur_threshold"]

    # 3. Illumination / Luminance Check
    mean_brightness = float(np.mean(gray))
    not_too_dark = mean_brightness >= cfg["darkness_threshold"]
    not_too_bright = mean_brightness <= cfg["brightness_threshold"]

    # 4. Specular Flash Glare (Saturated reflection pixels)
    glare_ratio = float(np.mean(gray >= 250))
    glare_ok = glare_ratio <= cfg["max_glare_ratio"]

    warnings = []
    if not resolution_ok:
        warnings.append(
            f"Image resolution ({width}x{height}px) is below recommended threshold ({cfg['min_dimension']}x{cfg['min_dimension']}px)."
        )
    if not sharpness_ok:
        warnings.append(
            f"Image appears blurry or out of focus (sharpness score {blur_score:.1f} vs threshold {cfg['blur_threshold']:.1f}). Ensure stable focus on lesion borders."
        )
    if not not_too_dark:
        warnings.append(
            f"Image is under-illuminated (mean luminance {mean_brightness:.1f} vs threshold {cfg['darkness_threshold']:.1f}). Clinical lighting is recommended."
        )
    if not not_too_bright or not glare_ok:
        warnings.append(
            f"Image exhibits over-exposure / specular flash glare (mean luminance {mean_brightness:.1f}, glare ratio {glare_ratio * 100:.1f}%). Avoid direct flash reflections on moist oral mucosa."
        )

    critical_failures = sum([not resolution_ok, not sharpness_ok, not not_too_dark])
    if critical_failures == 0 and not_too_bright and glare_ok:
        status = "Good"
        passed = True
    elif critical_failures == 0 and (not not_too_bright or not glare_ok):
        status = "Acceptable"
        passed = True
    else:
        status = "Insufficient"
        passed = False

    return {
        "passed": passed,
        "status": status,
        "metrics": {
            "width": width,
            "height": height,
            "blur_score": round(blur_score, 1),
            "mean_brightness": round(mean_brightness, 1),
            "glare_ratio": round(glare_ratio, 3),
            "blur_threshold": cfg["blur_threshold"],
            "darkness_threshold": cfg["darkness_threshold"],
            "brightness_threshold": cfg["brightness_threshold"],
            "min_dimension": cfg["min_dimension"]
        },
        "warnings": warnings,
        "disclaimer": "Quality thresholds are initial heuristic filters, not clinically validated cutoffs."
    }


def to_pil_image(image_input: Any) -> Image.Image:
    """Helper to convert any incoming image data into an EXIF-corrected PIL RGB Image."""
    if isinstance(image_input, (str, Path)):
        with Image.open(str(image_input)) as img:
            return ImageOps.exif_transpose(img).convert("RGB")
    elif isinstance(image_input, bytes):
        with Image.open(io.BytesIO(image_input)) as img:
            return ImageOps.exif_transpose(img).convert("RGB")
    elif isinstance(image_input, Image.Image):
        return ImageOps.exif_transpose(image_input).convert("RGB")
    elif isinstance(image_input, np.ndarray):
        arr = image_input.copy()
        if arr.dtype != np.uint8:
            arr = np.clip(arr, 0, 255).astype(np.uint8)
        if arr.ndim == 2:
            arr = np.stack([arr] * 3, axis=-1)
        elif arr.shape[-1] == 4:
            arr = arr[:, :, :3]
        return Image.fromarray(arr).convert("RGB")
    raise ValueError(f"Unsupported image input type for quality assessment: {type(image_input)}")


class PredictionService:
    def __init__(self, default_model: str = "resnet"):
        self.active_model_name = os.environ.get("ACTIVE_MODEL", default_model).lower()
        self._loaded_models: Dict[str, Any] = {}
        self._class_maps: Dict[str, List[str]] = {}

    def set_active_model(self, model_name: str) -> Dict[str, Any]:
        cleaned = model_name.strip().lower()
        if "resnet" in cleaned:
            target = "resnet"
        elif "mobilenet" in cleaned:
            target = "mobilenet"
        else:
            target = cleaned

        self.active_model_name = target
        return {
            "status": "success",
            "active_model": target,
            "is_available": self.is_model_available(target)
        }

    def is_model_available(self, model_name: Optional[str] = None) -> bool:
        target = model_name or self.active_model_name
        model_path = Path(f"models/{target}/{target}_v1.keras")
        if model_path.exists():
            return True
        # Also check root models folder fallback
        alt_path = Path(f"models/{target}50_opmd.keras" if "resnet" in target else f"models/{target}v2_opmd.keras")
        return alt_path.exists()

    def get_model_info(self, model_name: Optional[str] = None) -> Dict[str, Any]:
        target = model_name or self.active_model_name
        meta_path = Path(f"models/{target}/metadata.json")
        is_avail = self.is_model_available(target)

        if meta_path.exists():
            try:
                with open(meta_path, "r") as f:
                    data = json.load(f)
                    data["is_available"] = is_avail
                    # Enforce accurate 5-class count in metadata
                    data["num_classes"] = len(CANONICAL_5_CLASSES)
                    data["class_names"] = CANONICAL_5_CLASSES
                    return data
            except Exception:
                pass

        arch_title = "ResNet50" if "resnet" in target else "MobileNetV2"
        return {
            "model_name": arch_title,
            "model_version": f"{target}_v1",
            "is_available": is_avail,
            "num_classes": 5,
            "class_names": CANONICAL_5_CLASSES,
            "status": "Available" if is_avail else "Selected model is not currently available."
        }

    def _get_or_load_model(self, model_name: str):
        if model_name in self._loaded_models:
            return self._loaded_models[model_name]

        model_path = Path(f"models/{model_name}/{model_name}_v1.keras")
        if not model_path.exists():
            alt_path = Path(f"models/{model_name}50_opmd.keras" if "resnet" in model_name else f"models/{model_name}v2_opmd.keras")
            if alt_path.exists():
                model_path = alt_path
            else:
                return None

        import tensorflow as tf
        model = tf.keras.models.load_model(str(model_path))
        self._loaded_models[model_name] = model

        # Strict 5-class mapping synchronization:
        # Load class_indices.json; if missing or invalid, strictly use CANONICAL_5_CLASSES.
        # NEVER use the 7-class list for this 5-class model.
        class_map_file = Path(f"models/{model_name}/class_indices.json")
        if not class_map_file.exists():
            class_map_file = Path("models/class_indices.json")

        loaded_classes = None
        if class_map_file.exists():
            try:
                with open(class_map_file, "r") as f:
                    cmap = json.load(f)
                    extracted = [cmap[str(i)] for i in range(len(cmap)) if str(i) in cmap or i in cmap]
                    # Validate that length matches model's output node count
                    output_nodes = model.output_shape[-1]
                    if len(extracted) == output_nodes:
                        loaded_classes = extracted
            except Exception as e:
                print(f"[PREDICTION SERVICE WARNING] Could not parse class_indices.json: {e}")

        if loaded_classes is None:
            # Safe canonical fallback for 5-class model
            output_nodes = model.output_shape[-1]
            if output_nodes == 5:
                loaded_classes = CANONICAL_5_CLASSES
            else:
                raise ValueError(
                    f"Model architecture has {output_nodes} outputs, but no valid matching class mapping could be loaded safely."
                )

        self._class_maps[model_name] = loaded_classes
        return model

    def predict(self, image_data: Any, model_name: Optional[str] = None) -> Dict[str, Any]:
        target_model_name = (model_name or self.active_model_name).lower()
        if "resnet" in target_model_name:
            target_model_name = "resnet"
        elif "mobilenet" in target_model_name:
            target_model_name = "mobilenet"

        # Check if model exists
        if not self.is_model_available(target_model_name):
            return {
                "success": False,
                "error": "Selected model is not currently available.",
                "available_models": {
                    "mobilenet": self.is_model_available("mobilenet"),
                    "resnet": self.is_model_available("resnet")
                }
            }

        try:
            model = self._get_or_load_model(target_model_name)
            if model is None:
                return {"success": False, "error": "Selected model is not currently available."}

            class_names = self._class_maps.get(target_model_name, CANONICAL_5_CLASSES)
            if len(class_names) != model.output_shape[-1]:
                return {
                    "success": False,
                    "error": f"Class mapping dimension mismatch: model expects {model.output_shape[-1]} classes, found {len(class_names)}."
                }

            # 1. Non-destructive Image Quality Assessment
            try:
                pil_img = to_pil_image(image_data)
                quality_report = assess_image_quality(pil_img)
            except Exception as q_err:
                quality_report = {
                    "passed": True,
                    "status": "Acceptable",
                    "metrics": {},
                    "warnings": [f"Image quality parser warning: {str(q_err)}"],
                    "disclaimer": "Quality checks bypassed due to format parser fallback."
                }

            # 2. Image Preprocessing (Strictly aligned with ResNet50 ImageNet BGR mean-centering)
            arr = load_and_preprocess_image(image_data, model_type=target_model_name)
            arr_batch = np.expand_dims(arr, axis=0)

            # 3. Model Inference
            raw_probs = model.predict(arr_batch, verbose=0)[0]
            raw_probs = np.array(raw_probs, dtype=np.float64)
            # Ensure probabilities sum to 1.0
            sum_p = np.sum(raw_probs)
            if sum_p > 0:
                raw_probs = raw_probs / sum_p

            pred_idx = int(np.argmax(raw_probs))
            top_candidate_finding = class_names[pred_idx]
            p_top1 = float(raw_probs[pred_idx])

            # 4. Uncertainty Quantification
            sorted_indices = np.argsort(raw_probs)[::-1]
            p_top2 = float(raw_probs[sorted_indices[1]]) if len(sorted_indices) > 1 else 0.0
            margin = p_top1 - p_top2

            # Normalized Shannon Entropy: H_n = - sum(p * ln(p)) / ln(K)
            num_k = len(raw_probs)
            eps = 1e-12
            entropy = float(-np.sum(raw_probs * np.log(raw_probs + eps)))
            max_entropy = np.log(num_k)
            normalized_entropy = float(entropy / max_entropy) if max_entropy > 0 else 0.0

            uncertainty_reasons = []
            if p_top1 < UNCERTAINTY_CONFIG["min_confidence_threshold"]:
                uncertainty_reasons.append(
                    f"Top candidate score ({p_top1 * 100:.1f}%) is below confidence threshold ({UNCERTAINTY_CONFIG['min_confidence_threshold'] * 100:.0f}%)."
                )
            if margin < UNCERTAINTY_CONFIG["min_margin_threshold"]:
                uncertainty_reasons.append(
                    f"Narrow diagnostic margin between top findings ({margin * 100:.1f}% vs threshold {UNCERTAINTY_CONFIG['min_margin_threshold'] * 100:.0f}%)."
                )
            if normalized_entropy > UNCERTAINTY_CONFIG["max_entropy_threshold"]:
                uncertainty_reasons.append(
                    f"High prediction entropy across categories (H_n = {normalized_entropy:.2f} vs threshold {UNCERTAINTY_CONFIG['max_entropy_threshold']:.2f})."
                )
            if not quality_report["passed"]:
                uncertainty_reasons.append(
                    f"Image quality issue detected: {'; '.join(quality_report['warnings'])}"
                )

            is_indeterminate = len(uncertainty_reasons) > 0

            # 5. Top-3 Differential Candidate Classes
            top3_candidates = []
            for rank, idx in enumerate(sorted_indices[:3]):
                c_name = class_names[idx]
                top3_candidates.append({
                    "rank": rank + 1,
                    "condition": c_name,
                    "code": CODE_MAP.get(c_name, f"C{idx+1}"),
                    "relative_score": round(float(raw_probs[idx] * 100), 2),
                    "risk": RISK_MAP.get(c_name, "moderate")
                })

            # 6. Complete Probability Distribution (backward-compatible)
            probabilities = []
            for idx, c in enumerate(class_names):
                pct = float(raw_probs[idx] * 100)
                probabilities.append({
                    "condition": c,
                    "code": CODE_MAP.get(c, f"C{idx+1}"),
                    "percentage": round(pct, 2),
                    "relative_score": round(pct, 2),
                    "risk": RISK_MAP.get(c, "moderate")
                })

            # 7. Grad-CAM Spatial Attention & Peak Centroid Localization
            from ml.gradcam import generate_gradcam_heatmap, generate_gradcam_rgba_overlay
            heatmap, grad_err = generate_gradcam_heatmap(model, arr_batch, pred_index=pred_idx)

            gradcam_region = {"x": 50, "y": 50, "radius": 25, "intensity": 0.85}
            gradcam_heatmap_image = None
            if heatmap is not None and isinstance(heatmap, np.ndarray) and heatmap.size > 0:
                y_indices, x_indices = np.where(heatmap > 0.5)
                if len(x_indices) > 0 and len(y_indices) > 0:
                    gradcam_region = {
                        "x": round(float(np.mean(x_indices) / heatmap.shape[1] * 100), 1),
                        "y": round(float(np.mean(y_indices) / heatmap.shape[0] * 100), 1),
                        "radius": 25,
                        "intensity": round(float(np.max(heatmap)), 2)
                    }
                # Generate true 2D Grad-CAM RGBA overlay for pixel-aligned visualization
                gradcam_heatmap_image = generate_gradcam_rgba_overlay(heatmap, target_size=(224, 224))

            # 8. Determine Displayed Prediction & Clinical Action
            if is_indeterminate:
                # Suppress single-class certainty when uncertainty criteria are met
                predicted_class = "Indeterminate / Equivocal"
                confidence = round(p_top1 * 100, 2)
                rec_action = "Comprehensive Specialist Biopsy & Clinical Correlation Mandatory"
            else:
                predicted_class = top_candidate_finding
                confidence = round(p_top1 * 100, 2)
                if "Normal" in predicted_class:
                    rec_action = "Routine Monitoring"
                elif "Carcinoma" in predicted_class or "Cancer" in predicted_class or "OCA" in predicted_class:
                    rec_action = "Urgent Biopsy & Oncologic Referral"
                elif "Leukoplakia" in predicted_class or "Fibrosis" in predicted_class or "OSMF" in predicted_class:
                    rec_action = "Specialist Biopsy Recommended"
                else:
                    rec_action = "2-Week Clinical Followup"

            meta = self.get_model_info(target_model_name)

            return {
                "success": True,
                "case_id": f"LPX-{datetime.datetime.now().strftime('%Y%m%d%H%M%S')}",
                "timestamp": datetime.datetime.now().isoformat(),
                "model_name": meta.get("model_name", target_model_name.upper()),
                "model_version": meta.get("model_version", f"{target_model_name}_v1"),
                "predicted_class": predicted_class,
                "top_candidate_finding": top_candidate_finding,
                "confidence": confidence,
                "probabilities": probabilities,
                "top3_candidates": top3_candidates,
                "is_indeterminate": is_indeterminate,
                "uncertainty_reasons": uncertainty_reasons,
                "entropy": round(normalized_entropy, 4),
                "confidence_margin": round(margin * 100, 2),
                "image_quality": quality_report,
                "gradcam_region": gradcam_region,
                "gradcam_heatmap_image": gradcam_heatmap_image,
                "recommended_action": rec_action,
                "gradcam_status": "generated" if heatmap is not None else (grad_err or "AI attention visualization unavailable for the current model."),
                "score_disclaimer": SCORE_CALIBRATION_DISCLAIMER
            }

        except Exception as e:
            return {
                "success": False,
                "error": f"Prediction error: {str(e)}"
            }


# Singleton instance
prediction_service = PredictionService()
