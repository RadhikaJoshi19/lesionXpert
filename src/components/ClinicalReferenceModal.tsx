import React, { useState } from 'react';
import { CLINICAL_REFERENCE_DATABASE } from '../data/clinicalReferenceData';
import { ConditionReferenceData } from '../types';
import { 
  BookOpen, 
  Search, 
  Filter, 
  X, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  ExternalLink,
  Layers,
  ChevronRight,
  Info
} from 'lucide-react';

interface ClinicalReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSelectedCode?: 'Normal' | 'OCA' | 'OLK' | 'OLP' | 'OSF';
}

export const ClinicalReferenceModal: React.FC<ClinicalReferenceModalProps> = ({
  isOpen,
  onClose,
  initialSelectedCode = 'OLK'
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeCode, setActiveCode] = useState<string>(initialSelectedCode);

  if (!isOpen) return null;

  const conditions = Object.values(CLINICAL_REFERENCE_DATABASE);

  const filteredConditions = conditions.filter(c => {
    const matchesCategory = selectedCategory === 'All' || c.category === selectedCategory;
    const matchesSearch = 
      c.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.typicalVisualFeatures.some(f => f.toLowerCase().includes(searchQuery.toLowerCase())) ||
      c.commonSymptoms.some(s => s.toLowerCase().includes(searchQuery.toLowerCase())) ||
      c.commonAnatomicalSites.some(site => site.toLowerCase().includes(searchQuery.toLowerCase())) ||
      c.relevantRiskFactors.some(r => r.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const activeCondition: ConditionReferenceData = CLINICAL_REFERENCE_DATABASE[activeCode] || conditions[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
      <div className="relative bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Top Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold font-hanken tracking-tight">Clinical Symptom & Pathology Reference</h2>
                <span className="text-[10px] bg-teal-900/80 text-teal-300 font-mono px-2 py-0.5 rounded border border-teal-700/60 font-semibold">
                  5-Class Benchmark
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Grounded in WHO 2024 Classification of Head & Neck Tumours and OPMD consensus standards.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Source Distinction Banner */}
        <div className="bg-teal-50 px-6 py-2.5 border-b border-teal-200 text-xs text-teal-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-teal-700 flex-shrink-0" />
            <span className="font-semibold">
              Information Source: Peer-Reviewed Oral Pathology & Maxillofacial Literature
            </span>
          </div>
          <span className="text-[11px] text-teal-800 italic hidden sm:inline">
            Non-invasive reference only. Biopsy remains the diagnostic gold standard.
          </span>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search visual signs, symptoms, trismus..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 bg-white text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            {['All', 'Normal Mucosa', 'Oral Potentially Malignant Disorder (OPMD)', 'Malignant Neoplasm'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat === 'Oral Potentially Malignant Disorder (OPMD)' ? 'OPMD' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Modal Body: Left Selector Tabs + Right Detail Panel */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12">
          
          {/* Left: 5 Benchmark Classes Selector */}
          <div className="md:col-span-4 border-r border-slate-200 overflow-y-auto p-3 space-y-2 bg-slate-50/50">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2 py-1">
              Active Benchmark Classes ({filteredConditions.length})
            </div>

            {filteredConditions.map((cond) => {
              const isSelected = cond.canonicalCode === activeCondition.canonicalCode;
              return (
                <button
                  key={cond.canonicalCode}
                  type="button"
                  onClick={() => setActiveCode(cond.canonicalCode)}
                  className={`w-full p-3 rounded-2xl text-left border transition-all flex flex-col gap-1 ${
                    isSelected
                      ? 'bg-white border-teal-500 ring-2 ring-teal-500/20 shadow-sm'
                      : 'bg-white/80 border-slate-200 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs">
                      {cond.displayName}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-teal-800 border border-slate-200">
                      {cond.canonicalCode}
                    </span>
                  </div>
                  <span className={`text-[10px] font-semibold ${
                    cond.category === 'Malignant Neoplasm'
                      ? 'text-rose-700'
                      : cond.category === 'Normal Mucosa'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}>
                    {cond.category}
                  </span>
                  <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                    {cond.typicalVisualFeatures[0]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Comprehensive Clinical Reference Detail Panel */}
          <div className="md:col-span-8 overflow-y-auto p-6 space-y-5 bg-white">
            
            {/* Condition Title & Header */}
            <div className="border-b border-slate-200 pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  activeCondition.category === 'Malignant Neoplasm'
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : activeCondition.category === 'Normal Mucosa'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}>
                  {activeCondition.category}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {activeCondition.whoClassification}
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 font-hanken mt-1.5">
                {activeCondition.displayName}
              </h3>
            </div>

            {/* Typical Visual Features */}
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Typical Macroscopic Visual Features:</span>
              </h4>
              <ul className="grid grid-cols-1 gap-1.5 text-xs text-slate-700">
                {activeCondition.typicalVisualFeatures.map((feat, i) => (
                  <li key={i} className="flex items-start gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-600 mt-1.5 flex-shrink-0"></span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Common Patient-Reported Symptoms */}
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 mb-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Common Patient Symptoms & Functional Complaints:</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                {activeCondition.commonSymptoms.map((sym, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 flex-shrink-0"></span>
                    <span>{sym}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Anatomical Predilection Sites & Risk Factors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  High-Frequency Anatomical Sites:
                </div>
                <ul className="space-y-1 text-slate-600">
                  {activeCondition.commonAnatomicalSites.map((site, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <ChevronRight className="w-3 h-3 text-teal-600 flex-shrink-0" />
                      <span>{site}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  Established Etiological Risk Factors:
                </div>
                <ul className="space-y-1 text-slate-600">
                  {activeCondition.relevantRiskFactors.map((rf, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <ChevronRight className="w-3 h-3 text-amber-600 flex-shrink-0" />
                      <span>{rf}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Overlapping Characteristics */}
            <div className="p-4 bg-slate-100/80 rounded-2xl border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-slate-600" />
                <span>Overlapping Differential Considerations & Mimics:</span>
              </div>
              <ul className="space-y-1 text-slate-700">
                {activeCondition.overlappingCharacteristics.map((oc, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-slate-400 font-bold">•</span>
                    <span>{oc}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Biopsy & Specialist Escalation Rationale */}
            <div className="p-4 bg-teal-50/80 border border-teal-200 rounded-2xl text-xs space-y-2">
              <div className="font-bold text-teal-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-teal-700" />
                <span>Evaluation Indications & Biopsy Rationale:</span>
              </div>
              <p className="text-teal-950 leading-relaxed">
                {activeCondition.biopsyRationale}
              </p>
            </div>

            {/* Peer-Reviewed Citations */}
            <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400 space-y-1">
              <div className="font-bold text-slate-500 uppercase tracking-wider">Literature Citations:</div>
              {activeCondition.literatureCitations.map((cite, i) => (
                <div key={i} className="font-mono text-slate-500">{cite}</div>
              ))}
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-sm transition-colors"
          >
            Close Reference Browser
          </button>
        </div>

      </div>
    </div>
  );
};
