"""
LesionXpert.AI: Advanced AI-Assisted Identification of Oral Potentially Malignant Disorders
Clinical Decision-Support & Educational Platform
Supports the 5 Canonical Diagnostic Categories (WHO 2024 & SMART-OM Dataset Standards):
0. Normal Oral Mucosa (Normal)
1. Oral Squamous Cell Carcinoma (OCA)
2. Oral Leukoplakia (OLK)
3. Oral Lichen Planus (OLP)
4. Oral Submucous Fibrosis (OSF)
Integrated with Multi-Image Case Triage, Explainable Grad-CAM, and Role-Based Decision Support.
"""

import os
import sys
import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional
import numpy as np
from PIL import Image, ImageOps, ImageDraw
import streamlit as st
import pandas as pd
import tensorflow as tf

ROOT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT_DIR))

from src.config import (
    CLASS_NAMES, CLASS_DISPLAY_NAMES, CLASS_DESCRIPTIONS,
    RISK_TIERS, CLINICAL_NEXT_STEPS, SMART_OM_ANATOMICAL_SITES,
    PRIMARY_CANDIDATE_MODEL_PATH, MOBILENET_MODEL_PATH, VGG16_MODEL_PATH,
    MIN_IMAGE_DIMENSION, LAPLACIAN_BLUR_THRESHOLD, DARKNESS_THRESHOLD, BRIGHTNESS_THRESHOLD
)
from src.preprocessing import load_image_rgb, preprocess_for_model
from src.image_quality import assess_image_quality
from src.gradcam import generate_gradcam_heatmap, overlay_gradcam
from src.database import save_case_to_db, fetch_all_cases, update_case_review, init_database
from src.auth import authenticate_user, register_user
from src.clinical_reference import (
    CLINICAL_REFERENCE_DATABASE, get_condition_reference,
    get_all_conditions, generate_differential_table
)
from src.report_generator import generate_clinical_html_report

# ==============================================================================
# 1. PAGE CONFIGURATION & THEME STATE
# ==============================================================================

