/**
 * LesionXpert AI - Clinical Case Storage & Backward-Compatibility Service
 * 
 * Provides robust dual-tier persistence:
 * - Primary: Asynchronous IndexedDB storage for large clinical photographs, native binary
 *   Blobs, Grad-CAM saliency heatmaps, and structured multi-image cases.
 * - Secondary / Fallback: Lightweight localStorage persistence for quick initial rendering,
 *   metadata caching, and offline/restricted private browser profiles.
 * 
 * Guarantees:
 * - Zero data loss: Legacy localStorage keys (v4, v3, opmd_cases_store, opmd_cases) are safely
 *   read, normalized, and migrated without clearing original localStorage records.
 * - Idempotent migration: Multiple app launches never duplicate records.
 * - Server-enforced doctor sign-off synchronization.
 */

import { AnalysisCase, CaseImageRecord } from '../types';
import { sampleCases } from '../data/mockData';
import {
  isIndexedDBAvailable,
  getAllCases,
  saveCase,
  saveAllCases,
  deleteCase,
  getMeta,
  setMeta,
  estimateStorageQuota,
  requestPersistentStorage
} from './indexedDBService';

export const STORAGE_KEY = 'lesionxpert_cases_v4';
export const LEGACY_STORAGE_KEYS = ['lesionxpert_cases_v3', 'opmd_cases_store', 'opmd_cases'] as const;

/**
 * Normalizes any case record to ensure full backward compatibility
 * with legacy Phase 1, Phase 2, Phase 3, and Phase 4 schemas.
 */
export function normalizeCaseRecord(raw: any, fallbackIndex = 0): AnalysisCase {
  const caseId = raw.id || `case-migrated-${Date.now()}-${fallbackIndex}`;
  const primaryImgUrl = raw.imageUrl || raw.images?.[0]?.imageUrl || '';

  // Ensure images array exists and items are well-formed
  let images: CaseImageRecord[] = Array.isArray(raw.images) && raw.images.length > 0 ? raw.images : [];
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

  // Preserve binary blobs and annotations on gallery images
  images = images.map((img: any, idx: number) => ({
    id: img.id || `${caseId}-img-${idx + 1}`,
    imageUrl: img.imageUrl || '',
    filename: img.filename || `image_${idx + 1}.jpg`,
    fileSize: typeof img.fileSize === 'number' ? img.fileSize : 150000,
    uploadedAt: img.uploadedAt || raw.date || new Date().toISOString(),
    isPrimary: Boolean(img.isPrimary),
    annotations: Array.isArray(img.annotations) ? img.annotations : [],
    prediction: img.prediction,
    image_quality: img.image_quality,
    opticalInspection: img.opticalInspection,
    imageBlob: img.imageBlob,
    gradCamBlob: img.gradCamBlob
  }));

  // Ensure primary image flag is consistent
  const primaryImg = images.find((img) => img.isPrimary) || images[0];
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
    patientHistory: raw.patientHistory,
    imageBlob: raw.imageBlob,
    gradcamHeatmapBlob: raw.gradcamHeatmapBlob,
    isDemoCase: Boolean(raw.isDemoCase),
    lastSavedAt: raw.lastSavedAt
  };
}

/**
 * Determines whether candidate record B has richer diagnostic or clinical data than record A.
 */
function isRecordRicher(a: AnalysisCase, b: AnalysisCase): boolean {
  const aImagesCount = Array.isArray(a.images) ? a.images.length : 0;
  const bImagesCount = Array.isArray(b.images) ? b.images.length : 0;
  if (bImagesCount > aImagesCount) return true;

  const aHasNotes = Boolean(a.clinicalNotes || a.caseSummaryNotes);
  const bHasNotes = Boolean(b.clinicalNotes || b.caseSummaryNotes);
  if (!aHasNotes && bHasNotes) return true;

  const aHasHistory = Boolean(a.patientHistory && Object.keys(a.patientHistory).length > 0);
  const bHasHistory = Boolean(b.patientHistory && Object.keys(b.patientHistory).length > 0);
  if (!aHasHistory && bHasHistory) return true;

  const aAnnotations = a.images?.reduce((sum, img) => sum + (img.annotations?.length || 0), 0) || 0;
  const bAnnotations = b.images?.reduce((sum, img) => sum + (img.annotations?.length || 0), 0) || 0;
  if (bAnnotations > aAnnotations) return true;

  return false;
}

/**
 * Migrates legacy localStorage records (v4, v3, opmd_cases_store, opmd_cases) into IndexedDB.
 * - Idempotent: checks migration metadata before executing.
 * - Preserves existing IndexedDB records: newer edits in IndexedDB are never overwritten.
 * - Never deletes or silently clears original localStorage data.
 */
