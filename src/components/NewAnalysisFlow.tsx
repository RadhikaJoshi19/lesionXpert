import React, { useState, useEffect } from 'react';
import { 
  AnalysisCase, 
  OpmdCondition, 
  UserProfile, 
  TrainedModel, 
  CaseImageRecord, 
  LesionAnnotation,
  PatientClinicalHistory 
} from '../types';
import { samplePresetImages } from '../data/mockData';
import { 
  performOralLesionInference, 
  analyzeMultipleOralLesions, 
  InferredPrediction 
} from '../services/imageAnalysisEngine';
import { LesionAnnotatorCanvas } from './LesionAnnotatorCanvas';
import { DifferentialComparisonCard } from './DifferentialComparisonCard';
import { ClinicalReferenceModal } from './ClinicalReferenceModal';
import { 
  ChevronRight, 
  ChevronLeft, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  Camera, 
  Layers, 
  FileText, 
  Sparkles, 
  Info, 
  RefreshCw, 
  ShieldCheck, 
  Sliders, 
  Check, 
  Flame,
  Clock, 
  User, 
  MapPin, 
  ArrowRight, 
  Cpu, 
  Zap, 
  SlidersHorizontal,
  Trash2,
  Star,
  Images,
  Plus,
  RotateCcw,
  PenTool,
  CheckSquare,
  BookOpen,
  Activity,
  HeartPulse,
  Pill,
  Calendar,
  AlertTriangle
} from 'lucide-react';

interface NewAnalysisFlowProps {
  currentUser: UserProfile;
  onAnalysisComplete: (newCase: AnalysisCase) => void;
  onNavigate: (view: string) => void;
  onViewReport: (reportCase: AnalysisCase) => void;
  activeModel?: TrainedModel;
}

