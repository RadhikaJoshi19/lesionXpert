/**
 * LesionXpert AI - Clinical IndexedDB Persistence Engine
 * 
 * Provides robust asynchronous client-side storage for high-resolution intraoral
 * photographic cases, Grad-CAM activation heatmaps, clinician vector annotations,
 * structured patient clinical histories, and pathologist review workflows.
 * 
 * Storage Characteristics:
 * - Native binary Blob persistence for images to minimize heap and disk footprints.
 * - Indexed on case date, review status, patient ID, and case number.
 * - Transaction-safe operations with quota resilience and upgrade handling.
 * - Strict segregation of clinical data: never persists auth tokens or secrets.
 * 
 * Clinical Disclaimer:
 * Browser-based IndexedDB storage is device- and profile-local. It is subject
 * to browser cache-clearing policies and does not replace certified, encrypted,
 * HIPAA/GDPR-compliant hospital PACS or institutional server-side clinical archives.
 */

import { AnalysisCase, CaseImageRecord } from '../types';

export const DB_NAME = 'LesionXpertClinicalDB';
export const DB_VERSION = 1;

export const STORES = {
  CASES: 'cases',
  META: 'meta'
} as const;

let dbInstance: IDBDatabase | null = null;
let dbOpenPromise: Promise<IDBDatabase> | null = null;

/**
 * Checks whether IndexedDB is available in the current runtime environment.
 */
export function isIndexedDBAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

/**
 * Converts a base64 Data URI into a native binary Blob.
 */
export function dataUriToBlob(dataUri: string): Blob {
  if (!dataUri || !dataUri.startsWith('data:')) {
    throw new Error('Invalid Data URI supplied to dataUriToBlob');
  }

  const parts = dataUri.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const byteString = atob(parts[1] || '');
  const arrayBuffer = new ArrayBuffer(byteString.length);
  const uint8Array = new Uint8Array(arrayBuffer);

  for (let i = 0; i < byteString.length; i++) {
    uint8Array[i] = byteString.charCodeAt(i);
  }

  return new Blob([uint8Array], { type: mime });
}

/**
 * Converts a native Blob into a base64 Data URI.
 * Supports both standard browser environments and Node/testing runtimes.
 */
export async function blobToDataUri(blob: Blob): Promise<string> {
  if (!blob) return '';

  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          resolve('');
        }
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
  }

  // Node.js / test environment fallback
  const arrayBuffer = await blob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return `data:${blob.type || 'image/jpeg'};base64,${buffer.toString('base64')}`;
}

/**
 * Strips any sensitive credentials or authentication tokens from case payloads.
 */
export function sanitizeCaseForStorage(rawCase: AnalysisCase): AnalysisCase {
  const sanitized = { ...rawCase };
  delete (sanitized as any).token;
  delete (sanitized as any).sessionToken;
  delete (sanitized as any).password;
  delete (sanitized as any).authHeader;
  delete (sanitized as any).secret;
  return sanitized;
}

/**
 * Converts inline base64 image strings into native Blobs for compact storage in IndexedDB.
 */
