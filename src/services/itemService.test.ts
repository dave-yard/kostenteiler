import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSupabaseClient } from "@/lib/supabase"
import {
  clearReceiptImageCache,
  createExpenseItem,
  deleteExpenseItem,
  getExpenseItems,
  getExpenseItemSplitRule,
  getExpenseItemTransferPairs,
  getExpenseListMemberNames,
  getExpenseListSplitRules,
  getReceiptImage,
  transferExpenseItemToList,
  updateExpenseItem,
} from "./itemService"

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: vi.fn(),
}))

const query = {
  select: vi.fn(),
  eq: vi.fn(),
  order: vi.fn(),
  or: vi.fn(),
  then: vi.fn(),
}
const from = vi.fn()
const rpc = vi.fn()
const invoke = vi.fn()

const input = {
  name: "Socken",
  amountCents: 500,
  paidByMemberId: "member-1",
  item_date: "2026-01-03T00:13:00.000Z",
}

function mockRows(rows: Record<string, unknown>[]) {
  query.then.mockImplementation(
    (resolve: (value: { data: typeof rows; error: null }) => unknown) =>
      Promise.resolve({ data: rows, error: null }).then(resolve)
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  clearReceiptImageCache()
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.or.mockReturnValue(query)
  from.mockReturnValue(query)
  invoke.mockResolvedValue({ data: null, error: null })
  vi.mocked(getSupabaseClient).mockReturnValue({
    from,
    rpc,
    functions: { invoke },
  } as never)
  rpc.mockResolvedValue({ data: "item-id", error: null })
})

