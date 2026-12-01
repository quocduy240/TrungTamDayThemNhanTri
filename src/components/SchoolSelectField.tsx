import React, { useMemo, useState } from 'react';
import { getSchoolsByLevel, inferLevelFromGrade, SCHOOL_LEVEL_META } from '../lib/schoolCatalog';
import type { SchoolInfo } from '../types';

interface SchoolSelectFieldProps {
  value: string;
  grade: number;
  schools?: SchoolInfo[];
  disabled?: boolean;
  className?: string;
  onChange: (nextSchool: string) => void;
}

const OTHER_SENTINEL = '__OTHER_CUSTOM__';

export const SchoolSelectField: React.FC<SchoolSelectFieldProps> = ({
  value,
  grade,
  schools,
  disabled,
  className = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white',
  onChange,
}) => {
  const level = inferLevelFromGrade(grade);
  const options = useMemo(() => getSchoolsByLevel(schools, level, true), [schools, level]);
  const [forceCustom, setForceCustom] = useState(false);

  const normalizedValue = (value || '').trim();
  const matchesOption = options.some(
    (sc) => sc.name.trim().toLowerCase() === normalizedValue.toLowerCase(),
  );
  const isCustomMode = forceCustom || (normalizedValue !== '' && !matchesOption);

  return (
    <div className="space-y-1.5">
      <select
        disabled={disabled}
        value={isCustomMode ? OTHER_SENTINEL : normalizedValue}
        onChange={(e) => {
          const v = e.target.value;
          if (v === OTHER_SENTINEL) {
            setForceCustom(true);
            if (matchesOption) onChange('');
          } else {
            setForceCustom(false);
            onChange(v);
          }
        }}
        className={className}
      >
        <option value="">-- Chọn trường ({SCHOOL_LEVEL_META[level].shortLabel}) --</option>
        {options.map((sc) => (
          <option key={sc.id} value={sc.name}>
            {sc.name}
          </option>
        ))}
        <option value={OTHER_SENTINEL}>+ Trường khác (tự nhập tay)...</option>
      </select>

      {isCustomMode && (
        <input
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Nhập tên trường ${SCHOOL_LEVEL_META[level].shortLabel}...`}
          className={className}
        />
      )}
    </div>
  );
};
