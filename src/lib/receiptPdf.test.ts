import { beforeEach, describe, expect, it, vi } from "vitest"
import { getDocument } from "pdfjs-dist"
import { renderReceiptPdfPages } from "./receiptPdf"

vi.mock("pdfjs-dist", () => ({
  getDocument: vi.fn(),
  GlobalWorkerOptions: { workerSrc: "" },
}))

describe("renderReceiptPdfPages", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("rejects PDFs with more than three pages and releases the document", async () => {
    const destroy = vi.fn().mockResolvedValue(undefined)
    vi.mocked(getDocument).mockReturnValue({
      promise: Promise.resolve({ numPages: 4, destroy }),
    } as never)

    await expect(
      renderReceiptPdfPages(
        new File(["pdf"], "receipt.pdf", { type: "application/pdf" })
      )
    ).rejects.toThrow(
      "PDF-Belege dürfen höchstens 3 Seiten haben. Bitte teile das PDF auf und versuche es erneut."
    )
    expect(destroy).toHaveBeenCalledOnce()
  })
})
