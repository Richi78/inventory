import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useId,
  useCallback
} from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconChevronDown, IconClose, IconSearch } from './Icons.js';

export interface SearchableSelectOption {
  value: string;
  label: string;
  meta?: string;
  group?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  id?: string;
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  searchable?: boolean;
  'aria-label'?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
  compact?: boolean;
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

interface DropdownCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  value,
  options,
  onChange,
  placeholder = 'Seleccionar…',
  searchPlaceholder = 'Buscar…',
  emptyMessage = 'Sin coincidencias',
  searchable = true,
  'aria-label': ariaLabel,
  disabled = false,
  style,
  className,
  compact = false
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [restoreFocusCount, setRestoreFocusCount] = useState(0);
  const [coords, setCoords] = useState<DropdownCoords>({
    top: 0,
    left: 0,
    width: 240,
    maxHeight: 280,
    placement: 'bottom'
  });

  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedOption = useMemo(
    () => options.find(opt => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return options;
    return options.filter(opt => {
      const haystack = normalizeText(
        `${opt.label} ${opt.meta ?? ''} ${opt.group ?? ''} ${opt.keywords ?? ''}`
      );
      return haystack.includes(q);
    });
  }, [options, query]);

  const groupedEntries = useMemo(() => {
    const groups: Array<{ group: string | null; items: Array<{ option: SearchableSelectOption; flatIndex: number }> }> = [];
    const groupMap = new Map<string, number>();

    filteredOptions.forEach((option, flatIndex) => {
      const key = option.group ?? '__default__';
      const existingIdx = groupMap.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push({ option, flatIndex });
      } else {
        groupMap.set(key, groups.length);
        groups.push({
          group: option.group ?? null,
          items: [{ option, flatIndex }]
        });
      }
    });

    return groups;
  }, [filteredOptions]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const gap = 6;
    const padding = 10;

    const spaceBelow = viewportH - rect.bottom - padding;
    const spaceAbove = rect.top - padding;
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;

    const width = Math.min(Math.max(rect.width, 220), viewportW - padding * 2);
    const left = Math.max(padding, Math.min(rect.left, viewportW - width - padding));
    const availableHeight = openAbove ? spaceAbove - gap : spaceBelow - gap;
    const maxHeight = Math.max(150, Math.min(320, availableHeight));
    const top = openAbove ? rect.top - gap : rect.bottom + gap;

    setCoords({
      top,
      left,
      width,
      maxHeight,
      placement: openAbove ? 'top' : 'bottom'
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (dropdownRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = requestAnimationFrame(() => {
      if (searchable) {
        searchInputRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(timer);
  }, [open, searchable]);

  const safeActiveIndex =
    filteredOptions.length === 0 ? -1 : Math.min(activeIndex, filteredOptions.length - 1);

  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    optionRefs.current[safeActiveIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, safeActiveIndex]);

  const openDropdown = () => {
    if (disabled) return;
    setQuery('');
    const selectedIdx = options.findIndex(o => o.value === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  };

  useEffect(() => {
    if (restoreFocusCount === 0) return;
    const frame = requestAnimationFrame(() => triggerRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [restoreFocusCount]);

  const closeDropdown = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      setRestoreFocusCount(c => c + 1);
    }
  }, []);

  const handleSelectOption = useCallback(
    (opt: SearchableSelectOption) => {
      onChange(opt.value);
      closeDropdown(true);
    },
    [onChange, closeDropdown]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      closeDropdown(true);
      return;
    }

    if (e.key === 'Tab') {
      closeDropdown(false);
      return;
    }

    if (filteredOptions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % filteredOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev - 1 + filteredOptions.length) % filteredOptions.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filteredOptions.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (safeActiveIndex >= 0 && filteredOptions[safeActiveIndex]) {
        handleSelectOption(filteredOptions[safeActiveIndex]);
      }
    }
  };

  return (
    <div
      className={`sselect${className ? ` ${className}` : ''}`}
      style={style}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className={`sselect-trigger${compact ? ' is-compact' : ''}`}
        onClick={() => (open ? closeDropdown(false) : openDropdown())}
        onKeyDown={handleKeyDown}
      >
        <span className={`sselect-trigger-text${!selectedOption ? ' is-placeholder' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        {selectedOption?.meta && (
          <span className="sselect-meta">{selectedOption.meta}</span>
        )}
        <IconChevronDown
          size={15}
          className={`sselect-chevron${open ? ' is-open' : ''}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={dropdownRef}
            className="sselect-dropdown"
            style={{
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined
            }}
            onKeyDown={handleKeyDown}
          >
            {searchable && (
              <div className="sselect-search-wrap">
                <span className="sselect-search-icon" aria-hidden="true">
                  <IconSearch size={14} />
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  className="sselect-search-input"
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                />
                {query && (
                  <button
                    type="button"
                    className="sselect-search-clear"
                    onClick={() => {
                      setQuery('');
                      setActiveIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Limpiar búsqueda"
                  >
                    <IconClose size={13} />
                  </button>
                )}
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel || placeholder}
              className="sselect-list"
            >
              {filteredOptions.length === 0 ? (
                <div className="sselect-empty">{emptyMessage}</div>
              ) : (
                groupedEntries.map(grp => (
                  <div
                    key={grp.group ?? '__default__'}
                    role={grp.group ? 'group' : undefined}
                    aria-label={grp.group ?? undefined}
                  >
                    {grp.group && (
                      <div className="sselect-group-label">{grp.group}</div>
                    )}
                    {grp.items.map(({ option, flatIndex }) => {
                      const isSelected = option.value === value;
                      const isActive = flatIndex === safeActiveIndex;

                      return (
                        <button
                          key={option.value}
                          ref={el => {
                            optionRefs.current[flatIndex] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`sselect-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => handleSelectOption(option)}
                        >
                          <span className="sselect-option-label">{option.label}</span>
                          {option.meta && (
                            <span className="sselect-meta">{option.meta}</span>
                          )}
                          {isSelected && (
                            <span className="sselect-check" aria-hidden="true">
                              <IconCheck size={14} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
