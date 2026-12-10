"use client"

import { useEffect, useState } from "react"
import { Copy, Eye, EyeOff } from "lucide-react"
import { toast } from "sonner"
import { revealCredentialField } from "@/lib/credential-reveal-action"

export function CredentialFieldCell({ kind, id, field, present }: {
  kind: "team" | "client"
  id: string
  field: "password" | "notes"
  present: boolean
}) {
  const [visible, setVisible] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visible === null) return
    const timer = window.setTimeout(() => setVisible(null), 30_000)
    return () => window.clearTimeout(timer)
  }, [visible])

  async function read(copy: boolean) {
    setLoading(true)
    try {
      const { value, error } = await revealCredentialField(kind, id, field)
      if (error || value === null) throw new Error()
      if (copy) {
        await navigator.clipboard.writeText(value)
        toast.success("Copied")
      } else {
        setVisible(value)
      }
    } catch {
      toast.error("Unable to read or copy this credential")
    } finally {
      setLoading(false)
    }
  }

  if (!present) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex items-center gap-1.5">
      <span className="break-words">{visible ?? (field === "password" ? "••••••••" : "Notes")}</span>
      <button type="button" disabled={loading} aria-label={`${visible === null ? "Show" : "Hide"} ${field}`}
        onClick={() => visible === null ? void read(false) : setVisible(null)}>
        {visible === null ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
      </button>
      <button type="button" disabled={loading} aria-label={`Copy ${field}`} onClick={() => void read(true)}>
        <Copy className="size-3.5" />
      </button>
    </div>
  )
}