export async function migrateLegacyLocalStorageToIndexedDB(): Promise<{
  success: boolean;
  migratedCount: number;
  alreadyMigrated: boolean;
}> {
  if (!isIndexedDBAvailable()) {
    return { success: false, migratedCount: 0, alreadyMigrated: false };
  }

  try {
    const isAlreadyMigrated = await getMeta('migration_v5_completed');
    if (isAlreadyMigrated) {
      return { success: true, migratedCount: 0, alreadyMigrated: true };
    }

    // Collect all records across legacy keys
    const candidateRecordsMap = new Map<string, AnalysisCase>();

    const allKeysToInspect = [STORAGE_KEY, ...LEGACY_STORAGE_KEYS];
    for (const key of allKeysToInspect) {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
        if (!raw) continue;

        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item, idx) => {
            if (!item) return;
            const normalized = normalizeCaseRecord(item, idx);
            if (!candidateRecordsMap.has(normalized.id)) {
              candidateRecordsMap.set(normalized.id, normalized);
            } else {
              // Merge richer content
              const existing = candidateRecordsMap.get(normalized.id)!;
              if (isRecordRicher(existing, normalized)) {
                candidateRecordsMap.set(normalized.id, normalized);
              }
            }
          });
        }
      } catch (keyErr) {
        console.warn(`[CaseStorage] Could not parse legacy key "${key}":`, keyErr);
      }
    }

    // Load existing records already in IndexedDB to avoid clobbering active state
    const existingInIDB = await getAllCases();
    const existingIDBMap = new Map(existingInIDB.map(c => [c.id, c]));

    // Reconcile: IndexedDB records take precedence over localStorage defaults
    for (const [id, record] of candidateRecordsMap.entries()) {
      if (!existingIDBMap.has(id)) {
        existingIDBMap.set(id, record);
      } else {
        const existing = existingIDBMap.get(id)!;
        if (!existing.clinicalNotes && record.clinicalNotes) {
          existing.clinicalNotes = record.clinicalNotes;
        }
        if (!existing.patientHistory && record.patientHistory) {
          existing.patientHistory = record.patientHistory;
        }
      }
    }

    // Include benchmark demonstration cases if DB is empty or missing them
    for (let i = 0; i < sampleCases.length; i++) {
      const demoSample = normalizeCaseRecord(sampleCases[i], i + 100);
      demoSample.isDemoCase = true;
      if (!existingIDBMap.has(demoSample.id)) {
        existingIDBMap.set(demoSample.id, demoSample);
      }
    }

    const finalList = Array.from(existingIDBMap.values());
    const saveResult = await saveAllCases(finalList);

    if (saveResult.success) {
      await setMeta('migration_v5_completed', true);
      await setMeta('migration_v5_timestamp', new Date().toISOString());
      await setMeta('migration_v5_count', finalList.length);
      console.log(`[CaseStorage] IndexedDB migration successfully completed: ${finalList.length} cases secured.`);
      return { success: true, migratedCount: finalList.length, alreadyMigrated: false };
    } else {
      console.error('[CaseStorage] Migration save to IndexedDB failed:', saveResult.error);
      return { success: false, migratedCount: 0, alreadyMigrated: false };
    }
  } catch (err) {
    console.error('[CaseStorage] Migration error:', err);
    return { success: false, migratedCount: 0, alreadyMigrated: false };
  }
}

/**
 * Synchronously loads initial cases from localStorage or sample mock data.
 * Used for instant initial component mount to prevent empty UI states.
 */
export function loadPersistedCases(): AnalysisCase[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return sampleCases.map((c, i) => normalizeCaseRecord(c, i));
  }

  try {
    let rawJson = localStorage.getItem(STORAGE_KEY);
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
        const existingIds = new Set(normalizedList.map(c => c.id));
        const missingSamples = sampleCases
          .filter(s => !existingIds.has(s.id))
          .map((s, idx) => {
            const demo = normalizeCaseRecord(s, idx + 100);
            demo.isDemoCase = true;
            return demo;
          });

        return [...normalizedList, ...missingSamples];
      }
    }
  } catch (err) {
    console.warn('[CaseStorage] Warning loading initial synchronous cases from localStorage:', err);
  }

  return sampleCases.map((c, i) => {
    const demo = normalizeCaseRecord(c, i);
    demo.isDemoCase = true;
    return demo;
  });
}

/**
 * Asynchronously loads the complete clinical case dataset from IndexedDB.
 * Automatically performs background migration if necessary.
 */
