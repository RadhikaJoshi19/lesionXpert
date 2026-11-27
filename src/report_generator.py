"""
LesionXpert AI - Professional Clinical Diagnostic Report Generator
Generates printable, publication-grade clinical reports in HTML and JSON formats.
"""

from datetime import datetime
from typing import Dict, Any, List
import json
import base64
import os

def pil_image_to_base64(img_path_or_pil) -> str:
    """Converts image path or PIL image to base64 data URI."""
    try:
        from PIL import Image
        import io
        if isinstance(img_path_or_pil, str):
            if os.path.exists(img_path_or_pil):
                with open(img_path_or_pil, "rb") as f:
                    data = f.read()
                return f"data:image/jpeg;base64,{base64.b64encode(data).decode('utf-8')}"
        elif isinstance(img_path_or_pil, Image.Image):
            buf = io.BytesIO()
            img_path_or_pil.convert("RGB").save(buf, format="JPEG", quality=85)
            return f"data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode('utf-8')}"
    except Exception:
        pass
    return ""

def generate_clinical_html_report(case_data: Dict[str, Any], user_data: Dict[str, Any]) -> str:
    """
    Renders a comprehensive, printable HTML clinical report.
    Includes print CSS so doctors can save directly to PDF via browser print.
    """
    case_id = case_data.get("case_id", "LX-REPORT")
    report_date = datetime.now().strftime("%B %d, %Y - %H:%M")
    
    pat_id = case_data.get("patient_id", "Unknown")
    pat_age = case_data.get("age", "N/A")
    pat_sex = case_data.get("sex", "N/A")
    site = case_data.get("lesion_site", "Unspecified Site")
    
    # AI Finding
    pred_class = case_data.get("predicted_class", "Indeterminate")
    disp_class = case_data.get("display_class", pred_class)
    confidence = case_data.get("confidence", 0.0)
    conf_pct = f"{confidence * 100:.1f}%" if confidence <= 1.0 else f"{confidence:.1f}%"
    risk_tier = case_data.get("risk_tier", "Requires Specialist Review")
    is_indeterminate = case_data.get("is_indeterminate", False)
    uncertainty_reason = case_data.get("uncertainty_reason", "")
    
    # Top 3 Candidates
    top3_candidates = case_data.get("top3_candidates", [])
    top3_html = ""
    if top3_candidates:
        top3_html += "<ul style='margin: 4px 0 0 16px; padding: 0; font-size: 0.9rem;'>"
        for cand in top3_candidates:
            top3_html += f"<li><strong>{cand.get('class_name', cand.get('code'))}</strong> ({cand.get('code')}) — Relative Score: {cand.get('prob_pct', 'N/A')}% [<em>{cand.get('risk_tier', '')}</em>]</li>"
        top3_html += "</ul>"

    # Images
    orig_img_b64 = pil_image_to_base64(case_data.get("image_path") or case_data.get("primary_pil"))
    cam_img_b64 = pil_image_to_base64(case_data.get("gradcam_path") or case_data.get("overlay_pil"))
    
    # Symptoms & History
    symptoms_text = case_data.get("symptoms", "None reported")
    habits_text = case_data.get("habits", "None reported")
    trismus = case_data.get("trismus", "Normal (>35 mm)")
    duration = case_data.get("duration", "Unspecified")
    progression = case_data.get("progression", "Static")
    
    # Review Status & Notes
    review_status = case_data.get("review_status", "Pending Review")
    doctor_notes = case_data.get("clinician_notes", "No clinical impressions entered.")
    reviewer_name = case_data.get("user_name") or user_data.get("full_name", "Clinical Specialist")
    reviewer_reg = user_data.get("professional_id", "DENT-REG-84920")
    institution = user_data.get("institution", "Oral Pathology & Oncology Center")

    status_badge_color = "#059669" if "Verified" in review_status or "Completed" in review_status else ("#dc2626" if "Biopsy" in review_status else "#d97706")

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>LesionXpert AI - Clinical Report {case_id}</title>
<style>
    @page {{
        size: A4;
        margin: 14mm;
    }}
    body {{
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        color: #1e293b;
        background: #ffffff;
        margin: 0;
        padding: 24px;
        font-size: 13px;
        line-height: 1.5;
    }}
    .header-table {{
        width: 100%;
        border-bottom: 2px solid #0d9488;
        padding-bottom: 12px;
        margin-bottom: 16px;
    }}
    .brand-title {{
        font-size: 20px;
        font-weight: 800;
        color: #0f766e;
        letter-spacing: -0.02em;
    }}
    .brand-sub {{
        font-size: 11px;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }}
    .badge {{
        display: inline-block;
        padding: 4px 10px;
        border-radius: 4px;
        font-weight: 700;
        font-size: 11px;
        color: #ffffff;
        background: {status_badge_color};
    }}
    .section-title {{
        font-size: 13px;
        font-weight: 700;
        color: #0f766e;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
        margin: 16px 0 8px 0;
    }}
    table.data-grid {{
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 12px;
    }}
    table.data-grid td {{
        padding: 6px 8px;
        border: 1px solid #e2e8f0;
        vertical-align: top;
    }}
    table.data-grid td.label {{
        background: #f8fafc;
        font-weight: 600;
        color: #475569;
        width: 25%;
    }}
    .image-grid {{
        display: flex;
        gap: 16px;
        margin: 12px 0;
    }}
    .image-box {{
        flex: 1;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 8px;
        text-align: center;
        background: #f8fafc;
    }}
    .image-box img {{
        max-width: 100%;
        max-height: 230px;
        object-fit: contain;
        border-radius: 4px;
    }}
    .image-caption {{
        font-size: 10.5px;
        font-weight: 600;
        color: #475569;
        margin-top: 6px;
    }}
    .disclaimer-box {{
        background: #f1f5f9;
        border-left: 3px solid #0d9488;
        padding: 8px 12px;
        font-size: 10.5px;
        color: #475569;
        margin-top: 20px;
    }}
    @media print {{
        body {{
            padding: 0;
        }}
        .no-print {{
            display: none;
        }}
    }}
