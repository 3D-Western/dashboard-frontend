'use client';

import { useCallback, useState } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { dropoffAdminApi } from '@/api/client/dropoff';
import { SecretDialog } from '@/components/AccessAdmin/SecretDialog';
import { StatusBadge } from '@/components/AccessAdmin/StatusBadge';
import { ErrorNote, LoadState } from '@/components/TrainingAdmin/feedback';
import { TextField } from '@/components/TrainingAdmin/fields';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ResponsiveTable, RowCard } from '@/components/ResponsiveTable';
import { useAdminResource } from '@/hooks/useAdminResource';
import { useNow } from '@/hooks/useNow';
import { formatAgo, type Status } from '@/lib/access-admin-format';
import {
  compactExtensions,
  extensionsProblem,
  laptopExtensions,
  parseExtensions,
} from '@/lib/dropoff';
import { adminErrorMessage } from '@/lib/training-admin-errors';
import type { DropoffLaptop, UpdateLaptopBody } from '@/types/dropoff';

const TOKEN_HELP =
  'Put this token in the laptop’s drop-off settings (the setup script for the laptop asks for it). The laptop sends it with every call to prove who it is.';

const typesLine = (laptop: DropoffLaptop) => compactExtensions(laptopExtensions(laptop));

const laptopStatus = (laptop: DropoffLaptop): Status =>
  laptop.online ? { tone: 'good', label: 'In use' } : { tone: 'neutral', label: 'Not in use' };

