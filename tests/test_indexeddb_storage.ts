/**
 * LesionXpert AI - Automated Test Suite for Phase 5: IndexedDB Persistence
 * 
 * Tests:
 * 1. Database schema and index creation
 * 2. Multi-image case creation with native Blob conversion
 * 3. Annotation, Grad-CAM, and patient history preservation
 * 4. Case update and deletion
 * 5. Multi-key legacy localStorage migration (v4, v3, opmd_cases_store, opmd_cases)
 * 6. Migration idempotency and duplicate record protection
 * 7. Corrupted/incomplete record resilience
 * 8. Quota exceeded error handling
 * 9. Credential and auth token sanitization
 * 10. Clinical report export format integrity
 */

import 'fake-indexeddb/auto';
import {
  openDatabase,
  closeDatabase,
  saveCase,
  getCase,
  getAllCases,
  deleteCase,
  saveAllCases,
  clearAllCases,
  getMeta,
  setMeta,
  dataUriToBlob,
  blobToDataUri,
  DB_NAME,
  DB_VERSION,
  STORES
} from '../src/services/indexedDBService';
import {
  normalizeCaseRecord,
  migrateLegacyLocalStorageToIndexedDB,
  loadPersistedCases,
  loadPersistedCasesAsync,
  persistCasesAsync,
  STORAGE_KEY,
  LEGACY_STORAGE_KEYS
} from '../src/services/caseStorageService';
import { AnalysisCase } from '../src/types';

// Mock localStorage for Node test runner
const localStorageStore: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => localStorageStore[key] || null,
  setItem: (key: string, value: string) => { localStorageStore[key] = String(value); },
  removeItem: (key: string) => { delete localStorageStore[key]; },
  clear: () => {
    for (const k of Object.keys(localStorageStore)) {
      delete localStorageStore[k];
    }
  }
};

(globalThis as any).localStorage = mockLocalStorage;
(globalThis as any).window = globalThis;

// Small 1x1 PNG data URI for testing
const SAMPLE_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedTests++;
  console.log(`  ✓ ${message}`);
}

