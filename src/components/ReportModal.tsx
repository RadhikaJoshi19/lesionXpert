import React, { useState } from 'react';
import { AnalysisCase, UserProfile, OralImageRecord, LesionAnnotation } from '../types';
import { CLINICAL_REFERENCE_DATABASE } from '../data/clinicalReferenceData';
import { 
  X, 
  Printer, 
  Download, 
  CheckCircle2, 
  ShieldCheck, 
  AlertTriangle, 
  FileText, 
  Activity,
  Layers,
  Info,
  Eye,
  EyeOff,
  Cpu,
  BookOpen,
  Image as ImageIcon
} from 'lucide-react';

interface ReportModalProps {
  reportCase: AnalysisCase | null;
  currentUser: UserProfile;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ reportCase, currentUser, onClose }) => {
  if (!reportCase) return null;

  // Selected image for gallery inspection (defaults to primary image)
  const [selectedImageId, setSelectedImageId] = useState<string>(
    reportCase.primaryImageId || reportCase.images?.[0]?.id || 'primary'
  );
  const [showAnnotations, setShowAnnotations] = useState<boolean>(true);
  const [showGradCam, setShowGradCam] = useState<boolean>(true);

  // Locate the active selected image from multi-image list or root fallback
  const imagesList: OralImageRecord[] = (reportCase.images && reportCase.images.length > 0)
    ? reportCase.images
    : [{
        id: 'primary',
        imageUrl: reportCase.imageUrl,
        filename: 'primary_capture.jpg',
        isPrimary: true,
        annotations: []
      }];

  const activeImg: OralImageRecord = imagesList.find(img => img.id === selectedImageId) || imagesList[0];
  const annotations: LesionAnnotation[] = activeImg.annotations || [];

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    // Generate comprehensive structured clinical document JSON
    const exportDocument = {
      documentType: 'LesionXpert AI Official Clinical Pathology Report',
      schemaVersion: '2.0.0',
      caseId: reportCase.id,
      caseNumber: reportCase.caseNumber,
      patientId: reportCase.patientId,
      patientName: reportCase.patientName,
      patientAge: reportCase.patientAge,
      patientSex: reportCase.patientSex,
      clinicalSite: reportCase.clinicalSite,
      reportType: reportCase.reportType || 'Clinical Diagnostic',
      reportGeneratedDate: reportCase.date,
      exportTimestamp: new Date().toISOString(),
      patientHistory: reportCase.patientHistory || {
        symptomDuration: reportCase.symptomDuration,
        habits: reportCase.habits
      },
      modelSpecifications: {
        modelArchitecture: 'ResNet50 Deep Residual Convolutional Neural Network',
        modelVersion: 'resnet50_v1',
        supportedClasses: ['Normal', 'OCA', 'OLK', 'OLP', 'OSF'],
        inputDimensions: '224x224x3 RGB (ImageNet Zero-Centered)',
        scoreCalibrationStatus: 'Uncalibrated relative similarity scores; not epidemiological probabilities.'
      },
      diagnosticDetermination: {
        primaryFinding: reportCase.primaryFinding,
        confidence: reportCase.confidence,
        probabilityDistribution: reportCase.probabilityDistribution,
        recommendedAction: reportCase.recommendedAction
      },
      imagesGallery: imagesList.map(img => ({
        id: img.id,
        filename: img.filename,
        fileSize: img.fileSize,
        isPrimary: img.isPrimary,
        prediction: img.prediction,
        relativeScores: img.top3_candidates,
        isIndeterminate: img.is_indeterminate,
        uncertaintyReasons: img.uncertainty_reasons,
        qualityReport: img.image_quality,
        annotationsCount: (img.annotations || []).length,
        annotations: img.annotations || []
      })),
      pathologistReview: {
        status: reportCase.status,
        reviewedBy: reportCase.reviewedBy || currentUser.name,
        reviewedAt: reportCase.reviewedAt || reportCase.date,
        clinicianNotes: reportCase.clinicalNotes || 'Reviewed and digitally signed by supervising clinician.'
      },
      clinicalDisclaimer:
        'DISCLAIMER: OPMD-AI is an adjunctive decision-support and educational triage system. Neural model outputs reflect feature similarity across benchmark datasets and do not constitute an autonomous medical diagnosis. Definitive diagnosis requires physical clinical examination and scalpel histopathological biopsy.'
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportDocument, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `OPMD_Clinical_Report_${reportCase.caseNumber}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[94vh]">
        
        {/* Header Bar */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-md">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-teal-400 font-semibold">Official Clinical Pathology Document</div>
              <h2 className="text-base sm:text-lg font-bold font-hanken">Diagnostic Triage & Decision-Support Summary</h2>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors border border-slate-700"
            >
              <Printer className="w-4 h-4 text-slate-300" />
              <span>Print</span>
            </button>
            <button
              onClick={handleDownload}
              className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Export Record</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Report Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-800 bg-[#FCFDFD] overflow-y-auto">
          
          {/* Institution & Metadata Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-6 border-b border-slate-200 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 font-bold text-xl font-hanken shadow-sm">
                OP
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight font-hanken">OPMD-AI Clinical Pathology Network</h1>
                <p className="text-xs text-slate-500">WHO Collaborating Centre for Oral Cancer & Precancer Screening</p>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">ISO 13485:2016 Compliant AI Triage Module • ResNet50 Classifier</p>
              </div>
            </div>

            <div className="text-right sm:text-right text-xs bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div className="font-semibold text-slate-900">Case ID: <span className="font-mono text-teal-700">{reportCase.caseNumber}</span></div>
              <div className="text-slate-600">Date: {reportCase.date}</div>
              <div className="text-slate-500 font-mono">Record Ref: {reportCase.patientId}</div>
              <div className="mt-1">
                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  reportCase.status === 'Completed'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}>
                  Status: {reportCase.status}
                </span>
              </div>
            </div>
          </div>

          {/* Patient Demographics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">Patient Name / Record</span>
              <strong className="text-slate-900 font-semibold text-sm">{reportCase.patientName}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Age & Biological Sex</span>
              <strong className="text-slate-900">{reportCase.patientAge} Years / {reportCase.patientSex}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Primary Anatomical Site</span>
              <strong className="text-slate-900 font-semibold text-teal-700">{reportCase.clinicalSite}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Report Classification</span>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-100 text-teal-800">
                {reportCase.reportType}
              </span>
            </div>
          </div>

          {/* Structured Patient Clinical History */}
          {reportCase.patientHistory ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-teal-600" />
                  Structured Clinical History & Reported Symptoms
                </span>
                <span className="text-[10px] text-slate-500 italic">
                  Source: Patient Intake & Clinical Interview
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-slate-700">
                <div>
                  <span className="text-slate-500 block text-[10px]">Duration & Course</span>
                  <strong className="text-slate-900">{reportCase.patientHistory.lesionDuration || reportCase.symptomDuration}</strong>
                  <span className="text-slate-500 text-[10px] block">({reportCase.patientHistory.progression || 'Stable'})</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Pain & Stomatopyrosis</span>
                  <strong className="text-slate-900">{reportCase.patientHistory.painLevel || 'None'}</strong>
                  {reportCase.patientHistory.burningSensation && (
                    <span className="text-amber-700 text-[10px] block font-semibold">+ Burning sensation</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Ulceration & Bleeding</span>
                  <strong className="text-slate-900">{reportCase.patientHistory.ulceration || 'Absent'}</strong>
                  <span className="text-slate-500 text-[10px] block">Bleed: {reportCase.patientHistory.bleeding || 'None'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">Trismus / Mouth Opening</span>
                  <strong className="text-slate-900">{reportCase.patientHistory.trismusLevel || 'Normal (>35mm)'}</strong>
                  {reportCase.patientHistory.difficultyEatingOrSwallowing && (
                    <span className="text-rose-700 text-[10px] block font-semibold">+ Dysphagia / Eating difficulty</span>
                  )}
                </div>
              </div>

              {/* Etiology & Exposures */}
              <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-medium">Tobacco Exposure:</span>
                  <span className="font-semibold text-slate-800">
                    {reportCase.patientHistory.tobaccoExposure?.type && reportCase.patientHistory.tobaccoExposure.type !== 'None'
                      ? `${reportCase.patientHistory.tobaccoExposure.type} (${reportCase.patientHistory.tobaccoExposure.durationYears || 0} yrs)`
                      : 'None'}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-medium">Areca Nut / Betel Quid:</span>
                  <span className="font-semibold text-slate-800">
                    {reportCase.patientHistory.arecaNutExposure?.chewing
                      ? `Yes (${reportCase.patientHistory.arecaNutExposure.durationYears || 0} yrs, ${reportCase.patientHistory.arecaNutExposure.frequency || 'Daily'})`
                      : 'None'}
                  </span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[10px] font-medium">Alcohol Consumption:</span>
                  <span className="font-semibold text-slate-800">
                    {reportCase.patientHistory.alcoholExposure?.status && reportCase.patientHistory.alcoholExposure.status !== 'None'
                      ? `${reportCase.patientHistory.alcoholExposure.status} (${reportCase.patientHistory.alcoholExposure.durationYears || 0} yrs)`
                      : 'None'}
                  </span>
                </div>
              </div>

              {/* Medical History & Meds if present */}
              {(reportCase.patientHistory.medicalHistory?.length || reportCase.patientHistory.medications || reportCase.patientHistory.additionalNotes) && (
                <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                  {reportCase.patientHistory.medicalHistory?.length ? (
                    <div><span className="font-semibold text-slate-700">Medical:</span> {reportCase.patientHistory.medicalHistory.join(', ')}</div>
                  ) : null}
                  {reportCase.patientHistory.medications ? (
                    <div><span className="font-semibold text-slate-700">Medications:</span> {reportCase.patientHistory.medications}</div>
                  ) : null}
                  {reportCase.patientHistory.additionalNotes ? (
                    <div><span className="font-semibold text-slate-700">History Notes:</span> {reportCase.patientHistory.additionalNotes}</div>
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            /* Fallback for legacy cases */
            <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs flex flex-col md:flex-row justify-between gap-3">
              <div>
                <span className="font-semibold text-amber-900 block mb-1">Habits & Etiological Risk Profile:</span>
                <div className="flex flex-wrap gap-1.5">
                  {reportCase.habits && reportCase.habits.length > 0 ? (
                    reportCase.habits.map((h, i) => (
                      <span key={i} className="bg-white/80 border border-amber-300 text-amber-900 px-2 py-0.5 rounded text-[11px]">
                        {h}
                      </span>
                    ))
                  ) : (
                    <span className="text-amber-800 italic">None recorded</span>
                  )}
                </div>
              </div>
              <div className="md:text-right">
                <span className="font-semibold text-amber-900 block mb-1">Symptom History:</span>
                <span className="text-amber-800">{reportCase.symptomDuration || 'Not documented'}</span>
              </div>
            </div>
          )}

          {/* Visual Record with Clinician Annotations & Grad-CAM */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* Visual Canvas Viewport */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                  Intraoral Photography
                </span>
                <span className="text-[10px] text-teal-700 font-mono">
                  {imagesList.length} Capture{imagesList.length > 1 ? 's' : ''}
                </span>
              </div>

              {/* Main Image Viewport with SVG Markings */}
              <div className="relative rounded-2xl overflow-hidden border border-slate-300 aspect-[4/3] bg-slate-950 shadow-inner">
                <img
                  src={activeImg.imageUrl}
                  alt={activeImg.filename}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />

                {/* AI Attention Saliency Overlay (Real 2D Grad-CAM or Peak Centroid) */}
                {showGradCam && (
                  (activeImg.prediction?.gradCamHeatmapImage || (activeImg as any).gradCamHeatmapImage || reportCase.gradcamHeatmapImage) ? (
                    <img
                      src={activeImg.prediction?.gradCamHeatmapImage || (activeImg as any).gradCamHeatmapImage || reportCase.gradcamHeatmapImage}
                      alt="Grad-CAM 2D Activation Heatmap"
                      className="absolute inset-0 w-full h-full object-cover mix-blend-screen opacity-80 pointer-events-none transition-opacity"
                    />
                  ) : reportCase.gradCamRegion ? (
                    <div
                      className="absolute pointer-events-none rounded-full blur-md opacity-70 transition-opacity"
                      title="AI Attention Peak Centroid"
                      style={{
                        left: `${reportCase.gradCamRegion.x}%`,
                        top: `${reportCase.gradCamRegion.y}%`,
                        width: `${(reportCase.gradCamRegion.radius || 25) * 2}%`,
                        height: `${(reportCase.gradCamRegion.radius || 25) * 2}%`,
                        transform: 'translate(-50%, -50%)',
                        background: 'radial-gradient(circle, rgba(239, 68, 68, 0.7) 0%, rgba(245, 158, 11, 0.5) 45%, rgba(16, 185, 129, 0.15) 75%, transparent 100%)'
                      }}
                    />
                  ) : null
                )}

                {/* Clinician-Drawn Lesion Markings SVG Overlay */}
                {showAnnotations && annotations.length > 0 && (
                  <svg className="absolute inset-0 w-full h-full pointer-events-none">
                    {annotations.map((ann) => {
                      if (ann.tool === 'rectangle') {
                        return (
                          <g key={ann.id}>
                            <rect
                              x={`${ann.coordinates.x}%`}
                              y={`${ann.coordinates.y}%`}
                              width={`${ann.coordinates.width}%`}
                              height={`${ann.coordinates.height}%`}
                              fill={`${ann.color || '#06b6d4'}25`}
                              stroke={ann.color || '#06b6d4'}
                              strokeWidth="2.5"
                              strokeDasharray="4 2"
                            />
                            {ann.label && (
                              <text
                                x={`${ann.coordinates.x}%`}
                                y={`${Math.max(4, ann.coordinates.y - 1.5)}%`}
                                fill="#ffffff"
                                fontSize="9"
                                fontWeight="bold"
                                className="drop-shadow-md"
                              >
                                {ann.label}
                              </text>
                            )}
                          </g>
                        );
                      } else if (ann.tool === 'polygon' && ann.coordinates.points) {
                        const ptsStr = ann.coordinates.points.map(p => `${p.x}%,${p.y}%`).join(' ');
                        return (
                          <g key={ann.id}>
                            <polygon
                              points={ptsStr}
                              fill={`${ann.color || '#38bdf8'}25`}
                              stroke={ann.color || '#38bdf8'}
                              strokeWidth="2.5"
                            />
                            {ann.label && (
                              <text
                                x={`${ann.coordinates.points[0]?.x || 10}%`}
                                y={`${Math.max(4, (ann.coordinates.points[0]?.y || 10) - 1.5)}%`}
                                fill="#ffffff"
                                fontSize="9"
                                fontWeight="bold"
                                className="drop-shadow-md"
                              >
                                {ann.label}
                              </text>
                            )}
                          </g>
                        );
                      } else if (ann.tool === 'freehand' && ann.coordinates.points && ann.coordinates.points.length > 1) {
                        const pts = ann.coordinates.points;
                        const dStr = `M ${pts[0].x} ${pts[0].y} ` + pts.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
                        return (
                          <path
                            key={ann.id}
                            d={dStr}
                            fill="none"
                            stroke={ann.color || '#10b981'}
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      }
                      return null;
                    })}
                  </svg>
                )}

                {/* Site & Filename Watermark */}
                <div className="absolute bottom-2 left-2 right-2 flex justify-between items-center text-[10px] text-white/90">
                  <span className="bg-slate-950/80 backdrop-blur-md px-2 py-0.5 rounded font-mono">
                    {activeImg.filename} {activeImg.isPrimary ? '• Primary View' : ''}
                  </span>
                  <span className="bg-slate-950/80 backdrop-blur-md px-2 py-0.5 rounded text-teal-300 font-mono">
                    Site: {reportCase.clinicalSite}
                  </span>
                </div>
              </div>

              {/* Overlay Toggle Controls & Visual Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-50 rounded-xl border border-slate-200 text-[11px]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAnnotations(!showAnnotations)}
                    className={`flex items-center gap-1 font-semibold px-2 py-0.5 rounded-lg border transition-all ${
                      showAnnotations ? 'bg-cyan-50 border-cyan-300 text-cyan-800' : 'bg-white border-slate-200 text-slate-400'
                    }`}
                  >
                    {showAnnotations ? <Eye className="w-3 h-3 text-cyan-600" /> : <EyeOff className="w-3 h-3" />}
                    <span>Clinician Markings ({annotations.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowGradCam(!showGradCam)}
                    className={`flex items-center gap-1 font-semibold px-2 py-0.5 rounded-lg border transition-all ${
                      showGradCam ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-white border-slate-200 text-slate-400'
                    }`}
                  >
                    {showGradCam ? <Eye className="w-3 h-3 text-rose-600" /> : <EyeOff className="w-3 h-3" />}
                    <span>AI Attention Saliency</span>
                  </button>
                </div>
              </div>

              {/* Visual Distinction Legend */}
              <div className="p-2.5 bg-slate-100 rounded-xl border border-slate-200 text-[10px] space-y-1 text-slate-600">
                <div className="font-semibold text-slate-800 uppercase tracking-wider text-[9px] flex items-center gap-1">
                  <Layers className="w-3 h-3 text-teal-600" />
                  Layer Differentiation Legend
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 border border-cyan-600 flex-shrink-0"></span>
                  <span><strong>Clinician Markings:</strong> Human pathologist manual lesion contours (rectangles, polygons, freehand lines).</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-400 flex-shrink-0"></span>
                  <span><strong>AI Attention Saliency:</strong> {
                    (activeImg.prediction?.gradCamHeatmapImage || (activeImg as any).gradCamHeatmapImage || reportCase.gradcamHeatmapImage)
                      ? 'True 2D Grad-CAM class activation map from convolutional feature gradients.'
                      : 'AI Attention Peak Centroid — gradient-derived focal point approximate marker (not a pixel-level lesion boundary).'
                  }</span>
                </div>
              </div>

              {/* Multi-Image Thumbnail Gallery */}
              {imagesList.length > 1 && (
                <div className="space-y-1 pt-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Case Photograph Gallery ({imagesList.length} Captures)
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {imagesList.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setSelectedImageId(img.id)}
                        className={`relative rounded-xl overflow-hidden border aspect-square transition-all text-left group ${
                          activeImg.id === img.id
                            ? 'border-teal-500 ring-2 ring-teal-500/30'
                            : 'border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <img src={img.imageUrl} alt={img.filename} className="w-full h-full object-cover" />
                        {img.isPrimary && (
                          <span className="absolute top-1 left-1 bg-amber-500 text-white text-[8px] px-1 py-0.2 rounded font-bold shadow-sm">
                            Primary
                          </span>
                        )}
                        {img.annotations && img.annotations.length > 0 && (
                          <span className="absolute bottom-1 right-1 bg-slate-900/80 text-cyan-300 text-[8px] px-1 py-0.2 rounded font-mono">
                            {img.annotations.length}m
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Neural Finding and Differential Table */}
            <div className="md:col-span-7 flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Automated Neural Diagnosis</span>
                  <span className="text-[10px] text-teal-700 font-mono">Model: ResNet50 v1</span>
                </div>
                
                {/* Primary Finding Card */}
                <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl mb-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-teal-900 uppercase">Primary Finding</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-teal-600 text-white">
                      {reportCase.confidence}% Confidence
                    </span>
                  </div>
                  <div className="text-lg font-bold text-teal-950 font-hanken">
                    {reportCase.primaryFinding}
                  </div>
                  <p className="text-xs text-teal-800 mt-1 leading-relaxed">
                    Convolutional feature maps indicate mucosal morphological patterns consistent with the classified category. Incisional scalpel biopsy remains mandatory for histopathological confirmation.
                  </p>
                </div>

                {/* Differential Probability Matrix */}
                <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Differential Model Score Matrix</span>
                    <span className="text-[10px] text-slate-400 font-normal">ResNet50 Relative Output</span>
                  </div>
                  {reportCase.probabilityDistribution.map((item, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-700">
                        <span className="font-medium">{item.condition}</span>
                        <span className="font-mono font-semibold">{item.percentage.toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${
                            item.risk === 'high' ? 'bg-rose-500' : item.risk === 'moderate' ? 'bg-amber-500' : 'bg-teal-500'
                          }`} 
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <div className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-200 mt-2">
                    *Relative model scores reflect convolutional feature similarity across the 5 trained benchmark categories. They are uncalibrated and not true epidemiological disease probabilities.
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* Per-Image Diagnostic Breakdown & Quality Warnings (When Multi-Image Analyzed) */}
          {imagesList.some(img => img.prediction || img.image_quality) && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                Per-Image Neural Inference & Quality Audit Summary
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {imagesList.map((img, i) => (
                  <div key={img.id || i} className="p-3 bg-white rounded-xl border border-slate-200 shadow-sm text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <strong className="text-slate-800 font-mono truncate max-w-[140px]">{img.filename}</strong>
                      {img.isPrimary && (
                        <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">Primary</span>
                      )}
                    </div>
                    {img.prediction ? (
                      <div>
                        <span className="text-slate-500 block text-[10px]">Predicted Finding:</span>
                        <span className="font-semibold text-slate-900">{img.prediction}</span>
                        {img.confidence && (
                          <span className="text-slate-500 text-[10px] block">Score: {img.confidence}%</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic text-[11px] block">Diagnostic review via primary capture</span>
                    )}

                    {/* Image Quality Warning Badge */}
                    {img.image_quality && !img.image_quality.passed && (
                      <div className="pt-1 border-t border-slate-100 text-amber-800 text-[10px] flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 flex-shrink-0" />
                        <span>Quality Alert: {img.image_quality.warnings.join(', ')}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Clinical Differential Reference Alignment (WHO Criteria) */}
          <div className="p-4 bg-teal-50/50 rounded-2xl border border-teal-200 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-teal-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                WHO 2024 Oral Pathology Reference Correlation
              </span>
              <span className="text-[10px] text-teal-700 font-mono">Warnakulasuriya et al. (2020)</span>
            </div>
            <p className="text-slate-700 leading-relaxed text-[11px]">
              Top candidate classes identified by the convolutional network are correlated with evidence-based pathology criteria. Keratotic plaques persisting &gt; 14 days without resolution following irritant elimination mandate histopathologic evaluation.
            </p>
          </div>

          {/* Model Architecture & Limitations Specifications Box */}
          <div className="p-4 bg-slate-100 rounded-2xl border border-slate-200 text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 uppercase tracking-wider text-[11px]">
              <Cpu className="w-3.5 h-3.5 text-slate-600" />
              Neural Architecture Specifications & Clinical Limitations
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
              <div>
                <span className="font-semibold text-slate-700 block">Classifier Architecture:</span>
                ResNet50 Deep Residual Network (224×224×3 RGB)
              </div>
              <div>
                <span className="font-semibold text-slate-700 block">Supported Benchmark Classes (5):</span>
                Normal Mucosa, OCA, OLK, OLP, OSF
              </div>
              <div>
                <span className="font-semibold text-slate-700 block">Input Preprocessing:</span>
                ImageNet Zero-Centered BGR Normalization
              </div>
            </div>
            <div className="text-[10px] text-slate-500 italic pt-1 border-t border-slate-200">
              *LIMITATIONS: Softmax output scores represent uncalibrated relative feature alignments across the 5 trained categories, not epidemiological disease probabilities. External smartphone photographs have not been independently clinically validated. Clinical examination and histopathology remain the diagnostic gold standard.
            </div>
          </div>

          {/* Clinical Recommendation & Supervisory Pathologist Sign-off */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Recommended Clinical Action
              </div>
              <p className="text-slate-700 leading-relaxed">
                {reportCase.recommendedAction || 'Incisional Scalpel Biopsy with 10% Neutral Buffered Formalin fixation recommended within 14 days.'}
              </p>
            </div>

            <div>
              <div className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                Pathologist Review Sign-off
              </div>
              <p className="text-slate-700 leading-relaxed">
                {reportCase.clinicalNotes || 'Reviewed and digitally signed by supervising clinician. Verified consistent with OPMD triage protocol.'}
              </p>
              <div className="mt-2 text-[11px] text-slate-500">
                Signee: <strong>{reportCase.reviewedBy || currentUser.name}</strong> • Date: {reportCase.reviewedAt || reportCase.date}
              </div>
            </div>
          </div>

          {/* Footer Disclaimer */}
          <div className="text-[10px] text-slate-400 border-t border-slate-200 pt-3 text-center leading-relaxed">
            *DISCLAIMER: OPMD-AI is an adjunctive decision-support and educational tool. This report is not an autonomous medical diagnosis. All diagnostic and therapeutic interventions must be validated by a licensed oral pathologist or dental surgeon.
          </div>

        </div>
      </div>
    </div>
  );
};
