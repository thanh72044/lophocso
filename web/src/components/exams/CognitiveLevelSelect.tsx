import {
  COGNITIVE_LEVELS,
  getCognitiveDescriptions,
  getCognitiveSelectLabels,
  type CognitiveLevel,
  type StandardType,
} from "@/lib/exams/matrix";

interface CognitiveLevelSelectProps {
  id: string;
  standard: StandardType;
  value: CognitiveLevel;
  context: string;
  onChange: (level: CognitiveLevel) => void;
}

export function CognitiveLevelSelect({ id, standard, value, context, onChange }: CognitiveLevelSelectProps) {
  const labels = getCognitiveSelectLabels(standard);
  const descriptions = getCognitiveDescriptions(standard);
  return (
    <div className="w-full min-w-0 sm:max-w-md">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700">Mức độ nhận thức</label>
      <select
        id={id}
        aria-label={`Mức độ nhận thức ${context}`}
        aria-describedby={`${id}-hint`}
        value={value}
        onChange={(event) => onChange(event.target.value as CognitiveLevel)}
        title={descriptions[value]}
        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      >
        {COGNITIVE_LEVELS.map((level) => <option key={level} value={level}>{labels[level]}</option>)}
      </select>
      <p id={`${id}-hint`} className="mt-1 text-xs leading-relaxed text-slate-600">{descriptions[value]}</p>
    </div>
  );
}