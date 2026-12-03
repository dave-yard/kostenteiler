import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"
import { LoaderCircle, X } from "lucide-react"
import { useExpenseLists } from "@/components/contexts/ExpenseListContext"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { SelectField } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ReceiptPreview } from "@/pages/ExpenseListDetail/ReceiptPreview"
import { ExpenseItemTransferDialog } from "@/components/dialogs/ExpenseItemTransferDialog"
import {
  calculateExpenseSplit,
  createEqualPercentageDrafts,
  parseNonNegativeCents,
  parsePercentageToBasisPoints,
  type ExpenseSplitRule,
} from "@/lib/expenseSplit"
import { getActionErrorMessage } from "@/lib/errorMessage"
import { formatCents, parseSignedAmountToCents } from "@/lib/money"
import {
  germanToIsoDateTime,
  isoToGermanDateTime,
} from "@/pages/ExpenseListDetail/ExpenseListDetail"
import type {
  ExpenseItem,
  ExpenseItemTransferResult,
  GroupMember,
} from "@/types/group"

const splitPayerValue = "__split__"

function getSplitDraft(
  rule: ExpenseSplitRule,
  members: GroupMember[]
): {
  mode: ExpenseSplitRule["mode"]
  completeMemberId: string
  splitInputs: Record<string, string>
} {
  if (rule.mode === "complete") {
    return {
      mode: rule.mode,
      completeMemberId: rule.memberId,
      splitInputs: {},
    }
  }

  if (rule.mode === "percentage" || rule.mode === "fixed") {
    const shares =
      rule.mode === "percentage"
        ? new Map(
            rule.shares.map((share) => [share.memberId, share.basisPoints])
          )
        : new Map(
            rule.shares.map((share) => [share.memberId, share.amountCents])
          )
    return {
      mode: rule.mode,
      completeMemberId: "",
      splitInputs: Object.fromEntries(
        members.map((member) => [
          member.id,
          ((shares.get(member.id) ?? 0) / 100).toFixed(2).replace(".", ","),
        ])
      ),
    }
  }

  return { mode: rule.mode, completeMemberId: "", splitInputs: {} }
}

function areSplitRulesEqual(first: ExpenseSplitRule, second: ExpenseSplitRule) {
  if (first.mode !== second.mode) {
    return false
  }

  if (first.mode === "equal" && second.mode === "equal") {
    return true
  }
  if (first.mode === "complete" && second.mode === "complete") {
    return first.memberId === second.memberId
  }
  if (first.mode === "percentage" && second.mode === "percentage") {
    const firstShares = [...first.shares].sort((a, b) =>
      a.memberId.localeCompare(b.memberId)
    )
    const secondShares = [...second.shares].sort((a, b) =>
      a.memberId.localeCompare(b.memberId)
    )
    return (
      firstShares.length === secondShares.length &&
      firstShares.every(
        (share, index) =>
          share.memberId === secondShares[index].memberId &&
          share.basisPoints === secondShares[index].basisPoints
      )
    )
  }
  if (first.mode === "fixed" && second.mode === "fixed") {
    const firstShares = [...first.shares].sort((a, b) =>
      a.memberId.localeCompare(b.memberId)
    )
    const secondShares = [...second.shares].sort((a, b) =>
      a.memberId.localeCompare(b.memberId)
    )
    return (
      firstShares.length === secondShares.length &&
      firstShares.every(
        (share, index) =>
          share.memberId === secondShares[index].memberId &&
          share.amountCents === secondShares[index].amountCents
      )
    )
  }

  return false
}

function splitRuleLabel(rule: ExpenseSplitRule) {
  switch (rule.mode) {
    case "equal":
      return "Gleichmäßig auf alle Gruppenmitglieder"
    case "complete":
      return "Komplett für eine Person"
    case "percentage":
      return "Prozentual"
    case "fixed":
      return "Fester Betrag"
  }
}

export interface ExpenseItemDialogProps {
  open: boolean
  onClose: () => void
  onRefresh: () => void
  onSuccess: (message: string, parentItemId: string | null) => void
  listId: string
  editingItem: ExpenseItem | null
  parentItem?: ExpenseItem | null
  items: ExpenseItem[]
  members: GroupMember[]
  groupDefaultSplitRule: ExpenseSplitRule
  canEditSplits: boolean
  canSplitItem: boolean
  currentMemberId: string | null
  groupId: string
  isAdmin: boolean
  canTransfer: boolean
  onTransferSuccess: (
    result: ExpenseItemTransferResult,
    targetListName: string
  ) => void
}

