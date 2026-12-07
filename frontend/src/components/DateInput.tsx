import React, { useRef, useState } from 'react';
import { IconCalendar } from './Icons.js';

interface DateInputProps {
  id?: string;
  value: string; // Formato interno YYYY-MM-DD o ''
  onChange: (nextIso: string) => void;
  placeholder?: string;
  'aria-label'?: string;
  style?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
  className?: string;
  disabled?: boolean;
}

function isoToDisplay(iso: string): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function displayToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  return `${match[3]}-${match[2]}-${match[1]}`;
}

function formatTypedDate(raw: string): string {
  const cleaned = raw.replace(/[^\d/]/g, '');
  const digits = cleaned.replace(/\//g, '').slice(0, 8);
  if (digits.length === 0) return '';
  if (digits.length <= 2) {
    return digits.length === 2 && cleaned.endsWith('/') ? `${digits}/` : digits;
  }
  if (digits.length <= 4) {
    const base = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits.length === 4 && cleaned.endsWith('/') ? `${base}/` : base;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export const DateInput: React.FC<DateInputProps> = ({
  id,
  value,
  onChange,
  placeholder = 'dd/mm/aaaa',
  'aria-label': ariaLabel,
  style,
  inputStyle,
  className,
  disabled
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const nativeRef = useRef<HTMLInputElement>(null);

  const displayValue = draft !== null ? draft : isoToDisplay(value);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextText = formatTypedDate(e.target.value);
    setDraft(nextText);

    if (nextText === '') {
      onChange('');
      return;
    }

    const parsed = displayToIso(nextText);
    if (parsed) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (draft === null) return;
    if (draft.trim() === '') {
      onChange('');
    } else {
      const parsed = displayToIso(draft);
      if (parsed) {
        onChange(parsed);
      }
    }
    setDraft(null);
  };

  const handleOpenPicker = () => {
    if (disabled) return;
    const input = nativeRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      } else {
        input.focus();
        input.click();
      }
    } catch {
      input.focus();
      input.click();
    }
  };

  return (
    <div className={`date-input-wrapper${className ? ` ${className}` : ''}`} style={style}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={displayValue}
        onChange={handleTextChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        className="date-input-text"
        style={inputStyle}
      />

      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="date-input-native"
        value={value}
        disabled={disabled}
        onChange={e => {
          setDraft(null);
          onChange(e.target.value);
        }}
      />

      <button
        type="button"
        className="date-input-trigger"
        onClick={handleOpenPicker}
        disabled={disabled}
        aria-label="Abrir calendario"
        title="Abrir calendario"
      >
        <IconCalendar size={15} />
      </button>
    </div>
  );
};
