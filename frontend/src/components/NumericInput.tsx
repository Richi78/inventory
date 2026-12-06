import React, { useState, useEffect } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | string | undefined;
  onChange: (value: number, rawString: string) => void;
  allowDecimals?: boolean;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  decimalScale?: number;
}

/**
 * Componente de entrada numérica basado en <input type="text">.
 *
 * Ventajas sobre <input type="number">:
 * - Sin flechitas molestas (spinbuttons) en ningún navegador.
 * - Bloquea números negativos por defecto (evita el signo '-').
 * - Admite coma y punto decimal de forma transparente.
 * - Soporta teclado numérico en móviles mediante inputMode="decimal".
 * - Permite escribir con fluidez sin formateos forzados mientras se teclea.
 */
export const NumericInput = React.forwardRef<HTMLInputElement, NumericInputProps>(
  (
    {
      value,
      onChange,
      allowDecimals = true,
      allowNegative = false,
      min = 0,
      max,
      decimalScale,
      onBlur,
      onKeyDown,
      placeholder = '0',
      ...restProps
    },
    ref
  ) => {
    // Estado local para permitir al usuario teclear libremente (ej. "12." o borrar todo)
    const [displayValue, setDisplayValue] = useState<string>(() => {
      if (value === undefined || value === null || value === '') return '';
      return String(value);
    });

    // Sincronizar cuando el prop 'value' cambia externamente
    useEffect(() => {
      setDisplayValue(prev => {
        if (value === undefined || value === null || value === '') {
          return '';
        }
        const numProp = typeof value === 'number' ? value : parseFloat(value);
        const currentParsed = parseFloat(prev);

        // Si el valor numérico parseado es idéntico al actual, no sobreescribir el texto
        // (así se preserva si el usuario está a medio teclear "12." o "0.0")
        if (!isNaN(numProp) && numProp === currentParsed && prev !== '') {
          return prev;
        }

        return String(value);
      });
    }, [value]);

    const cleanInput = (raw: string): string => {
      // Normalizar coma a punto
      let val = raw.replace(/,/g, '.');

      // Filtrar caracteres
      if (!allowNegative && !allowDecimals) {
        return val.replace(/[^\d]/g, '');
      }

      if (!allowNegative && allowDecimals) {
        val = val.replace(/[^\d.]/g, '');
        const parts = val.split('.');
        if (parts.length > 2) {
          val = parts[0] + '.' + parts.slice(1).join('');
        }
        if (decimalScale !== undefined && parts.length === 2) {
          val = parts[0] + '.' + parts[1].slice(0, decimalScale);
        }
        return val;
      }

      // Si permite negativos
      let isNeg = false;
      if (allowNegative && val.startsWith('-')) {
        isNeg = true;
      }
      val = val.replace(/[^\d.]/g, '');
      const parts = val.split('.');
      if (parts.length > 2) {
        val = parts[0] + '.' + parts.slice(1).join('');
      }
      return (isNeg ? '-' : '') + val;
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const cleaned = cleanInput(e.target.value);
      setDisplayValue(cleaned);

      if (cleaned === '' || cleaned === '-' || cleaned === '.') {
        onChange(0, cleaned);
        return;
      }

      const parsed = parseFloat(cleaned);
      if (!isNaN(parsed)) {
        if (max !== undefined && parsed > max) {
          onChange(max, String(max));
          setDisplayValue(String(max));
          return;
        }
        onChange(parsed, cleaned);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      let finalVal = displayValue;

      // Quitar punto final suelto si quedó al perder el foco (ej. "12." -> "12")
      if (finalVal.endsWith('.')) {
        finalVal = finalVal.slice(0, -1);
      }

      if (finalVal !== '') {
        const parsed = parseFloat(finalVal);
        if (!isNaN(parsed)) {
          if (min !== undefined && parsed < min) {
            finalVal = String(min);
          } else if (max !== undefined && parsed > max) {
            finalVal = String(max);
          }
        }
      }

      setDisplayValue(finalVal);
      const parsed = parseFloat(finalVal);
      onChange(isNaN(parsed) ? 0 : parsed, finalVal);

      if (onBlur) {
        onBlur(e);
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // Bloquear negativos si allowNegative = false
      if (!allowNegative && (e.key === '-' || e.key === 'Subtract')) {
        e.preventDefault();
      }
      // Bloquear separadores decimales si allowDecimals = false
      if (!allowDecimals && (e.key === '.' || e.key === ',' || e.key === 'Decimal')) {
        e.preventDefault();
      }
      // Bloquear caracteres científicos exponenciales
      if (e.key === 'e' || e.key === 'E' || e.key === '+') {
        e.preventDefault();
      }
      if (onKeyDown) {
        onKeyDown(e);
      }
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode={allowDecimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        spellCheck={false}
        value={displayValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        {...restProps}
      />
    );
  }
);

NumericInput.displayName = 'NumericInput';
