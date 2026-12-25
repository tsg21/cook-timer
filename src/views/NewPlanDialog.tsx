import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';

interface Props {
  open: boolean;
  existing: string[];
  onClose: () => void;
  onCreate: (fileName: string, title: string) => Promise<void>;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

export default function NewPlanDialog({ open, existing, onClose, onCreate }: Props) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setTitle('');
      setError(null);
    }
  }, [open]);

  const fileName = slug(title);
  const clash = existing.includes(fileName);

  const submit = async () => {
    try {
      await onCreate(fileName, title.trim());
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>New plan</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            autoFocus
            label="Plan title"
            placeholder="e.g. Easter lunch"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            helperText={fileName ? `Saved as plans/${fileName}.yaml` : ' '}
            error={clash}
            onKeyDown={(e) => e.key === 'Enter' && fileName && !clash && void submit()}
          />
          {clash && <Alert severity="warning">A plan with that file name already exists.</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 3 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!fileName || clash} onClick={() => void submit()}>
          Create
        </Button>
      </DialogActions>
    </Dialog>
  );
}