export async function loadPersistedCasesAsync(): Promise<{
  cases: AnalysisCase[];
  source: 'indexeddb' | 'localstorage' | 'fallback';
  warning?: string;
}> {
  if (isIndexedDBAvailable()) {
    try {
      // Execute migration if needed
      await migrateLegacyLocalStorageToIndexedDB();

      const idbCases = await getAllCases();
      if (idbCases && idbCases.length > 0) {
        // Ensure default educational benchmarks are present
        const existingIds = new Set(idbCases.map(c => c.id));
        const missingSamples = sampleCases
          .filter(s => !existingIds.has(s.id))
          .map((s, idx) => {
            const demo = normalizeCaseRecord(s, idx + 100);
            demo.isDemoCase = true;
            return demo;
          });

        if (missingSamples.length > 0) {
          await saveAllCases(missingSamples);
          return { cases: [...idbCases, ...missingSamples], source: 'indexeddb' };
        }

        return { cases: idbCases, source: 'indexeddb' };
      }
    } catch (idbErr: any) {
      console.warn('[CaseStorage] IndexedDB async load encountered error, falling back to localStorage:', idbErr);
    }
  }

  // Fallback to localStorage
  const fallbackCases = loadPersistedCases();
  return {
    cases: fallbackCases,
    source: 'localstorage',
    warning: isIndexedDBAvailable()
      ? undefined
      : 'IndexedDB is unavailable in this browser session. Large-image persistence may be constrained.'
  };
}

/**
 * Synchronous lightweight fallback persistence to localStorage with quota protection.
 */
export function persistCases(cases: AnalysisCase[]): { success: boolean; quotaExceeded?: boolean; error?: string } {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { success: true };
  }

  try {
    // Strip heavy blobs and base64 images from localStorage copy if large
    const lightweightCopy = cases.map(c => {
      const shallow = { ...c };
      delete (shallow as any).imageBlob;
      delete (shallow as any).gradcamHeatmapBlob;
      if (shallow.images) {
        shallow.images = shallow.images.map(img => {
          const imgClean = { ...img };
          delete (imgClean as any).imageBlob;
          delete (imgClean as any).gradCamBlob;
          return imgClean;
        });
      }
      return shallow;
    });

    const serialized = JSON.stringify(lightweightCopy);
    localStorage.setItem(STORAGE_KEY, serialized);
    return { success: true };
  } catch (err: any) {
    const isQuotaError =
      err?.name === 'QuotaExceededError' ||
      err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err?.code === 22 ||
      err?.code === 1014;

    if (isQuotaError) {
      return {
        success: false,
        quotaExceeded: true,
        error: 'Browser localStorage quota reached. Cases remain preserved in active memory.'
      };
    }

    return {
      success: false,
      error: err?.message || 'Storage write failed'
    };
  }
}

/**
 * Asynchronously persists all cases to IndexedDB with durable transaction completion
 * and binary Blob optimization, followed by a secondary lightweight localStorage sync.
 */
export async function persistCasesAsync(
  cases: AnalysisCase[]
): Promise<{ success: boolean; quotaExceeded?: boolean; error?: string }> {
  let idbSuccess = false;
  let idbError: string | undefined;

  if (isIndexedDBAvailable()) {
    try {
      const res = await saveAllCases(cases);
      idbSuccess = res.success;
      if (!res.success) {
        idbError = res.error;
      }
    } catch (err: any) {
      idbError = err?.message || 'IndexedDB batch write error';
    }
  }

  // Also maintain lightweight localStorage backup
  const lsRes = persistCases(cases);

  if (idbSuccess) {
    return { success: true };
  }

  // If IndexedDB failed or is unavailable, report the localStorage status
  return {
    success: lsRes.success,
    quotaExceeded: lsRes.quotaExceeded,
    error: idbError || lsRes.error
  };
}

/**
 * Persists a single case asynchronously to IndexedDB.
 */
export async function saveCaseAsync(caseData: AnalysisCase): Promise<{ success: boolean; error?: string }> {
  if (isIndexedDBAvailable()) {
    return await saveCase(caseData);
  }
  return { success: false, error: 'IndexedDB is unavailable' };
}

/**
 * Deletes a single case asynchronously from IndexedDB.
 */
export async function deleteCaseAsync(caseId: string): Promise<{ success: boolean; error?: string }> {
  if (isIndexedDBAvailable()) {
    return await deleteCase(caseId);
  }
  return { success: false, error: 'IndexedDB is unavailable' };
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

export { estimateStorageQuota, requestPersistentStorage };
