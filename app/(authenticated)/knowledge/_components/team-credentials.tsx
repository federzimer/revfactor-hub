"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  KeyRound,
  Plus,
  Pencil,
  Trash2,
  Loader2,
} from "lucide-react"
import { CredentialFieldCell } from "@/components/credentials/credential-field-cell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createTeamCredential,
  updateTeamCredential,
  deleteTeamCredential,
} from "../credentials-actions"
import type { TeamCredential } from "@/lib/types"

const SOFTWARE_OPTIONS = [
  "PriceLabs",
  "Airbnb",
  "Vrbo",
  "Booking.com",
  "OTA Extranet",
  "PMS",
  "Google",
  "Other",
]

const softwareColor: Record<string, string> = {
  PriceLabs: "bg-emerald-500/10 text-emerald-700 border-emerald-300 dark:text-emerald-400",
  Airbnb: "bg-rose-500/10 text-rose-700 border-rose-300 dark:text-rose-400",
  Vrbo: "bg-blue-500/10 text-blue-700 border-blue-300 dark:text-blue-400",
  "Booking.com": "bg-indigo-500/10 text-indigo-700 border-indigo-300 dark:text-indigo-400",
  "OTA Extranet": "bg-amber-500/10 text-amber-700 border-amber-300 dark:text-amber-400",
  PMS: "bg-violet-500/10 text-violet-700 border-violet-300 dark:text-violet-400",
  Google: "bg-sky-500/10 text-sky-700 border-sky-300 dark:text-sky-400",
  Other: "bg-muted text-muted-foreground border-border",
}

// ─── Credential Form Dialog ─────────────────────────────

function CredentialFormDialog({
  credential,
  trigger,
}: {
  credential?: TeamCredential
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(credential?.name ?? "")
  const [software, setSoftware] = useState(credential?.software ?? "")
  const [email, setEmail] = useState(credential?.email ?? "")
  const [password, setPassword] = useState("")
  const [notes, setNotes] = useState("")
  const [clearPassword, setClearPassword] = useState(false)
  const [clearNotes, setClearNotes] = useState(false)
  const router = useRouter()

  const isEdit = !!credential

  function resetForm() {
    if (!isEdit) {
      setName("")
      setSoftware("")
      setEmail("")
      setPassword("")
      setNotes("")
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !software) return

    setLoading(true)
    const input = {
      name: name.trim(),
      software,
      email: email.trim() || null,
      ...(clearPassword ? { password: null } : password ? { password } : {}),
      ...(clearNotes ? { notes: null } : notes.trim() ? { notes: notes.trim() } : {}),
    }

    const result = isEdit
      ? await updateTeamCredential(credential.id, input)
      : await createTeamCredential(input)

    setLoading(false)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(isEdit ? "Credential updated" : "Credential added")
      setOpen(false)
      resetForm()
      router.refresh()
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (v && isEdit) {
          setName(credential.name)
          setSoftware(credential.software)
          setEmail(credential.email ?? "")
          setPassword("")
          setClearPassword(false)
          setNotes("")
          setClearNotes(false)
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Credential" : "Add Credential"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the shared login for this team app."
              : "Add a shared login for an app the team uses."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="team-cred-name">Name</Label>
              <Input
                id="team-cred-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. PriceLabs main"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="team-cred-software">Software</Label>
              <Select value={software} onValueChange={setSoftware} required>
                <SelectTrigger id="team-cred-software">
                  <SelectValue placeholder="Select..." />
                </SelectTrigger>
                <SelectContent>
                  {SOFTWARE_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-cred-email">Email / Username</Label>
            <Input
              id="team-cred-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-cred-password">Password</Label>
            <Input
              id="team-cred-password"
              type="password" autoComplete="new-password"
              disabled={clearPassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={credential?.has_password ? "Leave blank to keep current password" : "Enter password"}
            />
            {credential?.has_password && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={clearPassword} onChange={e => setClearPassword(e.target.checked)} />
              Remove saved password
            </label>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-cred-notes">Notes</Label>
            <Input
              id="team-cred-notes"
              disabled={clearNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={credential?.has_notes ? "Leave blank to keep current notes" : "Enter notes"}
            />
            {credential?.has_notes && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={clearNotes} onChange={e => setClearNotes(e.target.checked)} />
              Remove saved notes
            </label>}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading || !name.trim() || !software}>
              {loading ? (
                <>
                  <Loader2 className="size-4 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : isEdit ? (
                "Save Changes"
              ) : (
                "Add Credential"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─── Main Component ─────────────────────────────────────

export function TeamCredentials({
  credentials,
  canCreate,
  canEdit,
  canDelete,
}: {
  credentials: TeamCredential[]
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}) {
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const router = useRouter()

  async function handleDelete() {
    if (!deleteId) return
    setDeleting(true)
    const result = await deleteTeamCredential(deleteId)
    setDeleting(false)
    setDeleteId(null)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success("Credential deleted")
      router.refresh()
    }
  }

  const showActions = canEdit || canDelete

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <KeyRound className="size-5" />
            Team Credentials
            <span className="text-sm font-normal text-muted-foreground">
              ({credentials.length})
            </span>
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Shared logins for tools the team uses
          </p>
        </div>
        {canCreate && (
          <CredentialFormDialog
            trigger={
              <Button variant="outline" size="sm">
                <Plus className="size-3.5 mr-1.5" />
                Add credential
              </Button>
            }
          />
        )}
      </div>

      {credentials.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-10 border rounded-lg border-dashed">
          No credentials yet.
          {canCreate && " Click “Add credential” to store a shared login."}
        </p>
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Software</TableHead>
                <TableHead>Email / Username</TableHead>
                <TableHead>Password</TableHead>
                <TableHead>Notes</TableHead>
                {showActions && <TableHead className="w-[70px]" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {credentials.map((cred) => (
                <TableRow key={cred.id}>
                  <TableCell className="text-sm font-medium">
                    {cred.name}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${softwareColor[cred.software] ?? softwareColor["Other"]}`}
                    >
                      {cred.software}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    {cred.email ?? <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    <CredentialFieldCell kind="team" id={cred.id} field="password" present={cred.has_password} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[240px]">
                    <CredentialFieldCell kind="team" id={cred.id} field="notes" present={cred.has_notes} />
                  </TableCell>
                  {showActions && (
                    <TableCell>
                      <div className="flex items-center gap-0.5">
                        {canEdit && (
                          <CredentialFormDialog
                            credential={cred}
                            trigger={
                              <Button variant="ghost" size="icon" className="size-7">
                                <Pencil className="size-3" />
                              </Button>
                            }
                          />
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-destructive hover:text-destructive"
                            onClick={() => setDeleteId(cred.id)}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(v) => !v && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete credential?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove this credential. This action cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
