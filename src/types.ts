export type UserRole = 'doctor' | 'student';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  clinicalRole?: string;
  institution?: string;
  professionalId?: string;
  specialty?: string;
  university?: string;
  program?: string;
  yearOfStudy?: string;
  avatarUrl: string;
  notifications: {
    newCaseAssignments: boolean;
    aiAnalysisComplete: boolean;
    weeklyReports: boolean;
  };
  twoFactorEnabled: boolean;
}

export type OpmdCondition = 
  | 'Oral Leukoplakia (OLK)'
  | 'Oral Lichen Planus (OLP)'
  | 'Oral Submucous Fibrosis (OSF)'
  | 'Oral Erythroplakia'
  | 'Oral Squamous Cell Carcinoma (OSCC / OCA)'
  | 'Benign / Normal Mucosa'
  | 'Indeterminate / Equivocal';

export type PriorityLevel = 'High Priority' | 'Routine Review' | 'Low Confidence' | 'Completed';

export type ModelArchitecture = 
  | 'MobileNetV4-OPMD'
  | 'MobileNetV3-Large'
  | 'MobileNet-Custom'
  | 'ResNet-50'
  | 'EfficientNet-B0';

export interface DatasetSample {
  id: string;
  name: string;
  condition: OpmdCondition;
  clinicalSite: string;
  imageUrl: string;
  source: 'uploaded' | 'benchmark';
  dateAdded: string;
  biopsyConfirmed?: boolean;
}

export interface TrainingConfig {
  architecture: ModelArchitecture;
  epochs: number;
  batchSize: number;
  learningRate: number;
  optimizer: 'AdamW' | 'SGD' | 'RMSprop';
  augmentations: {
    clahe: boolean;
    rotation: boolean;
    flip: boolean;
    colorJitter: boolean;
  };
  trainSplit: number; // e.g. 75 (%)
}

export interface EpochMetric {
  epoch: number;
  trainLoss: number;
  valLoss: number;
  trainAcc: number;
  valAcc: number;
}

export interface TrainingResult {
  modelId: string;
  modelName: string;
  architecture: ModelArchitecture;
  accuracy: number;
  sensitivity: number;
  specificity: number;
  f1Score: number;
  latencyMs: number;
  modelSizeMb: number;
  totalSamples: number;
  trainedAt: string;
  history: EpochMetric[];
  confusionMatrix: {
    classes: string[];
    matrix: number[][]; // [row=actual, col=predicted]
  };
}

export interface TrainedModel {
  id: string;
  name: string;
  architecture: ModelArchitecture;
  accuracy: number;
  samplesCount: number;
  dateTrained: string;
  isActive: boolean;
  modelSize: string;
  latency: string;
}

export interface AnalysisCase {
  id: string;
  caseNumber: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientSex: 'Male' | 'Female' | 'Other';
  habits: string[];
  clinicalSite: 'Buccal Mucosa' | 'Lateral Tongue' | 'Floor of Mouth' | 'Hard Palate' | 'Soft Palate' | 'Labial Mucosa' | 'Gingiva';
  symptomDuration: string;
  date: string;
  imageUrl: string;
  status: 'Review Pending' | 'Completed' | 'Requires Review';
  priority: PriorityLevel;
  primaryFinding: OpmdCondition;
  confidence: number;
  modelUsed?: string;
  probabilityDistribution: {
    condition: string;
    code: string;
    percentage: number;
    risk: 'high' | 'moderate' | 'low';
  }[];
  gradCamRegion: {
    x: number; // %
    y: number; // %
    radius: number; // %
    intensity: number;
  };
  gradcamHeatmapImage?: string;
  clinicalNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  recommendedAction?: 'Biopsy Recommended' | 'Surgical Referral' | '2-Week Followup' | 'Routine Monitoring' | 'Educational Case' | 'Specialist Biopsy & Clinical Correlation' | 'Urgent Biopsy & Oncologic Referral' | 'Specialist Biopsy Recommended';
  reportType: 'Clinical Diagnostic' | 'Educational Case';
  isIndeterminate?: boolean;
  topCandidateFinding?: string;
  uncertaintyReasons?: string[];
  top3Candidates?: {
    rank: number;
    condition: string;
    code: string;
    relativeScore: number;
    risk: 'high' | 'moderate' | 'low';
  }[];
  imageQuality?: {
    passed: boolean;
    status: 'Good' | 'Acceptable' | 'Insufficient';
    warnings: string[];
    metrics: Record<string, any>;
    disclaimer?: string;
  };
  scoreDisclaimer?: string;
  images?: CaseImageRecord[];
  primaryImageId?: string;
  caseSummaryNotes?: string;
  patientHistory?: PatientClinicalHistory;
  imageBlob?: Blob;
  gradcamHeatmapBlob?: Blob;
  isDemoCase?: boolean;
  lastSavedAt?: string;
}

