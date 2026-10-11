import React, { useState } from 'react';
import { 
  AnalysisCase, 
  PatientClinicalHistory, 
  ConditionReferenceData 
} from '../types';
import { CLINICAL_REFERENCE_DATABASE } from '../data/clinicalReferenceData';
import { 
  Layers, 
  User, 
  BookOpen, 
  AlertCircle, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight, 
  HelpCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Flame,
  ShieldAlert
} from 'lucide-react';

interface DifferentialComparisonCardProps {
  top3Candidates?: {
    rank: number;
    condition: string;
    code: string;
    relativeScore: number;
    risk: 'high' | 'moderate' | 'low';
  }[];
  probabilities?: {
    condition: string;
    code: string;
    percentage: number;
    risk: 'high' | 'moderate' | 'low';
  }[];
  isIndeterminate?: boolean;
  patientHistory?: PatientClinicalHistory;
  clinicalSite?: string;
  onOpenReferenceModal?: (code: 'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF') => void;
}

export const DifferentialComparisonCard: React.FC<DifferentialComparisonCardProps> = ({
  top3Candidates,
  probabilities,
  isIndeterminate = false,
  patientHistory,
  clinicalSite = 'Buccal Mucosa',
  onOpenReferenceModal
}) => {
  const [expandedCode, setExpandedCode] = useState<string | null>(null);

  // Derive candidate list
  const candidates = (top3Candidates && top3Candidates.length > 0)
    ? top3Candidates
    : (probabilities || []).slice(0, 3).map((p, idx) => ({
        rank: idx + 1,
        condition: p.condition,
        code: p.code,
        relativeScore: p.percentage,
        risk: p.risk
      }));

  // Helper to map code to canonical key in database
  const getCanonicalKey = (code: string): 'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF' => {
    const upper = (code || '').toUpperCase();
    if (upper.includes('NORM')) return 'Normal';
    if (upper.includes('OCA') || upper.includes('CARC')) return 'OCA';
    if (upper.includes('OLK') || upper.includes('LEUK')) return 'OLK';
    if (upper.includes('OLP') || upper.includes('LICH')) return 'OLP';
    if (upper.includes('OSF') || upper.includes('OSMF') || upper.includes('FIBR')) return 'OSF';
    return 'OLK';
  };

  // Helper to generate evidence-based congruence & contrast summary
  const evaluateSymptomCongruence = (canonKey: 'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF') => {
    const ref = CLINICAL_REFERENCE_DATABASE[canonKey];
    const congruent: string[] = [];
    const contrasting: string[] = [];

    if (!patientHistory) {
      return { congruent: ['Standard baseline screening'], contrasting: [] };
    }

    // 1. Burning Sensation
    if (patientHistory.burningSensation) {
      if (canonKey === 'OLP') {
        congruent.push('Burning sensation is classically congruent with mucosal erosions in Oral Lichen Planus.');
      } else if (canonKey === 'OSF') {
        congruent.push('Burning sensation (stomatopyrosis), especially with spicy foods, is a hallmark feature of early and progressing OSF.');
      } else if (canonKey === 'Normal') {
        contrasting.push('Patient reports active burning sensation, which is not characteristic of physiological normal mucosa.');
      }
    } else {
      if (canonKey === 'OLK') {
        congruent.push('Absence of pain or burning is typical for homogeneous Oral Leukoplakia (frequently asymptomatic).');
      } else if (canonKey === 'Normal') {
        congruent.push('Asymptomatic presentation is congruent with normal oral mucosa.');
      }
    }

    // 2. Ulceration & Induration
    if (patientHistory.ulceration && patientHistory.ulceration !== 'Absent') {
      if (canonKey === 'OCA') {
        congruent.push(`Reported ulceration (${patientHistory.ulceration}) aligns with malignant ulcerative/indurated presentations.`);
      } else if (canonKey === 'Normal') {
        contrasting.push('Presence of mucosal ulceration contradicts normal healthy mucosal baseline.');
      }
    }

    // 3. Bleeding
    if (patientHistory.bleeding && patientHistory.bleeding !== 'None') {
      if (canonKey === 'OCA') {
        congruent.push(`Bleeding (${patientHistory.bleeding}) is a frequent indicator of fragile neovascular tissue in OSCC.`);
      } else if (canonKey === 'OLK') {
        contrasting.push('Spontaneous bleeding is atypical for uncomplicated leukoplakia; prompts urgent search for ulceration or malignancy.');
      }
    }

    // 4. Trismus (Restricted mouth opening)
    if (patientHistory.trismusLevel && !patientHistory.trismusLevel.includes('None')) {
      if (canonKey === 'OSF') {
        congruent.push(`Trismus (${patientHistory.trismusLevel}) is the pathognomonic hallmark of collagenous submucous fibrosis.`);
      } else if (canonKey === 'OLP' || canonKey === 'Normal') {
        contrasting.push(`Restricted opening (${patientHistory.trismusLevel}) is not caused by superficial lichenoid striae or normal tissue.`);
      }
    }

    // 5. Etiological Exposures (Areca nut & Tobacco)
    if (patientHistory.arecaNutExposure?.chewing) {
      if (canonKey === 'OSF') {
        congruent.push(`History of areca nut chewing directly matches the primary recognized etiology of Oral Submucous Fibrosis.`);
      }
    }

    if (patientHistory.tobaccoExposure?.type && patientHistory.tobaccoExposure.type !== 'None') {
      if (canonKey === 'OCA' || canonKey === 'OLK') {
        congruent.push(`Tobacco exposure (${patientHistory.tobaccoExposure.type}) is a recognized primary carcinogen for leukoplakia and carcinoma.`);
      }
    }

    return { congruent, contrasting };
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-4">
      
      {/* Card Header with Information Source Badges */}
      <div className="p-5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-300">
            <Layers className="w-4 h-4 text-teal-400" />
            <span>Clinical Differential Comparison & Symptom Correlation</span>
          </div>
          <h3 className="text-lg font-bold font-hanken tracking-tight mt-0.5">
            Model Candidates vs. Patient-Reported Clinical History
          </h3>
          <p className="text-xs text-slate-300">
            Synthesizing neural convolutional feature alignment with patient symptoms and reference criteria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 font-mono">
            Source 1: ResNet50
          </span>
          <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-mono">
            Source 2: Patient History
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
            Source 3: WHO Reference
          </span>
        </div>
      </div>

      {/* Strict Model Independence Guardrail Notice */}
      <div className="mx-5 p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
        <div className="text-[11px] leading-relaxed">
          <strong className="font-semibold text-amber-950">Diagnostic Guardrail:</strong> Neural model prediction scores represent relative image convolutional feature alignments across the 5 benchmark classes. Model predictions are strictly independent and <span className="underline font-semibold">NOT algorithmically modified</span> by patient symptoms. Histopathological biopsy remains the gold standard.
        </div>
      </div>

      <div className="p-5 pt-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Patient-Reported Symptom Summary Box */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 uppercase tracking-wide">
            <span className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-indigo-600" />
              Patient-Reported History Summary
            </span>
            <span className="text-[10px] text-indigo-700 font-mono font-normal">Subjective Intake</span>
          </div>

          <div className="p-4 bg-indigo-50/40 border border-indigo-100 rounded-2xl text-xs space-y-2.5">
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-slate-500 block">Lesion Duration:</span>
                <strong className="text-slate-800">{patientHistory?.lesionDuration || 'Not specified'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Progression:</span>
                <strong className="text-slate-800">{patientHistory?.progression || 'Stable / Unchanged'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Pain Level:</span>
                <strong className="text-slate-800">{patientHistory?.painLevel || 'None reported'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Burning Sensation:</span>
                <strong className={patientHistory?.burningSensation ? 'text-rose-700 font-bold' : 'text-slate-800'}>
                  {patientHistory?.burningSensation ? 'Yes (Reported)' : 'No'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Bleeding:</span>
                <strong className="text-slate-800">{patientHistory?.bleeding || 'None'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Ulceration:</span>
                <strong className="text-slate-800">{patientHistory?.ulceration || 'Absent'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Mouth Opening (Trismus):</span>
                <strong className={patientHistory?.trismusLevel && !patientHistory.trismusLevel.includes('None') ? 'text-rose-700 font-bold' : 'text-slate-800'}>
                  {patientHistory?.trismusLevel || 'Normal (>35mm)'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Dysphagia / Eating:</span>
                <strong className="text-slate-800">
                  {patientHistory?.difficultyEatingOrSwallowing ? 'Difficulty Reported' : 'Normal'}
                </strong>
              </div>
            </div>

            {/* Habit Exposures */}
            <div className="pt-2 border-t border-indigo-100/80 text-[11px] space-y-1">
              <span className="text-slate-500 block font-semibold">Habit Risk Exposures:</span>
              <div className="flex flex-wrap gap-1">
                {patientHistory?.tobaccoExposure?.type && patientHistory.tobaccoExposure.type !== 'None' && (
                  <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-900 text-[10px]">
                    Tobacco: {patientHistory.tobaccoExposure.type}
                  </span>
                )}
                {patientHistory?.arecaNutExposure?.chewing && (
                  <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-900 text-[10px] font-semibold">
                    Areca Nut / Betel Quid Chewer
                  </span>
                )}
                {patientHistory?.alcoholExposure?.status && patientHistory.alcoholExposure.status !== 'None' && (
                  <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-900 text-[10px]">
                    Alcohol: {patientHistory.alcoholExposure.status}
                  </span>
                )}
                {(!patientHistory?.tobaccoExposure?.type || patientHistory.tobaccoExposure.type === 'None') && 
                 !patientHistory?.arecaNutExposure?.chewing && (
                  <span className="text-slate-500 italic text-[10px]">No primary carcinogen exposure reported</span>
                )}
              </div>
            </div>

            {/* Medical History & Meds */}
            {(patientHistory?.medicalHistory && patientHistory.medicalHistory.length > 0 || patientHistory?.medications) && (
              <div className="pt-2 border-t border-indigo-100/80 text-[11px] space-y-1">
                <span className="text-slate-500 block font-semibold">Systemic Context & Medications:</span>
                {patientHistory.medicalHistory && patientHistory.medicalHistory.length > 0 && (
                  <div className="text-slate-700">{patientHistory.medicalHistory.join(', ')}</div>
                )}
                {patientHistory.medications && (
                  <div className="text-slate-600 font-mono text-[10px]">Meds: {patientHistory.medications}</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Comparative Correlation for Each Candidate */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 uppercase tracking-wide">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              Differential Candidate Analysis (Top 3)
            </span>
            <span className="text-[10px] text-teal-700 font-mono font-normal">ResNet50 Relative Score Alignment</span>
          </div>

          <div className="space-y-3">
            {candidates.map((cand) => {
              const canonKey = getCanonicalKey(cand.code);
              const refData = CLINICAL_REFERENCE_DATABASE[canonKey];
              const { congruent, contrasting } = evaluateSymptomCongruence(canonKey);
              const isExpanded = expandedCode === cand.code;

              return (
                <div 
                  key={cand.code}
                  className="rounded-2xl border border-slate-200 p-4 transition-all bg-white hover:border-slate-300 space-y-3"
                >
                  {/* Candidate Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-teal-50 text-teal-800 font-mono font-bold text-xs flex items-center justify-center border border-teal-200">
                        #{cand.rank}
                      </span>
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <span>{refData ? refData.displayName : cand.condition}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                            {cand.code}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {refData?.category}
                        </div>
                      </div>
                    </div>

                    <div className="text-right flex items-center gap-3">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">Model Score</div>
                        <div className="font-mono font-bold text-slate-900 text-sm">
                          {cand.relativeScore.toFixed(1)}%
                        </div>
                      </div>
                      
                      {onOpenReferenceModal && (
                        <button
                          type="button"
                          onClick={() => onOpenReferenceModal(canonKey)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                          title="View Evidence-Based Reference"
                        >
                          <BookOpen className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Relative Score Bar */}
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cand.relativeScore > 70
                          ? 'bg-teal-600'
                          : cand.relativeScore > 20
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                      }`}
                      style={{ width: `${cand.relativeScore}%` }}
                    />
                  </div>

                  {/* Congruence & Contrast Breakdown */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                    {/* Congruent Findings */}
                    {congruent.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-emerald-800 uppercase flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Clinically Congruent Indicators:</span>
                        </div>
                        <ul className="list-disc list-inside text-[11px] text-slate-700 space-y-0.5 pl-1">
                          {congruent.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Contrasting Findings */}
                    {contrasting.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="text-[10px] font-bold text-amber-800 uppercase flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-amber-600" />
                          <span>Contrasting Clinical Indicators:</span>
                        </div>
                        <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5 pl-1">
                          {contrasting.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Overlapping Characteristics preview */}
                    {refData && (
                      <div className="text-[10px] text-slate-500 pt-1 flex items-center justify-between">
                        <span className="truncate max-w-[260px]">
                          <strong>Mimic Consideration:</strong> {refData.overlappingCharacteristics[0]}
                        </span>
                        {onOpenReferenceModal && (
                          <button
                            type="button"
                            onClick={() => onOpenReferenceModal(canonKey)}
                            className="text-teal-700 hover:text-teal-900 font-semibold underline whitespace-nowrap ml-2"
                          >
                            Read Criteria →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
};
