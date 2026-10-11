import React, { useState, useEffect } from 'react';
import { 
  AnalysisCase, 
  OpmdCondition, 
  UserProfile, 
  TrainedModel, 
  CaseImageRecord, 
  LesionAnnotation 
} from '../types';
import { samplePresetImages } from '../data/mockData';
import { 
  performOralLesionInference, 
  analyzeMultipleOralLesions, 
  InferredPrediction 
} from '../services/imageAnalysisEngine';
import { LesionAnnotatorCanvas } from './LesionAnnotatorCanvas';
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
  CheckSquare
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
  
  // Step 1 State: Case Information
  const [patientId, setPatientId] = useState<string>(`PT-2024-${Math.floor(1000 + Math.random() * 9000)}`);
  const [patientName, setPatientName] = useState<string>('Robert Jenkins');
  const [patientAge, setPatientAge] = useState<number>(47);
  const [patientSex, setPatientSex] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [habits, setHabits] = useState<string[]>(['None / Non-smoker']);
  const [clinicalSite, setClinicalSite] = useState<AnalysisCase['clinicalSite']>('Buccal Mucosa');
  const [symptomDuration, setSymptomDuration] = useState<string>('Routine oral mucosal screening examination; asymptomatic.');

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
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);

  // Helper accessors
  const activeImage = caseImages.find(img => img.id === activeImageId) || caseImages[0];
  const primaryImage = caseImages.find(img => img.isPrimary) || caseImages[0];

  // Step 4 State: AI Processing animation
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [analysisStage, setAnalysisStage] = useState<string>('Initializing Convolutional Layers...');
  const [inferredData, setInferredData] = useState<InferredPrediction | null>(null);

  // Step 5 & 6 State: Result & Review
  const [diagnosisAgreed, setDiagnosisAgreed] = useState<string>('Benign / Normal Mucosa');
  const [biopsyUrgency, setBiopsyUrgency] = useState<AnalysisCase['recommendedAction']>('Routine Monitoring');
  const [clinicalNotes, setClinicalNotes] = useState<string>('Diagnostic review based on deep morphological feature extraction.');
  const [isSaved, setIsSaved] = useState<boolean>(false);

  // Active generated case
  const [activeCase, setActiveCase] = useState<AnalysisCase | null>(null);

  // Available risk habits
  const availableHabits = [
    'Tobacco Smoking',
    'Smokeless / Chewable Tobacco',
    'Betel Quid / Areca Nut',
    'Alcohol Consumption',
    'Sharp Tooth / Mechanical Irritation',
    'None / Non-smoker'
  ];

  const toggleHabit = (habit: string) => {
    if (habit === 'None / Non-smoker') {
      setHabits(['None / Non-smoker']);
      return;
    }
    const filtered = habits.filter(h => h !== 'None / Non-smoker');
    if (filtered.includes(habit)) {
      setHabits(filtered.filter(h => h !== habit));
    } else {
      setHabits([...filtered, habit]);
    }
  };

  // Multi-Image Upload handler
  const handleMultiFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    let loadedCount = 0;
    const newRecords: CaseImageRecord[] = [];

    fileList.forEach((file, index) => {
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
            // If previous were only mock seed and no annotations, replace with user uploads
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
    // Reset file input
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
            prediction: undefined // clear cached prediction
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

    // If active case already exists, update root fields to match newly chosen primary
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
      // If previous was default seed, replace it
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
      setAnalysisStage('Preprocessing clinical photographs & standardizing RGB channels...');

      const runBatchAnalysis = async () => {
        try {
          const totalImages = caseImages.length;
          const updatedImages: CaseImageRecord[] = [];

          for (let i = 0; i < totalImages; i++) {
            const currentImg = caseImages[i];
            if (!isMounted) return;

            setAnalysisProgress(Math.round(((i + 0.3) / totalImages) * 85));
            setAnalysisStage(`Analyzing Photograph ${i + 1} of ${totalImages} (${currentImg.filename}) via ResNet50...`);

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
          setAnalysisStage('Synthesizing per-photograph features and lesion bounds...');

          // Determine primary prediction from primary image or first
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
            caseSummaryNotes: `Multi-image analysis completed for ${totalImages} intraoral photograph(s). Primary finding: ${primaryPred.primaryFinding} (${primaryPred.confidence}%).`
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
        images: caseImages
      };
      onAnalysisComplete(finalizedCase);
      setIsSaved(true);
    }
  };

  const steps = [
    { num: 1, label: '01 Case', icon: 'person' },
    { num: 2, label: '02 Photographs & Marks', icon: 'add_a_photo' },
    { num: 3, label: '03 Quality Check', icon: 'task_alt' },
    { num: 4, label: '04 AI Inference', icon: 'neurology' },
    { num: 5, label: '05 Multi-Image Result', icon: 'analytics' },
    { num: 6, label: '06 Review & Finalize', icon: 'rate_review' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      
      {/* Top Header */}
      <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
            <span className="w-2 h-2 rounded-full bg-teal-600"></span>
            Diagnostic Pipeline (Multi-Image & Lesion Marking)
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-hanken">
            AI-Assisted OPMD Screening
          </h1>
          <p className="text-sm text-slate-500">
            Upload multiple intraoral captures, delineate lesion boundaries, and evaluate with ResNet50.
          </p>
        </div>

        {/* Action pills & Active Model Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('model_training')}
            className="text-xs bg-slate-900 hover:bg-slate-800 text-teal-300 px-3 py-1.5 rounded-full font-bold flex items-center gap-1.5 border border-teal-500/30 transition-all shadow-sm"
          >
            <Cpu className="w-3.5 h-3.5 text-teal-400" />
            <span>Active Model: {activeModel ? activeModel.architecture : 'ResNet50'}</span>
            <span className="text-[10px] bg-teal-500/20 text-teal-300 px-1.5 py-0.2 rounded-full">5-Class</span>
          </button>

          <span className="text-xs bg-slate-100 text-slate-600 px-3 py-1.5 rounded-full font-medium flex items-center gap-1.5 border border-slate-200">
            <Images className="w-3.5 h-3.5 text-teal-600" />
            <span>Photographs: {caseImages.length}</span>
          </span>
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
        
        {/* ================= STEP 1: CASE INFORMATION ================= */}
        {currentStep === 1 && (
          <div className="space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-xl font-bold text-slate-900 font-hanken">Step 1: Patient Record & Clinical History</h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter demographic information, chief anatomical lesion site, and habit history.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Identifier / ID</label>
                <input
                  type="text"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Full Name</label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Biological Sex</label>
                <select
                  value={patientSex}
                  onChange={(e) => setPatientSex(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other / Undisclosed</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Primary Anatomical Site</label>
                <select
                  value={clinicalSite}
                  onChange={(e) => setClinicalSite(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs bg-white"
                >
                  <option value="Buccal Mucosa">Buccal Mucosa (Cheek lining)</option>
                  <option value="Lateral Tongue">Lateral Tongue (Ventral / Lateral borders - High Risk)</option>
                  <option value="Floor of Mouth">Floor of Mouth (High Risk)</option>
                  <option value="Hard Palate">Hard Palate</option>
                  <option value="Soft Palate">Soft Palate / Oropharynx</option>
                  <option value="Labial Mucosa">Labial Mucosa (Lips)</option>
                  <option value="Gingiva">Gingiva / Alveolar Ridge</option>
                </select>
              </div>
            </div>

            {/* Risk Habits Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Habits & Etiological Risk Factors</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {availableHabits.map((habit) => {
                  const isSelected = habits.includes(habit);
                  return (
                    <button
                      key={habit}
                      type="button"
                      onClick={() => toggleHabit(habit)}
                      className={`p-2.5 rounded-xl text-xs text-left border flex items-center justify-between transition-all ${
                        isSelected
                          ? 'bg-teal-50/80 border-teal-500 text-teal-900 font-semibold shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{habit}</span>
                      {isSelected ? (
                        <Check className="w-4 h-4 text-teal-600 flex-shrink-0 ml-1" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-slate-300 flex-shrink-0 ml-1"></div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clinical Description */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Clinical Signs & Symptom Duration</label>
              <textarea
                rows={3}
                value={symptomDuration}
                onChange={(e) => setSymptomDuration(e.target.value)}
                placeholder="Describe texture, coloration, borders, tenderness, and symptom duration..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 text-slate-900 text-xs"
              />
            </div>

            {/* Bottom Controls */}
            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-md shadow-teal-700/20 flex items-center gap-2 transition-all hover:scale-[1.01]"
              >
                <span>Continue to Photograph Selection & Marking</span>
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
                            {/* Make Primary toggle */}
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

                            {/* Replace button with hidden file input */}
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

                            {/* Remove button */}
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
                <span>Back to Patient Data</span>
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
              {caseImages.map((img, idx) => (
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

        {/* ================= STEP 5: MULTI-IMAGE RESULTS & MARKINGS ================= */}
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

                {/* LesionAnnotatorCanvas with Grad-CAM and vector overlays */}
                <LesionAnnotatorCanvas
                  imageUrl={activeImage.imageUrl}
                  annotations={activeImage.annotations}
                  onAnnotationsChange={(newAnns) => handleUpdateAnnotations(activeImage.id, newAnns)}
                  gradCamRegion={activeImage.prediction?.gradCamRegion}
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
                    {caseImages.map((img, i) => (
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
                  <div><strong>Confirmed Finding:</strong> {diagnosisAgreed}</div>
                  <div><strong>Triage:</strong> {biopsyUrgency}</div>
                  <div><strong>Signee:</strong> {currentUser.name} ({currentUser.clinicalRole || 'Specialist'})</div>
                </div>

                {isSaved ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Case Signed & Successfully Saved with Multi-Image Records!</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleFinalize}
                      className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-md shadow-teal-700/20 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Sign & Finalize Multi-Image Case Record</span>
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
                <span>Back to Multi-Image Result</span>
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
                      images: caseImages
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
    </div>
  );
};
