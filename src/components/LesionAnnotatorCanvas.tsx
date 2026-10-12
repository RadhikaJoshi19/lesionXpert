import React, { useState, useRef, useEffect } from 'react';
import { 
  LesionAnnotation, 
  AnnotationTool, 
  AnnotationPoint 
} from '../types';
import { 
  Square, 
  Hexagon, 
  PenTool, 
  MousePointer, 
  Trash2, 
  Undo2, 
  RotateCcw, 
  Tag, 
  Layers, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Check, 
  X,
  Plus
} from 'lucide-react';

interface LesionAnnotatorCanvasProps {
  imageUrl: string;
  annotations: LesionAnnotation[];
  onAnnotationsChange: (annotations: LesionAnnotation[]) => void;
  gradCamRegion?: {
    x: number;
    y: number;
    radius: number;
    intensity: number;
  };
  gradCamHeatmapImage?: string;
  showGradCam?: boolean;
  gradCamOpacity?: number;
  readOnly?: boolean;
  activeImageFilename?: string;
}

const PRESET_LABELS = [
  'Primary Leukoplakic Plaque',
  'Erythematous / Atrophic Margin',
  'Ulcer Base / Induration',
  'Fibrous Band / Blanching',
  'Wickham Striae Pattern',
  'Border Irregularity',
  'Biopsy Target Site'
];