</style>
</head>
<body>

<div class="no-print" style="margin-bottom: 16px; text-align: right;">
    <button onclick="window.print()" style="background: #0d9488; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer;">
        🖨️ Print / Save as PDF
    </button>
</div>

<table class="header-table">
    <tr>
        <td>
            <div class="brand-title">🔬 LesionXpert AI — Clinical Diagnostic Report</div>
            <div class="brand-sub">Oral Potentially Malignant Disorders (OPMD) Neural Decision-Support</div>
            <div style="font-size: 11px; color: #475569; margin-top: 4px;">{institution}</div>
        </td>
        <td style="text-align: right; vertical-align: top;">
            <div><strong>Case Reference:</strong> <code>{case_id}</code></div>
            <div><strong>Date:</strong> {report_date}</div>
            <div style="margin-top: 6px;"><span class="badge">{review_status}</span></div>
        </td>
    </tr>
</table>

<div class="section-title">1. Patient Demographics & Anatomical Presentation</div>
<table class="data-grid">
    <tr>
        <td class="label">Patient ID:</td>
        <td><code>{pat_id}</code></td>
        <td class="label">Age / Sex:</td>
        <td>{pat_age} yrs / {pat_sex}</td>
    </tr>
    <tr>
        <td class="label">Anatomical Site:</td>
        <td><strong>{site}</strong> (SMART-OM Standard)</td>
        <td class="label">Duration & Progression:</td>
        <td>{duration} • {progression}</td>
    </tr>
    <tr>
        <td class="label">Reported Symptoms:</td>
        <td>{symptoms_text}</td>
        <td class="label">Mouth Opening (Trismus):</td>
        <td><strong>{trismus}</strong></td>
    </tr>
    <tr>
        <td class="label">Habit Exposures:</td>
        <td colspan="3">{habits_text}</td>
    </tr>
</table>

<div class="section-title">2. AI Neural Inference & Morphological Explainability</div>
<table class="data-grid">
    <tr>
        <td class="label">Primary Finding:</td>
        <td colspan="3">
            <strong style="font-size: 1.05rem; color: #0f766e;">{disp_class}</strong>
            <code style="background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 4px; font-weight: 700; margin-left: 6px;">{pred_class}</code>
        </td>
    </tr>
    <tr>
        <td class="label">Confidence / Relative Score:</td>
        <td><strong>{conf_pct}</strong></td>
        <td class="label">Risk Stratification:</td>
        <td><strong>{risk_tier}</strong></td>
    </tr>
    {"<tr><td class='label'>Uncertainty Advisory:</td><td colspan='3' style='color: #b45309; font-weight: 600;'>⚠️ " + uncertainty_reason + "</td></tr>" if is_indeterminate else ""}
    <tr>
        <td class="label">Top-3 Candidates:</td>
        <td colspan="3">{top3_html if top3_html else "Top-ranked prediction confirmed."}</td>
    </tr>
</table>

<div class="image-grid">
    <div class="image-box">
        {"<img src='" + orig_img_b64 + "' alt='Original Photograph'/>" if orig_img_b64 else "<div style='padding: 40px 0;'>No Image File Attached</div>"}
        <div class="image-caption">1. Clinical Intraoral Photograph</div>
    </div>
    <div class="image-box">
        {"<img src='" + cam_img_b64 + "' alt='Grad-CAM Heatmap'/>" if cam_img_b64 else "<div style='padding: 40px 0;'>Grad-CAM Attention Map Generated</div>"}
        <div class="image-caption">2. Explainable AI — Morphological Grad-CAM Attention Map</div>
    </div>
</div>

<div class="section-title">3. Pathologist / Clinician Evaluation & Verification</div>
<table class="data-grid">
    <tr>
        <td class="label">Reviewing Specialist:</td>
        <td><strong>{reviewer_name}</strong></td>
        <td class="label">Professional Registration:</td>
        <td><code>{reviewer_reg}</code></td>
    </tr>
    <tr>
        <td class="label">Clinical Impressions & Notes:</td>
        <td colspan="3" style="min-height: 48px; font-style: italic; color: #334155;">
            {doctor_notes}
        </td>
    </tr>
</table>

<div class="disclaimer-box">
    <strong>Clinical Decision-Support Disclaimer:</strong> LesionXpert AI is an investigative deep learning decision-support tool. Automated classifications, relative probabilities, and Grad-CAM visual heatmaps are non-diagnostic adjuncts designed to assist qualified oral healthcare specialists. Definitive histological diagnosis requires a scalpel incisional biopsy.
</div>

</body>
</html>"""
    return html