export function ExpenseItemDialog({
  open,
  onClose,
  onRefresh,
  onSuccess,
  listId,
  editingItem,
  parentItem = null,
  items,
  members,
  groupDefaultSplitRule,
  canEditSplits,
  canSplitItem,
  currentMemberId,
  groupId,
  isAdmin,
  canTransfer,
  onTransferSuccess,
}: ExpenseItemDialogProps) {
  const {
    createExpenseItem,
    updateExpenseItem,
    splitExpenseItem,
    getExpenseItemSplitRule,
  } = useExpenseLists()

  const initialSplitDraft = getSplitDraft(groupDefaultSplitRule, members)
  const [itemName, setItemName] = useState(editingItem?.name ?? "")
  const [amountText, setAmountText] = useState(
    editingItem
      ? (editingItem.amountCents / 100).toFixed(2).replace(".", ",")
      : ""
  )
  const [comment, setComment] = useState(editingItem?.comment ?? "")
  const [itemDateText, setItemDateText] = useState(() =>
    isoToGermanDateTime(
      editingItem?.item_date ?? new Date().toISOString()
    )
  )
  const [isReceiptDraft, setIsReceiptDraft] = useState(
    editingItem?.isReceipt ?? false
  )
  const [paidByMemberId, setPaidByMemberId] = useState(() => {
    if (
      editingItem?.isReceipt &&
      (editingItem.isPayerAllocation === true ||
        editingItem.paidByMemberId === null)
    ) {
      return splitPayerValue
    }
    return (
      editingItem?.paidByMemberId ??
      currentMemberId ??
      members[0]?.id ??
      ""
    )
  })
  const [customSplitMode, setCustomSplitMode] =
    useState<ExpenseSplitRule["mode"]>(initialSplitDraft.mode)
  const [completeMemberId, setCompleteMemberId] = useState(
    initialSplitDraft.completeMemberId
  )
  const [splitInputs, setSplitInputs] = useState<Record<string, string>>(
    initialSplitDraft.splitInputs
  )
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingSplitRule, setIsLoadingSplitRule] = useState(
    Boolean(editingItem)
  )
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const lastEditedFixedMemberId = useRef<string | null>(null)
  const [allocationSeed] = useState(
    () => editingItem?.id ?? crypto.randomUUID()
  )

  const dialogParentId = editingItem
    ? editingItem.parentItemId
    : (parentItem?.id ?? null)
  const dialogParent =
    parentItem ??
    (dialogParentId ? items.find((item) => item.id === dialogParentId) : null)
  const editingHasChildren = editingItem
    ? items.some(
        (item) =>
          item.parentItemId === editingItem.id && !item.isPayerAllocation
      )
    : false
  const canSplitCurrentItem = Boolean(
    canSplitItem &&
      editingItem &&
      !editingItem.isReceipt &&
      !editingItem.isPayerAllocation &&
      !editingItem.parentItemId
  )
  const memberNames = useMemo(
    () => new Map(members.map((member) => [member.id, member.displayName])),
    [members]
  )

  const applySplitDraft = useCallback(
    (rule: ExpenseSplitRule) => {
      const draft = getSplitDraft(rule, members)
      setCustomSplitMode(draft.mode)
      setCompleteMemberId(draft.completeMemberId)
      setSplitInputs(draft.splitInputs)
    },
    [members]
  )

  function changeCustomSplitMode(mode: ExpenseSplitRule["mode"]) {
    setCustomSplitMode(mode)
    if (mode === "complete") {
      setCompleteMemberId(
        (current) => current || currentMemberId || members[0]?.id || ""
      )
    } else if (mode === "percentage") {
      setSplitInputs(
        createEqualPercentageDrafts(members.map((member) => member.id))
      )
    } else if (mode === "fixed") {
      lastEditedFixedMemberId.current = null
      setSplitInputs(
        Object.fromEntries(members.map((member) => [member.id, "0,00"]))
      )
    } else {
      setSplitInputs({})
    }
  }

  function handleItemTypeChange(value: "single" | "receipt") {
    const isReceipt = value === "receipt"
    setIsReceiptDraft(isReceipt)
    setPaidByMemberId((current) => {
      if (isReceipt) {
        return splitPayerValue
      }
      return current === splitPayerValue
        ? (currentMemberId ?? members[0]?.id ?? "")
        : current
    })
  }

  function handleAmountChange(rawValue: string) {
    setAmountText(rawValue)

    const editedMemberId = lastEditedFixedMemberId.current
    const amountCents = parseSignedAmountToCents(rawValue)
    if (
      customSplitMode !== "fixed" ||
      members.length !== 2 ||
      !editedMemberId ||
      amountCents === null
    ) {
      return
    }

    setSplitInputs((current) => {
      const editedAmountCents = parseNonNegativeCents(
        current[editedMemberId] ?? ""
      )
      const otherMember = members.find((member) => member.id !== editedMemberId)
      if (
        editedAmountCents === null ||
        editedAmountCents > Math.abs(amountCents) ||
        !otherMember
      ) {
        return current
      }

      return {
        ...current,
        [otherMember.id]: ((Math.abs(amountCents) - editedAmountCents) / 100)
          .toFixed(2)
          .replace(".", ","),
      }
    })
  }

  function handleSplitInputChange(memberId: string, rawValue: string) {
    setSplitInputs((current) => {
      const next = { ...current, [memberId]: rawValue }
      if (customSplitMode === "percentage" && members.length === 2) {
        const otherMember = members.find((m) => m.id !== memberId)
        if (otherMember) {
          const sanitized = rawValue.trim().replace(/[,.]$/, "")
          const bp = parsePercentageToBasisPoints(sanitized)
          if (bp !== null && bp >= 0 && bp <= 10_000) {
            const otherBp = 10_000 - bp
            next[otherMember.id] = (otherBp / 100).toFixed(2).replace(".", ",")
          }
        }
      } else if (customSplitMode === "fixed" && members.length === 2) {
        lastEditedFixedMemberId.current = memberId
        const otherMember = members.find((m) => m.id !== memberId)
        const sanitized = rawValue.trim().replace(/[,.]$/, "")
        const amountCents = parseNonNegativeCents(sanitized)
        const itemAmountCents = parseSignedAmountToCents(amountText)
        if (
          otherMember &&
          amountCents !== null &&
          itemAmountCents !== null &&
          amountCents <= Math.abs(itemAmountCents)
        ) {
          next[otherMember.id] = ((Math.abs(itemAmountCents) - amountCents) / 100)
            .toFixed(2)
            .replace(".", ",")
        }
      }
      return next
    })
  }

  const editingItemId = editingItem?.id

  useEffect(() => {
    let isCurrent = true
    if (!open || !editingItemId) {
      return
    }
    lastEditedFixedMemberId.current = null
    void Promise.resolve(getExpenseItemSplitRule(editingItemId))
      .then((savedRule) => {
        if (!isCurrent) return
        if (savedRule) {
          applySplitDraft(savedRule)
        }
      })
      .catch((error: unknown) => {
        if (!isCurrent) return
        setDialogError(getActionErrorMessage(error))
      })
      .finally(() => {
        if (!isCurrent) return
        setIsLoadingSplitRule(false)
      })

    return () => {
      isCurrent = false
    }
  }, [
    open,
    editingItemId,
    getExpenseItemSplitRule,
    applySplitDraft,
  ])

  const amountForPreview = parseSignedAmountToCents(amountText)
  const previewRule = (() => {
    if (customSplitMode === "equal") {
      return { mode: "equal" } as const
    }
    if (customSplitMode === "complete") {
      return { mode: "complete", memberId: completeMemberId } as const
    }
    if (customSplitMode === "percentage") {
      const shares = members.map((member) => ({
        memberId: member.id,
        basisPoints: parsePercentageToBasisPoints(
          splitInputs[member.id] ?? ""
        ),
      }))
      return shares.some((share) => share.basisPoints === null)
        ? null
        : {
            mode: "percentage" as const,
            shares: shares.filter(
              (share): share is { memberId: string; basisPoints: number } =>
                share.basisPoints !== null
            ),
          }
    }

    const shares = members.map((member) => ({
      memberId: member.id,
      amountCents: parseNonNegativeCents(splitInputs[member.id] ?? ""),
    }))
    return shares.some((share) => share.amountCents === null)
      ? null
      : {
          mode: "fixed" as const,
          shares: shares.filter(
            (share): share is { memberId: string; amountCents: number } =>
              share.amountCents !== null
          ),
        }
  })()

  const isPercentageSumValid = useMemo(() => {
    if (!canEditSplits || customSplitMode !== "percentage") {
      return true
    }
    const shares = members.map((m) =>
      parsePercentageToBasisPoints(splitInputs[m.id] ?? "")
    )
    if (shares.some((bp) => bp === null)) {
      return false
    }
    const sum = shares.reduce((acc, bp) => (acc ?? 0) + (bp ?? 0), 0)
    return sum === 10_000
  }, [canEditSplits, customSplitMode, members, splitInputs])

  const isGroupDistribution =
    previewRule !== null &&
    areSplitRulesEqual(previewRule, groupDefaultSplitRule)

  let splitPreview: ReturnType<typeof calculateExpenseSplit> | null = null
  let splitPreviewError: string | null = null
  if (amountForPreview !== null && previewRule && members.length > 0) {
    try {
      splitPreview = calculateExpenseSplit(
        amountForPreview,
        members.map((member) => member.id),
        previewRule,
        groupDefaultSplitRule,
        allocationSeed
      )
    } catch (error) {
      splitPreviewError = getActionErrorMessage(error)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = itemName.trim()
    const amountCents = parseSignedAmountToCents(amountText)

    if (!name) {
      setDialogError("Bitte eine Bezeichnung eingeben.")
      return
    }
    if (amountCents === null) {
      setDialogError("Bitte einen gültigen Betrag eingeben, z. B. 12,50.")
      return
    }
    const isReceiptHead = !dialogParentId && isReceiptDraft
    const shouldSplitItem =
      canSplitCurrentItem && paidByMemberId === splitPayerValue
    if (
      (!isReceiptHead || paidByMemberId !== splitPayerValue) &&
      !shouldSplitItem &&
      !members.some(
        (member) =>
          member.id === paidByMemberId && member.membershipStatus !== "removed"
      )
    ) {
      setDialogError("Bitte auswählen, wer bezahlt hat.")
      return
    }
    if (shouldSplitItem && !editingItem?.paidByMemberId) {
      setDialogError(
        "Für diese Position ist keine gespeicherte zahlende Person vorhanden. Bitte wähle zuerst einen Zahler."
      )
      return
    }

    let splitRule: ExpenseSplitRule | null = null
    if (canEditSplits) {
      if (customSplitMode === "equal") {
        splitRule = { mode: "equal" }
      } else if (customSplitMode === "complete") {
        splitRule = { mode: "complete", memberId: completeMemberId }
      } else if (customSplitMode === "percentage") {
        const shares = members.map((member) => ({
          memberId: member.id,
          basisPoints: parsePercentageToBasisPoints(
            splitInputs[member.id] ?? ""
          ),
        }))
        if (shares.some((share) => share.basisPoints === null)) {
          setDialogError(
            "Bitte gültige Prozentanteile mit höchstens zwei Nachkommastellen eingeben."
          )
          return
        }
        splitRule = {
          mode: "percentage",
          shares: shares.filter(
            (share): share is { memberId: string; basisPoints: number } =>
              share.basisPoints !== null
          ),
        }
      } else {
        const shares = members.map((member) => ({
          memberId: member.id,
          amountCents: parseNonNegativeCents(splitInputs[member.id] ?? ""),
        }))
        if (shares.some((share) => share.amountCents === null)) {
          setDialogError("Bitte gültige Festbeträge in Euro eingeben.")
          return
        }
        splitRule = {
          mode: "fixed",
          shares: shares.filter(
            (share): share is { memberId: string; amountCents: number } =>
              share.amountCents !== null
          ),
        }
      }

      try {
        calculateExpenseSplit(
          amountCents,
          members.map((member) => member.id),
          splitRule,
          groupDefaultSplitRule,
          allocationSeed
        )
        if (areSplitRulesEqual(splitRule, groupDefaultSplitRule)) {
          splitRule = editingItem ? groupDefaultSplitRule : null
        }
      } catch (error) {
        setDialogError(getActionErrorMessage(error))
        return
      }
    }

    const itemDateIso = itemDateText ? germanToIsoDateTime(itemDateText) : null
    if (itemDateText && !itemDateIso) {
      setDialogError(
        "Bitte ein gültiges Datum im Format TT.MM.JJJJ HH:MM eingeben."
      )
      return
    }

    setIsSaving(true)
    setDialogError(null)
    let itemSavedBeforeSplit = false
    try {
      if (editingItem) {
        await updateExpenseItem(editingItem.id, {
          name,
          amountCents,
          paidByMemberId: shouldSplitItem
            ? editingItem.paidByMemberId
            : isReceiptHead && paidByMemberId === splitPayerValue
              ? null
              : paidByMemberId,
          splitRule,
          isReceipt: dialogParentId ? false : isReceiptDraft,
          item_date: itemDateIso,
          comment,
          syncChildrenPaidBy:
            !isReceiptHead || paidByMemberId !== splitPayerValue,
          parentItemId: dialogParentId,
        })
        itemSavedBeforeSplit = shouldSplitItem
      } else {
        await createExpenseItem(listId, {
          name,
          amountCents,
          paidByMemberId:
            isReceiptHead && paidByMemberId === splitPayerValue
              ? null
              : paidByMemberId,
          splitRule,
          isReceipt: dialogParentId ? false : isReceiptDraft,
          parentItemId: dialogParentId,
          item_date: itemDateIso,
        })
      }
      if (shouldSplitItem && editingItem) {
        await splitExpenseItem(editingItem.id)
      }
      onSuccess(
        shouldSplitItem
          ? "Die Position wurde aufgeteilt."
          : editingItem
          ? "Die Position wurde aktualisiert."
          : "Die Position wurde hinzugefügt.",
        shouldSplitItem ? editingItem?.id ?? null : dialogParentId
      )
    } catch (error) {
      const message = getActionErrorMessage(error)
      setDialogError(
        itemSavedBeforeSplit
          ? `Die Position wurde gespeichert, konnte aber nicht aufgeteilt werden: ${message}`
          : message
      )
      if (itemSavedBeforeSplit) {
        onRefresh()
      }
    } finally {
      setIsSaving(false)
    }
  }

  function handleOpenChange(isOpen: boolean) {
    if (!isOpen && !isSaving && !isLoadingSplitRule) {
      onClose()
    }
  }

  return (
    <>
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-md flex-col overflow-hidden p-0 md:max-w-lg">
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-6">
          <DialogTitle className="text-lg font-semibold">
            {dialogParentId
              ? editingItem
                ? "Unterposition bearbeiten"
                : "Unterposition hinzufügen"
              : editingItem
                ? "Position bearbeiten"
                : "Position hinzufügen"}
          </DialogTitle>
          <Button
            aria-label="Dialog schließen"
            className="size-8 shrink-0 rounded-lg p-0 text-muted-foreground"
            disabled={isSaving || isLoadingSplitRule}
            onClick={onClose}
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <form
          className="mt-5 flex min-h-0 flex-1 flex-col"
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {dialogError && (
            <p
              className="mx-6 mb-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-danger-text"
              role="alert"
            >
              {dialogError}
            </p>
          )}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="item-name">
                Bezeichnung
              </label>
              <Input
                autoComplete="one-time-code"
                data-rfignore="true"
                autoFocus
                className="h-11 rounded-xl border-border bg-card px-4 text-sm"
                id="item-name"
                maxLength={120}
                onChange={(event) => setItemName(event.target.value)}
                value={itemName}
              />
            </div>
            {editingItem && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="item-comment">
                  Kommentar
                </label>
                <Textarea
                  autoComplete="off"
                  data-rfignore="true"
                  id="item-comment"
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Kommentar zur Position"
                  rows={4}
                  value={comment}
                />
              </div>
            )}
            <div className="flex flex-row gap-1">
              <div className="flex-1 space-y-1.5">
                <label className="text-sm font-medium" htmlFor="item-amount">
                  Betrag in €
                </label>
                <Input
                  autoComplete="one-time-code"
                  data-rfignore="true"
                  className="h-11 rounded-xl border-border bg-card px-4 text-sm"
                  id="item-amount"
                  inputMode="decimal"
                  onChange={(event) => handleAmountChange(event.target.value)}
                  placeholder="12,50"
                  value={amountText}
                />
              </div>
              {!dialogParentId && (
                <div className="flex-1 space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="item-date">
                    Datum und Uhrzeit
                  </label>
                  <DateTimePicker
                    id="item-date"
                    onChange={setItemDateText}
                    value={itemDateText}
                  />
                </div>
              )}
            </div>
            <div className="flex flex-row gap-1">
              {dialogParent ? (
                <p className="text-sm text-muted-foreground">
                  Teil des Bons „{dialogParent.name}“. Was nicht als
                  Unterposition erfasst ist, wird nach Zahler und Verteilung des
                  Bons verrechnet.
                </p>
              ) : (
                <div className="w-1/2 space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="item-type">
                    Art der Position
                  </label>
                  <SelectField
                    disabled={editingHasChildren}
                    id="item-type"
                    onValueChange={handleItemTypeChange}
                    value={isReceiptDraft ? "receipt" : "single"}
                    options={[
                      { value: "single", label: "Einzelposition" },
                      {
                        value: "receipt",
                        label: "Bon (Summe mit Unterpositionen)",
                      },
                    ]}
                  />
                  {editingHasChildren && (
                    <p className="text-xs text-muted-foreground">
                      Ein Bon mit Unterpositionen kann nicht zur Einzelposition
                      werden.
                    </p>
                  )}
                </div>
              )}
              <div className="flex-1 space-y-1.5">
                <label className="text-sm font-medium" htmlFor="item-payer">
                  Bezahlt von
                </label>
                <SelectField
                  id="item-payer"
                  onValueChange={setPaidByMemberId}
                  value={paidByMemberId}
                  options={[
                    ...(!dialogParentId && isReceiptDraft
                      ? [{ value: splitPayerValue, label: "Aufgeteilt" }]
                      : []),
                    ...(canSplitCurrentItem
                      ? [{ value: splitPayerValue, label: "Aufgeteilt" }]
                      : []),
                    ...members
                        .filter(
                          (member) => member.membershipStatus !== "removed"
                        )
                        .map((member) => ({
                          value: member.id,
                          label: member.displayName,
                        })),
                  ]}
                />
              </div>
            </div>
            <hr className="border-border" />
            <section aria-labelledby="item-split-title" className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold" id="item-split-title">
                  Verteilung
                </h3>
                <p
                  aria-live="polite"
                  className="mt-1 text-xs text-muted-foreground"
                  role="status"
                >
                  {isGroupDistribution
                    ? "Gruppenverteilung"
                    : "Individuelle Verteilung"}
                  {" · Gruppenstandard: "}
                  {splitRuleLabel(groupDefaultSplitRule)}
                </p>
              </div>
              {canEditSplits && (
                <>
                  <label className="sr-only" htmlFor="item-split-mode">
                    Aufteilungsmodus
                  </label>
                  <SelectField
                    id="item-split-mode"
                    onValueChange={changeCustomSplitMode}
                    value={customSplitMode}
                    options={[
                      {
                        value: "equal",
                        label: "Gleichmäßig auf alle Gruppenmitglieder",
                      },
                      {
                        value: "complete",
                        label: "Komplett für eine Person",
                      },
                      { value: "percentage", label: "Prozentual" },
                      { value: "fixed", label: "Fester Betrag" },
                    ]}
                  />
                  {customSplitMode === "equal" ||
                  customSplitMode === "complete" ? (
                    members.length <= 4 ? (
                      <fieldset className="space-y-1.5">
                        <legend className="text-sm font-medium">
                          Übernimmt den gesamten Betrag
                        </legend>
                        <RadioGroup
                          aria-label="Übernimmt den gesamten Betrag"
                          className="grid grid-cols-2 gap-2"
                          name="item-split-member"
                          onValueChange={(value: string) => {
                            changeCustomSplitMode("complete")
                            setCompleteMemberId(value)
                          }}
                          value={
                            customSplitMode === "complete"
                              ? completeMemberId
                              : ""
                          }
                        >
                          {members.map((member) => (
                            <label
                              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm"
                              htmlFor={`item-split-member-${member.id}`}
                              key={member.id}
                            >
                              <RadioGroupItem
                                id={`item-split-member-${member.id}`}
                                value={member.id}
                              />
                              <span className="truncate">
                                {member.displayName}
                              </span>
                            </label>
                          ))}
                        </RadioGroup>
                      </fieldset>
                    ) : (
                      <div className="space-y-1.5">
                        <label
                          className="text-sm font-medium"
                          htmlFor="item-split-member"
                        >
                          Übernimmt den gesamten Betrag
                        </label>
                        <SelectField
                          id="item-split-member"
                          onValueChange={(value) => {
                            changeCustomSplitMode("complete")
                            setCompleteMemberId(value)
                          }}
                          placeholder="Person wählen"
                          value={
                            customSplitMode === "complete"
                              ? completeMemberId
                              : ""
                          }
                          options={members.map((member) => ({
                            value: member.id,
                            label: member.displayName,
                          }))}
                        />
                      </div>
                    )
                  ) : (
                    <div className="space-y-2">
                      {members.map((member) => (
                        <div
                          className="flex items-center justify-between gap-3"
                          key={member.id}
                        >
                          <label
                            className="min-w-0 flex-1 truncate text-sm"
                            htmlFor={`split-${member.id}`}
                          >
                            {member.displayName}
                          </label>
                          <div className="flex w-36 shrink-0 items-center gap-2">
                            <Input
                              autoComplete="off"
                              data-rfignore="true"
                              className="h-10 rounded-xl border-border px-3 text-right text-sm"
                              id={`split-${member.id}`}
                              inputMode="decimal"
                              onChange={(event) =>
                                handleSplitInputChange(
                                  member.id,
                                  event.target.value
                                )
                              }
                              placeholder={
                                customSplitMode === "percentage"
                                  ? "0,00"
                                  : "0,00"
                              }
                              value={splitInputs[member.id] ?? ""}
                            />
                            <span className="text-sm text-muted-foreground">
                              {customSplitMode === "percentage" ? "%" : "€"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
              {splitPreviewError && (
                <p className="text-sm text-danger-text" role="alert">
                  {splitPreviewError}
                </p>
              )}
              {splitPreview && (
                <ul
                  aria-label="Vorschau der Verteilung"
                  className="space-y-1 rounded-xl bg-muted p-3 text-sm"
                >
                  {splitPreview.map((allocation) => (
                    <li
                      className="flex justify-between gap-3"
                      key={allocation.memberId}
                    >
                      <span>
                        {memberNames.get(allocation.memberId) ?? "Unbekannt"}
                      </span>
                      <span className="font-medium">
                        {formatCents(allocation.amountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {(editingItem || dialogParentId) && (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-sm font-medium">Beleg</p>
                <ReceiptPreview
                  fallbackItemId={editingItem?.parentItemId ?? dialogParentId}
                  itemId={editingItem?.id}
                />
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-card px-6 py-4">
            {editingItem && canTransfer && !editingItem.isPayerAllocation ? (
              <Button
                disabled={isSaving || isLoadingSplitRule}
                onClick={() => setIsTransferDialogOpen(true)}
                type="button"
                variant="outline"
              >
                In andere Liste übertragen
              </Button>
            ) : (
              <span />
            )}
            <div className="flex justify-end gap-2">
              <Button
                disabled={isSaving || isLoadingSplitRule}
                onClick={onClose}
                type="button"
                variant="outline"
              >
                Abbrechen
              </Button>
              <Button
                className="rounded-xl bg-brand-primary text-white hover:bg-brand-primary-hover"
                disabled={
                  isSaving || isLoadingSplitRule || !isPercentageSumValid
                }
                type="submit"
              >
                {isSaving && (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                )}
                {isSaving
                  ? "Speichert ..."
                  : editingItem
                    ? "Speichern"
                    : "Hinzufügen"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
      {editingItem && isTransferDialogOpen && (
        <ExpenseItemTransferDialog
          open
          onClose={() => setIsTransferDialogOpen(false)}
          onSuccess={onTransferSuccess}
          groupId={groupId}
          sourceListId={listId}
          sourceItemId={editingItem.id}
          sourceItemName={editingItem.name}
          isAdmin={isAdmin}
        />
      )}
    </>
  )
}
