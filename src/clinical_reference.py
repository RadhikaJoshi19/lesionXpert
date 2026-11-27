"""
LesionXpert AI - Evidence-Based Clinical Symptom & Oral Pathology Reference
Grounded in peer-reviewed oral medicine and maxillofacial pathology standards:
- WHO Classification of Head and Neck Tumours (5th Edition, 2024)
- WHO Collaborating Centre for Oral Cancer Consensus on OPMD (Warnakulasuriya et al., 2021)
- Neville, Damm, Allen, Chi: Oral and Maxillofacial Pathology (4th Edition)
"""

from typing import Dict, Any, List, Optional
import pandas as pd

CLINICAL_REFERENCE_DATABASE: Dict[str, Dict[str, Any]] = {
    "Normal": {
        "canonicalCode": "Normal",
        "canonicalName": "Normal Oral Tissue",
        "displayName": "Normal Oral Mucosa (Healthy / Non-Pathological)",
        "category": "Normal Mucosa",
        "whoClassification": "Healthy Non-Pathological Oral Mucosa (WHO ICD-11)",
        "typicalVisualFeatures": [
            "Uniform coral pink to salmon-pink coloration across non-keratinized and keratinized zones",
            "Moist, glistening epithelial surface with physiological saliva coating",
            "Intact anatomical landmarks (stippled attached gingiva, lingual papillae, palatal rugae)",
            "Absence of non-scrapable keratotic plaques, Wickham striae, or subepithelial blanching",
            "Normal variants: Leukoedema (disappears on stretching), Linea alba (occlusal bite line)"
        ],
        "commonSymptoms": [
            "Entirely asymptomatic",
            "No mucosal pain, burning sensation, tenderness, or spontaneous bleeding",
            "Normal mastication, deglutition, and unhindered speech articulation",
            "Normal maximal mouth opening (interincisal distance > 35-40 mm)"
        ],
        "commonAnatomicalSites": [
            "Buccal mucosa (cheeks)",
            "Dorsal, lateral, and ventral tongue mucosa",
            "Floor of the mouth",
            "Attached and marginal gingiva",
            "Hard and soft palatal arches"
        ],
        "relevantRiskFactors": [
            "Absence of persistent tobacco, areca nut, or abusive alcohol exposures",
            "Absence of chronic untreated mechanical trauma from fractured dentition"
        ],
        "overlappingCharacteristics": [
            "Leukoedema: Bilateral grey-white milky opalescence that vanishes when tissue is stretched",
            "Fordyce granules: Ectopic sebaceous glands presenting as clustered yellowish mucosal papules",
            "Frictional keratosis: Physiological hyperkeratotic response directly adjacent to sharp cusps"
        ],
        "evaluationIndications": [
            "Routine annual or biannual oral mucosal examination for baseline surveillance",
            "Investigation warranted if newly discovered focal erythema or unresolving texture emerges"
        ],
        "biopsyRationale": "Biopsy is not indicated unless a questionable mucosal abnormality cannot be definitively ruled out through clinical inspection and follow-up.",
        "literatureCitations": [
            "WHO Classification of Head and Neck Tumours. 5th ed. IARC Press; 2024.",
            "Neville BW, Damm DD, Allen CM, Chi AC. Oral and Maxillofacial Pathology. 4th ed. Elsevier; 2016."
        ]
    },

    "OCA": {
        "canonicalCode": "OCA",
        "canonicalName": "Oral Carcinoma (OCA)",
        "displayName": "Oral Squamous Cell Carcinoma (OSCC / OCA)",
        "category": "Malignant Neoplasm",
        "whoClassification": "Malignant Epithelial Neoplasm of the Oral Cavity (WHO ICD-O 8070/3)",
        "typicalVisualFeatures": [
            "Persistent solitary ulcer with firm, raised, rolled, or everted borders",
            "Necrotic central crater with slough or granulating floor",
            "Indurated exophytic (fungating/verrucous) mass or endophytic tissue crater",
            "Erythroplastic or speckled appearance (erythroleukoplakia) with high vascularity",
            "Fixity to underlying deep muscle, periosteum, or cortical bone structures"
        ],
        "commonSymptoms": [
            "Chronic unhealing sore or persistent ulceration exceeding 14 days duration",
            "Localized or radiating pain, frequently referred to the ipsilateral ear (otalgia)",
            "Spontaneous bleeding or bleeding on light contact/mastication",
            "Altered sensation, paresthesia, or numbness of lower lip/chin (mental nerve involvement)",
            "Progressive dysphagia, odynophagia, or restricted tongue mobility (ankyloglossia)",
            "Unexplained mobility of teeth in the absence of generalized periodontal disease"
        ],
        "commonAnatomicalSites": [
            "Lateral border and ventral surface of the tongue (highest incidence site)",
            "Floor of the mouth (sublingual sulcus / lingual frenum junction)",
            "Retromolar trigone and tonsillar pillars",
            "Lower alveolar ridge and gingivobuccal sulcus",
            "Lower labial mucosa"
        ],
        "relevantRiskFactors": [
            "Tobacco smoking (cigarettes, bidis) and smokeless chewable tobacco (gutkha, khaini)",
            "Heavy alcohol consumption with synergistic multiplicative carcinogenic effect",
            "Areca nut and betel quid chewing (pan, gutkha, khaini, mawa)",
            "High-risk Human Papillomavirus (HPV-16, particularly in oropharyngeal extensions)",
            "Chronic mechanical irritation combined with immunosuppression and nutritional deficiencies"
        ],
        "overlappingCharacteristics": [
            "Traumatic ulcerative granuloma with stromal eosinophilia (TUGSE): Indurated ulcer resolving after irritant removal",
            "Deep fungal infections: Histoplasmosis or blastomycosis producing chronic indurated ulcers",
            "Severe erosive lichen planus or non-healing major aphthous stomatitis",
            "Early OSCC may present deceptively as a flat, asymptomatic, velvety red patch (erythroplakia)"
        ],
        "evaluationIndications": [
            "ANY solitary oral ulcer, mass, or red/white patch persisting > 14 days after removing potential local causes",
            "Lesion palpated with distinct firm or cartilaginous induration at its margins",
            "Ipsilateral cervical lymphadenopathy (enlarged, firm, painless, non-tender, or fixed node)"
        ],
        "biopsyRationale": "Immediate diagnostic scalpel incisional biopsy at the advancing periphery (encompassing both representative lesion and adjacent non-involved tissue) is mandatory. Histopathology determines differentiation grade, depth of invasion, and perineural/lymphovascular invasion.",
        "literatureCitations": [
            "Warnakulasuriya S. Global epidemiology of oral and oropharyngeal cancer. Lancet Oncol. 2009;10(8):809-816.",
            "WHO Classification of Head and Neck Tumours. 5th ed. IARC Press; 2024:122-138.",
            "El-Naggar AK, et al. Pathology and Genetics of Head and Neck Tumours. WHO/IARC; 2017."
        ]
    },

    "OLK": {
        "canonicalCode": "OLK",
        "canonicalName": "Oral Leukoplakia",
        "displayName": "Oral Leukoplakia (OLK)",
        "category": "Oral Potentially Malignant Disorder (OPMD)",
        "whoClassification": "Oral Potentially Malignant Disorder (WHO ICD-11 DA01.0)",
        "typicalVisualFeatures": [
            "Predominantly white patch or plaque that cannot be wiped or scraped away with gauze",
            "Cannot be characterized clinically or pathologically as any other distinct oral disease",
            "Homogeneous variant: Uniform, thin, flat, smooth, fissured ('cracked mud'), or wrinkled surface",
            "Non-homogeneous variant: Nodular, verrucous, exophytic, or speckled (erythroleukoplakic with red patches)",
            "Sharply or diffusely demarcated peripheral margins"
        ],
        "commonSymptoms": [
            "Predominantly asymptomatic; frequently detected during routine screening examinations",
            "Mild mucosal roughness, textural altered sensation, or thickened leathery feel",
            "Mild sensitivity or burning when consuming acidic, spicy, or hot foods (especially speckled forms)",
            "Marked spontaneous pain is uncommon and warrants urgent suspicion of malignant transformation"
        ],
        "commonAnatomicalSites": [
            "Buccal mucosa and labial commissures",
            "Lateral border and ventral surface of the tongue (High malignant risk site)",
            "Floor of the mouth (High malignant risk site)",
            "Attached and marginal alveolar gingiva",
            "Lower lip and labial sulcus"
        ],
        "relevantRiskFactors": [
            "Tobacco usage in all forms (smoking and smokeless/chewable)",
            "Betel quid and areca nut habits",
            "Alcohol consumption as a synergistic risk promoter",
            "Chronic friction (frictional keratosis must be ruled out through elimination trial)",
            "Idiopathic leukoplakia (non-smoking females, exhibits higher malignant transformation rates)"
        ],
        "overlappingCharacteristics": [
            "Frictional keratosis / morsicatio buccarum: Resolves within 2 weeks of eliminating trauma",
            "Pseudomembranous candidiasis: White curd-like plaques that wipe off leaving an erythematous base",
            "Plaque-type Oral Lichen Planus: Frequently displays peripheral Wickham striae and bilateral symmetry",
            "Leukoedema: Disappears when cheek mucosa is stretched everted",
            "Early verrucous or squamous cell carcinoma: Induration and erythematous speckling signify microinvasion"
        ],
        "evaluationIndications": [
            "Non-homogeneous morphological appearance (speckled, nodular, or verrucous variants carry 4-7x higher risk)",
            "Lesion location at high-risk anatomical sites (floor of mouth, ventral/lateral tongue)",
            "Lesion size exceeding 2 cm or multifocal presentation (Proliferative Verrucous Leukoplakia)",
            "Epithelial changes in young non-smokers without recognized etiological habits"
        ],
        "biopsyRationale": "Incisional scalpel biopsy is mandatory to determine the presence, absence, and architectural/cytological grade of epithelial dysplasia (mild, moderate, severe, or carcinoma in situ), which dictates surgical excision vs strict surveillance.",
        "literatureCitations": [
            "Warnakulasuriya S, et al. Oral potentially malignant disorders: A consensus report from an international seminar. J Oral Pathol Med. 2021;50(1):1-22.",
            "van der Waal I. Oral leukoplakia: a proposal for simplified classification and staging. Oral Oncol. 2014;50(10):917-920.",
            "Speight PM, et al. Oral potentially malignant disorders and oral cancer. Br Dent J. 2018;225(9):835-840."
        ]
    },

    "OLP": {
        "canonicalCode": "OLP",
        "canonicalName": "Oral Lichen Planus (OLP)",
        "displayName": "Oral Lichen Planus (OLP)",
        "category": "Oral Potentially Malignant Disorder (OPMD)",
        "whoClassification": "Chronic Inflammatory Immune-Mediated OPMD (WHO ICD-11 DA01.1)",
        "typicalVisualFeatures": [
            "Bilateral and roughly symmetrical clinical distribution (hallmark diagnostic feature)",
            "Reticular Wickham striae: Slender, lace-like, arborizing white lines and radiating papules",
            "Erosive/Ulcerative variant: Central painful erythematous erosions bordered by fine white striae",
            "Atrophic variant: Diffuse smooth red mucosal patches accompanied by peripheral reticulations",
            "Plaque-like variant: Solid white keratotic areas mimicking leukoplakia, typically on tongue dorsum",
            "Desquamative gingivitis: Bright fiery red, fragile, peeling attached gingival mucosa"
        ],
        "commonSymptoms": [
            "Significant burning sensation (stomatopyrosis), especially upon exposure to acidic, salty, or spicy food",
            "Mucosal soreness, tenderness, and spontaneous discomfort when brushing teeth",
            "Spontaneous bleeding from erosive gingival or buccal margins",
            "Altered taste (dysgeusia) or rough mucosal sensation",
            "Reticular forms may be mild or intermittently asymptomatic until erosions develop"
        ],
        "commonAnatomicalSites": [
            "Buccal mucosa (predominantly posterior cheek lining bilaterally - hallmark)",
            "Lateral borders and dorsal surface of the tongue",
            "Attached and marginal gingiva (presenting as desquamative gingivitis)",
            "Labial mucosa and vermilion borders",
            "Soft palate and floor of mouth (less common)"
        ],
        "relevantRiskFactors": [
            "T-cell-mediated autoimmune mucosal inflammation against basal keratinocytes",
            "Psychological and emotional stress as a well-documented exacerbating trigger",
            "Lichenoid drug reactions triggered by systemic medications (ACE inhibitors, beta-blockers, NSAIDs)",
            "Contact lichenoid lesions adjacent to dental amalgam or composite restorations",
            "Association with Hepatitis C virus infection reported in specific geographic cohorts"
        ],
        "overlappingCharacteristics": [
            "Oral lichenoid lesion (OLL): Clinically identical but unilaterally localized or drug/amalgam-related",
            "Discoid Lupus Erythematosus (DLE): Central atrophy with prominent radiating keratotic striae",
            "Mucous Membrane Pemphigoid / Pemphigus Vulgaris: Autoimmune vesiculobullous desquamative gingivitis",
            "Oral Leukoplakia: Lacks bilateral symmetry and peripheral lace-like striae"
        ],
        "evaluationIndications": [
            "Erosive or atrophic presentations with severe debilitating burning pain",
            "Asymmetrical or solitary presentation requiring differentiation from lichenoid dysplasia or malignancy",
            "Development of focal induration, persistent focal erythema, or exophytic changes within a chronic plaque",
            "Malignant transformation surveillance (1.1% to 1.4% estimated transformation rate over long-term follow-up)"
        ],
        "biopsyRationale": "Incisional biopsy is recommended to confirm characteristic histopathological criteria (hyperkeratosis, vacuolar degeneration of basal layer, and a dense band-like subepithelial T-lymphocytic infiltrate) while excluding dysplasia and bullous dermatoses.",
        "literatureCitations": [
            "Al-Hashimi I, et al. Oral lichen planus and oral lichenoid lesions. Oral Surg Oral Med Oral Pathol. 2007;103:S25.e1-12.",
            "Carrozzo M, et al. Oral lichen planus: a comprehensive review. Oral Dis. 2023;29(5):1848-1866.",
            "Warnakulasuriya S, et al. OPMD consensus. J Oral Pathol Med. 2021;50(1):1-22."
        ]
    },

    "OSF": {
        "canonicalCode": "OSF",
        "canonicalName": "Oral Submucous Fibrosis (OSMF)",
        "displayName": "Oral Submucous Fibrosis (OSF / OSMF)",
        "category": "Oral Potentially Malignant Disorder (OPMD)",
        "whoClassification": "Chronic Progressive Fibrosing OPMD (WHO ICD-11 DA01.2)",
        "typicalVisualFeatures": [
            "Progressive subepithelial blanching imparting a marble-white or porcelain alabaster appearance",
            "Palpable vertical and circular fibrous bands in the buccal mucosa, retromolar pads, and labial sulci",
            "Loss of mucosal elasticity, resilience, and flexibility upon digital bimanual palpation",
            "Atrophy of lingual papillae with smooth, glossy, depapillated tongue dorsum",
            "Fibrotic, shrunken, and deviated uvula ('bud-like' or hockey-stick appearance)",
            "Loss of palate flexibility and sunken cheek contour with limited mouth opening"
        ],
        "commonSymptoms": [
            "Progressive restriction of mouth opening (trismus: interincisal distance < 35 mm)",
            "Intense, unbearable burning sensation (stomatopyrosis) upon eating even mildly spiced foods or hot tea",
            "Dryness of mouth (xerostomia) resulting from minor salivary gland entrapment in fibrotic stroma",
            "Inability to protrude or manipulate the tongue; speech impairment and masticatory exhaustion",
            "Referred otalgia and hearing deficit from eustachian tube orifice fibrotic constriction",
            "Early stages: Recurrent mucosal vesicles, petechiae, and generalized mucosal erythema"
        ],
        "commonAnatomicalSites": [
            "Buccal mucosa bilaterally (anterior and posterior cheek lining)",
            "Retromolar trigone and pterygomandibular raphe",
            "Soft palate and uvula",
            "Labial mucosa (upper and lower lips)",
            "Tongue (lateral borders and dorsum) and floor of mouth"
        ],
        "relevantRiskFactors": [
            "Habitual chewing of areca nut (Areca catechu) in raw or processed preparations (pan masala, gutkha, supari, mawa)",
            "Arecoline, arecaidine, and guvacoline alkaloids stimulating excessive fibroblast collagen synthesis",
            "Inhibition of matrix metalloproteinases (collagenase) combined with lysyl oxidase upregulation",
            "Nutritional deficiencies in iron, zinc, and vitamins A, B-complex, and C accelerating mucosal vulnerability"
        ],
        "overlappingCharacteristics": [
            "Early stage: Mucosal erythema and burning mimics non-specific stomatitis or nutritional glossitis",
            "Blanched keratotic areas can mimic homogeneous oral leukoplakia or diffuse lichen planus",
            "CRITICAL: Oral leukoplakia and invasive squamous cell carcinoma develop concurrently in 7% to 13% of OSF cases due to field cancerization"
        ],
        "evaluationIndications": [
            "Trismus progression staging (Stage I: > 30 mm; Stage II: 20-30 mm; Stage III: < 20 mm interincisal distance)",
            "Emergence of persistent keratotic plaques, red patches (erythroplakia), or unhealing ulcers on fibrotic bands",
            "High rate of malignant transformation (up to 7-13% lifetime transformation risk in chronic areca nut chewers)"
        ],
        "biopsyRationale": "Histopathology confirms dense, avascular, hyalinized collagenous subepithelial stroma with chronic inflammation. Serial biopsy of suspicious keratotic or eroded areas is crucial to detect early microinvasive squamous cell carcinoma in a fibrotic field.",
        "literatureCitations": [
            "Pindborg JJ, Sirsat SM. Oral submucous fibrosis. Oral Surg Oral Med Oral Pathol. 1966;22(6):764-779.",
            "Tilakaratne WM, et al. Oral submucous fibrosis: a review on etiology and pathogenesis. Oral Oncol. 2006;42(6):561-568.",
            "Ray JG, et al. Oral submucous fibrosis: a global perspective on management and malignant transformation. Lancet Oncol. 2016;17(4):e162-e171."
        ]
    }
}

def get_condition_reference(code: str) -> Optional[Dict[str, Any]]:
    return CLINICAL_REFERENCE_DATABASE.get(code)

def get_all_conditions() -> List[str]:
    return list(CLINICAL_REFERENCE_DATABASE.keys())

def generate_differential_table() -> pd.DataFrame:
    rows = []
    for code, data in CLINICAL_REFERENCE_DATABASE.items():
        rows.append({
            "Code": code,
            "Clinical Condition": data["displayName"],
            "Category": data["category"],
            "Hallmark Symptoms": "; ".join(data["commonSymptoms"][:2]),
            "Key Visual Morphology": "; ".join(data["typicalVisualFeatures"][:2]),
            "Predominant Sites": ", ".join(data["commonAnatomicalSites"][:2])
        })
    return pd.DataFrame(rows)
