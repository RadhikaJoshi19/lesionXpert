/**
 * LesionXpert AI - Clinical Case Storage & Backward-Compatibility Service
 * Provides robust persistence, quota-resilient storage handling, legacy record migration,
 * and server-enforced doctor sign-off synchronization.
 */

import { AnalysisCase } from '../types';
import { sampleCases } from '../data/mockData';

const STORAGE_KEY = 'lesionxpert_cases_v4';
const LEGACY_STORAGE_KEYS = ['lesionxpert_cases_v3', 'opmd_cases_store', 'opmd_cases'];

/**
 * Normalizes any case record to ensure full backward compatibility
 * with legacy Phase 1, Phase 2, and Phase 3 schemas.
 */
export function normalizeCaseRecord(raw: any, fallbackIndex = 0): AnalysisCase {
  const caseId = raw.id || `case-migrated-${Date.now()}-${fallbackIndex}`;
  const primaryImgUrl = raw.imageUrl || raw.images?.[0]?.imageUrl || '';

  // Ensure images array exists
  let images = Array.isArray(raw.images) && raw.images.length > 0 ? raw.images : [];
  if (images.length === 0 && primaryImgUrl) {
    images = [{
      id: `${caseId}-img-1`,
      imageUrl: primaryImgUrl,
      filename: 'primary_capture.jpg',
      fileSize: 150000,
      uploadedAt: raw.date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      isPrimary: true,
      annotations: []
    }];
  }

  // Ensure primary image flag is consistent
  const primaryImg = images.find((img: any) => img.isPrimary) || images[0];
  const primaryImageId = raw.primaryImageId || primaryImg?.id || `${caseId}-img-1`;

  // Standardize probabilities
  const probabilityDistribution = Array.isArray(raw.probabilityDistribution) ? raw.probabilityDistribution : [
    { condition: raw.primaryFinding || 'Normal Mucosa', code: 'C1', percentage: raw.confidence || 90.0, risk: 'low' as const }
  ];

  return {
    id: caseId,
    caseNumber: raw.caseNumber || `OPMD-2026-${String(fallbackIndex + 1000).padStart(4, '0')}`,
    patientId: raw.patientId || `PT-${String(fallbackIndex + 5000).padStart(4, '0')}`,
    patientName: raw.patientName || 'Anonymous Patient',
    patientAge: typeof raw.patientAge === 'number' ? raw.patientAge : 45,
    patientSex: raw.patientSex || 'Unspecified',
    habits: Array.isArray(raw.habits) ? raw.habits : ['None documented'],
    clinicalSite: raw.clinicalSite || 'Buccal Mucosa',
    symptomDuration: raw.symptomDuration || 'Not documented',
    date: raw.date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    imageUrl: primaryImg?.imageUrl || primaryImgUrl,
    status: raw.status || 'Review Pending',
    priority: raw.priority || 'Routine Review',
    primaryFinding: raw.primaryFinding || 'Indeterminate / Equivocal',
    confidence: typeof raw.confidence === 'number' ? raw.confidence : 80.0,
    probabilityDistribution,
    gradCamRegion: raw.gradCamRegion || { x: 50, y: 50, radius: 25, intensity: 0.8 },
    gradcamHeatmapImage: raw.gradcamHeatmapImage,
    recommendedAction: raw.recommendedAction || 'Biopsy Recommended',
    reportType: raw.reportType || 'Clinical Diagnostic',
    clinicalNotes: raw.clinicalNotes,
    reviewedBy: raw.reviewedBy,
    reviewedAt: raw.reviewedAt,
    images,
    primaryImageId,
    caseSummaryNotes: raw.caseSummaryNotes,
    patientHistory: raw.patientHistory
  };
}

/**
 * Loads all cases from persistence, migrating any legacy keys and merging default samples.
 */
export function loadPersistedCases(): AnalysisCase[] {
  if (typeof window === 'undefined') {
    return sampleCases.map((c, i) => normalizeCaseRecord(c, i));
  }

  try {
    // 1. Try reading the current primary key
    let rawJson = localStorage.getItem(STORAGE_KEY);

    // 2. If not found, check legacy keys for migration
    if (!rawJson) {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        const legacyData = localStorage.getItem(legacyKey);
        if (legacyData) {
          rawJson = legacyData;
          break;
        }
      }
    }

    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalizedList = parsed.map((item, idx) => normalizeCaseRecord(item, idx));

        // Ensure default benchmark sample cases exist for demonstration/education
        const existingIds = new Set(normalizedList.map(c => c.id));
        const missingSamples = sampleCases
          .filter(s => !existingIds.has(s.id))
          .map((s, idx) => normalizeCaseRecord(s, idx + 100));

        return [...normalizedList, ...missingSamples];
      }
    }
  } catch (err) {
    console.warn('[CaseStorage] Warning loading persisted cases from storage:', err);
  }

  // Fallback to normalized sample cases
  return sampleCases.map((c, i) => normalizeCaseRecord(c, i));
}

/**
 * Persists cases safely with browser storage quota protection.
 * If quota is exceeded due to high-resolution images, avoids silent truncation
 * and reports the constraint while preserving cases in in-memory state.
 */
export function persistCases(cases: AnalysisCase[]): { success: boolean; quotaExceeded?: boolean; error?: string } {
  if (typeof window === 'undefined') {
    return { success: true };
  }

  try {
    const serialized = JSON.stringify(cases);
    localStorage.setItem(STORAGE_KEY, serialized);
    return { success: true };
  } catch (err: any) {
    const isQuotaError =
      err?.name === 'QuotaExceededError' ||
      err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err?.code === 22 ||
      err?.code === 1014;

    if (isQuotaError) {
      console.warn(
        '[CaseStorage] Browser localStorage quota exceeded. Full image payloads retained in memory; cases remain fully accessible for active session.'
      );
      return {
        success: false,
        quotaExceeded: true,
        error: 'Browser localStorage quota reached. Case data is safely retained in active session memory.'
      };
    }

    console.error('[CaseStorage] Unexpected error writing cases to storage:', err);
    return {
      success: false,
      error: err?.message || 'Storage write failed'
    };
  }
}

/**
 * Submits a clinical case review sign-off to the server endpoint.
 * Protected by requireDoctor so students cannot invoke this action directly.
 */
export async function submitDoctorSignOffToServer(
  caseId: string,
  validatedCondition: string,
  recommendedAction: string,
  clinicalNotes: string
): Promise<{ success: boolean; error?: string; signOffData?: any }> {
  try {
    const res = await fetch('/api/doctor/sign-off', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        caseId,
        validatedCondition,
        recommendedAction,
        clinicalNotes
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || `HTTP ${res.status}: Clinical sign-off unauthorized.`
      };
    }

    return {
      success: true,
      signOffData: data
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while contacting sign-off server.'
    };
  }
}