export function prepareCaseForBlobStorage(rawCase: AnalysisCase): AnalysisCase {
  const prepared = sanitizeCaseForStorage(rawCase);

  // 1. Primary image Blob conversion
  if (prepared.imageUrl && prepared.imageUrl.startsWith('data:') && !prepared.imageBlob) {
    try {
      prepared.imageBlob = dataUriToBlob(prepared.imageUrl);
    } catch {
      // Retain string if conversion fails
    }
  }

  // 2. Case-level Grad-CAM heatmap Blob conversion
  if (prepared.gradcamHeatmapImage && prepared.gradcamHeatmapImage.startsWith('data:') && !prepared.gradcamHeatmapBlob) {
    try {
      prepared.gradcamHeatmapBlob = dataUriToBlob(prepared.gradcamHeatmapImage);
    } catch {
      // Retain string if conversion fails
    }
  }

  // 3. Multi-image gallery items conversion
  if (Array.isArray(prepared.images)) {
    prepared.images = prepared.images.map((img: CaseImageRecord) => {
      const imgCopy = { ...img };
      if (imgCopy.imageUrl && imgCopy.imageUrl.startsWith('data:') && !imgCopy.imageBlob) {
        try {
          imgCopy.imageBlob = dataUriToBlob(imgCopy.imageUrl);
        } catch {
          // Retain string
        }
      }
      if (imgCopy.prediction?.gradCamHeatmapImage && imgCopy.prediction.gradCamHeatmapImage.startsWith('data:') && !imgCopy.gradCamBlob) {
        try {
          imgCopy.gradCamBlob = dataUriToBlob(imgCopy.prediction.gradCamHeatmapImage);
        } catch {
          // Retain string
        }
      }
      return imgCopy;
    });
  }

  prepared.lastSavedAt = new Date().toISOString();
  return prepared;
}

/**
 * Reconstitutes Blob properties back into usable Data URIs for React component rendering.
 */
export async function reconstituteCaseFromStorage(storedCase: AnalysisCase): Promise<AnalysisCase> {
  const reconstituted = { ...storedCase };

  // 1. Primary image reconstitution
  if (reconstituted.imageBlob && (!reconstituted.imageUrl || !reconstituted.imageUrl.startsWith('data:'))) {
    try {
      reconstituted.imageUrl = await blobToDataUri(reconstituted.imageBlob);
    } catch (err) {
      console.warn(`[IndexedDB] Could not reconstitute primary image for case ${storedCase.id}:`, err);
    }
  }

  // 2. Case-level Grad-CAM heatmap reconstitution
  if (reconstituted.gradcamHeatmapBlob && (!reconstituted.gradcamHeatmapImage || !reconstituted.gradcamHeatmapImage.startsWith('data:'))) {
    try {
      reconstituted.gradcamHeatmapImage = await blobToDataUri(reconstituted.gradcamHeatmapBlob);
    } catch (err) {
      console.warn(`[IndexedDB] Could not reconstitute Grad-CAM for case ${storedCase.id}:`, err);
    }
  }

  // 3. Multi-image gallery reconstitution
  if (Array.isArray(reconstituted.images)) {
    const updatedImages: CaseImageRecord[] = [];
    for (const img of reconstituted.images) {
      const imgCopy = { ...img };
      if (imgCopy.imageBlob && (!imgCopy.imageUrl || !imgCopy.imageUrl.startsWith('data:'))) {
        try {
          imgCopy.imageUrl = await blobToDataUri(imgCopy.imageBlob);
        } catch (err) {
          console.warn(`[IndexedDB] Could not reconstitute gallery image ${img.id}:`, err);
        }
      }
      if (imgCopy.gradCamBlob && imgCopy.prediction && (!imgCopy.prediction.gradCamHeatmapImage || !imgCopy.prediction.gradCamHeatmapImage.startsWith('data:'))) {
        try {
          imgCopy.prediction.gradCamHeatmapImage = await blobToDataUri(imgCopy.gradCamBlob);
        } catch (err) {
          console.warn(`[IndexedDB] Could not reconstitute prediction Grad-CAM ${img.id}:`, err);
        }
      }
      updatedImages.push(imgCopy);
    }
    reconstituted.images = updatedImages;
  }

  return reconstituted;
}

/**
 * Opens or returns the active IndexedDB connection.
 */
