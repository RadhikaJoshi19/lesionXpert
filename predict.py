#!/usr/bin/env python3
"""
LesionXpert AI - Single-Image CLI Diagnostic Prediction Tool
Usage:
    python predict.py "path/to/image.jpg" --model mobilenet
    python predict.py "path/to/image.jpg" --model resnet
"""

import os
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
import sys
import json
import argparse
from pathlib import Path

# Ensure project root is in sys.path
ROOT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT_DIR))

from app.services.prediction_service import prediction_service

def parse_args():
    parser = argparse.ArgumentParser(description="LesionXpert AI Single-Image Diagnostic Prediction")
    parser.add_argument("image_path", type=str, help="Path to clinical image file")
    parser.add_argument("--model", type=str, choices=["mobilenet", "resnet", "mobilenetv2", "resnet50"], default="resnet", help="Architecture to run")
    parser.add_argument("--json", action="store_true", help="Output raw JSON format")
    return parser.parse_args()

def run_prediction(image_path: str, model_name: str = "mobilenet", output_json: bool = False):
    if not os.path.exists(image_path):
        print(f"[ERROR] Image file not found: {image_path}")
        sys.exit(1)

    result = prediction_service.predict(image_path, model_name=model_name)

    if output_json:
        print(json.dumps(result, indent=2))
        return

    if not result.get("success"):
        print(f"\n[ERROR] {result.get('error', 'Prediction failed')}")
        if "available_models" in result:
            print(f"Available models status: {result['available_models']}")
        sys.exit(1)

    quality = result.get("image_quality", {})
    print("\n" + "="*55)
    print("LESIONXPERT AI - CLINICAL INFERENCE REPORT")
    print("="*55)
    print(f"Case ID:             {result.get('case_id')}")
    print(f"Timestamp:           {result.get('timestamp')}")
    print(f"Input Image:         {image_path}")
    print(f"Active Model:        {result.get('model_name')} ({result.get('model_version')})")
    print(f"Image Quality:       {quality.get('status', 'Unknown')} (Blur={quality.get('metrics', {}).get('blur_score', 'N/A')}, Mean Brightness={quality.get('metrics', {}).get('mean_brightness', 'N/A')})")
    if quality.get("warnings"):
        for w in quality["warnings"]:
            print(f"  [QUALITY WARNING] {w}")
    print(f"Predicted Diagnosis: {result.get('predicted_class')}")
    if result.get("is_indeterminate"):
        print(f"Diagnostic Status:   INDETERMINATE / EQUIVOCAL")
        print(f"Top Finding:         {result.get('top_candidate_finding')}")
        for r in result.get("uncertainty_reasons", []):
            print(f"  [UNCERTAINTY]      {r}")
    print(f"Relative Score:      {result.get('confidence')}% (Non-calibrated relative score)")
    print(f"Recommended Action:  {result.get('recommended_action')}")
    print(f"Grad-CAM Status:     {result.get('gradcam_status')}")
    
    print("\nTop Differential Candidates (Relative Model Scores):")
    print("-" * 55)
    for c in result.get("top3_candidates", []):
        bar = "#" * int(c['relative_score'] / 5)
        print(f"  #{c['rank']} {c['condition']:<30} [{c['code']:<4}]: {c['relative_score']:>6.2f}%  {bar}")

    print("\nComplete 5-Class Alignment Distribution:")
    print("-" * 55)
    for p in result.get("probabilities", []):
        bar = "#" * int(p['percentage'] / 5)
        print(f"  {p['condition']:<32} [{p['code']:<4}]: {p['percentage']:>6.2f}%  {bar}")
    print("-" * 55)
    print(f"Notice: {result.get('score_disclaimer', '')}")
    print("="*55 + "\n")

if __name__ == "__main__":
    args = parse_args()
    run_prediction(args.image_path, model_name=args.model, output_json=args.json)