import { useEffect, useRef, useState } from "react"
import { LoaderCircle, RotateCw, Upload } from "lucide-react"
import { useExpenseLists } from "@/components/contexts/ExpenseListContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getActionErrorMessage } from "@/lib/errorMessage"
import { formatCents, parseAmountToCents } from "@/lib/money"
import { isOpenReceipt } from "@/lib/receiptProcessing"
import type { ParsedReceipt } from "@/services/itemService"
import type { ExpenseItem } from "@/types/group"
import { ReceiptPreview } from "./ReceiptPreview"

const receiptStatusText = {
  pending_upload: "Belegbild noch nicht hochgeladen",
  uploaded: "Bereit zur Verarbeitung",
  processing: "Beleg wird verarbeitet",
  retry_required: "Verarbeitung fehlgeschlagen",
  needs_review: "Betrag muss geprüft werden",
  completed: "Abgeschlossen",
  completed_manual: "Betrag manuell erfasst",
  completed_ai: "Automatisch erfasst",
} as const
const retryCooldownMs = 3 * 60 * 1000

function formatAmountInput(amountCents: number) {
  return amountCents > 0 ? (amountCents / 100).toFixed(2).replace(".", ",") : ""
}

export function ReceiptProcessingCard({
  item,
  listId,
  canManage,
  canUpload,
  proposal,
  onProposalChange,
  onUpdated,
}: {
  item: ExpenseItem
  listId: string
  canManage: boolean
  canUpload: boolean
  proposal: ParsedReceipt | null
  onProposalChange: (proposal: ParsedReceipt | null) => void
  onUpdated: () => void
}) {
  const {
    completeReceiptManually,
    completeReceiptWithAiProposal,
    retryReceiptProcessing,
    uploadReceiptForExistingItem,
  } = useExpenseLists()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [amountDraft, setAmountDraft] = useState({
    itemId: item.id,
    amountCents: item.amountCents,
    value: formatAmountInput(item.amountCents),
  })
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const cooldownStartedAt =
    item.processingStatus === "retry_required"
      ? item.receiptRetryStartedAt ?? item.updatedAt ?? item.createdAt
      : item.processingStatus === "completed_manual"
        ? item.receiptRetryStartedAt
        : undefined

  useEffect(() => {
    if (!cooldownStartedAt) return

    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [cooldownStartedAt])

  const amountInput =
    amountDraft.itemId === item.id &&
    amountDraft.amountCents === item.amountCents
      ? amountDraft.value
      : formatAmountInput(item.amountCents)

  const cooldownSecondsRemaining =
    cooldownStartedAt
      ? Math.max(
          0,
          Math.ceil(
            (Date.parse(cooldownStartedAt) + retryCooldownMs - now) /
              1000
          )
        )
      : 0
  const cooldownWaitLabel =
    cooldownSecondsRemaining > 0
      ? `${Math.floor(cooldownSecondsRemaining / 60)} Min. ${String(
          cooldownSecondsRemaining % 60
        ).padStart(2, "0")} Sek.`
      : null

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setIsBusy(true)
    setError(null)
    setMessage(null)
    onProposalChange(null)
    try {
      await uploadReceiptForExistingItem(listId, item.id, file)
      const result = await retryReceiptProcessing(item.id)
      onProposalChange(
        result.status === "needs_review" ? (result.proposal ?? null) : null
      )
      setMessage(
        result.warning ??
          (result.status === "completed_ai"
            ? "Der Bon wurde verarbeitet."
            : "Der Bon muss noch geprüft werden.")
      )
      onUpdated()
    } catch (uploadError) {
      setError(getActionErrorMessage(uploadError))
      onUpdated()
    } finally {
      setIsBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  async function handleRetry() {
    if (cooldownSecondsRemaining > 0) return

    setIsBusy(true)
    setError(null)
    setMessage(null)
    const previewOnly = item.processingStatus === "completed_manual"
    try {
      const result = await retryReceiptProcessing(item.id, previewOnly)
      if (previewOnly) {
        onProposalChange(result.proposal ?? null)
        setMessage(
          result.warning ??
            (result.proposal
              ? "KI-Vorschlag erstellt. Bitte vor dem Übernehmen prüfen."
              : "Es konnte kein KI-Vorschlag erstellt werden.")
        )
        return
      }

      onProposalChange(
        result.status === "needs_review" ? (result.proposal ?? null) : null
      )
      setMessage(
        result.warning ??
          (result.status === "completed_ai"
            ? "Der Bon wurde verarbeitet."
            : "Der Bon muss noch geprüft werden.")
      )
      onUpdated()
    } catch (retryError) {
      setError(getActionErrorMessage(retryError))
      onUpdated()
    } finally {
      setIsBusy(false)
    }
  }

  async function handleManualSave() {
    const amountCents = parseAmountToCents(amountInput)
    if (amountCents === null) {
      setError("Bitte gib einen gültigen Betrag größer als 0 ein.")
      return
    }

    setIsBusy(true)
    setError(null)
    setMessage(null)
    try {
      await completeReceiptManually(item.id, amountCents)
      setMessage("Der Betrag wurde gespeichert.")
      onProposalChange(null)
      onUpdated()
    } catch (saveError) {
      setError(getActionErrorMessage(saveError))
    } finally {
      setIsBusy(false)
    }
  }

  async function handleProposalConfirm() {
    if (!proposal) return
    setIsBusy(true)
    setError(null)
    try {
      await completeReceiptWithAiProposal(item.id, proposal)
      onProposalChange(null)
      setMessage("Der geprüfte KI-Vorschlag wurde übernommen.")
      onUpdated()
    } catch (saveError) {
      setError(getActionErrorMessage(saveError))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <section
      aria-label={`Belegstatus für ${item.name}`}
      aria-busy={isBusy || item.processingStatus === "processing"}
      className="mb-3 rounded-xl border border-border bg-muted/30 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {item.processingStatus !== "completed_ai" && (
          <p className="flex items-center gap-2 text-sm font-medium">
            {item.processingStatus === "processing" && (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin text-brand-primary"
              />
            )}
            {receiptStatusText[item.processingStatus]}
          </p>
        )}
        {item.amountCents > 0 && (
          <p className="text-sm font-semibold">
            {formatCents(item.amountCents)}
          </p>
        )}
      </div>

      {canUpload && item.processingStatus === "pending_upload" && (
        <div className="mt-3">
          <Input
            ref={fileInputRef}
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="sr-only"
            disabled={isBusy}
            onChange={(event) => void handleUpload(event.target.files?.[0])}
            type="file"
          />
          <Button
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            type="button"
            variant="outline"
          >
            {isBusy ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <Upload aria-hidden="true" className="size-4" />
            )}
            Beleg hochladen
          </Button>
        </div>
      )}

      {canManage &&
        [
          "uploaded",
          "retry_required",
          "needs_review",
          "completed_manual",
        ].includes(item.processingStatus) && (
          <Button
            className="mt-3"
            disabled={isBusy || cooldownSecondsRemaining > 0}
            onClick={() => void handleRetry()}
            type="button"
            variant="outline"
          >
            {isBusy ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <RotateCw aria-hidden="true" className="size-4" />
            )}
            {item.processingStatus === "completed_manual"
              ? "KI-Vorschlag prüfen"
              : item.processingStatus === "uploaded"
                ? "Beleg verarbeiten"
                : "Erneut versuchen"}
          </Button>
        )}

      {item.processingStatus === "retry_required" && (
        <p className="mt-1 text-xs text-muted-foreground">
          Der gespeicherte Beleg bleibt erhalten.{" "}
          {cooldownWaitLabel
            ? `Ein neuer Versuch ist in ${cooldownWaitLabel} möglich.`
            : "Du kannst den gespeicherten Beleg erneut verarbeiten."}
        </p>
      )}

      {item.processingStatus === "completed_manual" && cooldownWaitLabel && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          Ein neuer KI-Vorschlag ist in {cooldownWaitLabel} möglich.
        </p>
      )}

      {canManage &&
        ["retry_required", "needs_review"].includes(item.processingStatus) && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-36 flex-1 text-xs text-muted-foreground">
              Betrag manuell eingeben
              <Input
                autoComplete="off"
                disabled={isBusy}
                inputMode="decimal"
                onChange={(event) =>
                  setAmountDraft({
                    itemId: item.id,
                    amountCents: item.amountCents,
                    value: event.target.value,
                  })
                }
                placeholder="z. B. 24,50"
                value={amountInput}
              />
            </label>
            <Button
              disabled={isBusy}
              onClick={() => void handleManualSave()}
              type="button"
            >
              Betrag speichern
            </Button>
          </div>
        )}

      {proposal && (
        <div className="mt-3 rounded-lg border border-border bg-background p-3">
          <p className="text-sm font-medium">
            KI-Vorschlag: {proposal.storeName || "Geschäft unbekannt"} ·{" "}
            {proposal.totalCents === null
              ? "Betrag fehlt"
              : formatCents(proposal.totalCents)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {proposal.items.length} Unterpositionen · Summe{" "}
            {formatCents(proposal.reconciliation.itemsTotalCents)}
          </p>
          <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-xs">
            {proposal.items.map((receiptItem, index) => (
              <li
                className="flex justify-between gap-3"
                key={`${index}-${receiptItem.name}`}
              >
                <span>{receiptItem.name}</span>
                <span className="shrink-0">
                  {formatCents(receiptItem.amountCents)}
                </span>
              </li>
            ))}
          </ul>
          {proposal.totalCents !== null &&
            !proposal.reconciliation.matches && (
              <p className="mt-2 text-xs text-danger-text">
                Bon-Summe und Unterpositionen stimmen nicht überein. Der
                erkannte Betrag und die Unterpositionen werden trotzdem
                übernommen.
              </p>
            )}
          {item.processingStatus === "completed_manual" &&
          proposal.totalCents !== null ? (
            <Button
              className="mt-3"
              disabled={isBusy}
              onClick={() => void handleProposalConfirm()}
              type="button"
            >
              Vorschlag übernehmen
            </Button>
          ) : proposal.totalCents === null ? (
            <p className="mt-2 text-xs text-danger-text">
              Der Gesamtbetrag konnte nicht erkannt werden. Gib ihn manuell ein.
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Der erkannte Betrag und die Unterpositionen werden automatisch
              übernommen.
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="mt-2 text-sm text-danger-text" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          {message}
        </p>
      )}
      {isOpenReceipt(item) &&
        (item.processingStatus === "pending_upload" ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Der Bon bleibt gespeichert. Lade das Belegbild hoch, um die
            Erkennung zu starten.
          </p>
        ) : (
          <ReceiptPreview className="mt-3" compact itemId={item.id} />
        ))}
    </section>
  )
}