export async function openDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDBAvailable()) {
    throw new Error('IndexedDB is not supported or accessible in this environment.');
  }

  if (dbInstance) {
    return dbInstance;
  }

  if (dbOpenPromise) {
    return dbOpenPromise;
  }

  dbOpenPromise = new Promise((resolve, reject) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = request.result;

        // 1. Cases Store
        if (!db.objectStoreNames.contains(STORES.CASES)) {
          const caseStore = db.createObjectStore(STORES.CASES, { keyPath: 'id' });
          caseStore.createIndex('by_date', 'date', { unique: false });
          caseStore.createIndex('by_status', 'status', { unique: false });
          caseStore.createIndex('by_patientId', 'patientId', { unique: false });
          caseStore.createIndex('by_caseNumber', 'caseNumber', { unique: false });
        }

        // 2. Metadata Store
        if (!db.objectStoreNames.contains(STORES.META)) {
          db.createObjectStore(STORES.META, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        dbInstance = request.result;

        dbInstance.onversionchange = () => {
          dbInstance?.close();
          dbInstance = null;
          dbOpenPromise = null;
          console.warn('[IndexedDB] Database version changed elsewhere. Connection closed.');
        };

        dbInstance.onerror = (e) => {
          console.error('[IndexedDB] Database error:', e);
        };

        resolve(dbInstance);
      };

      request.onerror = () => {
        dbOpenPromise = null;
        reject(request.error || new Error('Failed to open IndexedDB'));
      };

      request.onblocked = () => {
        console.warn('[IndexedDB] Database upgrade blocked by another open tab/connection.');
      };
    } catch (err) {
      dbOpenPromise = null;
      reject(err);
    }
  });

  return dbOpenPromise;
}

/**
 * Closes the active database connection. Useful for test cleanups and resets.
 */
export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  dbOpenPromise = null;
}

/**
 * Persists an individual analysis case record to IndexedDB.
 */
export async function saveCase(caseData: AnalysisCase): Promise<{ success: boolean; error?: string; quotaExceeded?: boolean }> {
  try {
    const db = await openDatabase();
    const preparedCase = prepareCaseForBlobStorage(caseData);

    return new Promise((resolve) => {
      const tx = db.transaction([STORES.CASES], 'readwrite');
      const store = tx.objectStore(STORES.CASES);

      const request = store.put(preparedCase);

      request.onsuccess = () => {
        // Wait for tx completion for durable write
      };

      tx.oncomplete = () => {
        resolve({ success: true });
      };

      tx.onerror = () => {
        const err = tx.error;
        const isQuota = err?.name === 'QuotaExceededError';
        resolve({
          success: false,
          quotaExceeded: isQuota,
          error: isQuota
            ? 'Browser IndexedDB storage quota exceeded.'
            : (err?.message || 'Transaction failed')
        });
      };

      tx.onabort = () => {
        resolve({
          success: false,
          error: tx.error?.message || 'Transaction aborted'
        });
      };
    });
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not access IndexedDB'
    };
  }
}

/**
 * Retrieves a single case by ID from IndexedDB.
 */
export async function getCase(id: string): Promise<AnalysisCase | null> {
  try {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.CASES], 'readonly');
      const store = tx.objectStore(STORES.CASES);
      const request = store.get(id);

      request.onsuccess = async () => {
        if (!request.result) {
          resolve(null);
          return;
        }
        try {
          const reconstituted = await reconstituteCaseFromStorage(request.result);
          resolve(reconstituted);
        } catch (recErr) {
          console.warn(`[IndexedDB] Reconstitution issue for case ${id}:`, recErr);
          resolve(request.result);
        }
      };

      request.onerror = () => {
        reject(request.error || new Error(`Failed to get case ${id}`));
      };
    });
  } catch (err) {
    console.warn(`[IndexedDB] getCase failed for ID ${id}:`, err);
    return null;
  }
}

/**
 * Loads all cases stored in IndexedDB.
 */
export async function getAllCases(): Promise<AnalysisCase[]> {
  try {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.CASES], 'readonly');
      const store = tx.objectStore(STORES.CASES);
      const request = store.getAll();

      request.onsuccess = async () => {
        const rawResults: AnalysisCase[] = request.result || [];
        const processed: AnalysisCase[] = [];

        for (const raw of rawResults) {
          try {
            const reconstituted = await reconstituteCaseFromStorage(raw);
            processed.push(reconstituted);
          } catch {
            processed.push(raw);
          }
        }

        resolve(processed);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to retrieve all cases'));
      };
    });
  } catch (err) {
    console.warn('[IndexedDB] getAllCases failed:', err);
    return [];
  }
}