describe("itemService", () => {
  it("transfers an item to exactly one selected or newly named list", async () => {
    rpc.mockResolvedValue({
      data: {
        transfer_id: "transfer-1",
        offset_root_item_id: "offset-1",
        target_root_item_id: "target-1",
      },
      error: null,
    })

    await expect(
      transferExpenseItemToList("source-1", { targetListId: "target-list" })
    ).resolves.toEqual({
      transferId: "transfer-1",
      offsetRootItemId: "offset-1",
      targetRootItemId: "target-1",
    })
    expect(rpc).toHaveBeenCalledWith("transfer_expense_item_to_list", {
      p_source_item_id: "source-1",
      p_target_list_id: "target-list",
      p_new_list_name: null,
    })

    await transferExpenseItemToList("source-1", { newListName: "  Später  " })
    expect(rpc).toHaveBeenLastCalledWith("transfer_expense_item_to_list", {
      p_source_item_id: "source-1",
      p_target_list_id: null,
      p_new_list_name: "Später",
    })
  })

  it("rejects a transfer target when neither or both target parameters are set", async () => {
    await expect(
      transferExpenseItemToList("source-1", {
        targetListId: "target-list",
        newListName: "New list",
      } as never)
    ).rejects.toThrow("genau eine Zielliste")
    await expect(
      transferExpenseItemToList("source-1", { newListName: " " })
    ).rejects.toThrow("genau eine Zielliste")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("loads transfer relationships by linked item IDs", async () => {
    mockRows([
      {
        transfer_id: "transfer-1",
        source_item_id: "source-1",
        offset_item_id: "offset-1",
        target_item_id: "target-1",
        is_root: true,
      },
    ])

    await expect(getExpenseItemTransferPairs(["offset-1", "offset-1"])).resolves
      .toEqual([
        {
          transferId: "transfer-1",
          sourceItemId: "source-1",
          offsetItemId: "offset-1",
          targetItemId: "target-1",
          isRoot: true,
        },
      ])
    expect(from).toHaveBeenCalledWith("expense_item_transfer_pairs")
    expect(query.or).toHaveBeenCalledWith(
      "source_item_id.in.(offset-1),offset_item_id.in.(offset-1),target_item_id.in.(offset-1)"
    )
  })

  it("loads transfer relationships in bounded batches", async () => {
    mockRows([
      {
        transfer_id: "transfer-1",
        source_item_id: "source-1",
        offset_item_id: "offset-1",
        target_item_id: "target-1",
        is_root: true,
      },
    ])
    const itemIds = Array.from({ length: 21 }, (_, index) => `item-${index}`)

    await expect(getExpenseItemTransferPairs(itemIds)).resolves.toHaveLength(1)
    expect(query.or).toHaveBeenCalledTimes(2)
    expect(query.or.mock.calls[0][0]).toContain("item-19")
    expect(query.or.mock.calls[1][0]).toContain("item-20")
  })

  it("reads items of a list and maps them to camelCase", async () => {
    mockRows([
      {
        id: "item-1",
        list_id: "list-1",
        name: "Socken",
        amount_cents: 500,
        paid_by_member_id: "member-1",
        comment: "Zum Nachfragen",
        item_date: "2026-10-26T10:00:00.000Z",
        created_at: "2026-10-26T10:00:00.000Z",
      },
    ])

    const items = await getExpenseItems("list-1")

    expect(from).toHaveBeenCalledWith("expense_items")
    expect(query.select).toHaveBeenCalledWith(
      "id, list_id, name, amount_cents, paid_by_member_id, is_payer_allocation, is_receipt, parent_item_id, comment, item_date, created_at"
    )
    expect(query.eq).toHaveBeenCalledWith("list_id", "list-1")
    expect(items).toEqual([
      {
        id: "item-1",
        listId: "list-1",
        name: "Socken",
        amountCents: 500,
        paidByMemberId: "member-1",
        isPayerAllocation: false,
        isReceipt: false,
        parentItemId: null,
        comment: "Zum Nachfragen",
        item_date: "2026-10-26T10:00:00.000Z",
        createdAt: "2026-10-26T10:00:00.000Z",
      },
    ])
  })

  it("rejects an amount that is not a whole number of cents", async () => {
    mockRows([
      {
        id: "item-1",
        list_id: "list-1",
        name: "Socken",
        amount_cents: 5.5,
        paid_by_member_id: "member-1",
        created_at: "2026-10-26T10:00:00.000Z",
      },
    ])

    await expect(getExpenseItems("list-1")).rejects.toThrow("amount_cents")
  })

  it("reads a receipt head with a null payer but rejects a payerless child", async () => {
    const receipt = {
      id: "receipt",
      list_id: "list-1",
      name: "Bon",
      amount_cents: 500,
      paid_by_member_id: null,
      is_receipt: true,
      parent_item_id: null,
      item_date: "2026-10-26T10:00:00.000Z",
      created_at: "2026-10-26T10:00:00.000Z",
    }
    mockRows([receipt])
    await expect(getExpenseItems("list-1")).resolves.toEqual([
      expect.objectContaining({ paidByMemberId: null, isReceipt: true }),
    ])

    mockRows([
      { ...receipt, id: "child", is_receipt: false, parent_item_id: "receipt" },
    ])
    await expect(getExpenseItems("list-1")).rejects.toThrow("paid_by_member_id")
  })

  it("creates an item through the authorized database function", async () => {
    const id = await createExpenseItem("list-1", input)

    expect(rpc).toHaveBeenCalledWith("create_expense_item_hierarchical", {
      p_list_id: "list-1",
      p_name: "Socken",
      p_amount_cents: 500,
      p_paid_by_member_id: "member-1",
      p_split_rule: null,
      p_is_receipt: false,
      p_item_date: "2026-01-03T00:13:00.000Z",
      p_parent_item_id: null,
    })
    expect(rpc).toHaveBeenNthCalledWith(2, "set_expense_item_date", {
      p_item_id: "item-id",
      p_date: "2026-01-03T00:13:00.000Z",
    })
    expect(id).toBe("item-id")
  })

  it("fails when the created item has no id", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await expect(createExpenseItem("list-1", input)).rejects.toThrow("ID fehlt")
  })

  it("updates an item through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await updateExpenseItem("item-1", { ...input, comment: "Bitte prüfen" })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      {
        p_item_id: "item-1",
        p_name: "Socken",
        p_amount_cents: 500,
        p_paid_by_member_id: "member-1",
        p_split_rule: null,
        p_is_receipt: false,
        p_item_date: "2026-01-03T00:13:00.000Z",
        p_sync_children_paid_by: true,
        p_comment: "Bitte prüfen",
      }
    )
  })

  it("überträgt die Auswahl zur Zahler-Synchronisierung", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await updateExpenseItem("item-1", {
      ...input,
      syncChildrenPaidBy: false,
    })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({ p_sync_children_paid_by: false })
    )
  })

  it("übergibt die Aufteilungsregel als JSON-Objekt", async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const splitRule = { mode: "complete", memberId: "member-2" } as const

    await updateExpenseItem("item-1", { ...input, splitRule })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({ p_split_rule: splitRule })
    )
  })

  it("supports split and fixed payers on receipt heads", async () => {
    await createExpenseItem("list-1", {
      ...input,
      isReceipt: true,
      paidByMemberId: null,
    })
    expect(rpc).toHaveBeenCalledWith(
      "create_expense_item_hierarchical",
      expect.objectContaining({
        p_paid_by_member_id: null,
        p_is_receipt: true,
        p_parent_item_id: null,
      })
    )

    await updateExpenseItem("receipt", {
      ...input,
      isReceipt: true,
      syncChildrenPaidBy: true,
    })
    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({
        p_paid_by_member_id: "member-1",
        p_sync_children_paid_by: true,
      })
    )
  })

  it("rejects a payerless normal item and child before calling an RPC", async () => {
    await expect(
      createExpenseItem("list-1", { ...input, paidByMemberId: null })
    ).rejects.toThrow("wer bezahlt hat")
    await expect(
      updateExpenseItem("child", {
        ...input,
        paidByMemberId: null,
        parentItemId: "receipt",
      })
    ).rejects.toThrow("wer bezahlt hat")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("loads an item split rule through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: { mode: "equal" }, error: null })

    await expect(getExpenseItemSplitRule("item-1")).resolves.toEqual({
      mode: "equal",
    })
    expect(rpc).toHaveBeenCalledWith("get_item_split_rule", {
      p_item_id: "item-1",
    })
  })

  it("loads all split rules of a list in one call", async () => {
    rpc.mockResolvedValue({
      data: [
        { item_id: "item-1", split_rule: { mode: "equal" } },
        {
          item_id: "item-2",
          split_rule: { mode: "complete", memberId: "member-1" },
        },
      ],
      error: null,
    })

    await expect(getExpenseListSplitRules("list-1")).resolves.toEqual({
      "item-1": { mode: "equal" },
      "item-2": { mode: "complete", memberId: "member-1" },
    })
    expect(rpc).toHaveBeenCalledWith("get_list_split_rules", {
      p_list_id: "list-1",
    })
  })

  it("loads completed-list member names from the stored snapshot RPC", async () => {
    rpc.mockResolvedValue({
      data: [
        { member_id: "member-1", display_name: "Alter Anzeigename" },
        { member_id: "removed-1", display_name: "Ehemaliges Mitglied" },
      ],
      error: null,
    })

    await expect(getExpenseListMemberNames("list-1")).resolves.toEqual({
      "member-1": "Alter Anzeigename",
      "removed-1": "Ehemaliges Mitglied",
    })
    expect(rpc).toHaveBeenCalledWith("get_list_member_names", {
      p_list_id: "list-1",
    })
  })

  it("deletes an item through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await deleteExpenseItem("item-1")

    expect(rpc).toHaveBeenCalledWith(
      "delete_expense_item",
      {
      p_item_id: "item-1",
      }
    )
  })

  it("passes database errors on to the caller", async () => {
    const error = new Error("You are not allowed to perform this action.")
    rpc.mockResolvedValue({ data: null, error })

    await expect(deleteExpenseItem("item-1")).rejects.toBe(error)
  })

  describe("getReceiptImage", () => {
    it("fetches receipt image URL and detects image vs pdf", async () => {
      invoke.mockResolvedValue({
        data: { url: "https://example.com/receipt.png" },
        error: null,
      })

      const imageResult = await getReceiptImage("item-1")
      expect(invoke).toHaveBeenCalledWith("get-receipt-image", {
        body: { item_id: "item-1" },
      })
      expect(imageResult).toEqual({
        url: "https://example.com/receipt.png",
        isPdf: false,
      })

      clearReceiptImageCache()
      invoke.mockResolvedValue({
        data: { signedUrl: "https://example.com/doc.pdf?token=123" },
        error: null,
      })

      const pdfResult = await getReceiptImage("item-2")
      expect(pdfResult).toEqual({
        url: "https://example.com/doc.pdf?token=123",
        isPdf: true,
      })
    })

    it("returns null when no image exists or error occurs", async () => {
      invoke.mockResolvedValue({
        data: null,
        error: new Error("Receipt not found"),
      })

      const result = await getReceiptImage("item-missing")
      expect(result).toBeNull()
    })

    it("fetches a fresh URL when explicitly requested", async () => {
      invoke
        .mockResolvedValueOnce({
          data: { url: "https://example.com/expired.jpg" },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { url: "https://example.com/fresh.jpg" },
          error: null,
        })

      await getReceiptImage("item-1")
      const refreshed = await getReceiptImage("item-1", true)

      expect(refreshed).toEqual({
        url: "https://example.com/fresh.jpg",
        isPdf: false,
      })
      expect(invoke).toHaveBeenCalledTimes(2)
    })
  })
})
