'use client';
import { useRef } from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';

type Props = {
  label: string;
  files: File[];
  onChange: (files: File[]) => void;
  multiple?: boolean;
  accept: string;
  hint: string;
  max?: number;
};

/** Plain file chooser. The server re-checks type, size and content, so these limits are only a convenience. */
export default function FilePicker({ label, files, onChange, multiple, accept, hint, max = 5 }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Button variant="outlined" size="small" color="inherit" startIcon={<AttachFileIcon />} onClick={() => ref.current?.click()}>{label}</Button>
        <input ref={ref} type="file" hidden multiple={multiple} accept={accept}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            onChange(multiple ? [...files, ...picked].slice(0, max) : picked.slice(0, 1));
            e.target.value = '';
          }} />
        <Typography variant="caption" color="text.secondary">{hint}</Typography>
      </Stack>
      {files.length > 0 && (
        <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap', mt: 1 }}>
          {files.map((f, i) => (
            <Chip key={`${f.name}-${i}`} size="small" variant="outlined" label={`${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`}
              onDelete={() => onChange(files.filter((_, j) => j !== i))} />
          ))}
        </Stack>
      )}
    </Box>
  );
}