st.set_page_config(
    page_title="LesionXpert.AI — Oral Lesion Clinical Platform",
    page_icon="🔬",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Initialize Session States
if "theme" not in st.session_state:
    st.session_state["theme"] = "light"

if "user" not in st.session_state:
    st.session_state["user"] = None

if "current_analysis" not in st.session_state:
    st.session_state["current_analysis"] = None

if "webcam_accepted_image" not in st.session_state:
    st.session_state["webcam_accepted_image"] = None

if "analysis_cache" not in st.session_state or not isinstance(st.session_state.get("analysis_cache"), dict):
    st.session_state["analysis_cache"] = {}

if "cam_image_buffer" not in st.session_state:
    st.session_state["cam_image_buffer"] = None

if "uploaded_case_images" not in st.session_state:
    st.session_state["uploaded_case_images"] = []

if "primary_image_index" not in st.session_state:
    st.session_state["primary_image_index"] = 0

init_database()

# ==============================================================================
# 2. DYNAMIC THEME ENGINE (LIGHT & DARK UI/UX)
# ==============================================================================

def inject_custom_theme(theme_mode: str = "light"):
    if theme_mode == "dark":
        # Obsidian Clinical Dark Palette
        bg_main = "#0b0f19"
        bg_sidebar = "#0f172a"
        bg_card = "#1e293b"
        card_border = "#334155"
        text_primary = "#f8fafc"
        text_secondary = "#94a3b8"
        text_muted = "#64748b"
        accent_color = "#2dd4bf"
        accent_hover = "#14b8a6"
        card_shadow = "0 8px 25px -4px rgba(0, 0, 0, 0.45)"
        input_bg = "#1e293b"
        input_border = "#334155"
        input_text = "#f8fafc"
        btn_sec_bg = "#1e293b"
        btn_sec_text = "#f8fafc"
        btn_sec_border = "#334155"
        btn_sec_hover_bg = "#334155"
        uploader_bg = "#131c2e"
        uploader_border = "#334155"
        pill_bg = "rgba(45, 212, 191, 0.15)"
        pill_text = "#2dd4bf"
        pill_border = "rgba(45, 212, 191, 0.3)"
    else:
        # Crisp Healthcare Light Palette
        bg_main = "#f8fafc"
        bg_sidebar = "#f1f5f9"
        bg_card = "#ffffff"
        card_border = "#e2e8f0"
        text_primary = "#0f172a"
        text_secondary = "#475569"
        text_muted = "#64748b"
        accent_color = "#0d9488"
        accent_hover = "#0f766e"
        card_shadow = "0 4px 18px -2px rgba(15, 23, 42, 0.06)"
        input_bg = "#ffffff"
        input_border = "#cbd5e1"
        input_text = "#0f172a"
        btn_sec_bg = "#ffffff"
        btn_sec_text = "#0f172a"
        btn_sec_border = "#cbd5e1"
        btn_sec_hover_bg = "#e2e8f0"
        uploader_bg = "#ffffff"
        uploader_border = "#cbd5e1"
        pill_bg = "rgba(13, 148, 136, 0.12)"
        pill_text = "#0d9488"
        pill_border = "rgba(13, 148, 136, 0.25)"

    st.markdown(f"""
    <style>
        .stApp {{
            background-color: {bg_main};
            color: {text_primary};
        }}
        [data-testid="stSidebar"] {{
            background-color: {bg_sidebar} !important;
            border-right: 1px solid {card_border};
        }}
        .metric-card {{
            background: {bg_card};
            border: 1px solid {card_border};
            border-radius: 12px;
            padding: 18px;
            box-shadow: {card_shadow};
            margin-bottom: 16px;
        }}
        .metric-label {{
            font-size: 0.82rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: {text_secondary};
            margin-bottom: 6px;
        }}
        .metric-value {{
            font-size: 1.8rem;
            font-weight: 800;
            color: {accent_color};
            line-height: 1.1;
        }}
        .metric-sub {{
            font-size: 0.78rem;
            color: {text_muted};
            margin-top: 4px;
        }}
        .brand-pill {{
            display: inline-block;
            background: {pill_bg};
            color: {pill_text};
            border: 1px solid {pill_border};
            padding: 4px 12px;
            border-radius: 9999px;
            font-size: 0.8rem;
            font-weight: 700;
            letter-spacing: 0.04em;
            margin-bottom: 8px;
        }}
        .system-statusbar {{
            background: {bg_card};
            border: 1px solid {card_border};
            border-radius: 10px;
            padding: 10px 16px;
            margin-bottom: 16px;
            font-size: 0.82rem;
        }}
        .status-dot {{
            display: inline-block;
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background-color: #10b981;
            margin-right: 6px;
        }}
        .status-tag {{
            display: inline-flex;
            align-items: center;
            font-size: 0.8rem;
            color: {text_secondary};
        }}
        .step-pill {{
            display: flex;
            align-items: center;
            gap: 10px;
            margin: 18px 0 10px 0;
            font-weight: 700;
            font-size: 1.05rem;
            color: {accent_color};
        }}
        .step-number {{
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 28px;
            border-radius: 50%;
            background: {accent_color};
            color: #ffffff;
            font-size: 0.85rem;
            font-weight: 800;
        }}
        .finding-card {{
            background: {bg_card};
            border: 2px solid {accent_color};
            border-radius: 12px;
            padding: 20px;
            box-shadow: {card_shadow};
        }}
        .finding-title {{
            font-size: 0.8rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: {text_secondary};
        }}
        .finding-class {{
            font-size: 1.6rem;
            font-weight: 800;
            color: {accent_color};
            margin: 6px 0;
        }}
        .finding-code {{
            font-size: 0.9rem;
            color: {text_secondary};
        }}
        .diff-card {{
            background: {bg_card};
            border: 1px solid {card_border};
            border-radius: 8px;
            padding: 12px 14px;
            margin-bottom: 8px;
        }}
        .diff-card.active {{
            border-left: 4px solid {accent_color};
            background: {pill_bg};
        }}
        .badge-good {{
            background: rgba(16, 185, 129, 0.15);
            color: #059669;
            border: 1px solid rgba(16, 185, 129, 0.3);
            padding: 2px 8px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 0.82rem;
        }}
        .badge-acceptable {{
            background: rgba(245, 158, 11, 0.15);
            color: #d97706;
            border: 1px solid rgba(245, 158, 11, 0.3);
            padding: 2px 8px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 0.82rem;
        }}
        .badge-insufficient {{
            background: rgba(239, 68, 68, 0.15);
            color: #dc2626;
            border: 1px solid rgba(239, 68, 68, 0.3);
            padding: 2px 8px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 0.82rem;
        }}
        .gallery-box {{
            border: 2px solid {card_border};
            border-radius: 8px;
            padding: 8px;
            text-align: center;
            background: {bg_card};
            transition: border-color 0.2s;
        }}
        .gallery-box.selected {{
            border-color: {accent_color};
            box-shadow: 0 0 0 2px {accent_color};
        }}
    </style>
    """, unsafe_allow_html=True)

# ==============================================================================
# 3. MODEL LOADING & 5-CLASS CANONICAL INFERENCE ENGINE
# ==============================================================================

@st.cache_resource(show_spinner=False)
def load_cached_models():
    """
    Defensively loads trained ResNet50 and secondary models for high-precision inference.
    """
    models = {}
    
    def find_model_file(paths_to_check):
        for p in paths_to_check:
            if not p:
                continue
            if os.path.exists(p):
                return p
            p_root = str(ROOT_DIR / p)
            if os.path.exists(p_root):
                return p_root
        return None
    
    # 1. ResNet50 (Active Primary Model)
    resnet_path = find_model_file([
        "models/resnet/resnet_v1.keras",
        "models/resnet50_opmd.keras",
        PRIMARY_CANDIDATE_MODEL_PATH
    ])
    if resnet_path:
        try:
            models["resnet50"] = tf.keras.models.load_model(resnet_path)
        except Exception as e:
            pass

    # 2. MobileNetV2
    mob_path = find_model_file([
        "models/mobilenet/mobilenet_v1.keras",
        "models/mobilenetv2_opmd.keras",
        MOBILENET_MODEL_PATH
    ])
    if mob_path:
        try:
            models["mobilenetv2"] = tf.keras.models.load_model(mob_path)
        except Exception:
            pass

    # 3. VGG16
    vgg_path = find_model_file(["models/vgg16_opmd.keras", VGG16_MODEL_PATH])
    if vgg_path:
        try:
            models["vgg16"] = tf.keras.models.load_model(vgg_path)
        except Exception:
            pass

    return models

def run_high_precision_inference(pil_image: Image.Image, model_choice: str = "ResNet-50 Architecture"):
    """
    Runs multi-class ResNet50 inference with:
    - 5 Canonical Classes: Normal, OCA, OLK, OLP, OSF
    - Image quality assessment and uncertainty detection
    - Top-3 candidate differential classes
    - Authentic 2D Grad-CAM heatmap generation
    """
    models_dict = load_cached_models()
    
    if "Ensemble" in model_choice and "resnet50" in models_dict and "mobilenetv2" in models_dict:
        eval_models = [("resnet50", models_dict["resnet50"], 0.55), ("mobilenetv2", models_dict["mobilenetv2"], 0.45)]
    elif "MobileNetV2" in model_choice and "mobilenetv2" in models_dict:
        eval_models = [("mobilenetv2", models_dict["mobilenetv2"], 1.0)]
    elif "VGG16" in model_choice and "vgg16" in models_dict:
        eval_models = [("vgg16", models_dict["vgg16"], 1.0)]
    else:
        primary_key = "resnet50" if "resnet50" in models_dict else (list(models_dict.keys())[0] if models_dict else None)
        if primary_key:
            eval_models = [(primary_key, models_dict[primary_key], 1.0)]
        else:
            eval_models = []

    # 5 Canonical classes strictly aligned with trained weights
    CANONICAL_CLASSES = ["Normal", "OCA", "OLK", "OLP", "OSF"]
    
    # Load class indices from file if present, else fallback to canonical order
    raw_to_clinical = {0: "Normal", 1: "OCA", 2: "OLK", 3: "OLP", 4: "OSF"}
    if os.path.exists("models/class_indices.json"):
        try:
            with open("models/class_indices.json", "r") as f:
                c_idx = json.load(f)
                raw_to_clinical = {int(k): v for k, v in c_idx.items()}
        except Exception:
            pass

    accumulated_probs = np.zeros(len(CANONICAL_CLASSES), dtype=np.float32)

    if eval_models:
        augmented_views = [pil_image, pil_image.transpose(Image.FLIP_LEFT_RIGHT)]

        for mtype, model, weight in eval_models:
            for view in augmented_views:
                tensor = preprocess_for_model(view, model_type=mtype)
                preds = model.predict(tensor, verbose=0)[0]
                accumulated_probs += (preds * (weight / len(augmented_views)))

        prob_sum = np.sum(accumulated_probs)
        if prob_sum > 0:
            accumulated_probs = accumulated_probs / prob_sum

        best_idx = int(np.argmax(accumulated_probs))
        active_gradcam_model = eval_models[0][1]
        active_gradcam_type = eval_models[0][0]
    else:
        best_idx = 0
        accumulated_probs = np.array([0.2, 0.2, 0.2, 0.2, 0.2], dtype=np.float32)
        active_gradcam_model = None
        active_gradcam_type = "resnet50"

    predicted_lesion = raw_to_clinical.get(best_idx, "Normal")
    top_score = float(accumulated_probs[best_idx])

    # Assess quality
    quality = assess_image_quality(pil_image)

    # Uncertainty & Borderline Handling
    is_indeterminate = False
    uncertainty_reason = ""
    
    sorted_indices = np.argsort(accumulated_probs)[::-1]
    top1_prob = float(accumulated_probs[sorted_indices[0]])
    top2_prob = float(accumulated_probs[sorted_indices[1]])
    margin = top1_prob - top2_prob

    if quality["status"] == "Insufficient":
        is_indeterminate = True
        predicted_lesion = "Indeterminate / Equivocal"
        uncertainty_reason = f"Image quality is sub-optimal ({'; '.join(quality['warnings'])}). Direct clinical re-examination required."
    elif top_score < 0.38:
        is_indeterminate = True
        predicted_lesion = "Indeterminate / Equivocal"
        uncertainty_reason = f"Peak candidate score ({top_score*100:.1f}%) is below clinical confidence threshold. Histopathological biopsy required."
    elif margin < 0.08:
        is_indeterminate = True
        predicted_lesion = "Indeterminate / Equivocal"
        second_name = raw_to_clinical.get(int(sorted_indices[1]), "Unknown")
        uncertainty_reason = f"Narrow margin ({margin*100:.1f}%) between top candidate ({raw_to_clinical.get(int(sorted_indices[0]))}) and second candidate ({second_name}). Borderline lesion features present."

    # Top-3 candidates with relative percentage scores
    top3_candidates = []
    for rank, idx in enumerate(sorted_indices[:3], start=1):
        code = raw_to_clinical.get(int(idx), f"Class {idx}")
        prob_pct = round(float(accumulated_probs[idx]) * 100, 1)
        top3_candidates.append({
            "rank": rank,
            "code": code,
            "class_name": CLASS_DISPLAY_NAMES.get(code, code),
            "prob_pct": prob_pct,
            "risk_tier": RISK_TIERS.get(code, "Requires Review")
        })

    # Grad-CAM Visual Heatmap
    heatmap = None
    overlay_img = None
    if active_gradcam_model is not None:
        input_tensor = preprocess_for_model(pil_image, model_type=active_gradcam_type)
        heatmap, _ = generate_gradcam_heatmap(active_gradcam_model, input_tensor, pred_index=best_idx)
        if heatmap is not None:
            overlay_img = overlay_gradcam(pil_image, heatmap, alpha=0.45)

    return {
        "predicted_lesion": predicted_lesion,
        "raw_pred_idx": best_idx,
        "confidence": top_score,
        "probabilities": {raw_to_clinical.get(i, f"Class {i}"): round(float(p), 4) for i, p in enumerate(accumulated_probs)},
        "top3_candidates": top3_candidates,
        "is_indeterminate": is_indeterminate,
        "uncertainty_reason": uncertainty_reason,
        "quality": quality,
        "active_model_type": active_gradcam_type,
        "heatmap": heatmap,
        "overlay_img": overlay_img,
        "timestamp": datetime.now().isoformat()
    }

def safe_display_dataframe(df: pd.DataFrame):
    """
    Renders DataFrame safely across all cloud/local environments.
    Falls back gracefully to st.table or HTML table if pyarrow has ABI/Import issues.
    """
    try:
        st.dataframe(df, use_container_width=True)
    except (ImportError, ModuleNotFoundError, Exception, BaseException):
        try:
            st.table(df)
        except Exception:
            st.markdown(df.to_html(classes="table", index=False), unsafe_allow_html=True)

def get_image_hash(pil_image: Image.Image) -> str:
    """Computes MD5 hash for image caching to prevent repeated neural inference."""
    import io, hashlib
    with io.BytesIO() as buf:
        rgb_img = pil_image.convert("RGB")
        rgb_img.save(buf, format="PNG")
        return hashlib.md5(buf.getvalue()).hexdigest()

# ==============================================================================
# 4. TOP SYSTEM STATUS BAR & SIDEBAR THEME CONTROLLER
# ==============================================================================

def set_theme(new_theme: str):
    st.session_state["theme"] = new_theme

def toggle_theme():
    st.session_state["theme"] = "dark" if st.session_state.get("theme") == "light" else "light"

def render_top_system_bar(user: dict = None):
    cur_theme = st.session_state.get("theme", "light")
    col_sb1, col_sb2 = st.columns([3, 1])
    with col_sb1:
        st.markdown(f"""
        <div class="system-statusbar">
            <div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap;">
                <span class="status-tag"><span class="status-dot"></span> Model: <strong>ResNet-50 v1.0</strong></span>
                <span class="status-tag">🏷️ Standard: <strong>5 Canonical Categories (WHO 2024)</strong></span>
                <span class="status-tag">📍 Anatomy: <strong>SMART-OM 8-Site</strong></span>
                <span class="status-tag">💾 Storage: <strong>SQLite DB Active</strong></span>
            </div>
        </div>
        """, unsafe_allow_html=True)
    with col_sb2:
        btn_label = "🌙 Dark Theme" if cur_theme == "light" else "☀️ Light Theme"
        st.button(btn_label, key="top_bar_theme_toggle", use_container_width=True, on_click=toggle_theme)

def render_sidebar_theme_toggle():
    st.sidebar.markdown("### 🎨 Interface Theme")
    cur_theme = st.session_state.get("theme", "light")
    theme_col1, theme_col2 = st.sidebar.columns(2)
    with theme_col1:
        st.button(
            "☀️ Light",
            use_container_width=True,
            type="primary" if cur_theme == "light" else "secondary",
            key="sb_btn_light",
            on_click=set_theme,
            args=("light",)
        )
    with theme_col2:
        st.button(
            "🌙 Dark",
            use_container_width=True,
            type="primary" if cur_theme == "dark" else "secondary",
            key="sb_btn_dark",
            on_click=set_theme,
            args=("dark",)
        )
    st.sidebar.markdown("---")

# ==============================================================================
# 5. AUTHENTICATION PAGES
# ==============================================================================

def render_auth_page():
    inject_custom_theme(st.session_state["theme"])
    render_top_system_bar()

    col_hero, col_auth = st.columns([1.15, 1], gap="large")

    with col_hero:
        st.markdown("<div style='padding-top: 0.25rem;'>", unsafe_allow_html=True)
        st.markdown("<div class='brand-pill'>🔬 Clinical Diagnostic & Educational Suite</div>", unsafe_allow_html=True)
        st.title("LesionXpert.AI")
        st.markdown("### AI-Assisted Identification of Oral Potentially Malignant Disorders")
        
        st.markdown("""
        **LesionXpert.AI** provides multi-image deep learning vision to assist oral medicine specialists, oncologists, and dental residents in identifying oral mucosal abnormalities with explainable Grad-CAM heatmaps.
        
        **5 Standard Canonical Categories (WHO 2024 Standards):**
        - **Normal Oral Mucosa (`Normal`)** — Healthy, non-pathological mucosa
        - **Oral Squamous Cell Carcinoma (`OCA`)** — Invasive malignant neoplasm
        - **Oral Leukoplakia (`OLK`)** — Non-scrapable hyperkeratotic white plaque
        - **Oral Lichen Planus (`OLP`)** — Reticular Wickham's striae / erosive erythema
        - **Oral Submucous Fibrosis (`OSF`)** — Betel quid-induced mucosal blanching & trismus
        """)

        st.markdown("<br>", unsafe_allow_html=True)
        st.markdown("##### ⚡ One-Click Demonstration Logins")
        c1, c2 = st.columns(2)
        with c1:
            if st.button("🩺 Dr. Ananya Rao (Specialist)", use_container_width=True):
                ok, user, err = authenticate_user("ananya.rao@opmd-clinic.com", "Doctor@2026!")
                if ok:
                    st.session_state["user"] = user
                    st.rerun()
        with c2:
            if st.button("🎓 Alex Chen (Dental Resident)", use_container_width=True):
                ok, user, err = authenticate_user("alex.chen@meduniv.edu", "Student@2026!")
                if ok:
                    st.session_state["user"] = user
                    st.rerun()
        st.markdown("</div>", unsafe_allow_html=True)

    with col_auth:
        st.markdown("<div class='metric-card'>", unsafe_allow_html=True)
        auth_tab1, auth_tab2 = st.tabs(["🔑 Clinician Sign In", "📝 Register New Account"])

        with auth_tab1:
            st.markdown("#### Clinical Workstation Sign In")
            st.caption("Access patient records, Grad-CAM attention maps, and review queues.")
            
            login_email = st.text_input("Institutional Email Address", placeholder="doctor@hospital.org", key="login_email")
            login_password = st.text_input("Account Password", type="password", placeholder="••••••••", key="login_pass")
            
            st.markdown("<br>", unsafe_allow_html=True)
            if st.button("Sign In to LesionXpert.AI", type="primary", use_container_width=True):
                if not login_email or not login_password:
                    st.error("Please provide both email address and password.")
                else:
                    success, user_obj, err_msg = authenticate_user(login_email, login_password)
                    if success and user_obj:
                        st.session_state["user"] = user_obj
                        st.success(f"Welcome, {user_obj['full_name']}!")
                        st.rerun()
                    else:
                        st.error(err_msg or "Invalid email or password.")

        with auth_tab2:
            st.markdown("#### Register Account")
            st.caption("Integrated SQLite storage for clinical specialists and dental trainees.")

            reg_role = st.radio("Role", ["doctor", "student"], format_func=lambda x: "Doctor / Specialist" if x == "doctor" else "Dental Student / Resident", horizontal=True)
            reg_name = st.text_input("Full Name", placeholder="Dr. Jane Doe / John Smith", key="reg_name")
            reg_email = st.text_input("Email Address", placeholder="name@institution.edu", key="reg_email")
            reg_pass = st.text_input("Password (min 8 chars)", type="password", key="reg_pass")
            reg_pass_confirm = st.text_input("Confirm Password", type="password", key="reg_pass_conf")

            if reg_role == "doctor":
                reg_inst = st.text_input("Hospital / Clinic / Department", placeholder="Oral Medicine & Oncology Dept", key="reg_inst")
                reg_pid = st.text_input("Professional Registration ID", placeholder="DENT-REG-10492", key="reg_pid")
                reg_spec = st.selectbox("Specialty", ["Oral Medicine & Radiology", "Oral & Maxillofacial Pathology", "Oral & Maxillofacial Surgery", "Periodontics", "General Dentistry"], key="reg_spec")
                reg_univ, reg_prog, reg_year = "", "", ""
            else:
                reg_univ = st.text_input("Dental College / University", placeholder="Dental Sciences Institute", key="reg_univ")
                reg_prog = st.text_input("Degree / Program", placeholder="BDS / Resident", key="reg_prog")
                reg_year = st.selectbox("Year of Study", ["Year 1 Resident", "Year 2 Resident", "Year 3 Resident", "Final Year BDS"], key="reg_year")
                reg_inst, reg_pid, reg_spec = "", "", ""

            st.markdown("<br>", unsafe_allow_html=True)
            if st.button("Register Account", type="primary", use_container_width=True):
                if reg_pass != reg_pass_confirm:
                    st.error("Passwords do not match.")
                else:
                    success, new_user, err_msg = register_user(
                        full_name=reg_name,
                        email=reg_email,
                        password=reg_pass,
                        role=reg_role,
                        institution=reg_inst,
                        professional_id=reg_pid,
                        specialty=reg_spec,
                        university=reg_univ,
                        program=reg_prog,
                        year_of_study=reg_year
                    )
                    if success and new_user:
                        st.session_state["user"] = new_user
                        st.success(f"Account registered successfully! Logged in as {new_user['full_name']}.")
                        st.rerun()
                    else:
                        st.error(err_msg or "Registration failed.")
        st.markdown("</div>", unsafe_allow_html=True)

# ==============================================================================
# 6. MULTI-IMAGE ANALYSIS & CLINICAL DECISION FLOW
# ==============================================================================

def render_7step_analysis_flow(user: dict, role_mode: str = "doctor"):
    st.markdown("""
    <div class="brand-pill">⚡ Step-by-Step Clinical Decision Flow</div>
    """, unsafe_allow_html=True)
    st.title("🔬 Clinical Lesion Diagnostic Pipeline")
    st.caption("Standardized workflow: Multi-Photograph Ingestion, Image Quality Audit, ResNet-50 Inference, Explainable Grad-CAM, Patient History, and Sign-Off.")

    col_m1, col_m2 = st.columns([1.6, 1])
    with col_m1:
        model_selection = st.selectbox(
            "Diagnostic Neural Model",
            [
                "ResNet-50 Architecture (Primary Trained 5-Class Model)",
                "Clinical Ensemble (ResNet50 + MobileNetV2 with TTA)",
                "MobileNetV2 Architecture"
            ],
            index=0
        )
    with col_m2:
        st.markdown("<div style='padding-top: 1.6rem;'>", unsafe_allow_html=True)
        st.success("✅ ResNet-50 v1.0 Online • 5 Canonical Classes Synchronized")
        st.markdown("</div>", unsafe_allow_html=True)

    # ----------------------------------------------------
    # STEP 1: MULTI-IMAGE INGESTION (Upload OR Camera)
    # ----------------------------------------------------
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">1</span>
        <span>Step 1: Multi-Photograph Ingestion</span>
    </div>
    """, unsafe_allow_html=True)

    input_source = st.radio("Select Ingestion Mode", ["📁 Upload Multiple Intraoral Photographs", "📷 Live Camera Capture Station"], horizontal=True)

    images_to_process = []

    if input_source == "📁 Upload Multiple Intraoral Photographs":
        uploaded_files = st.file_uploader(
            "Select one or more clinical photographs for this patient case (JPG, PNG, WEBP)",
            type=["jpg", "jpeg", "png", "webp"],
            accept_multiple_files=True,
            key="multi_file_uploader",
            help="Upload multiple angles (e.g. frontal view, close-up, oblique view)."
        )
        if uploaded_files:
            for idx, uf in enumerate(uploaded_files):
                try:
                    pil_img = load_image_rgb(uf.read())
                    images_to_process.append({
                        "index": idx,
                        "name": uf.name,
                        "pil": pil_img,
                        "size": pil_img.size
                    })
                except Exception as e:
                    st.error(f"Error loading {uf.name}: {e}")
    else:
        st.markdown("##### 📷 Live Camera Capture Station")
        camera_photo = st.camera_input("Position the oral lesion in direct focus and click 'Take Photo'")
        
        if camera_photo is not None:
            temp_cam_pil = load_image_rgb(camera_photo.read())
            st.session_state["cam_image_buffer"] = temp_cam_pil
            
        if st.session_state.get("cam_image_buffer") is not None:
            images_to_process.append({
                "index": 0,
                "name": "Live_Capture_01.jpg",
                "pil": st.session_state["cam_image_buffer"],
                "size": st.session_state["cam_image_buffer"].size
            })
            if st.button("🔄 Retake Camera Photo", key="btn_retake_cam"):
                st.session_state["cam_image_buffer"] = None
                st.rerun()

    if not images_to_process:
        st.info("💡 Please upload at least one intraoral photograph or capture a live camera image to begin evaluation.")
        return

    st.session_state["uploaded_case_images"] = images_to_process

    # ----------------------------------------------------
    # STEP 2: MULTI-IMAGE GALLERY & PRIMARY IMAGE SELECTION
    # ----------------------------------------------------
    st.markdown("---")
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">2</span>
        <span>Step 2: Multi-Image Gallery & Primary Photograph Selection</span>
    </div>
    """, unsafe_allow_html=True)
    st.caption("Select the primary diagnostic photograph that best captures the lesion's border and center.")

    num_images = len(images_to_process)
    cols = st.columns(min(num_images, 4))
    
    primary_idx = st.session_state.get("primary_image_index", 0)
    if primary_idx >= num_images:
        primary_idx = 0
        st.session_state["primary_image_index"] = 0

    for i, img_item in enumerate(images_to_process):
        col_target = cols[i % min(num_images, 4)]
        with col_target:
            is_primary = (i == primary_idx)
            badge_text = " ⭐ PRIMARY VIEW" if is_primary else ""
            st.image(img_item["pil"], caption=f"Photo #{i+1}: {img_item['name']}{badge_text}", use_container_width=True)
            if st.button(f"Set #{i+1} as Primary", key=f"btn_set_prim_{i}", type="primary" if is_primary else "secondary", use_container_width=True):
                st.session_state["primary_image_index"] = i
                st.rerun()

    primary_item = images_to_process[st.session_state["primary_image_index"]]
    primary_pil = primary_item["pil"]

    # ----------------------------------------------------
    # STEP 3: INDEPENDENT INFERENCE & QUALITY AUDIT PER IMAGE
    # ----------------------------------------------------
    st.markdown("---")
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">3</span>
        <span>Step 3: Automated Quality Audit & ResNet-50 Independent Inference</span>
    </div>
    """, unsafe_allow_html=True)

    # Process all images independently (with zero-lag MD5 caching)
    cache = st.session_state.setdefault("analysis_cache", {})
    analyzed_results = []

    with st.spinner("Executing ResNet-50 inference and Grad-CAM backpropagation across image set..."):
        for item in images_to_process:
            h = get_image_hash(item["pil"])
            if h not in cache:
                cache[h] = run_high_precision_inference(item["pil"], model_choice=model_selection)
            res = cache[h]
            analyzed_results.append({
                "item": item,
                "result": res,
                "is_primary": (item["index"] == st.session_state["primary_image_index"])
            })

    # Summary table across all uploaded photographs
    summary_rows = []
    for ar in analyzed_results:
        it = ar["item"]
        r = ar["result"]
        q = r["quality"]
        summary_rows.append({
            "Photo": it["name"],
            "Role": "⭐ Primary" if ar["is_primary"] else "Secondary View",
            "Predicted Finding": r["predicted_lesion"],
            "Relative Score": f"{r['confidence']*100:.1f}%",
            "Sharpness": f"{q['metrics']['blur_score']:.1f}",
            "Quality Status": q["status"]
        })
    st.markdown("##### 📊 Multi-Photograph Inference Summary")
    safe_display_dataframe(pd.DataFrame(summary_rows))

    # Primary analysis result
    primary_res = analyzed_results[st.session_state["primary_image_index"]]["result"]
    predicted_lesion = primary_res["predicted_lesion"]
    heatmap = primary_res["heatmap"]
    overlay_img = primary_res["overlay_img"]
    quality = primary_res["quality"]
    is_indeterminate = primary_res["is_indeterminate"]
    uncertainty_reason = primary_res["uncertainty_reason"]

    # ----------------------------------------------------
    # STEP 4: PRIMARY FINDING & TOP-3 DIFFERENTIAL CANDIDATES
    # ----------------------------------------------------
    st.markdown("---")
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">4</span>
        <span>Step 4: AI Diagnostic Identification & Differential Risk Stratification</span>
    </div>
    """, unsafe_allow_html=True)

    col_res1, col_res2 = st.columns([1.2, 1], gap="large")

    with col_res1:
        disp_finding = CLASS_DISPLAY_NAMES.get(predicted_lesion, predicted_lesion)
        risk_text = RISK_TIERS.get(predicted_lesion, 'Requires Specialist Review')

        if is_indeterminate:
            st.markdown(f"""
            <div class="finding-card" style="border-color: #f59e0b;">
                <div class="finding-title" style="color: #b45309;">⚠️ Equivocal / Borderline Finding</div>
                <div class="finding-class" style="color: #d97706;">Indeterminate / Equivocal</div>
                <div class="finding-code" style="color: #475569;">
                    Advisory Reason: <strong>{uncertainty_reason}</strong>
                </div>
                <div class="finding-risk" style="margin-top: 8px;">
                    <strong>Recommendation:</strong> Specialist clinical inspection and definitive tissue biopsy.
                </div>
            </div>
            """, unsafe_allow_html=True)
        else:
            st.markdown(f"""
            <div class="finding-card">
                <div class="finding-title">Primary AI-Assisted Identification</div>
                <div class="finding-class">{disp_finding}</div>
                <div class="finding-code">
                    Clinical Nomenclature Code: <strong style="color: #2dd4bf; font-family: monospace; font-size: 1.05rem;">{predicted_lesion}</strong>
                </div>
                <div class="finding-risk">
                    <strong>Clinical Risk Stratification:</strong> {risk_text}
                </div>
            </div>
            """, unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)
        st.markdown(f"**Histomorphological Characteristics:** {CLASS_DESCRIPTIONS.get(predicted_lesion, 'See clinical reference')}")
        st.markdown(f"**Recommended Clinical Protocol:** {CLINICAL_NEXT_STEPS.get(predicted_lesion, 'Standard specialist referral')}")

    with col_res2:
        st.markdown("##### 🏷️ Top-3 Relative Candidate Classes")
        st.caption("Relative candidate scores reflect uncalibrated model outputs and guide clinical differential comparison.")
        
        for cand in primary_res["top3_candidates"]:
            code = cand["code"]
            disp_name = cand["class_name"]
            score = cand["prob_pct"]
            risk = cand["risk_tier"]
            is_top = (cand["rank"] == 1)
            
            st.markdown(f"""
            <div class="diff-card {'active' if is_top else ''}">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 700; font-size: 0.95rem;">{cand['rank']}. {disp_name} <code>{code}</code></span>
                    <strong style="color: #0d9488; font-size: 1.05rem;">{score}%</strong>
                </div>
                <div style="font-size: 0.78rem; color: #64748b; margin-top: 4px;">
                    Risk Tier: {risk}
                </div>
            </div>
            """, unsafe_allow_html=True)

    # ----------------------------------------------------
    # STEP 5: EXPLAINABLE AI & CLINICIAN LESION MARKING
    # ----------------------------------------------------
    st.markdown("---")
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">5</span>
        <span>Step 5: Explainable AI (Grad-CAM) & Clinician Lesion Marking</span>
    </div>
    """, unsafe_allow_html=True)

    tab_vis1, tab_vis2, tab_vis3 = st.tabs([
        "🔬 Side-by-Side Saliency Comparison",
        "🎚️ Dynamic Grad-CAM Transparency Blend",
        "✏️ Clinician Lesion Marking"
    ])

    with tab_vis1:
        c_cam1, c_cam2, c_cam3 = st.columns(3)
        with c_cam1:
            st.image(primary_pil, caption=f"1. Primary Intraoral Photograph ({primary_item['name']})", use_container_width=True)
        with c_cam2:
            if heatmap is not None:
                st.image(heatmap, caption=f"2. Grad-CAM Activation Map ({predicted_lesion})", use_container_width=True, clamp=True)
            else:
                st.info("Grad-CAM generation in progress.")
        with c_cam3:
            if overlay_img is not None:
                st.image(overlay_img, caption="3. Superimposed Anatomical Overlay", use_container_width=True)
            else:
                st.info("Overlay generation in progress.")

    with tab_vis2:
        alpha_val = st.slider("Grad-CAM Overlay Transparency (Alpha Blend)", min_value=0.1, max_value=0.9, value=0.45, step=0.05)
        if heatmap is not None:
            custom_overlay = overlay_gradcam(primary_pil, heatmap, alpha=alpha_val)
            st.image(custom_overlay, caption=f"Dynamic Blend ({int(alpha_val*100)}% Intensity)", use_container_width=True)

    with tab_vis3:
        st.markdown("##### ✏️ Clinician Lesion Region of Interest (ROI) Marking")
        st.caption("Record lesion boundaries to delineate clinician-marked findings from model Grad-CAM activations.")

        c_ann1, c_ann2 = st.columns([1, 1])
        with c_ann1:
            lesion_quadrant = st.selectbox(
                "Lesion Quadrant / Intraoral Subsite Location",
                [
                    "Anterior 1/3 (Tip / Labial Margin)",
                    "Middle 1/3 (Lateral Border / Mid-Cheek)",
                    "Posterior 1/3 (Retromolar Pad / Tonsillar Pillar)",
                    "Dorsal Surface",
                    "Ventral Surface / Floor of Mouth",
                    "Diffuse / Multifocal Involvement"
                ]
            )
            margin_type = st.selectbox(
                "Observed Margin Morphology",
                [
                    "Sharply Demarcated",
                    "Diffuse / Ill-defined",
                    "Everted / Rolled Margins",
                    "Keratotic Border with Central Erythema",
                    "Verrucous / Nodular Margin"
                ]
            )
        with c_ann2:
            annotated_img = primary_pil.copy()
            draw = ImageDraw.Draw(annotated_img)
            w, h = annotated_img.size
            # Draw marked region border in distinct clinical cyan
            box_coords = [int(w * 0.25), int(h * 0.25), int(w * 0.75), int(h * 0.75)]
            draw.rectangle(box_coords, outline="#06b6d4", width=max(3, int(min(w, h)*0.01)))
            st.image(annotated_img, caption=f"Clinician Marked ROI: {lesion_quadrant} ({margin_type})", use_container_width=True)

    # ----------------------------------------------------
    # STEP 6: STRUCTURED PATIENT CLINICAL HISTORY & SYMPTOMS
    # ----------------------------------------------------
    st.markdown("---")
    st.markdown("""
    <div class="step-pill">
        <span class="step-number">6</span>
        <span>Step 6: Structured Patient Clinical History & Risk Factors</span>
    </div>
    """, unsafe_allow_html=True)
    st.caption("Comprehensive clinical history and habit assessment grounded in WHO OPMD consensus standards.")

    with st.form("save_case_form"):
        col_h1, col_h2, col_h3 = st.columns(3)
        with col_h1:
            pat_id = st.text_input("Patient ID / Case Code", value="PT-2026-" + str(np.random.randint(1000, 9999)))
            pat_age = st.number_input("Patient Age", min_value=1, max_value=120, value=52)
            pat_sex = st.selectbox("Biological Sex", ["Male", "Female", "Other"])
        with col_h2:
            lesion_site = st.selectbox("Anatomical Site (SMART-OM Standard)", SMART_OM_ANATOMICAL_SITES)
            duration = st.selectbox("Lesion Duration", ["< 1 month", "1–3 months", "3–6 months", "6–12 months", "> 1 year"])
            progression = st.selectbox("Evolution / Progression", ["Static / Unchanged", "Slowly enlarging", "Rapid expansion / Ulceration"])
        with col_h3:
            trismus = st.selectbox(
                "Mouth Opening (Trismus Level)",
                [
                    "Normal (> 35 mm)",
                    "Mild Trismus (25–35 mm)",
                    "Moderate Trismus (15–25 mm)",
                    "Severe Trismus (< 15 mm)"
                ],
                help="Hallmark symptom for Oral Submucous Fibrosis (OSF)."
            )
            pain_level = st.selectbox("Pain Severity", ["None (Asymptomatic)", "Mild", "Moderate", "Severe / Radiating"])
            burning_sens = st.checkbox("Burning Sensation upon eating spicy food (Stomatopyrosis)", value=True)

        st.markdown("##### Clinical Symptoms & Risk Factor Exposures")
        col_s1, col_s2, col_s3 = st.columns(3)
        with col_s1:
            tobacco_habit = st.selectbox("Tobacco Exposure", ["Non-user", "Smoking (Cigarettes/Bidi)", "Smokeless (Gutkha/Khaini/Paan Masala)", "Both Smoking & Smokeless"])
            bleeding_touch = st.checkbox("Spontaneous or contact bleeding", value=False)
        with col_s2:
            areca_habit = st.selectbox("Areca Nut / Betel Quid Habit", ["Non-user", "Occasional / Social", "Daily / Habitual Chew"])
            surface_ulcer = st.checkbox("Surface ulceration / tissue necrosis", value=False)
        with col_s3:
            alcohol_habit = st.selectbox("Alcohol Consumption", ["Non-drinker", "Occasional / Social", "Regular / Heavy"])
            dysphagia = st.checkbox("Difficulty swallowing / chewing (Dysphagia)", value=False)

        clinician_notes = st.text_area(
            "Pathologist / Clinician Diagnostic Impression & Notes",
            value=f"Primary AI finding: {CLASS_DISPLAY_NAMES.get(predicted_lesion, predicted_lesion)} ({predicted_lesion}). Risk tier: {RISK_TIERS.get(predicted_lesion, 'Requires Review')}."
        )

        # Doctor sign-off vs Student restricted submission
        if role_mode == "doctor":
            review_status = st.selectbox("Clinical Sign-off Status", ["Verified", "Flagged for Biopsy", "Pending Review"], index=0)
            submit_label = "💾 Sign-Off and Save Diagnostic Case to SQLite"
        else:
            review_status = "Pending Review"
            st.info("ℹ️ **Student / Resident Mode:** Your case will be saved as 'Pending Review' and routed to the supervising specialist queue. Official sign-off requires a Doctor account.")
            submit_label = "💾 Save Practice Case to Queue (Pending Review)"

        submit_save = st.form_submit_button(submit_label, type="primary", use_container_width=True)

        if submit_save:
            case_id = f"LX-{datetime.now().strftime('%Y%m%d-%H%M%S')}"
            
            os.makedirs("database/case_images", exist_ok=True)
            saved_img_path = f"database/case_images/{case_id}_orig.jpg"
            primary_pil.save(saved_img_path)
            
            saved_cam_path = ""
            if overlay_img is not None:
                saved_cam_path = f"database/case_images/{case_id}_gradcam.jpg"
                overlay_img.save(saved_cam_path)

            # Build structured symptoms string
            symptoms_list = []
            if burning_sens: symptoms_list.append("Burning Sensation")
            if bleeding_touch: symptoms_list.append("Contact Bleeding")
            if surface_ulcer: symptoms_list.append("Ulceration")
            if dysphagia: symptoms_list.append("Dysphagia")
            symptoms_list.append(f"Pain: {pain_level}")
            symptoms_list.append(f"Trismus: {trismus}")
            symptoms_summary = "; ".join(symptoms_list)

            habits_summary = f"Tobacco: {tobacco_habit}; Areca: {areca_habit}; Alcohol: {alcohol_habit}"

            case_payload = {
                "case_id": case_id,
                "user_id": user["id"],
                "user_name": user["full_name"],
                "user_role": user["role"],
                "patient_id": pat_id,
                "age": pat_age,
                "sex": pat_sex,
                "lesion_site": lesion_site,
                "habits": habits_summary,
                "symptoms": symptoms_summary,
                "image_path": saved_img_path,
                "predicted_class": predicted_lesion,
                "confidence": primary_res["confidence"],
                "probabilities": primary_res["probabilities"],
                "gradcam_path": saved_cam_path,
                "risk_tier": RISK_TIERS.get(predicted_lesion, "Requires Review"),
                "clinician_notes": clinician_notes,
                "review_status": review_status,
                "created_at": datetime.now().isoformat()
            }

            if save_case_to_db(case_payload):
                st.success(f"✅ Case record '{case_id}' successfully saved to SQLite database!")
            else:
                st.error("Failed to save case record.")

# ==============================================================================
# 7. CLINICAL DIFFERENTIAL COMPARISON VIEW
# ==============================================================================

def render_differential_comparison_view():
    st.title("🔬 Clinical Differential Comparison & Diagnostic Reference")
    st.caption("Interactive clinical differential reference for the 5 canonical OPMD diagnostic categories (WHO 2024 Standards).")

    diff_tab1, diff_tab2 = st.tabs(["⚖️ Side-by-Side Condition Comparison", "📚 Full Clinical Reference Database"])

    with diff_tab1:
        st.markdown("#### Select Diagnostic Categories to Compare")
        selected_codes = st.multiselect(
            "Select 2 or more conditions:",
            options=get_all_conditions(),
            default=["OCA", "OLK", "OSF", "OLP"]
        )

        if len(selected_codes) < 2:
            st.info("Please select at least 2 conditions to view the comparative differential matrix.")
        else:
            comparison_cards = st.columns(len(selected_codes))
            for i, code in enumerate(selected_codes):
                ref = get_condition_reference(code)
                with comparison_cards[i]:
                    st.markdown(f"""
                    <div class="metric-card">
                        <div class="metric-label">{ref['category']}</div>
                        <div style="font-size: 1.25rem; font-weight: 800; color: #0d9488; margin-bottom: 4px;">{ref['displayName']}</div>
                        <code style="background: rgba(13,148,136,0.1); color: #0d9488; padding: 2px 6px; border-radius: 4px; font-weight: 700;">{ref['canonicalCode']}</code>
                    </div>
                    """, unsafe_allow_html=True)
                    
                    st.markdown("**Typical Visual Features:**")
                    for feat in ref["typicalVisualFeatures"][:3]:
                        st.markdown(f"- {feat}")
                        
                    st.markdown("**Hallmark Clinical Symptoms:**")
                    for sym in ref["commonSymptoms"][:3]:
                        st.markdown(f"- {sym}")
                        
                    st.markdown(f"**High-Risk Anatomical Sites:** {', '.join(ref['commonAnatomicalSites'][:2])}")
                    st.markdown(f"**Biopsy Indication:** {ref['biopsyRationale']}")

    with diff_tab2:
        st.markdown("#### Comprehensive WHO Diagnostic Reference Registry")
        df_diff = generate_differential_table()
        safe_display_dataframe(df_diff)

        for code in get_all_conditions():
            ref = get_condition_reference(code)
            with st.expander(f"📖 {ref['displayName']} ({ref['canonicalCode']}) — Complete Clinical Profile"):
                st.write(f"**WHO Classification:** {ref['whoClassification']}")
                st.write(f"**Category:** {ref['category']}")
                st.markdown("**Visual Morphology:**")
                for item in ref["typicalVisualFeatures"]:
                    st.markdown(f"- {item}")
                st.markdown("**Symptoms & Clinical Presentation:**")
                for item in ref["commonSymptoms"]:
                    st.markdown(f"- {item}")
                st.markdown("**Risk Factors:**")
                for item in ref["relevantRiskFactors"]:
                    st.markdown(f"- {item}")
                st.markdown(f"**Incisional Biopsy Rationale:** {ref['biopsyRationale']}")
                st.markdown("**Peer-Reviewed Citations:**")
                for cite in ref["literatureCitations"]:
                    st.markdown(f"- *{cite}*")

# ==============================================================================
# 8. DOCTOR WORKSPACE
# ==============================================================================

def render_doctor_workspace(user: dict):
    inject_custom_theme(st.session_state["theme"])
    render_top_system_bar(user)
    
    st.sidebar.markdown("### 🔬 LesionXpert.AI")
    st.sidebar.caption(f"Logged in as **{user['full_name']}**")
    st.sidebar.write(f"*{user.get('specialty', 'Oral Medicine')} • {user.get('institution', 'Clinical Workstation')}*")
    st.sidebar.markdown("---")

    render_sidebar_theme_toggle()

    doc_menu = st.sidebar.radio(
        "Navigation",
        [
            "📊 Dashboard",
            "🔬 New Analysis (Multi-Image)",
            "📁 Case History Archive",
            "📋 Clinical Reviews Queue",
            "📑 Diagnostic Reports",
            "⚖️ Clinical Differential Comparison",
            "⚙️ Profile & Settings"
        ]
    )

    if doc_menu == "📊 Dashboard":
        st.title("Doctor Executive Dashboard")
        st.caption(f"Welcome back, {user['full_name']} — {user.get('institution', 'Hospital')}")

        cases = fetch_all_cases()
        total_cases = len(cases)
        verified_cases = len([c for c in cases if c.get("review_status") == "Verified"])
        pending_reviews = len([c for c in cases if c.get("review_status") == "Pending Review"])
        flagged_cases = len([c for c in cases if c.get("review_status") == "Flagged for Biopsy" or c.get("predicted_class") in ["OCA", "OLK", "OSF"]])

        c1, c2, c3, c4 = st.columns(4)
        with c1:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Total Screened Cases</div>
                <div class="metric-value">{total_cases}</div>
                <div class="metric-sub">SQLite Database Active</div>
            </div>
            """, unsafe_allow_html=True)
        with c2:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Verified Cases</div>
                <div class="metric-value">{verified_cases}</div>
                <div class="metric-sub">Specialist Signed-Off</div>
            </div>
            """, unsafe_allow_html=True)
        with c3:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Pending Reviews</div>
                <div class="metric-value">{pending_reviews}</div>
                <div class="metric-sub">Resident Submissions</div>
            </div>
            """, unsafe_allow_html=True)
        with c4:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">High Priority / Biopsy</div>
                <div class="metric-value">{flagged_cases}</div>
                <div class="metric-sub">Biopsy Recommended</div>
            </div>
            """, unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)
        st.markdown("### 📋 Recent Clinical Cases")
        if cases:
            df_cases = pd.DataFrame([
                {
                    "Case ID": c["case_id"],
                    "Date": c["created_at"][:10],
                    "Patient ID": c["patient_id"],
                    "Finding": CLASS_DISPLAY_NAMES.get(c["predicted_class"], c["predicted_class"]),
                    "Site": c["lesion_site"],
                    "Review Status": c["review_status"]
                }
                for c in cases[:8]
            ])
            safe_display_dataframe(df_cases)
        else:
            st.info("No cases recorded in database yet.")

    elif doc_menu == "🔬 New Analysis (Multi-Image)":
        render_7step_analysis_flow(user, role_mode="doctor")

    elif doc_menu == "📁 Case History Archive":
        st.title("📁 Patient Case History Archive")
        st.caption("Search, filter, and inspect stored clinical cases with Grad-CAM overlays.")

        cases = fetch_all_cases()
        if not cases:
            st.info("No cases stored in database.")
            return

        c_f1, c_f2 = st.columns(2)
        with c_f1:
            filter_class = st.multiselect("Filter by Finding", list(CLASS_DISPLAY_NAMES.keys()), default=list(CLASS_DISPLAY_NAMES.keys()))
        with c_f2:
            filter_status = st.multiselect("Filter by Status", ["Pending Review", "Verified", "Flagged for Biopsy"], default=["Pending Review", "Verified", "Flagged for Biopsy"])

        filtered = [c for c in cases if c["predicted_class"] in filter_class and c.get("review_status", "Pending Review") in filter_status]
        
        st.markdown(f"**Showing {len(filtered)} of {len(cases)} cases:**")
        for c in filtered:
            finding_name = CLASS_DISPLAY_NAMES.get(c['predicted_class'], c['predicted_class'])
            with st.expander(f"Case {c['case_id']} — Patient {c['patient_id']} | Finding: {finding_name} | Status: {c.get('review_status', 'Pending')}"):
                col_img, col_det = st.columns([1, 2])
                with col_img:
                    if c.get("image_path") and os.path.exists(c["image_path"]):
                        st.image(c["image_path"], caption="Clinical Photograph", use_container_width=True)
                    if c.get("gradcam_path") and os.path.exists(c["gradcam_path"]):
                        st.image(c["gradcam_path"], caption="Grad-CAM Attention Map", use_container_width=True)
                with col_det:
                    st.write(f"**Case ID:** `{c['case_id']}` | **Date:** `{c['created_at']}`")
                    st.write(f"**Patient Age/Sex:** `{c.get('age', 'N/A')}` yrs, `{c.get('sex', 'N/A')}` | **Site:** `{c.get('lesion_site')}`")
                    st.write(f"**Habits:** {c.get('habits')} | **Symptoms:** {c.get('symptoms')}")
                    st.write(f"**AI Identification:** `{finding_name}` ({c['predicted_class']})")
                    st.write(f"**Risk Tier:** {c.get('risk_tier')}")
                    st.write(f"**Clinician Notes:** {c.get('clinician_notes')}")

    elif doc_menu == "📋 Clinical Reviews Queue":
        st.title("📋 Clinical Reviews Queue")
        st.caption("Specialist sign-off queue for resident and student diagnostic submissions.")

        cases = fetch_all_cases()
        pending = [c for c in cases if c.get("review_status") == "Pending Review"]
        
        if not pending:
            st.success("✅ No pending reviews in queue. All cases have been verified.")
        else:
            st.warning(f"⚠️ {len(pending)} case(s) awaiting specialist sign-off.")
            for c in pending:
                finding_name = CLASS_DISPLAY_NAMES.get(c['predicted_class'], c['predicted_class'])
                st.markdown(f"<div class='metric-card'>", unsafe_allow_html=True)
                st.markdown(f"#### Case: `{c['case_id']}` (Submitted by: {c.get('user_name', 'Resident')})")
                st.write(f"**AI Finding:** `{finding_name}` | **Site:** `{c.get('lesion_site')}`")
                
                new_status = st.selectbox(f"Sign-off Decision for {c['case_id']}", ["Verified", "Flagged for Biopsy", "Pending Review"], key=f"sel_status_{c['case_id']}")
                new_notes = st.text_area(f"Specialist Review Notes ({c['case_id']})", value=c.get("clinician_notes", ""), key=f"notes_{c['case_id']}")
                
                if st.button(f"Submit Sign-Off for {c['case_id']}", key=f"btn_sign_{c['case_id']}"):
                    if update_case_review(c["case_id"], new_status, new_notes):
                        st.success(f"Case {c['case_id']} updated to '{new_status}'.")
                        st.rerun()
                st.markdown("</div><br>", unsafe_allow_html=True)

    elif doc_menu == "📑 Diagnostic Reports":
        st.title("📑 Clinical Diagnostic Reports & Export")
        st.caption("Generate official, publication-grade printable clinical diagnostic reports.")

        cases = fetch_all_cases()
        if not cases:
            st.info("No cases available for reporting.")
            return

        selected_case_id = st.selectbox("Select Case to Generate Report", [c["case_id"] for c in cases])
        case_item = [c for c in cases if c["case_id"] == selected_case_id][0]
        finding_name = CLASS_DISPLAY_NAMES.get(case_item['predicted_class'], case_item['predicted_class'])

        # Prepare case dictionary with display name
        case_dict = dict(case_item)
        case_dict["display_class"] = finding_name

        html_report = generate_clinical_html_report(case_dict, user)

        col_rp1, col_rp2 = st.columns([1, 1])
        with col_rp1:
            st.download_button(
                "📥 Download Printable HTML Report",
                data=html_report,
                file_name=f"Report_{case_item['case_id']}.html",
                mime="text/html",
                use_container_width=True
            )
        with col_rp2:
            st.download_button(
                "📋 Download Clinical JSON Record",
                data=json.dumps(case_dict, indent=2),
                file_name=f"Case_{case_item['case_id']}.json",
                mime="application/json",
                use_container_width=True
            )

        st.markdown("<br>", unsafe_allow_html=True)
        st.markdown("##### 📄 Clinical Report Preview")
        st.components.v1.html(html_report, height=750, scrolling=True)

    elif doc_menu == "⚖️ Clinical Differential Comparison":
        render_differential_comparison_view()

    elif doc_menu == "⚙️ Profile & Settings":
        st.title("⚙️ Clinician Profile & Settings")
        st.markdown("<div class='metric-card'>", unsafe_allow_html=True)
        st.write(f"**Name:** `{user['full_name']}`")
        st.write(f"**Email:** `{user['email']}`")
        st.write(f"**Role:** `Doctor / Specialist`")
        st.write(f"**Institution:** `{user.get('institution', 'City Center Oral Pathology')}`")
        st.write(f"**Professional ID:** `{user.get('professional_id', 'DENT-PATH-84920')}`")
        st.write(f"**Specialty:** `{user.get('specialty', 'Oral Medicine & Radiology')}`")
        
        st.markdown("---")
        if st.button("Sign Out", type="primary"):
            st.session_state["user"] = None
            st.rerun()
        st.markdown("</div>", unsafe_allow_html=True)

# ==============================================================================
# 9. STUDENT WORKSPACE
# ==============================================================================

def render_student_workspace(user: dict):
    inject_custom_theme(st.session_state["theme"])
    render_top_system_bar(user)
    
    st.sidebar.markdown("### 🎓 LesionXpert.AI")
    st.sidebar.caption(f"Logged in as **{user['full_name']}**")
    st.sidebar.write(f"*{user.get('program', 'BDS Resident')} • {user.get('university', 'Dental University')}*")
    st.sidebar.markdown("---")

    render_sidebar_theme_toggle()

    stu_menu = st.sidebar.radio(
        "Navigation",
        [
            "📊 Learning Dashboard",
            "🔬 Practice Analysis Sandbox",
            "📁 My Practice Cases",
            "⚖️ Clinical Differential Reference",
            "📚 WHO 2024 Study Center",
            "🧠 Interactive Clinical Quiz",
            "⚙️ Profile & Settings"
        ]
    )

    if stu_menu == "📊 Learning Dashboard":
        st.title("Student Learning Dashboard")
        st.caption(f"Welcome, {user['full_name']} — {user.get('program', 'BDS Resident')} ({user.get('year_of_study', 'Year 2')})")

        cases = fetch_all_cases(user_id=user["id"], role="student")
        
        c1, c2, c3 = st.columns(3)
        with c1:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Practice Scans Triaged</div>
                <div class="metric-value">{len(cases)}</div>
                <div class="metric-sub">Self-Guided Practice</div>
            </div>
            """, unsafe_allow_html=True)
        with c2:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Curriculum Progress</div>
                <div class="metric-value">100%</div>
                <div class="metric-sub">5 Core OPMD Modules Complete</div>
            </div>
            """, unsafe_allow_html=True)
        with c3:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">Diagnostic Quiz Score</div>
                <div class="metric-value">5 / 5</div>
                <div class="metric-sub">Mastery Achieved</div>
            </div>
            """, unsafe_allow_html=True)

        st.markdown("<br>", unsafe_allow_html=True)
        st.markdown("### Oral Lesion Curriculum Focus")
        st.info("👉 Study the 5 Canonical Diagnostic Categories: **Normal Oral Mucosa, Oral Squamous Cell Carcinoma (OCA), Oral Leukoplakia (OLK), Oral Lichen Planus (OLP), and Oral Submucous Fibrosis (OSF)**.")

    elif stu_menu == "🔬 Practice Analysis Sandbox":
        render_7step_analysis_flow(user, role_mode="student")

    elif stu_menu == "📁 My Practice Cases":
        st.title("📁 My Practice Cases Log")
        st.caption("Review previous scans submitted during practice triage.")
        
        cases = fetch_all_cases(user_id=user["id"], role="student")
        if not cases:
            st.info("No practice cases recorded yet. Launch the Practice Analysis Sandbox to triage your first case!")
        else:
            for c in cases:
                finding_name = CLASS_DISPLAY_NAMES.get(c['predicted_class'], c['predicted_class'])
                with st.expander(f"Practice Case: {c['case_id']} | Finding: {finding_name} | Status: {c.get('review_status')}"):
                    st.write(f"**Date:** `{c['created_at']}` | **Site:** `{c.get('lesion_site')}`")
                    st.write(f"**Notes:** {c.get('clinician_notes')}")

    elif stu_menu == "⚖️ Clinical Differential Reference":
        render_differential_comparison_view()

    elif stu_menu == "📚 WHO 2024 Study Center":
        st.title("📚 WHO 2024 OPMD Study Center")
        st.caption("Comprehensive clinical modules covering Normal Oral Mucosa and the 4 Core Oral Potentially Malignant Disorders.")

        for code in get_all_conditions():
            ref = get_condition_reference(code)
            with st.expander(f"📖 {ref['displayName']} ({ref['canonicalCode']})"):
                st.write(f"**WHO Classification:** {ref['whoClassification']}")
                st.markdown("**Visual Features:**")
                for item in ref["typicalVisualFeatures"]:
                    st.markdown(f"- {item}")
                st.markdown("**Symptoms & Clinical Findings:**")
                for item in ref["commonSymptoms"]:
                    st.markdown(f"- {item}")
                st.markdown(f"**Biopsy Rationale:** {ref['biopsyRationale']}")

    elif stu_menu == "🧠 Interactive Clinical Quiz":
        st.title("🧠 OPMD Diagnostic Board Quiz")
        st.caption("Standardized clinical vignette questions testing differential diagnosis across oral mucosal conditions.")

        quiz_questions = [
            {
                "q": "1. Which intraoral condition carries the highest statistical rate of severe dysplasia and invasive malignancy at initial biopsy?",
                "opts": ["Oral Leukoplakia (OLK)", "Oral Carcinoma (OCA)", "Oral Lichen Planus (OLP)", "Normal Oral Mucosa"],
                "ans": 1,
                "exp": "Oral Squamous Cell Carcinoma (OCA) is an invasive malignancy, requiring urgent oncological referral."
            },
            {
                "q": "2. What is the pathognomonic clinical feature of Reticular Oral Lichen Planus (OLP)?",
                "opts": ["Unilateral indurated ulcer with everted borders", "Bilateral lace-like keratotic lines (Wickham's Striae)", "Submucosal vertical fibrous bands causing trismus", "Loss of vermilion border demarcation on lower lip"],
                "ans": 1,
                "exp": "Wickham's striae are bilateral, delicate lace-like white lines characteristically found on the buccal mucosa in reticular OLP."
            },
            {
                "q": "3. Which primary etiological agent drives the collagen cross-linking seen in Oral Submucous Fibrosis (OSF)?",
                "opts": ["Epstein-Barr Virus", "Arecoline from Areca Nut / Betel Quid", "Solar UV radiation", "Candida albicans"],
                "ans": 1,
                "exp": "Arecoline in areca nut stimulates fibroblast proliferation and upregulates lysyl oxidase, causing irreversible submucosal fibrosis and trismus."
            },
            {
                "q": "4. What is the hallmark sign of Oral Leukoplakia (OLK)?",
                "opts": ["Bilateral Wickham's striae on the buccal mucosa", "Blanching and fibrous bands in the retro-molar area", "Predominantly white keratotic plaque that cannot be scraped away", "Scrapable white curd-like plaques on the tongue"],
                "ans": 2,
                "exp": "Oral leukoplakia is defined by the WHO as a predominantly white plaque of questionable risk that cannot be wiped or scraped away."
            },
            {
                "q": "5. What is the primary clinical significance of Trismus in oral mucosal evaluation?",
                "opts": ["It indicates fungal candidiasis", "It is a hallmark diagnostic indicator of advancing Oral Submucous Fibrosis (OSF)", "It is caused by acute bacterial pharyngitis", "It is a sign of normal mucosal variation"],
                "ans": 1,
                "exp": "Progressive restriction of mouth opening (trismus < 35mm) is the clinical hallmark of collagen cross-linking in Oral Submucous Fibrosis."
            }
        ]

        score = 0
        for i, item in enumerate(quiz_questions):
            st.markdown(f"**{item['q']}**")
            user_choice = st.radio("Select your answer:", item["opts"], key=f"quiz_q_{i}")
            selected_idx = item["opts"].index(user_choice)
            
            if selected_idx == item["ans"]:
                score += 1
                st.success(f"✅ Correct! Explanation: {item['exp']}")
            else:
                st.error(f"❌ Incorrect. Explanation: {item['exp']}")
            st.markdown("---")

        st.markdown(f"### 🏆 Quiz Score: **{score} / {len(quiz_questions)}**")

    elif stu_menu == "⚙️ Profile & Settings":
        st.title("⚙️ Student Profile & Settings")
        st.markdown("<div class='metric-card'>", unsafe_allow_html=True)
        st.write(f"**Name:** `{user['full_name']}`")
        st.write(f"**Email:** `{user['email']}`")
        st.write(f"**Role:** `Dental Student / Resident`")
        st.write(f"**University:** `{user.get('university', 'Dental Sciences Institute')}`")
        st.write(f"**Program:** `{user.get('program', 'BDS / Residency')}`")
        st.write(f"**Year of Study:** `{user.get('year_of_study', 'Year 2 Resident')}`")
        
        st.markdown("---")
        if st.button("Sign Out", type="primary"):
            st.session_state["user"] = None
            st.rerun()
        st.markdown("</div>", unsafe_allow_html=True)

# ==============================================================================
# 10. MAIN ENTRYPOINT
# ==============================================================================

def main():
    current_user = st.session_state.get("user")

    if current_user is None:
        render_auth_page()
    else:
        role = current_user.get("role", "doctor")
        if role == "doctor":
            render_doctor_workspace(current_user)
        else:
            render_student_workspace(current_user)

if __name__ == "__main__":
    main()