/**
 * Deletes a single case by ID from IndexedDB.
 */
export async function deleteCase(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const db = await openDatabase();

    return new Promise((resolve) => {
      const tx = db.transaction([STORES.CASES], 'readwrite');
      const store = tx.objectStore(STORES.CASES);

      store.delete(id);

      tx.oncomplete = () => {
        resolve({ success: true });
      };

      tx.onerror = () => {
        resolve({
          success: false,
          error: tx.error?.message || `Failed to delete case ${id}`
        });
      };
    });
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not access IndexedDB'
    };
  }
}

/**
 * Saves an array of cases atomically within a single IndexedDB transaction.
 */
export async function saveAllCases(
  casesList: AnalysisCase[]
): Promise<{ success: boolean; error?: string; count?: number; quotaExceeded?: boolean }> {
  try {
    const db = await openDatabase();

    return new Promise((resolve) => {
      const tx = db.transaction([STORES.CASES], 'readwrite');
      const store = tx.objectStore(STORES.CASES);

      let writeCount = 0;
      for (const item of casesList) {
        if (!item || !item.id) continue;
        const prepared = prepareCaseForBlobStorage(item);
        store.put(prepared);
        writeCount++;
      }

      tx.oncomplete = () => {
        resolve({ success: true, count: writeCount });
      };

      tx.onerror = () => {
        const err = tx.error;
        const isQuota = err?.name === 'QuotaExceededError';
        resolve({
          success: false,
          quotaExceeded: isQuota,
          error: isQuota
            ? 'Browser storage quota exceeded while saving cases.'
            : (err?.message || 'Batch write transaction failed')
        });
      };

      tx.onabort = () => {
        resolve({
          success: false,
          error: tx.error?.message || 'Batch write transaction aborted'
        });
      };
    });
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not access IndexedDB for batch write'
    };
  }
}

/**
 * Deletes all cases from the database. Useful for tests or authenticated administrative reset.
 */
export async function clearAllCases(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.CASES], 'readwrite');
    const store = tx.objectStore(STORES.CASES);
    store.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Retrieves a key-value item from the metadata store.
 */
export async function getMeta(key: string): Promise<any> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META], 'readonly');
      const store = tx.objectStore(STORES.META);
      const req = store.get(key);

      req.onsuccess = () => {
        resolve(req.result ? req.result.value : null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Sets a key-value item in the metadata store.
 */
export async function setMeta(key: string, value: any): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META], 'readwrite');
      const store = tx.objectStore(STORES.META);
      store.put({ key, value, updatedAt: new Date().toISOString() });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn(`[IndexedDB] setMeta failed for key ${key}:`, err);
  }
}

/**
 * Queries estimated storage quota and current usage from the browser StorageManager API.
 */
export async function estimateStorageQuota(): Promise<{
  quotaMb?: number;
  usageMb?: number;
  percentUsed?: number;
  isPersisted?: boolean;
}> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      const quotaMb = estimate.quota ? Math.round(estimate.quota / (1024 * 1024)) : undefined;
      const usageMb = estimate.usage ? Math.round((estimate.usage / (1024 * 1024)) * 100) / 100 : undefined;
      const percentUsed = estimate.quota && estimate.usage
        ? Math.round((estimate.usage / estimate.quota) * 1000) / 10
        : undefined;

      let isPersisted = false;
      if (navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }

      return { quotaMb, usageMb, percentUsed, isPersisted };
    }
  } catch (err) {
    console.warn('[IndexedDB] Storage quota estimation unavailable:', err);
  }
  return {};
}

/**
 * Requests persistent storage from the browser to prevent automated eviction.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch (err) {
    console.warn('[IndexedDB] Request persistent storage failed:', err);
  }
  return false;
}
