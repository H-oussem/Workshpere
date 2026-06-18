import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const SIZE_CLASSES = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: 'px-3 py-2 text-sm',
};

const MENU_MAX_HEIGHT_PX = 224;

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function SelectMenu({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  disabled = false,
  size = 'md',
  className = '',
  ariaLabel,
  placement = 'auto',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const listboxId = useId();

  const selected = options.find((opt) => String(opt.value) === String(value));

  useLayoutEffect(() => {
    if (!isOpen || !buttonRef.current) return;

    if (placement === 'top') {
      setOpenUpward(true);
      return;
    }
    if (placement === 'bottom') {
      setOpenUpward(false);
      return;
    }

    const rect = buttonRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < MENU_MAX_HEIGHT_PX && spaceAbove > spaceBelow);
  }, [isOpen, placement, options.length]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') setIsOpen(false);
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  function handleSelect(optionValue) {
    onChange(optionValue);
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-stone-200/60 bg-card-base text-left font-medium text-ink-primary shadow-premium-sm transition-all hover:border-stone-300/80 hover:bg-warm-surface/50 focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20 disabled:cursor-not-allowed disabled:opacity-60 ${SIZE_CLASSES[size]} ${isOpen ? 'border-accent-warm/40 ring-2 ring-accent-warm/15' : ''}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selected?.dotClass && (
            <span className={`h-2 w-2 shrink-0 rounded-full ${selected.dotClass}`} />
          )}
          {selected?.avatar != null && (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warm-surface text-[10px] font-semibold text-ink-primary">
              {selected.avatar ? (
                <img src={selected.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
              ) : (
                getInitials(selected.label)
              )}
            </span>
          )}
          <span className="truncate">{selected?.label ?? placeholder}</span>
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          className={`absolute left-0 right-0 z-50 max-h-56 overflow-y-auto rounded-xl border border-stone-200/60 bg-card-base py-1 shadow-dropdown animate-fade-in ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <li key={String(opt.value)} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(opt.value)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${size === 'sm' ? 'text-xs' : 'text-sm'} ${
                    isSelected
                      ? 'bg-accent-warm/8 text-ink-primary'
                      : 'text-ink-primary hover:bg-warm-surface'
                  }`}
                >
                  {opt.dotClass && (
                    <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dotClass}`} />
                  )}
                  {opt.avatar != null && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warm-surface text-[10px] font-semibold">
                      {opt.avatar ? (
                        <img src={opt.avatar} alt="" className="h-7 w-7 rounded-full object-cover" />
                      ) : (
                        getInitials(opt.label)
                      )}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{opt.label}</span>
                  {isSelected && (
                    <svg className="h-4 w-4 shrink-0 text-accent-warm" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 010 1.42l-7.25 7.25a1 1 0 01-1.42 0l-3.25-3.25a1 1 0 111.42-1.42l2.54 2.54 6.54-6.54a1 1 0 011.42 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default SelectMenu;