export interface PatientClinicalHistory {
  lesionDuration?: string;
  progression?: string;
  painLevel?: 'None' | 'Mild / Intermittent' | 'Severe / Persistent';
  burningSensation?: boolean;
  bleeding?: 'None' | 'Spontaneous' | 'On Contact / Mastication';
  ulceration?: 'Absent' | 'Superficial Erosion' | 'Deep / Indurated Crater';
  difficultyEatingOrSwallowing?: boolean;
  trismusLevel?: 'None (>35mm)' | 'Mild (30-35mm)' | 'Moderate (20-30mm)' | 'Severe (<20mm)';
  medicalHistory?: string[];
  medicalHistoryNotes?: string;
  medications?: string;
  tobaccoExposure?: {
    type?: 'Smoking' | 'Smokeless' | 'Both' | 'None';
    durationYears?: number;
    intensity?: string;
  };
  arecaNutExposure?: {
    chewing?: boolean;
    durationYears?: number;
    frequency?: string;
  };
  alcoholExposure?: {
    status?: 'None' | 'Occasional / Social' | 'Moderate' | 'Heavy';
    durationYears?: number;
  };
  additionalNotes?: string;
}

export interface ConditionReferenceData {
  canonicalCode: 'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF';
  canonicalName: string;
  displayName: string;
  category: 'Normal Mucosa' | 'Malignant Neoplasm' | 'Oral Potentially Malignant Disorder (OPMD)';
  whoClassification: string;
  typicalVisualFeatures: string[];
  commonSymptoms: string[];
  commonAnatomicalSites: string[];
  relevantRiskFactors: string[];
  overlappingCharacteristics: string[];
  evaluationIndications: string[];
  biopsyRationale: string;
  literatureCitations: string[];
}

export type AnnotationTool = 'rectangle' | 'polygon' | 'freehand';

export interface AnnotationPoint {
  x: number; // percentage (0 to 100)
  y: number; // percentage (0 to 100)
}

export interface LesionAnnotation {
  id: string;
  tool: AnnotationTool;
  coordinates: {
    x: number; // %
    y: number; // %
    width?: number; // % (for rectangle)
    height?: number; // % (for rectangle)
    points?: AnnotationPoint[]; // % (for polygon and freehand)
  };
  label?: string;
  notes?: string;
  color?: string;
  createdAt?: string;
}

export interface CaseImageRecord {
  id: string;
  imageUrl: string;
  filename: string;
  fileSize?: number;
  uploadedAt: string;
  isPrimary: boolean;
  prediction?: {
    primaryFinding: OpmdCondition;
    confidence: number;
    probabilityDistribution: {
      condition: string;
      code: string;
      percentage: number;
      risk: 'high' | 'moderate' | 'low';
    }[];
    gradCamRegion: {
      x: number;
      y: number;
      radius: number;
      intensity: number;
    };
    gradCamHeatmapImage?: string;
    recommendedAction?: AnalysisCase['recommendedAction'];
    clinicalExplanation?: string;
    isIndeterminate?: boolean;
    topCandidateFinding?: string;
    uncertaintyReasons?: string[];
    top3Candidates?: {
      rank: number;
      condition: string;
      code: string;
      relativeScore: number;
      risk: 'high' | 'moderate' | 'low';
    }[];
    imageQuality?: {
      passed: boolean;
      status: 'Good' | 'Acceptable' | 'Insufficient';
      warnings: string[];
      metrics: Record<string, any>;
      disclaimer?: string;
    };
    scoreDisclaimer?: string;
  };
  annotations: LesionAnnotation[];
  opticalInspection?: {
    zoom: number;
    rotation: number;
  };
  confidence?: number;
  image_quality?: {
    passed: boolean;
    status: 'Good' | 'Acceptable' | 'Insufficient';
    warnings: string[];
    metrics?: Record<string, any>;
    disclaimer?: string;
  };
  top3_candidates?: {
    rank: number;
    condition: string;
    code: string;
    relativeScore: number;
    risk: 'high' | 'moderate' | 'low';
  }[];
  is_indeterminate?: boolean;
  uncertainty_reasons?: string[];
  imageBlob?: Blob;
  gradCamBlob?: Blob;
}

export type OralImageRecord = CaseImageRecord;

export interface StudyModule {
  id: string;
  title: string;
  category: 'Core Pathway' | 'AI Technology' | 'Pathology' | 'Clinical Skills';
  description: string;
  progress: number;
  icon: string;
  badge?: string;
  readTime: string;
  completed: boolean;
  sections: {
    title: string;
    content: string;
    keyPoints?: string[];
  }[];
}