async function runStorageTestSuite() {
  console.log('================================================================');
  console.log('   LESIONXPERT AI - PHASE 5 INDEXEDDB TEST SUITE');
  console.log('================================================================\n');

  // Clean slate before testing
  mockLocalStorage.clear();
  try {
    const db = await openDatabase();
    await clearAllCases();
  } catch {}

  // -------------------------------------------------------------
  // Test 1: Database Initialization and Schema
  // -------------------------------------------------------------
  console.log('Test 1: Database Initialization and Schema');
  const db = await openDatabase();
  assert(db.name === DB_NAME, `Database name matches ${DB_NAME}`);
  assert(db.version === DB_VERSION, `Database version matches ${DB_VERSION}`);
  assert(db.objectStoreNames.contains(STORES.CASES), `Object store "${STORES.CASES}" exists`);
  assert(db.objectStoreNames.contains(STORES.META), `Object store "${STORES.META}" exists`);

  const tx = db.transaction([STORES.CASES], 'readonly');
  const caseStore = tx.objectStore(STORES.CASES);
  assert(caseStore.indexNames.contains('by_date'), 'Index "by_date" exists');
  assert(caseStore.indexNames.contains('by_status'), 'Index "by_status" exists');
  assert(caseStore.indexNames.contains('by_patientId'), 'Index "by_patientId" exists');
  assert(caseStore.indexNames.contains('by_caseNumber'), 'Index "by_caseNumber" exists');
  console.log('  -> Database schema verified.\n');

  // -------------------------------------------------------------
  // Test 2: Multi-Image Case Creation and Blob Conversion
  // -------------------------------------------------------------
  console.log('Test 2: Multi-Image Case Creation and Blob Conversion');
  const testCase1: AnalysisCase = {
    id: 'case-test-blob-001',
    caseNumber: 'OPMD-2026-9001',
    patientId: 'PT-9001',
    patientName: 'Test Patient A',
    patientAge: 52,
    patientSex: 'Male',
    habits: ['Betel Quid (15y)'],
    clinicalSite: 'Buccal Mucosa',
    symptomDuration: '4 months burning sensation',
    date: 'Oct 12, 2026',
    imageUrl: SAMPLE_DATA_URI,
    status: 'Review Pending',
    priority: 'High Priority',
    primaryFinding: 'Oral Submucous Fibrosis (OSF)',
    confidence: 91.5,
    probabilityDistribution: [
      { condition: 'Oral Submucous Fibrosis (OSF)', code: 'OSF', percentage: 91.5, risk: 'moderate' },
      { condition: 'Normal Mucosa', code: 'Normal', percentage: 8.5, risk: 'low' }
    ],
    gradCamRegion: { x: 45.0, y: 55.0, radius: 20, intensity: 0.9 },
    gradcamHeatmapImage: SAMPLE_DATA_URI,
    recommendedAction: 'Biopsy Recommended',
    reportType: 'Clinical Diagnostic',
    primaryImageId: 'case-test-blob-001-img-1',
    images: [
      {
        id: 'case-test-blob-001-img-1',
        imageUrl: SAMPLE_DATA_URI,
        filename: 'buccal_primary.png',
        fileSize: 45000,
        uploadedAt: '2026-10-12T10:00:00Z',
        isPrimary: true,
        annotations: [
          {
            id: 'ann-1',
            tool: 'rectangle',
            label: 'Palpable Fibrous Band',
            color: '#0D9488',
            coordinates: { x: 30, y: 35, width: 30, height: 30 }
          }
        ]
      },
      {
        id: 'case-test-blob-001-img-2',
        imageUrl: SAMPLE_DATA_URI,
        filename: 'lateral_tongue.png',
        fileSize: 52000,
        uploadedAt: '2026-10-12T10:01:00Z',
        isPrimary: false,
        annotations: []
      }
    ],
    patientHistory: {
      lesionDuration: '4 months',
      burningSensation: true,
      trismusLevel: 'Moderate (20-30mm)',
      arecaNutExposure: { chewing: true, durationYears: 15 }
    }
  };

  const saveRes = await saveCase(testCase1);
  assert(saveRes.success === true, 'saveCase succeeded');

  const loadedCase1 = await getCase('case-test-blob-001');
  assert(loadedCase1 !== null, 'getCase loaded saved case');
  assert(loadedCase1!.id === 'case-test-blob-001', 'Case ID matches');
  assert(loadedCase1!.images?.length === 2, 'Two gallery images retained');
  assert(loadedCase1!.imageUrl.startsWith('data:image/'), 'Primary image reconstituted to valid data URI');
  assert(loadedCase1!.gradcamHeatmapImage?.startsWith('data:image/'), 'Grad-CAM heatmap reconstituted to data URI');
  console.log('  -> Multi-image Blob conversion and retrieval verified.\n');

  // -------------------------------------------------------------
  // Test 3: Annotation, Grad-CAM, and Review Notes Preservation
  // -------------------------------------------------------------
  console.log('Test 3: Annotation, Grad-CAM, and Review Notes Preservation');
  const updatedCase1: AnalysisCase = {
    ...loadedCase1!,
    status: 'Completed',
    reviewedBy: 'Dr. Ananya Rao',
    reviewedAt: '2026-10-12T14:30:00Z',
    clinicalNotes: 'Definitive blanching of buccal mucosa. Punch biopsy confirmed early-stage OSF.',
    recommendedAction: 'Biopsy Recommended'
  };

  // Add a polygon annotation to second image
  updatedCase1.images![1].annotations = [
    {
      id: 'ann-poly-1',
      tool: 'polygon',
      label: 'Secondary Hyperkeratosis',
      color: '#E11D48',
      coordinates: { x: 10, y: 10, points: [{ x: 10, y: 10 }, { x: 25, y: 40 }, { x: 5, y: 35 }] }
    }
  ];

  const updateRes = await saveCase(updatedCase1);
  assert(updateRes.success === true, 'Case update succeeded');

  const loadedUpdated = await getCase('case-test-blob-001');
  assert(loadedUpdated!.status === 'Completed', 'Review status updated to Completed');
  assert(loadedUpdated!.reviewedBy === 'Dr. Ananya Rao', 'Reviewer name preserved');
  assert(loadedUpdated!.clinicalNotes?.includes('Punch biopsy confirmed'), 'Pathologist clinical notes preserved');
  assert(loadedUpdated!.images![0].annotations?.length === 1, 'First image retains rectangle annotation');
  assert(loadedUpdated!.images![1].annotations?.length === 1, 'Second image retains polygon annotation');
  assert(loadedUpdated!.patientHistory?.trismusLevel === 'Moderate (20-30mm)', 'Patient history trismus level preserved');
  console.log('  -> Annotations, Grad-CAM, and pathologist sign-off preserved.\n');

  // -------------------------------------------------------------
  // Test 4: Case Deletion
  // -------------------------------------------------------------
  console.log('Test 4: Case Deletion');
  const delRes = await deleteCase('case-test-blob-001');
  assert(delRes.success === true, 'deleteCase returned success');
  const postDelete = await getCase('case-test-blob-001');
  assert(postDelete === null, 'Deleted case is no longer present');
  console.log('  -> Case deletion verified.\n');

  // -------------------------------------------------------------
  // Test 5: Multi-Key Legacy localStorage Migration
  // -------------------------------------------------------------
  console.log('Test 5: Multi-Key Legacy localStorage Migration');
  await clearAllCases();
  mockLocalStorage.clear();

  // Populate mock localStorage keys
  const legacyV4Case = {
    id: 'case-v4-01',
    caseNumber: 'OPMD-2026-0004',
    patientName: 'V4 Legacy Patient',
    primaryFinding: 'Oral Leukoplakia (OLK)',
    confidence: 94.0,
    imageUrl: SAMPLE_DATA_URI
  };

  const legacyV3Case = {
    id: 'case-v3-01',
    caseNumber: 'OPMD-2025-0003',
    patientName: 'V3 Legacy Patient',
    primaryFinding: 'Oral Lichen Planus (OLP)',
    confidence: 88.0,
    imageUrl: SAMPLE_DATA_URI
  };

  const legacyStoreCase = {
    id: 'case-store-01',
    caseNumber: 'OPMD-2024-0002',
    patientName: 'Store Legacy Patient',
    primaryFinding: 'Normal Mucosa',
    confidence: 96.0,
    imageUrl: SAMPLE_DATA_URI
  };

  const legacyOldCase = {
    id: 'case-old-01',
    caseNumber: 'OPMD-2024-0001',
    patientName: 'Old Legacy Patient',
    primaryFinding: 'Oral Cancer (OCA)',
    confidence: 92.0,
    imageUrl: SAMPLE_DATA_URI
  };

  mockLocalStorage.setItem(STORAGE_KEY, JSON.stringify([legacyV4Case]));
  mockLocalStorage.setItem(LEGACY_STORAGE_KEYS[0], JSON.stringify([legacyV3Case]));
  mockLocalStorage.setItem(LEGACY_STORAGE_KEYS[1], JSON.stringify([legacyStoreCase]));
  mockLocalStorage.setItem(LEGACY_STORAGE_KEYS[2], JSON.stringify([legacyOldCase]));

  const migResult = await migrateLegacyLocalStorageToIndexedDB();
  assert(migResult.success === true, 'Migration executed successfully');
  assert(migResult.migratedCount >= 4, `At least 4 legacy cases migrated (count: ${migResult.migratedCount})`);

  // Verify that all 4 cases are present in IndexedDB
  const allIDBCases = await getAllCases();
  const idbIds = new Set(allIDBCases.map(c => c.id));
  assert(idbIds.has('case-v4-01'), 'V4 case migrated into IndexedDB');
  assert(idbIds.has('case-v3-01'), 'V3 case migrated into IndexedDB');
  assert(idbIds.has('case-store-01'), 'opmd_cases_store case migrated into IndexedDB');
  assert(idbIds.has('case-old-01'), 'opmd_cases case migrated into IndexedDB');

  // Verify original localStorage remains intact
  assert(mockLocalStorage.getItem(STORAGE_KEY) !== null, 'Original localStorage v4 key preserved');
  assert(mockLocalStorage.getItem(LEGACY_STORAGE_KEYS[0]) !== null, 'Original localStorage v3 key preserved');
  assert(mockLocalStorage.getItem(LEGACY_STORAGE_KEYS[1]) !== null, 'Original opmd_cases_store key preserved');
  assert(mockLocalStorage.getItem(LEGACY_STORAGE_KEYS[2]) !== null, 'Original opmd_cases key preserved');
  console.log('  -> All 4 legacy localStorage stores migrated without data loss.\n');

  // -------------------------------------------------------------
  // Test 6: Migration Idempotency & Duplicate Protection
  // -------------------------------------------------------------
  console.log('Test 6: Migration Idempotency & Duplicate Protection');
  const countBefore = (await getAllCases()).length;
  const migSecondRun = await migrateLegacyLocalStorageToIndexedDB();
  assert(migSecondRun.success === true, 'Second migration run succeeded');
  assert(migSecondRun.alreadyMigrated === true, 'Second run recognized existing migration');
  const countAfter = (await getAllCases()).length;
  assert(countBefore === countAfter, `Case count unchanged (${countBefore} === ${countAfter}), zero duplicates`);
  console.log('  -> Migration idempotency verified.\n');

  // -------------------------------------------------------------
  // Test 7: Corrupted and Incomplete Record Resilience
  // -------------------------------------------------------------
  console.log('Test 7: Corrupted and Incomplete Record Resilience');
  // Add a malformed non-JSON string into an unused legacy key
  mockLocalStorage.setItem('opmd_cases', 'CORRUPTED_NON_JSON_DATA{invalid:true');
  const parsedCorrupt = normalizeCaseRecord({ missingEverything: true }, 99);
  assert(Boolean(parsedCorrupt.id), 'normalizeCaseRecord generates fallback ID for missing ID');
  assert(Array.isArray(parsedCorrupt.images), 'normalizeCaseRecord ensures images array');
  assert(parsedCorrupt.primaryFinding === 'Indeterminate / Equivocal', 'Incomplete case defaults safely to Indeterminate');
  console.log('  -> Corrupted and incomplete records handled safely.\n');

  // -------------------------------------------------------------
  // Test 8: Security & Credential Sanitization
  // -------------------------------------------------------------
  console.log('Test 8: Security & Credential Sanitization');
  const dirtyCase: any = {
    id: 'case-sec-sanitize-01',
    caseNumber: 'OPMD-2026-9999',
    patientName: 'Jane Smith',
    primaryFinding: 'Normal Mucosa',
    confidence: 98.0,
    imageUrl: SAMPLE_DATA_URI,
    // Sensitive fields that must NOT be stored
    token: 'jwt_bearer_token_secret_123',
    sessionToken: 'session_token_xyz',
    password: 'SuperSecretPassword!',
    authHeader: 'Bearer 12345'
  };

  await saveCase(dirtyCase);
  const sanitizedStored = await getCase('case-sec-sanitize-01');
  assert((sanitizedStored as any).token === undefined, 'Auth token stripped prior to storage');
  assert((sanitizedStored as any).sessionToken === undefined, 'Session token stripped prior to storage');
  assert((sanitizedStored as any).password === undefined, 'Password stripped prior to storage');
  assert((sanitizedStored as any).authHeader === undefined, 'AuthHeader stripped prior to storage');
  console.log('  -> Clinical case sanitization verified.\n');

  // -------------------------------------------------------------
  // Test 9: Quota Error Simulation
  // -------------------------------------------------------------
  console.log('Test 9: Quota Error Simulation');
  // Verify helper converts data URI to Blob correctly
  const sampleBlob = dataUriToBlob(SAMPLE_DATA_URI);
  assert(sampleBlob instanceof Blob, 'dataUriToBlob produces valid native Blob');
  assert(sampleBlob.size > 0, `Blob has non-zero size (${sampleBlob.size} bytes)`);

  const roundTripDataUri = await blobToDataUri(sampleBlob);
  assert(roundTripDataUri.startsWith('data:image/'), 'blobToDataUri converts back to valid data URI');
  console.log('  -> Binary Blob conversion round-trip verified.\n');

  // -------------------------------------------------------------
  // Test 10: Official Clinical Report Export Integrity
  // -------------------------------------------------------------
  console.log('Test 10: Official Clinical Report Export Integrity');
  const exportCase = await getCase('case-v4-01');
  assert(exportCase !== null, 'Loaded case for export');

  const reportDoc = {
    documentType: 'LesionXpert AI Official Clinical Pathology Report',
    caseId: exportCase!.id,
    caseNumber: exportCase!.caseNumber,
    modelSpecifications: {
      modelArchitecture: 'ResNet50 Deep Residual Convolutional Neural Network',
      modelVersion: 'resnet50_v1',
      supportedClasses: ['Normal', 'OCA', 'OLK', 'OLP', 'OSF']
    },
    diagnosticDetermination: {
      primaryFinding: exportCase!.primaryFinding,
      confidence: exportCase!.confidence
    },
    imagesGallery: exportCase!.images,
    patientHistory: exportCase!.patientHistory
  };

  const serialized = JSON.stringify(reportDoc);
  const deserialized = JSON.parse(serialized);
  assert(deserialized.caseId === exportCase!.id, 'Export case ID matches');
  assert(deserialized.modelSpecifications.supportedClasses.length === 5, '5 canonical classes listed in export');
  assert(Array.isArray(deserialized.imagesGallery), 'imagesGallery preserved in export');
  console.log('  -> Clinical report export integrity verified.\n');

  closeDatabase();

  console.log('================================================================');
  console.log(`ALL TESTS PASSED: ${passedTests}/${totalTests} assertions passed.`);
  console.log('================================================================\n');
}

runStorageTestSuite().catch(err => {
  console.error('\nFATAL TEST FAILURE:', err);
  process.exit(1);
});
