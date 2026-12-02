import React, { useEffect, useRef, useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (value: number) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  /** When true (default), numeric 0 displays as empty text with placeholder="0" so zeros never interfere with typing. */
  emptyWhenZero?: boolean;
}

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/،/g, '.');
}

function formatFromProp(val: number, emptyWhenZero: boolean): string {
  if (!Number.isFinite(val) || (emptyWhenZero && val === 0)) return '';
  return String(val);
}

export function NumericInput({
  value,
  onChange,
  inputRef,
  allowDecimal = true,
  allowNegative = false,
  min,
  max,
  emptyWhenZero = true,
  placeholder = '0',
  className = '',
  onFocus,
  onBlur,
  ...rest
}: NumericInputProps) {
  const isFocusedRef = useRef(false);
  const localRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<string>(() => formatFromProp(value, emptyWhenZero));

  useEffect(() => {
    if (!isFocusedRef.current) {
      setDraft(formatFromProp(value, emptyWhenZero));
    }
  }, [value, emptyWhenZero]);

  const setMergedRef = (el: HTMLInputElement | null) => {
    localRef.current = el;
    if (typeof inputRef === 'function') {
      inputRef(el);
    } else if (inputRef && typeof inputRef === 'object') {
      (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
    }
  };

  const clampValue = (num: number): number => {
    let next = num;
    if (typeof min === 'number' && next < min) next = min;
    if (typeof max === 'number' && next > max) next = max;
    return next;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeDigits(e.target.value);

    // Strip disallowed characters while keeping intermediate states like "", ".", "-", "-."
    const pattern = allowNegative
      ? allowDecimal
        ? /^-?\d*\.?\d*$/
        : /^-?\d*$/
      : allowDecimal
      ? /^\d*\.?\d*$/
      : /^\d*$/;

    if (!pattern.test(normalized)) {
      return;
    }

    setDraft(normalized);

    if (normalized === '' || normalized === '-' || normalized === '.' || normalized === '-.') {
      onChange(clampValue(0));
      return;
    }

    const parsed = Number(normalized);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      onChange(clampValue(parsed));
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    const current = e.currentTarget;
    if (draft === '0') {
      setDraft('');
    } else {
      requestAnimationFrame(() => {
        current.select();
      });
    }
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const parsed =
      draft === '' || draft === '-' || draft === '.' || draft === '-.' ? 0 : Number(draft);
    const finalNum = Number.isFinite(parsed) ? clampValue(parsed) : clampValue(0);
    if (finalNum !== value) {
      onChange(finalNum);
    }
    setDraft(formatFromProp(finalNum, emptyWhenZero));
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      ref={setMergedRef}
      type="text"
      dir="ltr"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      placeholder={placeholder}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      className={className}
    />
  );
}