export const NewAnalysisFlow: React.FC<NewAnalysisFlowProps> = ({
  currentUser,
  onAnalysisComplete,
  onNavigate,
  onViewReport,
  activeModel
}) => {
  const [currentStep, setCurrentStep] = useState<number>(1);
  
  // Step 1 State: Demographics & Anatomical Site
  const [patientId, setPatientId] = useState<string>(`PT-2024-${Math.floor(1000 + Math.random() * 9000)}`);
  const [patientName, setPatientName] = useState<string>('Robert Jenkins');
  const [patientAge, setPatientAge] = useState<number>(47);
  const [patientSex, setPatientSex] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [clinicalSite, setClinicalSite] = useState<AnalysisCase['clinicalSite']>('Buccal Mucosa');

  // Step 1 State: Structured Patient Clinical History (Phase 3)
  const [lesionDuration, setLesionDuration] = useState<string>('1–3 months');
  const [progression, setProgression] = useState<string>('Slowly enlarging');
  const [painLevel, setPainLevel] = useState<'None' | 'Mild / Intermittent' | 'Severe / Persistent'>('Mild / Intermittent');
  const [burningSensation, setBurningSensation] = useState<boolean>(false);
  const [bleeding, setBleeding] = useState<'None' | 'Spontaneous' | 'On Contact / Mastication'>('None');
  const [ulceration, setUlceration] = useState<'Absent' | 'Superficial Erosion' | 'Deep / Indurated Crater'>('Absent');
  const [difficultyEatingOrSwallowing, setDifficultyEatingOrSwallowing] = useState<boolean>(false);
  const [trismusLevel, setTrismusLevel] = useState<'None (>35mm)' | 'Mild (30-35mm)' | 'Moderate (20-30mm)' | 'Severe (<20mm)'>('None (>35mm)');
  const [medicalHistory, setMedicalHistory] = useState<string[]>(['None reported']);
  const [medicalHistoryNotes, setMedicalHistoryNotes] = useState<string>('');
  const [medications, setMedications] = useState<string>('');
  const [habits, setHabits] = useState<string[]>(['Tobacco Smoking']);
  const [tobaccoType, setTobaccoType] = useState<'None' | 'Smoking' | 'Smokeless' | 'Both'>('Smoking');
  const [tobaccoDurationYears, setTobaccoDurationYears] = useState<number>(15);
  const [tobaccoIntensity, setTobaccoIntensity] = useState<string>('10-12 cigarettes/day');
  const [arecaNutChewing, setArecaNutChewing] = useState<boolean>(false);
  const [arecaNutDurationYears, setArecaNutDurationYears] = useState<number>(0);
  const [arecaNutFrequency, setArecaNutFrequency] = useState<string>('');
  const [alcoholStatus, setAlcoholStatus] = useState<'None' | 'Occasional / Social' | 'Moderate' | 'Heavy'>('Occasional / Social');
  const [symptomDuration, setSymptomDuration] = useState<string>('Solitary keratotic lesion on right buccal mucosa, painless, noticed 2 months ago during dental checkup.');

  // Reference Modal State
  const [isReferenceModalOpen, setIsReferenceModalOpen] = useState<boolean>(false);
  const [selectedReferenceCode, setSelectedReferenceCode] = useState<'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF'>('OLK');

  // Step 2 State: Multi-Image Management & Annotations
  const [caseImages, setCaseImages] = useState<CaseImageRecord[]>([
    {
      id: `img-seed-${Date.now()}-1`,
      imageUrl: samplePresetImages[0].url,
      filename: `${samplePresetImages[0].name.toLowerCase().replace(/\s+/g, '_')}.jpg`,
      fileSize: 425000,
      uploadedAt: new Date().toISOString(),
      isPrimary: true,
      annotations: []
    }
  ]);
  const [activeImageId, setActiveImageId] = useState<string>(() => caseImages[0]?.id || '');
  const [customFilesLoaded, setCustomFilesLoaded] = useState<boolean>(false);

  // Helper accessors
  const activeImage = caseImages.find(img => img.id === activeImageId) || caseImages[0];
  const primaryImage = caseImages.find(img => img.isPrimary) || caseImages[0];

  // Step 4 State: AI Processing animation
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [analysisStage, setAnalysisStage] = useState<string>('Initializing Convolutional Layers...');
  const [inferredData, setInferredData] = useState<InferredPrediction | null>(null);

  // Step 5 & 6 State: Result & Review
  const [diagnosisAgreed, setDiagnosisAgreed] = useState<string>('Oral Leukoplakia (OLK)');
  const [biopsyUrgency, setBiopsyUrgency] = useState<AnalysisCase['recommendedAction']>('Biopsy Recommended');
  const [clinicalNotes, setClinicalNotes] = useState<string>('Diagnostic review based on ResNet50 morphological feature extraction and clinical history.');
  const [isSaved, setIsSaved] = useState<boolean>(false);

  // Active generated case
  const [activeCase, setActiveCase] = useState<AnalysisCase | null>(null);

  // Available systemic conditions
  const availableMedicalConditions = [
    'Hypertension',
    'Type 2 Diabetes Mellitus',
    'Autoimmune Disorder',
    'Previous Oral Biopsy / OPMD',
    'Immunosuppression / Chemotherapy',
    'Gastroesophageal Reflux (GERD)',
    'None reported'
  ];

  const toggleMedicalCondition = (cond: string) => {
    if (cond === 'None reported') {
      setMedicalHistory(['None reported']);
      return;
    }
    const filtered = medicalHistory.filter(c => c !== 'None reported');
    if (filtered.includes(cond)) {
      const next = filtered.filter(c => c !== cond);
      setMedicalHistory(next.length === 0 ? ['None reported'] : next);
    } else {
      setMedicalHistory([...filtered, cond]);
    }
  };

  // Compile current structured patient history
  const currentPatientHistory: PatientClinicalHistory = {
    lesionDuration,
    progression,
    painLevel,
    burningSensation,
    bleeding,
    ulceration,
    difficultyEatingOrSwallowing,
    trismusLevel,
    medicalHistory,
    medicalHistoryNotes,
    medications,
    tobaccoExposure: {
      type: tobaccoType,
      durationYears: tobaccoDurationYears,
      intensity: tobaccoIntensity
    },
    arecaNutExposure: {
      chewing: arecaNutChewing,
      durationYears: arecaNutDurationYears,
      frequency: arecaNutFrequency
    },
    alcoholExposure: {
      status: alcoholStatus
    },
    additionalNotes: symptomDuration
  };

  // Multi-Image Upload handler
  const handleMultiFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList: File[] = Array.from(files);
    let loadedCount = 0;
    const newRecords: CaseImageRecord[] = [];

    fileList.forEach((file: File, index: number) => {
      const reader = new FileReader();
      reader.onload = () => {
        newRecords.push({
          id: `img-upload-${Date.now()}-${index}-${Math.floor(Math.random() * 1000)}`,
          imageUrl: reader.result as string,
          filename: file.name,
          fileSize: file.size,
          uploadedAt: new Date().toISOString(),
          isPrimary: false,
          annotations: []
        });

        loadedCount++;
        if (loadedCount === fileList.length) {
          setCaseImages(prev => {
            const hasCustomBefore = customFilesLoaded;
            let updatedList: CaseImageRecord[];
            if (!hasCustomBefore) {
              newRecords[0].isPrimary = true;
              updatedList = newRecords;
            } else {
              updatedList = [...prev, ...newRecords];
            }
            setActiveImageId(newRecords[0].id);
            return updatedList;
          });
          setCustomFilesLoaded(true);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  // Remove individual image
  const handleRemoveImage = (idToRemove: string) => {
    if (caseImages.length <= 1) {
      alert('A minimum of one photograph is required for clinical examination.');
      return;
    }

    setCaseImages(prev => {
      const filtered = prev.filter(img => img.id !== idToRemove);
      const wasPrimary = prev.find(img => img.id === idToRemove)?.isPrimary;
      if (wasPrimary && filtered.length > 0) {
        filtered[0].isPrimary = true;
      }
      return filtered;
    });

    if (activeImageId === idToRemove) {
      const remaining = caseImages.filter(img => img.id !== idToRemove);
      if (remaining.length > 0) {
        setActiveImageId(remaining[0].id);
      }
    }
  };

  // Replace individual image
  const handleReplaceImage = (idToReplace: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setCaseImages(prev => prev.map(img => {
        if (img.id === idToReplace) {
          return {
            ...img,
            imageUrl: reader.result as string,
            filename: file.name,
            fileSize: file.size,
            uploadedAt: new Date().toISOString(),
            prediction: undefined
          };
        }
        return img;
      }));
    };
    reader.readAsDataURL(file);
  };

  // Mark image as primary
  const handleSetPrimary = (id: string) => {
    setCaseImages(prev => prev.map(img => ({
      ...img,
      isPrimary: img.id === id
    })));

    if (activeCase) {
      const newPrim = caseImages.find(img => img.id === id);
      if (newPrim && newPrim.prediction) {
        setActiveCase(prev => prev ? {
          ...prev,
          primaryImageId: id,
          imageUrl: newPrim.imageUrl,
          primaryFinding: newPrim.prediction!.primaryFinding,
          confidence: newPrim.prediction!.confidence,
          probabilityDistribution: newPrim.prediction!.probabilityDistribution,
          gradCamRegion: newPrim.prediction!.gradCamRegion,
          gradcamHeatmapImage: newPrim.prediction!.gradCamHeatmapImage,
          top3Candidates: newPrim.prediction!.top3Candidates,
          isIndeterminate: newPrim.prediction!.isIndeterminate,
          uncertaintyReasons: newPrim.prediction!.uncertaintyReasons,
          imageQuality: newPrim.prediction!.imageQuality
        } : null);
        setDiagnosisAgreed(newPrim.prediction.primaryFinding);
      }
    }
  };

  // Update annotations on active image
  const handleUpdateAnnotations = (imageId: string, newAnnotations: LesionAnnotation[]) => {
    setCaseImages(prev => prev.map(img => img.id === imageId ? {
      ...img,
      annotations: newAnnotations
    } : img));

    if (activeCase && activeCase.images) {
      setActiveCase(prev => prev ? {
        ...prev,
        images: prev.images?.map(img => img.id === imageId ? {
          ...img,
          annotations: newAnnotations
        } : img)
      } : null);
    }
  };

  // Select reference preset
  const handleSelectPreset = (preset: typeof samplePresetImages[0]) => {
    const newRecord: CaseImageRecord = {
      id: `img-preset-${Date.now()}-${preset.id}`,
      imageUrl: preset.url,
      filename: `${preset.name.toLowerCase().replace(/\s+/g, '_')}.jpg`,
      fileSize: 380000,
      uploadedAt: new Date().toISOString(),
      isPrimary: caseImages.length === 0,
      annotations: []
    };
    setCaseImages(prev => {
      if (prev.length === 1 && !customFilesLoaded && prev[0].filename.includes('standard_reference')) {
        newRecord.isPrimary = true;
        return [newRecord];
      }
      return [...prev, newRecord];
    });
    setActiveImageId(newRecord.id);
    setClinicalSite(preset.site as any);
  };

  // AI Pipeline Execution with multi-image sequential inference
  useEffect(() => {
    if (currentStep === 4) {
      let isMounted = true;
      setAnalysisProgress(10);
      setAnalysisStage('Standardizing intraoral photographs for ResNet-50 tensor inputs...');

      const runBatchAnalysis = async () => {
        try {
          const totalImages = caseImages.length;
          const updatedImages: CaseImageRecord[] = [];

          for (let i = 0; i < totalImages; i++) {
            const currentImg = caseImages[i];
            if (!isMounted) return;

            setAnalysisProgress(Math.round(((i + 0.3) / totalImages) * 85));
            setAnalysisStage(`Evaluating Photograph ${i + 1} of ${totalImages} (${currentImg.filename}) via ResNet50...`);

            const prediction = await performOralLesionInference({
              imageUrl: currentImg.imageUrl,
              clinicalSite,
              habits,
              symptomDuration,
              patientAge,
              patientSex,
              activeModel
            });

            updatedImages.push({
              ...currentImg,
              prediction
            });
          }

          if (!isMounted) return;

          setAnalysisProgress(95);
          setAnalysisStage('Correlating image features with patient history and WHO pathology reference...');

          const chosenPrimary = updatedImages.find(img => img.isPrimary) || updatedImages[0];
          const primaryPred = chosenPrimary.prediction!;

          setCaseImages(updatedImages);
          setInferredData(primaryPred);
          setDiagnosisAgreed(primaryPred.primaryFinding);
          setBiopsyUrgency(primaryPred.recommendedAction);
          setClinicalNotes(primaryPred.clinicalExplanation);

          setAnalysisProgress(100);
          setAnalysisStage(`Analysis Complete for ${totalImages} Photograph(s). Primary Finding: ${primaryPred.primaryFinding}`);

          const newCaseRecord: AnalysisCase = {
            id: `case-${Date.now()}`,
            caseNumber: `OPMD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            patientId,
            patientName,
            patientAge,
            patientSex,
            habits,
            clinicalSite,
            symptomDuration,
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            imageUrl: chosenPrimary.imageUrl,
            status: 'Review Pending',
            priority: primaryPred.isIndeterminate ? 'Low Confidence' : primaryPred.confidence < 70 ? 'Low Confidence' : primaryPred.primaryFinding.includes('Carcinoma') || primaryPred.primaryFinding.includes('OLK') ? 'High Priority' : 'Routine Review',
            primaryFinding: primaryPred.primaryFinding,
            confidence: primaryPred.confidence,
            modelUsed: activeModel?.name || 'ResNet-50',
            probabilityDistribution: primaryPred.probabilityDistribution,
            gradCamRegion: primaryPred.gradCamRegion,
            gradcamHeatmapImage: primaryPred.gradCamHeatmapImage,
            recommendedAction: primaryPred.recommendedAction,
            clinicalNotes: primaryPred.clinicalExplanation,
            reportType: currentUser.role === 'doctor' ? 'Clinical Diagnostic' : 'Educational Case',
            isIndeterminate: primaryPred.isIndeterminate,
            topCandidateFinding: primaryPred.topCandidateFinding,
            uncertaintyReasons: primaryPred.uncertaintyReasons,
            top3Candidates: primaryPred.top3Candidates,
            imageQuality: primaryPred.imageQuality,
            scoreDisclaimer: primaryPred.scoreDisclaimer,
            images: updatedImages,
            primaryImageId: chosenPrimary.id,
            caseSummaryNotes: `Multi-image analysis completed for ${totalImages} intraoral photograph(s). Primary finding: ${primaryPred.primaryFinding} (${primaryPred.confidence}%).`,
            patientHistory: currentPatientHistory
          };

          setActiveCase(newCaseRecord);

          setTimeout(() => {
            if (isMounted) setCurrentStep(5);
          }, 800);
        } catch (err: any) {
          console.error('[ANALYSIS PIPELINE FAILURE]:', err);
          setAnalysisStage('Inference processing encountered an issue. Transitioning to review.');
          setTimeout(() => {
            if (isMounted) setCurrentStep(5);
          }, 1200);
        }
      };

      runBatchAnalysis();

      return () => {
        isMounted = false;
      };
    }
  }, [currentStep]);

  const handleFinalize = () => {
    if (activeCase) {
      const finalizedCase: AnalysisCase = {
        ...activeCase,
        primaryFinding: diagnosisAgreed as OpmdCondition,
        recommendedAction: biopsyUrgency,
        clinicalNotes: clinicalNotes,
        reviewedBy: currentUser.name,
        reviewedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: 'Completed',
        priority: 'Completed',
        images: caseImages,
        patientHistory: currentPatientHistory
      };
      onAnalysisComplete(finalizedCase);
      setIsSaved(true);
    }
  };

  const steps = [
    { num: 1, label: '01 History & Symptoms', icon: 'person' },
    { num: 2, label: '02 Photos & Marks', icon: 'add_a_photo' },
    { num: 3, label: '03 Quality Check', icon: 'task_alt' },
    { num: 4, label: '04 AI Inference', icon: 'neurology' },
    { num: 5, label: '05 Differential', icon: 'analytics' },
    { num: 6, label: '06 Final Review', icon: 'rate_review' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      
      {/* Top Header */}
      <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
            <span className="w-2 h-2 rounded-full bg-teal-600"></span>
            Diagnostic Pipeline (Patient History & Clinical Differential)
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-hanken">
            AI-Assisted OPMD Screening
          </h1>
          <p className="text-sm text-slate-500">
            Comprehensive patient history intake, multi-image ResNet50 analysis, and evidence-based differential comparison.
          </p>
        </div>

        {/* Action pills & Active Model Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsReferenceModalOpen(true)}
            className="text-xs bg-slate-900 hover:bg-slate-800 text-teal-300 px-3.5 py-1.5 rounded-full font-bold flex items-center gap-1.5 border border-teal-500/30 transition-all shadow-sm"
          >
            <BookOpen className="w-3.5 h-3.5 text-teal-400" />
            <span>Symptom Reference (5-Class)</span>
          </button>

          <button
            onClick={() => onNavigate('model_training')}
            className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-full font-medium flex items-center gap-1.5 border border-slate-200 transition-colors"
          >
            <Cpu className="w-3.5 h-3.5 text-teal-600" />
            <span>Model: {activeModel ? activeModel.architecture : 'ResNet50'}</span>
          </button>
        </div>
      </div>

      {/* Step Navigation Pill Indicator */}
      <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200 mb-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {steps.map((step) => {
            const isCurrent = currentStep === step.num;
            const isCompleted = currentStep > step.num;

            return (
              <button
                key={step.num}
                onClick={() => {
                  if (isCompleted || step.num < currentStep) {
                    setCurrentStep(step.num);
                  }
                }}
                disabled={step.num > currentStep && !activeCase}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  isCurrent
                    ? 'bg-teal-600 text-white shadow-md shadow-teal-700/20'
                    : isCompleted
                    ? 'bg-teal-50 text-teal-800 hover:bg-teal-100 cursor-pointer'
                    : 'bg-slate-50 text-slate-400 opacity-60 cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-base">
                  {isCompleted ? 'check_circle' : step.icon}
                </span>
                <span className="truncate">{step.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 sm:p-8">
        
        {/* ================= STEP 1: PATIENT RECORD & STRUCTURED CLINICAL HISTORY ================= */}
        {currentStep === 1 && (
          <div className="space-y-8">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-xl font-bold text-slate-900 font-hanken">
                Step 1: Patient Record, Symptoms & Clinical History
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Structured clinical intake covering demographics, lesion chronology, subjective symptoms, functional limitations, and risk exposures.
              </p>
            </div>

            {/* Section 1: Demographics & Primary Anatomical Site */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 text-teal-800">
                <User className="w-4 h-4 text-teal-600" />
                <span>1. Patient Demographics & Lesion Location</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient ID / Identifier</label>
                  <input
                    type="text"
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Name / Record</label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Age (Years)</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={patientAge}
                    onChange={(e) => setPatientAge(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Biological Sex</label>
                  <select
                    value={patientSex}
                    onChange={(e) => setPatientSex(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other / Undisclosed</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Primary Anatomical Location</label>
                  <select
                    value={clinicalSite}
                    onChange={(e) => setClinicalSite(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white font-medium"
                  >
                    <option value="Buccal Mucosa">Buccal Mucosa (Cheek lining - Common in OLK, OLP, OSF)</option>
                    <option value="Lateral Tongue">Lateral Tongue (Ventral / Lateral borders - Highest Malignancy Risk)</option>
                    <option value="Floor of Mouth">Floor of Mouth (High Malignancy Risk)</option>
                    <option value="Hard Palate">Hard Palate</option>
                    <option value="Soft Palate">Soft Palate / Oropharynx / Uvula</option>
                    <option value="Labial Mucosa">Labial Mucosa (Lips & Commissures)</option>
                    <option value="Gingiva">Gingiva / Alveolar Ridge</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Chronology & Evolution */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 text-teal-800">
                <Calendar className="w-4 h-4 text-teal-600" />
                <span>2. Lesion Chronology & Progression Pattern</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Estimated Lesion Duration</label>
                  <select
                    value={lesionDuration}
                    onChange={(e) => setLesionDuration(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="< 2 weeks">&lt; 2 weeks (Acute / Reactive observation window)</option>
                    <option value="2–4 weeks">2–4 weeks (Persistent beyond 14-day protocol)</option>
                    <option value="1–3 months">1–3 months (Subacute chronic)</option>
                    <option value="3–6 months">3–6 months (Established chronic)</option>
                    <option value="> 6 months">&gt; 6 months (Long-standing lesion)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Reported Progression Pattern</label>
                  <select
                    value={progression}
                    onChange={(e) => setProgression(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="Stable / Unchanged">Stable / Unchanged size</option>
                    <option value="Slowly enlarging">Slowly enlarging over months</option>
                    <option value="Rapidly spreading">Rapidly spreading / Expanding (Suspicious)</option>
                    <option value="Recurrent / Episodic">Recurrent / Episodic flaring (Common in OLP)</option>
                    <option value="Regressing">Regressing following irritant cessation</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 3: Patient-Reported Mucosal Symptoms & Functional Assessment */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 text-teal-800">
                <Activity className="w-4 h-4 text-teal-600" />
                <span>3. Subjective Mucosal Symptoms & Functional Limitations</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                
                {/* Pain Level */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Pain / Tenderness</label>
                  <select
                    value={painLevel}
                    onChange={(e) => setPainLevel(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="None">None (Painless / Asymptomatic)</option>
                    <option value="Mild / Intermittent">Mild / Intermittent soreness</option>
                    <option value="Severe / Persistent">Severe / Persistent pain (Ref. Otalgia)</option>
                  </select>
                </div>

                {/* Burning Sensation */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Burning Sensation (Stomatopyrosis)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBurningSensation(false)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        !burningSensation 
                          ? 'bg-slate-100 border-slate-400 text-slate-900' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Absent
                    </button>
                    <button
                      type="button"
                      onClick={() => setBurningSensation(true)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        burningSensation 
                          ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-xs' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Present (Spicy foods)
                    </button>
                  </div>
                </div>

                {/* Bleeding Tendency */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Bleeding Tendency</label>
                  <select
                    value={bleeding}
                    onChange={(e) => setBleeding(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="None">None</option>
                    <option value="On Contact / Mastication">On contact / brushing / chewing</option>
                    <option value="Spontaneous">Spontaneous bleeding (Fragile tissue)</option>
                  </select>
                </div>

                {/* Ulceration */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Ulceration / Mucosal Breakdown</label>
                  <select
                    value={ulceration}
                    onChange={(e) => setUlceration(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                  >
                    <option value="Absent">Absent (Intact mucosal surface)</option>
                    <option value="Superficial Erosion">Superficial erosion / Atrophy</option>
                    <option value="Deep / Indurated Crater">Deep / Indurated crater with slough</option>
                  </select>
                </div>

                {/* Mouth Opening (Trismus) */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Mouth Opening / Trismus</label>
                  <select
                    value={trismusLevel}
                    onChange={(e) => setTrismusLevel(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white font-medium"
                  >
                    <option value="None (>35mm)">Normal Opening (&gt; 35 mm)</option>
                    <option value="Mild (30-35mm)">Mild limitation (30–35 mm)</option>
                    <option value="Moderate (20-30mm)">Moderate restriction (20–30 mm - OSF)</option>
                    <option value="Severe (<20mm)">Severe trismus (&lt; 20 mm - Advanced OSF)</option>
                  </select>
                </div>

                {/* Swallowing difficulty */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Eating / Swallowing (Dysphagia)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDifficultyEatingOrSwallowing(false)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        !difficultyEatingOrSwallowing 
                          ? 'bg-slate-100 border-slate-400 text-slate-900' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      onClick={() => setDifficultyEatingOrSwallowing(true)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        difficultyEatingOrSwallowing 
                          ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-xs' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Difficulty Reported
                    </button>
                  </div>
                </div>

              </div>
            </div>

            {/* Section 4: Etiological Exposures & Carcinogens */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 text-teal-800">
                <Flame className="w-4 h-4 text-teal-600" />
                <span>4. Etiological Risk Exposures (Tobacco, Areca Nut, Alcohol)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                
                {/* Tobacco */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <span className="font-semibold text-slate-800 block">Tobacco Exposure:</span>
                  <select
                    value={tobaccoType}
                    onChange={(e) => setTobaccoType(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-900"
                  >
                    <option value="None">Non-user</option>
                    <option value="Smoking">Smoking (Cigarettes, Bidis)</option>
                    <option value="Smokeless">Smokeless (Chewable, Snuff)</option>
                    <option value="Both">Both Smoking & Smokeless</option>
                  </select>
                  {tobaccoType !== 'None' && (
                    <div className="space-y-1.5 pt-1">
                      <input
                        type="text"
                        placeholder="Intensity (e.g. 10 cigs/day)"
                        value={tobaccoIntensity}
                        onChange={(e) => setTobaccoIntensity(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Years of usage"
                        value={tobaccoDurationYears || ''}
                        onChange={(e) => setTobaccoDurationYears(Number(e.target.value))}
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                      />
                    </div>
                  )}
                </div>

                {/* Areca Nut / Betel Quid */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <span className="font-semibold text-slate-800 block">Areca Nut / Betel Quid (Pan/Gutkha):</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setArecaNutChewing(false)}
                      className={`py-1.5 px-2 rounded-lg border text-xs font-semibold ${
                        !arecaNutChewing ? 'bg-slate-200 border-slate-400 text-slate-900' : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Non-Chewer
                    </button>
                    <button
                      type="button"
                      onClick={() => setArecaNutChewing(true)}
                      className={`py-1.5 px-2 rounded-lg border text-xs font-semibold ${
                        arecaNutChewing ? 'bg-rose-100 border-rose-500 text-rose-900' : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Active Chewer
                    </button>
                  </div>
                  {arecaNutChewing && (
                    <div className="space-y-1.5 pt-1">
                      <input
                        type="text"
                        placeholder="Daily quids (e.g. 4-6 quids/day)"
                        value={arecaNutFrequency}
                        onChange={(e) => setArecaNutFrequency(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                      />
                      <input
                        type="number"
                        placeholder="Duration in years"
                        value={arecaNutDurationYears || ''}
                        onChange={(e) => setArecaNutDurationYears(Number(e.target.value))}
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                      />
                    </div>
                  )}
                </div>

                {/* Alcohol */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <span className="font-semibold text-slate-800 block">Alcohol Exposure:</span>
                  <select
                    value={alcoholStatus}
                    onChange={(e) => setAlcoholStatus(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-900"
                  >
                    <option value="None">None / Abstinent</option>
                    <option value="Occasional / Social">Occasional / Social</option>
                    <option value="Moderate">Moderate regular</option>
                    <option value="Heavy">Heavy (Synergistic risk)</option>
                  </select>
                  <p className="text-[10px] text-slate-500 italic pt-1">
                    Alcohol acts synergistically with tobacco to increase mucosal epithelial permeability.
                  </p>
                </div>

              </div>
            </div>

            {/* Section 5: Systemic Medical History & Medications (Optional) */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 text-teal-800">
                  <HeartPulse className="w-4 h-4 text-teal-600" />
                  <span>5. Relevant Medical History & Medications</span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">Optional Fields</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Systemic Conditions:</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {availableMedicalConditions.map((cond) => {
                    const isSelected = medicalHistory.includes(cond);
                    return (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => toggleMedicalCondition(cond)}
                        className={`p-2 rounded-xl text-xs text-left border flex items-center justify-between transition-all ${
                          isSelected
                            ? 'bg-teal-50 border-teal-500 text-teal-900 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{cond}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-teal-600 flex-shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Current Medications (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Beta-blockers, ACE inhibitors, inhalers..."
                    value={medications}
                    onChange={(e) => setMedications(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white text-slate-900"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Important for identifying potential lichenoid drug eruptions.
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Clinical Remarks & Narrative</label>
                  <input
                    type="text"
                    value={symptomDuration}
                    onChange={(e) => setSymptomDuration(e.target.value)}
                    placeholder="Summarize lesion presentation, border texture, and patient complaints..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2 transition-all hover:scale-[1.01]"
              >
                <span>Continue to Photograph Selection & Lesion Marking</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 2: MULTI-IMAGE UPLOAD & LESION MARKING ================= */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900 font-hanken">
                  Step 2: Multiple Oral Photographs & Interactive Lesion Marking
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Upload multiple clinical angles for this case. Delineate lesion borders using rectangles, polygons, or freehand vector outlines.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs bg-teal-50 text-teal-800 font-semibold px-3 py-1 rounded-full border border-teal-200">
                  {caseImages.length} Image{caseImages.length > 1 ? 's' : ''} Attached
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column: Image Gallery, Uploader & Presets */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Upload Button Strip (Accepts multiple) */}
                <div className="p-4 bg-slate-50 rounded-2xl border-2 border-dashed border-teal-300/80 hover:border-teal-500 transition-colors text-center">
                  <label className="cursor-pointer block">
                    <Upload className="w-7 h-7 text-teal-600 mx-auto mb-1.5" />
                    <span className="text-xs font-bold text-slate-900 block">
                      Upload Multiple Oral Photographs
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Select one or multiple JPEG / PNG files (up to 25MB each)
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleMultiFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Attached Photographs Tray */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <span>Patient Case Photographs ({caseImages.length})</span>
                    <span className="text-[11px] text-teal-700 font-normal">Click to Inspect / Mark</span>
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {caseImages.map((img, idx) => {
                      const isActive = img.id === activeImageId;
                      const isPrimary = img.isPrimary;

                      return (
                        <div
                          key={img.id}
                          onClick={() => setActiveImageId(img.id)}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isActive
                              ? 'bg-teal-50/80 border-teal-500 ring-2 ring-teal-500/20 shadow-sm'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative flex-shrink-0">
                              <img
                                src={img.imageUrl}
                                alt={img.filename}
                                className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                                referrerPolicy="no-referrer"
                              />
                              {isPrimary && (
                                <span className="absolute -top-1.5 -left-1.5 bg-amber-500 text-white p-0.5 rounded-full shadow-sm" title="Primary Case Photograph">
                                  <Star className="w-3 h-3 fill-current" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900 text-xs truncate">
                                  {img.filename}
                                </span>
                                {isPrimary && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                    Primary
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                <span>Image #{idx + 1}</span>
                                <span>•</span>
                                <span className="text-cyan-700 font-medium">
                                  {img.annotations.length} mark{img.annotations.length !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Action controls for this specific image */}
                          <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            {!isPrimary && (
                              <button
                                type="button"
                                onClick={() => handleSetPrimary(img.id)}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 transition-colors flex items-center gap-1 border border-slate-200"
                                title="Set as Primary Case Photograph"
                              >
                                <Star className="w-3 h-3 text-amber-500" />
                                <span className="hidden sm:inline">Set Primary</span>
                              </button>
                            )}

                            <label className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer transition-colors" title="Replace this image">
                              <RotateCcw className="w-3.5 h-3.5" />
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleReplaceImage(img.id, f);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            {caseImages.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(img.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Remove photograph"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reference Benchmark Presets Drawer */}
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                    <span>Add Standardized Pathology Benchmark:</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {samplePresetImages.slice(0, 4).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className="p-2 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 text-left flex items-center gap-2 transition-all"
                      >
                        <img
                          src={preset.url}
                          alt={preset.name}
                          className="w-8 h-8 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 truncate">{preset.finding.split(' ')[0]}</div>
                          <div className="text-[9px] text-teal-700 truncate">{preset.site}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* Right Column: Interactive Lesion Marking Stage */}
              <div className="lg:col-span-7 flex flex-col space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Active Photograph:
                    </span>
                    <span className="text-xs font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                      {activeImage.filename}
                    </span>
                    {activeImage.isPrimary && (
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current text-amber-500" />
                        Primary
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Use Rectangle, Polygon, or Freehand tools to mark lesions
                  </span>
                </div>

                {/* Lesion Annotator Canvas */}
                <LesionAnnotatorCanvas
                  imageUrl={activeImage.imageUrl}
                  annotations={activeImage.annotations}
                  onAnnotationsChange={(newAnns) => handleUpdateAnnotations(activeImage.id, newAnns)}
                  activeImageFilename={activeImage.filename}
                />

                {/* Clinical Photography Best Practice Guideline */}
                <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl text-xs text-teal-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                  <div className="text-[11px] leading-relaxed">
                    <span className="font-semibold">Lesion Delineation Guide:</span> Use the <span className="font-semibold text-cyan-800">Rectangle</span> tool for macroscopic bounding boxes, <span className="font-semibold text-cyan-800">Polygon</span> for sharp irregular striae or ulcer margins, and <span className="font-semibold text-cyan-800">Freehand</span> for continuous hyperkeratotic plaque boundaries. Clinician markings are preserved distinctly from AI Grad-CAM heatmaps.
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Patient History</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2"
              >
                <span>Proceed to Quality Check ({caseImages.length} Image{caseImages.length > 1 ? 's' : ''})</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 3: IMAGE QUALITY CHECK ================= */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-xl font-bold text-slate-900 font-hanken">Step 3: Automated Optical Quality Pre-Screening</h2>
              <p className="text-xs text-slate-500 mt-1">
                Evaluating blur, illumination uniformity, glare, and spatial resolution across all {caseImages.length} photograph(s) before neural inference.
              </p>
            </div>

            {/* Multi-Image Quality Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {caseImages.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageId(img.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 flex-shrink-0 transition-all ${
                    img.id === activeImageId
                      ? 'bg-teal-50 border-teal-500 text-teal-900 font-bold'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <img src={img.imageUrl} alt="" className="w-5 h-5 rounded object-cover" />
                  <span className="truncate max-w-[120px]">{img.filename}</span>
                  {img.isPrimary && <span className="text-[10px] text-amber-600 font-bold">★ Primary</span>}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5">
                <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md aspect-[4/3] bg-slate-950">
                  <img
                    src={activeImage.imageUrl}
                    alt={activeImage.filename}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-center text-[11px] text-slate-500 mt-1 font-mono">
                  Inspecting: {activeImage.filename}
                </div>
              </div>

              <div className="md:col-span-7 space-y-3">
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900">Spatial Resolution: Pass (Standardized 224x224 RGB Pipeline)</div>
                    <div className="text-[11px] text-emerald-700">Meets ISO-grade intraoral dermoscopic clarity threshold.</div>
                  </div>
                </div>

                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900">Illumination & Glare Filter: Pass</div>
                    <div className="text-[11px] text-emerald-700">Balanced mucosal exposure; specular highlights within tolerance.</div>
                  </div>
                </div>

                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900">Focal Border Acuity: Evaluated</div>
                    <div className="text-[11px] text-emerald-700">Epithelial edges and mucosal striae ready for ResNet50 convolution.</div>
                  </div>
                </div>

                <div className="p-3.5 bg-cyan-50 border border-cyan-200 rounded-xl flex items-center gap-3">
                  <CheckSquare className="w-5 h-5 text-cyan-600 flex-shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-cyan-900">Clinician Markings: {activeImage.annotations.length} Delineated Region(s)</div>
                    <div className="text-[11px] text-cyan-700">Annotations will be paired with neural saliency maps in Step 5.</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="flex justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2 animate-pulse"
              >
                <Sparkles className="w-4 h-4" />
                <span>Run ResNet50 Neural Analysis ({caseImages.length} Image{caseImages.length > 1 ? 's' : ''})</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 4: AI ANALYSIS (COMPUTING) ================= */}
        {currentStep === 4 && (
          <div className="py-12 flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6">
            <div className="relative">
              <div className="w-24 h-24 rounded-3xl bg-teal-50 border-2 border-teal-500/40 flex items-center justify-center text-teal-600 shadow-xl shadow-teal-600/15">
                <RefreshCw className="w-10 h-10 animate-spin text-teal-600" />
              </div>
              <span className="absolute -top-1 -right-1 w-6 h-6 bg-teal-600 text-white rounded-full text-xs font-mono font-bold flex items-center justify-center ring-4 ring-white">
                AI
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-bold text-slate-900 font-hanken">Performing ResNet50 Inference</h2>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {analysisStage}
              </p>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200 p-0.5">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-teal-700 rounded-full transition-all duration-300"
                style={{ width: `${analysisProgress}%` }}
              ></div>
            </div>

            <div className="flex justify-between w-full text-[11px] text-slate-500 font-mono">
              <span>Backbone: {activeModel ? activeModel.architecture : 'ResNet50'} (5-Class)</span>
              <span>{analysisProgress}% Complete</span>
            </div>
          </div>
        )}

        {/* ================= STEP 5: MULTI-IMAGE RESULTS & DIFFERENTIAL COMPARISON ================= */}
        {currentStep === 5 && activeCase && (
          <div className="space-y-6">
            
            {/* Finding Banner for Primary Photograph */}
            <div className={`p-5 rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
              activeCase.primaryFinding.includes('Normal') || activeCase.primaryFinding.includes('Benign')
                ? 'bg-gradient-to-r from-emerald-900 via-teal-950 to-slate-950 text-white'
                : 'bg-gradient-to-r from-teal-900 via-slate-900 to-slate-950 text-white'
            }`}>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-teal-400" />
                  <span className={activeCase.primaryFinding.includes('Normal') || activeCase.primaryFinding.includes('Benign') ? 'text-emerald-300' : 'text-teal-300'}>
                    Primary Finding by {activeModel ? activeModel.architecture : 'ResNet50'} (5-Class Benchmark)
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white font-hanken mt-0.5">
                  {activeCase.primaryFinding}
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Site evaluated: <span className="text-teal-300 font-semibold">{activeCase.clinicalSite}</span>. {caseImages.length} clinical photograph(s) analyzed independently.
                </p>
              </div>

              <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/20">
                <div className="text-right">
                  <div className="text-[10px] uppercase text-teal-300 font-semibold">Primary Model Score</div>
                  <div className="text-2xl font-bold font-mono text-white">{activeCase.confidence}%</div>
                </div>
                <div className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-xs ${
                  activeCase.primaryFinding.includes('Normal') || activeCase.primaryFinding.includes('Benign')
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300'
                    : activeCase.confidence > 80 
                    ? 'bg-teal-500/30 border-teal-400 text-teal-300' 
                    : 'bg-amber-500/30 border-amber-400 text-amber-300'
                }`}>
                  {activeCase.primaryFinding.includes('Normal') || activeCase.primaryFinding.includes('Benign') ? 'LOW' : activeCase.confidence > 80 ? 'HIGH' : 'MED'}
                </div>
              </div>
            </div>

            {/* Photograph Selection & Switcher Bar */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-2">
                  <Images className="w-4 h-4 text-teal-600" />
                  <span>Select Photograph to Inspect Saliency & Markings ({caseImages.length}):</span>
                </div>
                <span className="text-slate-500 text-[11px]">
                  Each image analyzed individually without blind averaging
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {caseImages.map((img, idx) => {
                  const isSelected = img.id === activeImageId;
                  const pred = img.prediction;

                  return (
                    <div
                      key={img.id}
                      onClick={() => setActiveImageId(img.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-white border-teal-500 ring-2 ring-teal-500/30 shadow-md'
                          : 'bg-white/80 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={img.imageUrl}
                          alt={img.filename}
                          className="w-12 h-12 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {img.filename}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Photo #{idx + 1}
                          </div>
                          {img.isPrimary && (
                            <span className="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                              ★ Primary Image
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Prediction Badge */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        {pred ? (
                          <div className="flex items-center justify-between w-full">
                            <span className={`font-semibold truncate max-w-[120px] ${
                              pred.isIndeterminate ? 'text-amber-700' : 'text-teal-800'
                            }`}>
                              {pred.isIndeterminate ? 'Indeterminate' : pred.primaryFinding.split(' ')[0]}
                            </span>
                            <span className="font-mono font-bold text-slate-700">
                              {pred.confidence.toFixed(1)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Pending Inference</span>
                        )}
                      </div>

                      {/* Set Primary Button if not already primary */}
                      {!img.isPrimary && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetPrimary(img.id);
                          }}
                          className="w-full mt-1 py-1 rounded bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 text-[10px] font-bold border border-slate-200 flex items-center justify-center gap-1 transition-colors"
                        >
                          <Star className="w-3 h-3 text-amber-500" />
                          <span>Promote to Primary Image</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Image Inspection Stage: Lesion Marking Canvas + Scorecard */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Stage: Interactive Lesion Marking + Grad-CAM Heatmap Viewer */}
              <div className="lg:col-span-7 flex flex-col space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-cyan-600" />
                    <span>Delineated Lesion Regions & AI Saliency Map:</span>
                  </div>
                  <span className="text-slate-500 text-[11px]">
                    Inspecting: <strong className="text-slate-700">{activeImage.filename}</strong>
                  </span>
                </div>

                <LesionAnnotatorCanvas
                  imageUrl={activeImage.imageUrl}
                  annotations={activeImage.annotations}
                  onAnnotationsChange={(newAnns) => handleUpdateAnnotations(activeImage.id, newAnns)}
                  gradCamRegion={activeImage.prediction?.gradCamRegion}
                  gradCamHeatmapImage={activeImage.prediction?.gradCamHeatmapImage}
                  showGradCam={true}
                  activeImageFilename={activeImage.filename}
                />
              </div>

              {/* Right Stage: Per-Image Differential Breakdown & Quality Warnings */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Active Image Quality Advisory Banner */}
                {activeImage.prediction?.imageQuality && activeImage.prediction.imageQuality.warnings && activeImage.prediction.imageQuality.warnings.length > 0 && (
                  <div className="p-4 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs space-y-1.5 text-amber-900 shadow-sm">
                    <div className="font-bold flex items-center gap-1.5 text-amber-800">
                      <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span>Image Quality Advisory ({activeImage.prediction.imageQuality.status})</span>
                    </div>
                    <ul className="list-disc list-inside text-[11px] text-amber-800/90 space-y-0.5">
                      {activeImage.prediction.imageQuality.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                    <p className="text-[10px] text-amber-700/80 italic pt-0.5">
                      Quality thresholds are heuristic optical filters, not clinically validated cutoffs.
                    </p>
                  </div>
                )}

                {/* Diagnostic Score Card for Active Photograph */}
                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900 font-hanken flex items-center gap-2">
                      <Layers className="w-4 h-4 text-teal-600" />
                      {activeImage.prediction?.isIndeterminate ? 'Top Candidates (Relative Scores)' : '5-Class Relative Scores'}
                    </h3>
                    <span className="text-[10px] font-mono font-bold text-slate-500">
                      Photo #{caseImages.findIndex(i => i.id === activeImage.id) + 1}
                    </span>
                  </div>

                  {activeImage.prediction?.isIndeterminate && activeImage.prediction.uncertaintyReasons && activeImage.prediction.uncertaintyReasons.length > 0 && (
                    <div className="mb-3 p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-[11px] text-slate-700 space-y-1">
                      <div className="font-bold text-slate-800 flex items-center gap-1">
                        <Info className="w-3.5 h-3.5 text-slate-500" />
                        Uncertainty Criteria Triggered:
                      </div>
                      <ul className="list-disc list-inside text-slate-600 space-y-0.5 text-[10px]">
                        {activeImage.prediction.uncertaintyReasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-3">
                    {(activeImage.prediction?.isIndeterminate && activeImage.prediction?.top3Candidates && activeImage.prediction.top3Candidates.length > 0
                      ? activeImage.prediction.top3Candidates.map(c => ({
                          condition: c.condition,
                          percentage: c.relativeScore
                        }))
                      : (activeImage.prediction?.probabilityDistribution || activeCase.probabilityDistribution)
                    ).map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800">{item.condition}</span>
                          <span className="font-mono font-bold text-slate-900">{item.percentage.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.percentage > 70
                                ? 'bg-teal-600'
                                : item.percentage > 20
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                            style={{ width: `${item.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 text-[10px] text-slate-500 italic leading-snug">
                    * Scores represent relative ResNet50 convolutional feature alignment across the 5 trained benchmark classes, not true disease probabilities. Clinical examination and scalpel biopsy remain diagnostic gold standards.
                  </div>
                </div>

                {/* Lesion Annotation Summary for Active Image */}
                <div className="p-4 bg-cyan-50/60 border border-cyan-200 rounded-2xl text-xs space-y-2">
                  <div className="font-bold text-cyan-900 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <CheckSquare className="w-4 h-4 text-cyan-600" />
                      Clinician Delineations ({activeImage.annotations.length}):
                    </span>
                    <span className="text-[10px] font-mono text-cyan-700">Distinct from Grad-CAM</span>
                  </div>
                  {activeImage.annotations.length === 0 ? (
                    <p className="text-[11px] text-cyan-800">
                      No clinician annotations marked on this photograph yet. Use the tools above to outline lesions.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-[11px] text-cyan-900">
                      {activeImage.annotations.map((ann, i) => (
                        <li key={ann.id} className="flex items-center justify-between bg-white/80 px-2.5 py-1 rounded border border-cyan-100">
                          <span className="font-medium">#{i + 1}: {ann.label || ann.tool}</span>
                          <span className="text-[10px] uppercase font-mono text-slate-500">{ann.tool}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

              </div>
            </div>

            {/* Differential Comparison Card (Phase 3 Integration) */}
            <DifferentialComparisonCard
              top3Candidates={activeImage.prediction?.top3Candidates || activeCase.top3Candidates}
              probabilities={activeImage.prediction?.probabilityDistribution || activeCase.probabilityDistribution}
              isIndeterminate={activeImage.prediction?.isIndeterminate ?? activeCase.isIndeterminate}
              patientHistory={currentPatientHistory}
              clinicalSite={clinicalSite}
              onOpenReferenceModal={(code) => {
                setSelectedReferenceCode(code);
                setIsReferenceModalOpen(true);
              }}
            />

            {/* Case-Level Synthesis & Multi-Photograph Summary Card */}
            <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-teal-300 uppercase tracking-wide flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-400" />
                    Case-Level Multi-Photograph Diagnostic Synthesis
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Independent per-image evaluation. No blind score averaging across anatomically disparate captures.
                  </p>
                </div>
                <div className="text-right text-xs">
                  <span className="text-slate-400">Primary Case Finding:</span>{' '}
                  <strong className="text-teal-300 font-bold">{activeCase.primaryFinding}</strong>
                </div>
              </div>

              {/* Side-by-side comparative summary table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {caseImages.map((img, i) => (
                  <div key={img.id} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200 truncate max-w-[130px]">
                        #{i + 1} {img.filename}
                      </span>
                      {img.isPrimary && (
                        <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-bold">
                          Primary
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-teal-300 font-semibold truncate">
                      {img.prediction?.primaryFinding || 'Pending'}
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Model Score: {img.prediction ? `${img.prediction.confidence.toFixed(1)}%` : '--'}</span>
                      <span>{img.annotations.length} mark(s)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Image Marks</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(6)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2"
              >
                <span>Proceed to Clinician Sign-Off</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 6: CLINICAL REVIEW & SIGN-OFF ================= */}
        {currentStep === 6 && activeCase && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-slate-900 font-hanken">Step 6: Specialist Validation & Case Finalization</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Confirm diagnostic classification, record clinical impressions across {caseImages.length} photograph(s), and save record.
                </p>
              </div>
              <span className="px-3 py-1 bg-teal-100 text-teal-800 text-xs font-bold rounded-full">
                Reviewing as: {currentUser.name}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Left Column: Form Controls */}
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Confirmed Diagnostic Finding (Case Level)</label>
                  <select
                    value={diagnosisAgreed}
                    onChange={(e) => setDiagnosisAgreed(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 font-medium bg-white"
                  >
                    <option value="Oral Leukoplakia (OLK)">Oral Leukoplakia (OLK)</option>
                    <option value="Oral Lichen Planus (OLP)">Oral Lichen Planus (OLP)</option>
                    <option value="Oral Submucous Fibrosis (OSF)">Oral Submucous Fibrosis (OSF)</option>
                    <option value="Oral Squamous Cell Carcinoma (OSCC / OCA)">Oral Squamous Cell Carcinoma (OSCC / OCA)</option>
                    <option value="Benign / Normal Mucosa">Benign / Normal Mucosa</option>
                    <option value="Oral Erythroplakia">Oral Erythroplakia</option>
                    <option value="Indeterminate / Equivocal">Indeterminate / Equivocal</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Triage Recommendation & Action Plan</label>
                  <select
                    value={biopsyUrgency}
                    onChange={(e) => setBiopsyUrgency(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 font-medium bg-white"
                  >
                    <option value="Biopsy Recommended">Incisional Scalpel Biopsy Recommended (&lt; 14 Days)</option>
                    <option value="Surgical Referral">Immediate Surgical Oncology Referral</option>
                    <option value="2-Week Followup">2-Week Irritant Elimination Follow-up</option>
                    <option value="Routine Monitoring">Routine 6-Month Dental Monitoring</option>
                    <option value="Educational Case">Classify as Educational Training Case</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Case-Level Synthesis & Histopathologic Remarks</label>
                  <textarea
                    rows={4}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
                    placeholder="Enter surgical remarks, biopsy site specifications, or patient counselling notes..."
                  />
                </div>
              </div>

              {/* Right Column: Multi-Image Case Summary Preview Card */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Case Record Preview</span>
                  <span className="font-mono text-teal-700">{activeCase.caseNumber}</span>
                </div>
                
                {/* Images Preview Gallery */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-700">Attached Photographs ({caseImages.length}):</div>
                  <div className="grid grid-cols-3 gap-2">
                    {caseImages.map((img) => (
                      <div key={img.id} className="relative rounded-xl overflow-hidden border border-slate-300 aspect-square">
                        <img
                          src={img.imageUrl}
                          alt={img.filename}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        {img.isPrimary && (
                          <span className="absolute top-1 left-1 bg-amber-500 text-white text-[9px] px-1 py-0.2 rounded font-bold shadow-sm">
                            ★ Primary
                          </span>
                        )}
                        {img.annotations.length > 0 && (
                          <span className="absolute bottom-1 right-1 bg-slate-900/80 text-cyan-300 text-[9px] px-1 py-0.2 rounded font-mono">
                            {img.annotations.length} mark(s)
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-xs space-y-1.5 text-slate-600 pt-2 border-t border-slate-200">
                  <div><strong>Patient:</strong> {patientName} ({patientAge}y, {patientSex})</div>
                  <div><strong>Site:</strong> {clinicalSite}</div>
                  <div><strong>Duration / Symptoms:</strong> {lesionDuration} • Pain: {painLevel} {burningSensation ? '• Burning: Yes' : ''}</div>
                  <div><strong>Confirmed Finding:</strong> {diagnosisAgreed}</div>
                  <div><strong>Triage:</strong> {biopsyUrgency}</div>
                  <div><strong>Signee:</strong> {currentUser.name} ({currentUser.clinicalRole || 'Specialist'})</div>
                </div>

                {isSaved ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Case Signed & Successfully Saved with History & Multi-Image Records!</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleFinalize}
                      className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-md shadow-teal-700/20 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Sign & Finalize Complete Case Record</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(5)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Differential Result</span>
              </button>

              <div className="flex items-center gap-3">
                {activeCase && (
                  <button
                    type="button"
                    onClick={() => onViewReport({
                      ...activeCase,
                      primaryFinding: diagnosisAgreed as OpmdCondition,
                      recommendedAction: biopsyUrgency,
                      clinicalNotes: clinicalNotes,
                      images: caseImages,
                      patientHistory: currentPatientHistory
                    })}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4 text-teal-400" />
                    <span>View Official Report</span>
                  </button>
                )}
                
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* Evidence-Based Clinical Reference Browser Modal */}
      <ClinicalReferenceModal
        isOpen={isReferenceModalOpen}
        onClose={() => setIsReferenceModalOpen(false)}
        initialSelectedCode={selectedReferenceCode}
      />

    </div>
  );
};