export const LesionAnnotatorCanvas: React.FC<LesionAnnotatorCanvasProps> = ({
  imageUrl,
  annotations,
  onAnnotationsChange,
  gradCamRegion,
  gradCamHeatmapImage,
  showGradCam = false,
  gradCamOpacity = 70,
  readOnly = false,
  activeImageFilename
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTool, setActiveTool] = useState<AnnotationTool>('rectangle');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  // Drawing state
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [currentStartPoint, setCurrentStartPoint] = useState<AnnotationPoint | null>(null);
  const [currentEndPoint, setCurrentEndPoint] = useState<AnnotationPoint | null>(null);
  const [polygonPoints, setPolygonPoints] = useState<AnnotationPoint[]>([]);
  const [freehandPoints, setFreehandPoints] = useState<AnnotationPoint[]>([]);

  // Layer visibility
  const [visibleClinicianAnnotations, setVisibleClinicianAnnotations] = useState<boolean>(true);
  const [internalShowGradCam, setInternalShowGradCam] = useState<boolean>(showGradCam);

  // Editing label modal/inline
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState<string>('');

  useEffect(() => {
    setInternalShowGradCam(showGradCam);
  }, [showGradCam]);

  // Convert mouse / touch event to percentage (0 - 100) inside container
  const getCoordinatesFromEvent = (
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ): AnnotationPoint | null => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2))
    };
  };

  // Handle Mouse Down
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const pt = getCoordinatesFromEvent(e);
    if (!pt) return;

    if (activeTool === 'rectangle') {
      setIsDrawing(true);
      setCurrentStartPoint(pt);
      setCurrentEndPoint(pt);
    } else if (activeTool === 'freehand') {
      setIsDrawing(true);
      setFreehandPoints([pt]);
    } else if (activeTool === 'polygon') {
      // Check if clicking near start point to close
      if (polygonPoints.length >= 3) {
        const start = polygonPoints[0];
        const dist = Math.hypot(pt.x - start.x, pt.y - start.y);
        if (dist < 3) {
          finalizePolygon();
          return;
        }
      }
      setPolygonPoints(prev => [...prev, pt]);
    }
  };

  // Handle Mouse Move
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || readOnly) return;
    const pt = getCoordinatesFromEvent(e);
    if (!pt) return;

    if (activeTool === 'rectangle') {
      setCurrentEndPoint(pt);
    } else if (activeTool === 'freehand') {
      setFreehandPoints(prev => [...prev, pt]);
    }
  };

  // Handle Mouse Up
  const handleMouseUp = () => {
    if (!isDrawing || readOnly) return;
    setIsDrawing(false);

    if (activeTool === 'rectangle' && currentStartPoint && currentEndPoint) {
      const minX = Math.min(currentStartPoint.x, currentEndPoint.x);
      const minY = Math.min(currentStartPoint.y, currentEndPoint.y);
      const width = Math.abs(currentEndPoint.x - currentStartPoint.x);
      const height = Math.abs(currentEndPoint.y - currentStartPoint.y);

      // Only save if meaningful size
      if (width >= 2 && height >= 2) {
        const newAnnotation: LesionAnnotation = {
          id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          tool: 'rectangle',
          coordinates: {
            x: Number(minX.toFixed(2)),
            y: Number(minY.toFixed(2)),
            width: Number(width.toFixed(2)),
            height: Number(height.toFixed(2))
          },
          label: `Lesion Outline #${annotations.length + 1}`,
          color: '#06b6d4',
          createdAt: new Date().toISOString()
        };
        onAnnotationsChange([...annotations, newAnnotation]);
        setSelectedAnnotationId(newAnnotation.id);
      }
      setCurrentStartPoint(null);
      setCurrentEndPoint(null);
    } else if (activeTool === 'freehand' && freehandPoints.length > 3) {
      const xs = freehandPoints.map(p => p.x);
      const ys = freehandPoints.map(p => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);

      const newAnnotation: LesionAnnotation = {
        id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        tool: 'freehand',
        coordinates: {
          x: Number(minX.toFixed(2)),
          y: Number(minY.toFixed(2)),
          points: freehandPoints
        },
        label: `Freehand Region #${annotations.length + 1}`,
        color: '#10b981',
        createdAt: new Date().toISOString()
      };
      onAnnotationsChange([...annotations, newAnnotation]);
      setSelectedAnnotationId(newAnnotation.id);
      setFreehandPoints([]);
    }
  };

  // Finalize Polygon
  const finalizePolygon = () => {
    if (polygonPoints.length < 3) return;
    const xs = polygonPoints.map(p => p.x);
    const ys = polygonPoints.map(p => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);

    const newAnnotation: LesionAnnotation = {
      id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tool: 'polygon',
      coordinates: {
        x: Number(minX.toFixed(2)),
        y: Number(minY.toFixed(2)),
        points: polygonPoints
      },
      label: `Polygon Lesion #${annotations.length + 1}`,
      color: '#38bdf8',
      createdAt: new Date().toISOString()
    };
    onAnnotationsChange([...annotations, newAnnotation]);
    setSelectedAnnotationId(newAnnotation.id);
    setPolygonPoints([]);
  };

  const cancelPolygon = () => {
    setPolygonPoints([]);
  };

  const handleDeleteAnnotation = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onAnnotationsChange(annotations.filter(a => a.id !== id));
    if (selectedAnnotationId === id) setSelectedAnnotationId(null);
    if (editingAnnotationId === id) setEditingAnnotationId(null);
  };

  const handleUndo = () => {
    if (annotations.length > 0) {
      onAnnotationsChange(annotations.slice(0, -1));
    }
  };

  const handleClearAll = () => {
    onAnnotationsChange([]);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
  };

  const handleSaveLabel = (id: string, newLabel: string) => {
    onAnnotationsChange(annotations.map(a => a.id === id ? { ...a, label: newLabel } : a));
    setEditingAnnotationId(null);
  };

  return (
    <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 text-white shadow-xl flex flex-col">
      {/* Top Toolbar */}
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        
        {/* Left: Tools Selector */}
        {!readOnly && (
          <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <span className="text-[11px] font-semibold text-slate-400 px-2 uppercase tracking-wider">
              Mark Lesion:
            </span>

            <button
              type="button"
              onClick={() => { setActiveTool('rectangle'); cancelPolygon(); }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium transition-all ${
                activeTool === 'rectangle'
                  ? 'bg-cyan-600 text-white shadow-sm font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Rectangle Box"
            >
              <Square className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rectangle</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveTool('polygon'); }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium transition-all ${
                activeTool === 'polygon'
                  ? 'bg-cyan-600 text-white shadow-sm font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Polygon Vertex Marker"
            >
              <Hexagon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Polygon</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveTool('freehand'); cancelPolygon(); }}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium transition-all ${
                activeTool === 'freehand'
                  ? 'bg-cyan-600 text-white shadow-sm font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Freehand Outline"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Freehand</span>
            </button>
          </div>
        )}

        {/* Right: Layer Toggles (AI Grad-CAM vs Clinician Marks) */}
        <div className="flex items-center gap-2">
          {/* Clinician Annotations Toggle */}
          <button
            type="button"
            onClick={() => setVisibleClinicianAnnotations(!visibleClinicianAnnotations)}
            className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 transition-colors text-[11px] ${
              visibleClinicianAnnotations
                ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            {visibleClinicianAnnotations ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Clinician Marks ({annotations.length})</span>
          </button>

          {/* AI Attention Toggle */}
          {(gradCamHeatmapImage || gradCamRegion) && (
            <button
              type="button"
              onClick={() => setInternalShowGradCam(!internalShowGradCam)}
              className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 transition-colors text-[11px] ${
                internalShowGradCam
                  ? 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>AI Attention</span>
            </button>
          )}

          {/* Action buttons */}
          {!readOnly && annotations.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800"
                title="Undo Last Mark"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-300 hover:text-rose-300 border border-slate-800"
                title="Clear All Marks"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Polygon active prompt */}
      {activeTool === 'polygon' && polygonPoints.length > 0 && (
        <div className="bg-cyan-950/90 border-b border-cyan-800 px-4 py-2 flex items-center justify-between text-xs text-cyan-200">
          <span>Click to place vertices ({polygonPoints.length} points). Click near start point or click Complete to close.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={finalizePolygon}
              disabled={polygonPoints.length < 3}
              className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white rounded font-semibold text-[11px] flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              <span>Complete Shape</span>
            </button>
            <button
              type="button"
              onClick={cancelPolygon}
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Canvas Viewport */}
      <div 
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className={`relative w-full aspect-[4/3] bg-slate-950 select-none overflow-hidden ${
          !readOnly ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        {/* Base Clinical Image */}
        <img
          src={imageUrl}
          alt={activeImageFilename || 'Oral Examination Photograph'}
          className="w-full h-full object-contain pointer-events-none"
          referrerPolicy="no-referrer"
        />

        {/* ================= LAYER 1: AI ATTENTION SALIENCY OVERLAY ================= */}
        {internalShowGradCam && (gradCamHeatmapImage || gradCamRegion) && (
          <div 
            className="absolute inset-0 pointer-events-none mix-blend-screen transition-opacity duration-200"
            style={{ opacity: gradCamOpacity / 100 }}
          >
            {gradCamHeatmapImage ? (
              <img
                src={gradCamHeatmapImage}
                alt="Grad-CAM 2D Heatmap"
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : gradCamRegion ? (
              /* Diffuse Warm Radial Heatmap (Approximate Peak Centroid) */
              <div 
                className="absolute w-full h-full"
                style={{
                  background: `radial-gradient(circle ${gradCamRegion.radius}% at ${gradCamRegion.x}% ${gradCamRegion.y}%, rgba(239, 68, 68, 0.95) 0%, rgba(249, 115, 22, 0.85) 30%, rgba(234, 179, 8, 0.65) 55%, rgba(16, 185, 129, 0.35) 75%, rgba(6, 182, 212, 0.1) 90%, transparent 100%)`
                }}
              />
            ) : null}

            {/* AI Attention Badge */}
            {gradCamRegion && (
              <div 
                className="absolute transform -translate-x-1/2 -translate-y-full bg-slate-950/90 text-amber-300 text-[10px] px-2 py-0.5 rounded border border-amber-500/60 shadow-lg pointer-events-none whitespace-nowrap flex items-center gap-1"
                style={{
                  left: `${gradCamRegion.x}%`,
                  top: `${Math.max(4, gradCamRegion.y - gradCamRegion.radius / 1.5)}%`
                }}
              >
                <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                <span>AI Attention Peak Centroid</span>
              </div>
            )}
          </div>
        )}

        {/* ================= LAYER 2: CLINICIAN VECTOR ANNOTATIONS ================= */}
        {visibleClinicianAnnotations && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {/* Render Saved Annotations */}
            {annotations.map((ann) => {
              const isSelected = selectedAnnotationId === ann.id;
              const strokeColor = ann.color || '#06b6d4';

              if (ann.tool === 'rectangle') {
                const { x, y, width = 0, height = 0 } = ann.coordinates;
                return (
                  <g key={ann.id}>
                    {/* Rectangle outline */}
                    <rect
                      x={`${x}%`}
                      y={`${y}%`}
                      width={`${width}%`}
                      height={`${height}%`}
                      fill="rgba(6, 182, 212, 0.14)"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? "3" : "2"}
                      strokeDasharray={isSelected ? "none" : "5,3"}
                      className="transition-all"
                    />
                    {/* Corner Handle dots */}
                    <circle cx={`${x}%`} cy={`${y}%`} r="3.5" fill="#ffffff" stroke={strokeColor} strokeWidth="1.5" />
                    <circle cx={`${x + width}%`} cy={`${y}%`} r="3.5" fill="#ffffff" stroke={strokeColor} strokeWidth="1.5" />
                    <circle cx={`${x}%`} cy={`${y + height}%`} r="3.5" fill="#ffffff" stroke={strokeColor} strokeWidth="1.5" />
                    <circle cx={`${x + width}%`} cy={`${y + height}%`} r="3.5" fill="#ffffff" stroke={strokeColor} strokeWidth="1.5" />
                  </g>
                );
              } else if (ann.tool === 'polygon' && ann.coordinates.points) {
                const pointsStr = ann.coordinates.points.map(p => `${p.x}%,${p.y}%`).join(' ');
                return (
                  <g key={ann.id}>
                    <polygon
                      points={pointsStr}
                      fill="rgba(56, 189, 248, 0.16)"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? "3" : "2"}
                      strokeDasharray={isSelected ? "none" : "4,2"}
                    />
                    {ann.coordinates.points.map((p, idx) => (
                      <circle key={idx} cx={`${p.x}%`} cy={`${p.y}%`} r="3" fill="#ffffff" stroke={strokeColor} strokeWidth="1.5" />
                    ))}
                  </g>
                );
              } else if (ann.tool === 'freehand' && ann.coordinates.points) {
                const d = ann.coordinates.points.reduce((acc, p, idx) => {
                  return idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
                }, '') + ' Z';
                return (
                  <path
                    key={ann.id}
                    d={d}
                    fill="rgba(16, 185, 129, 0.16)"
                    stroke={strokeColor}
                    strokeWidth={isSelected ? "3" : "2"}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              }
              return null;
            })}

            {/* In-Progress Rectangle Preview */}
            {isDrawing && activeTool === 'rectangle' && currentStartPoint && currentEndPoint && (
              <rect
                x={`${Math.min(currentStartPoint.x, currentEndPoint.x)}%`}
                y={`${Math.min(currentStartPoint.y, currentEndPoint.y)}%`}
                width={`${Math.abs(currentEndPoint.x - currentStartPoint.x)}%`}
                height={`${Math.abs(currentEndPoint.y - currentStartPoint.y)}%`}
                fill="rgba(6, 182, 212, 0.2)"
                stroke="#06b6d4"
                strokeWidth="2.5"
                strokeDasharray="4,2"
              />
            )}

            {/* In-Progress Polygon Preview */}
            {activeTool === 'polygon' && polygonPoints.length > 0 && (
              <g>
                <polyline
                  points={polygonPoints.map(p => `${p.x}%,${p.y}%`).join(' ')}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  strokeDasharray="3,2"
                />
                {polygonPoints.map((p, idx) => (
                  <circle key={idx} cx={`${p.x}%`} cy={`${p.y}%`} r="4" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
                ))}
              </g>
            )}

            {/* In-Progress Freehand Preview */}
            {isDrawing && activeTool === 'freehand' && freehandPoints.length > 1 && (
              <path
                d={freehandPoints.reduce((acc, p, idx) => idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`, '')}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>
        )}

        {/* Floating Clinician Annotation Tags & Controls */}
        {visibleClinicianAnnotations && annotations.map((ann) => {
          const x = ann.coordinates.x;
          const y = ann.coordinates.y;
          const isSelected = selectedAnnotationId === ann.id;

          return (
            <div
              key={`tag-${ann.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedAnnotationId(ann.id);
              }}
              className={`absolute transform -translate-y-full -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded shadow-lg text-[10px] font-medium backdrop-blur-md transition-all cursor-pointer ${
                isSelected
                  ? 'bg-cyan-500 text-slate-950 font-bold border-2 border-white ring-2 ring-cyan-400/40 z-20'
                  : 'bg-slate-950/85 text-cyan-300 border border-cyan-500/50 hover:bg-slate-900 z-10'
              }`}
              style={{
                left: `${Math.max(6, Math.min(94, x + (ann.coordinates.width ? ann.coordinates.width / 2 : 0)))}%`,
                top: `${Math.max(3, y - 1)}%`
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
              <span className="truncate max-w-[140px]">{ann.label || 'Lesion Region'}</span>
              
              {!readOnly && (
                <button
                  type="button"
                  onClick={(e) => handleDeleteAnnotation(ann.id, e)}
                  className="hover:text-rose-400 text-slate-400 ml-1 p-0.5"
                  title="Remove Annotation"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        {/* Distinction Badge */}
        <div className="absolute bottom-2 left-2 bg-slate-950/80 backdrop-blur-md px-2.5 py-1 rounded text-[10px] text-slate-300 border border-slate-800 flex items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
            <span>Clinician Marks: Vector outlines</span>
          </div>
          {(gradCamHeatmapImage || gradCamRegion) && (
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              <span>AI Attention: Saliency map</span>
            </div>
          )}
        </div>
      </div>

      {/* Annotation List & Management Drawer */}
      {annotations.length > 0 && (
        <div className="p-3 bg-slate-950 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-300">
              Annotated Lesion Regions ({annotations.length})
            </span>
            <span className="text-[11px] text-slate-500">
              Click label to modify clinical remarks
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
            {annotations.map((ann, idx) => (
              <div
                key={ann.id}
                onClick={() => setSelectedAnnotationId(ann.id)}
                className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  selectedAnnotationId === ann.id
                    ? 'bg-cyan-950/40 border-cyan-500/70 text-cyan-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-cyan-400 border border-slate-700">
                    #{idx + 1}
                  </span>

                  {editingAnnotationId === ann.id ? (
                    <div className="flex items-center gap-1 min-w-0" onClick={e => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editingLabel}
                        onChange={e => setEditingLabel(e.target.value)}
                        className="bg-slate-800 border border-cyan-500 rounded px-2 py-0.5 text-xs text-white font-medium focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveLabel(ann.id, editingLabel)}
                        className="p-1 text-emerald-400 hover:text-emerald-300"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div 
                      className="truncate font-medium hover:text-cyan-300"
                      onClick={(e) => {
                        if (!readOnly) {
                          e.stopPropagation();
                          setEditingAnnotationId(ann.id);
                          setEditingLabel(ann.label || `Lesion #${idx + 1}`);
                        }
                      }}
                      title="Click to rename"
                    >
                      {ann.label || `Lesion Region #${idx + 1}`}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-[10px] uppercase font-mono text-slate-500">
                    {ann.tool}
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteAnnotation(ann.id, e)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Quick preset chips */}
          {!readOnly && (
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                <Tag className="w-3 h-3" /> Quick Labels:
              </span>
              {PRESET_LABELS.slice(0, 4).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    if (selectedAnnotationId) {
                      handleSaveLabel(selectedAnnotationId, preset);
                    }
                  }}
                  className="text-[10px] bg-slate-900 hover:bg-cyan-950 text-slate-400 hover:text-cyan-300 px-2 py-0.5 rounded border border-slate-800 hover:border-cyan-600 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
