'use client';
import { useEffect, useState } from 'react';
import { Autocomplete, CircularProgress, TextField } from '@mui/material';
import { apiUrl } from '@/lib/url';

export type Option = { id: number | string; label: string; [extra: string]: unknown };

type Props = {
  label: string;
  endpoint: string;                       // e.g. '/api/lookups/units' (must accept ?q=)
  value: Option | null;
  onChange: (value: Option | null) => void;
  params?: Record<string, string>;        // extra query params (e.g. a category filter)
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
  minChars?: number;                      // do not search until this many characters (default 0)
};

/**
 * Type-to-search dropdown. Filtering happens on the SERVER (debounced 300 ms, stale requests cancelled),
 * so it stays fast with thousands of rows. Use it for every dropdown in the portal.
 */
export default function SearchSelect({ label, endpoint, value, onChange, params, required, disabled, helperText, minChars = 0 }: Props) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const paramKey = JSON.stringify(params ?? {});

  useEffect(() => {
    if (value && input === value.label) { setOptions([value]); return; }   // a pick just filled the box
    if (input.length < minChars) { setOptions(value ? [value] : []); return; }

    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ ...(JSON.parse(paramKey) as Record<string, string>), q: input });
        const res = await fetch(apiUrl(`${endpoint}?${qs}`), { signal: ctrl.signal });
        setOptions(res.ok ? ((await res.json()) as Option[]) : []);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setOptions([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [input, endpoint, paramKey, minChars, value]);

  return (
    <Autocomplete<Option>
      options={options}
      value={value}
      onChange={(_, v) => onChange(v)}
      inputValue={input}
      onInputChange={(_, v) => setInput(v)}
      filterOptions={(x) => x}                         // server already filtered
      getOptionLabel={(o) => o.label}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      getOptionKey={(o) => o.id}
      loading={loading}
      loadingText="Searching…"
      noOptionsText={input.length < minChars ? `Type at least ${minChars} characters` : 'No matches'}
      disabled={disabled}
      openOnFocus
      autoHighlight
      renderInput={(p) => (
        <TextField
          {...p}
          label={label}
          required={required}
          helperText={helperText}
          slotProps={{
            ...p.slotProps,
            input: {
              ...p.slotProps?.input,
              endAdornment: (<>{loading ? <CircularProgress size={18} /> : null}{p.slotProps?.input && 'endAdornment' in p.slotProps.input ? (p.slotProps.input as { endAdornment?: React.ReactNode }).endAdornment : null}</>),
            },
          }}
        />
      )}
    />
  );
}