/** The laptops that can receive files: add one, give it a new token, take it away. */
export function DropoffLaptops() {
  const load = useCallback(() => dropoffAdminApi.listLaptops(), []);
  const laptops = useAdminResource(load);
  const now = useNow();
  // `null` is closed, `{ laptop: null }` is the add dialog, `{ laptop }` edits that laptop.
  const [editing, setEditing] = useState<{ laptop: DropoffLaptop | null } | null>(null);
  const [rotating, setRotating] = useState<DropoffLaptop | null>(null);
  const [removing, setRemoving] = useState<DropoffLaptop | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The one place a token lives in the page; clearing it removes it for good.
  const [secret, setSecret] = useState<{ title: string; token: string } | null>(null);

  const active = laptops.data?.filter((laptop) => laptop.active) ?? [];

  const rotate = async () => {
    if (!rotating) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = await dropoffAdminApi.rotateToken(rotating.id);
      setSecret({ title: `New token for ${rotating.name}`, token: result.token });
      setRotating(null);
      await laptops.reload();
    } catch (error) {
      setActionError(adminErrorMessage(error, "We couldn't rotate that token."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setActionError(null);
    try {
      await dropoffAdminApi.removeLaptop(removing.id);
      toast.success(`${removing.name} removed.`);
      setRemoving(null);
      await laptops.reload();
    } catch (error) {
      setActionError(adminErrorMessage(error, "We couldn't remove that laptop."));
    } finally {
      setBusy(false);
    }
  };

  const askRotate = (laptop: DropoffLaptop) => {
    setActionError(null);
    setRotating(laptop);
  };
  const askRemove = (laptop: DropoffLaptop) => {
    setActionError(null);
    setRemoving(laptop);
  };

  const actions = (laptop: DropoffLaptop) => (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Edit ${laptop.name}`}
        onClick={() => setEditing({ laptop })}
      >
        Edit
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Rotate token for ${laptop.name}`}
        onClick={() => askRotate(laptop)}
      >
        Rotate token
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Remove ${laptop.name}`}
        onClick={() => askRemove(laptop)}
      >
        Remove
      </Button>
    </div>
  );

  return (
    <section aria-labelledby="laptops-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 id="laptops-heading" className="text-xl font-semibold">
            Laptops
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            Members can send files to these laptops. A laptop shows as in use while a student is
            signed in on it.
          </p>
        </div>
        <Button type="button" onClick={() => setEditing({ laptop: null })}>
          <Plus /> Add laptop
        </Button>
      </div>

      <LoadState
        isLoading={laptops.isLoading}
        error={laptops.error}
        hasData={!!laptops.data}
        onRetry={() => void laptops.reload()}
        what="the laptops"
      >
        <ResponsiveTable
          items={active}
          getKey={(laptop) => laptop.id}
          emptyMessage="No laptop yet. Add one to get its token, then put the token in the laptop's settings."
          renderCard={(laptop) => (
            <RowCard
              title={
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {laptop.name}
                  <StatusBadge status={laptopStatus(laptop)} />
                </p>
              }
              footer={actions(laptop)}
            >
              <p>Last seen {formatAgo(laptop.lastSeenAt, now)}</p>
              <p>Takes: {typesLine(laptop)}</p>
            </RowCard>
          )}
        >
          {active.length === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              No laptop yet. Add one to get its token, then put the token in the laptop&apos;s
              settings.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last seen</TableHead>
                  <TableHead>File types</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((laptop) => (
                  <TableRow key={laptop.id}>
                    <TableCell className="font-medium">{laptop.name}</TableCell>
                    <TableCell>
                      <StatusBadge status={laptopStatus(laptop)} />
                    </TableCell>
                    <TableCell>{formatAgo(laptop.lastSeenAt, now)}</TableCell>
                    <TableCell
                      className="max-w-56 whitespace-normal text-muted-foreground"
                      title={laptopExtensions(laptop).join(', ')}
                    >
                      {typesLine(laptop)}
                    </TableCell>
                    <TableCell>{actions(laptop)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </ResponsiveTable>
      </LoadState>

      <AlertDialog open={rotating !== null} onOpenChange={(open) => !open && setRotating(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the token for {rotating?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The current token stops working at once, so the laptop gets no more files until you
              put the new token in its settings. You will see the new token once.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ErrorNote message={actionError} />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the current token</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void rotate();
              }}
            >
              Rotate token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Members can no longer send files to it, and files still waiting for it will not
              arrive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ErrorNote message={actionError} />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void remove();
              }}
            >
              Remove laptop
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editing && (
        <LaptopDialog
          laptop={editing.laptop}
          onClose={() => setEditing(null)}
          onAdded={async (name, token) => {
            setEditing(null);
            setSecret({ title: `Token for ${name}`, token });
            await laptops.reload();
          }}
          onUpdated={async (name) => {
            setEditing(null);
            toast.success(`${name} saved.`);
            await laptops.reload();
          }}
        />
      )}

      {secret && (
        <SecretDialog
          title={secret.title}
          secretLabel="Laptop token"
          secret={secret.token}
          description={TOKEN_HELP}
          onDone={() => setSecret(null)}
        />
      )}
    </section>
  );
}

function LaptopDialog({
  laptop,
  onClose,
  onAdded,
  onUpdated,
}: {
  /** The laptop being edited, or null to add a new one. */
  laptop: DropoffLaptop | null;
  onClose: () => void;
  /** Gets the token the server returned; it exists nowhere else. */
  onAdded: (name: string, token: string) => Promise<void>;
  onUpdated: (name: string) => Promise<void>;
}) {
  const startTypes = laptop ? laptop.allowedExtensions.join(', ') : '';
  const [name, setName] = useState(laptop?.name ?? '');
  const [types, setTypes] = useState(startTypes);
  const [nameError, setNameError] = useState<string | null>(null);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const save = async () => {
    const trimmed = name.trim();
    const extensions = parseExtensions(types);
    const problem = extensionsProblem(extensions);
    if (!trimmed) setNameError('Give the laptop a name, for example "Laser laptop".');
    if (problem) setTypesError(problem);
    if (!trimmed || problem) return;
    setSaving(true);
    setFailure(null);
    try {
      if (laptop) {
        const body: UpdateLaptopBody = {};
        if (trimmed !== laptop.name) body.name = trimmed;
        // An empty list puts the laptop back on the default types.
        if (types.trim() !== startTypes.trim()) body.allowedExtensions = extensions;
        const saved = await dropoffAdminApi.updateLaptop(laptop.id, body);
        await onUpdated(saved?.name ?? trimmed);
      } else {
        const result = await dropoffAdminApi.addLaptop(
          trimmed,
          extensions.length > 0 ? extensions : undefined,
        );
        await onAdded(result.laptop.name, result.token);
      }
    } catch (error) {
      setFailure(
        adminErrorMessage(
          error,
          laptop ? "We couldn't save that laptop." : "We couldn't add that laptop.",
        ),
      );
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{laptop ? `Edit ${laptop.name}` : 'Add a laptop'}</DialogTitle>
          <DialogDescription>
            {laptop
              ? 'Changes apply to the next file a member sends.'
              : 'You will get its token once, right after you add it.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField
            label="Name"
            value={name}
            onValueChange={(value) => {
              setName(value);
              setNameError(null);
            }}
            placeholder="Laser laptop"
            error={nameError}
            autoFocus
          />
          <TextField
            label="File types this laptop can open"
            value={types}
            onValueChange={(value) => {
              setTypes(value);
              setTypesError(null);
            }}
            placeholder="svg, dxf, lbrn2"
            help="Separate them with commas. Leave it empty to use the default list."
            error={typesError}
            autoCapitalize="none"
            autoCorrect="off"
          />
          <ErrorNote message={failure} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : laptop ? 'Save laptop' : 'Add laptop'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
