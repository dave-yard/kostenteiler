import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useAuth } from "@/components/contexts/AuthContext"
import { useGroupOverview } from "@/components/contexts/GroupOverviewContext"
import type { PersonalContact } from "@/types/group"
import { PersonalContacts } from "./PersonalContacts"

vi.mock("@/components/contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}))

vi.mock("@/components/contexts/GroupOverviewContext", () => ({
  useGroupOverview: vi.fn(),
}))

const contact: PersonalContact = {
  id: "contact-1",
  displayName: "Nora",
  email: "nora@example.com",
}

const getMyContacts = vi.fn()
const createPersonalContact = vi.fn()
const removePersonalContact = vi.fn()
const renamePersonalContact = vi.fn()
const setMyDisplayName = vi.fn()

beforeEach(() => {
  getMyContacts.mockResolvedValue([])
  createPersonalContact.mockResolvedValue(undefined)
  removePersonalContact.mockResolvedValue(undefined)
  renamePersonalContact.mockResolvedValue(undefined)
  setMyDisplayName.mockResolvedValue(undefined)
  vi.mocked(useAuth).mockReturnValue({
    session: {
      user: { user_metadata: { display_name: "Alex" } },
    },
  } as never)
  vi.mocked(useGroupOverview).mockReturnValue({
    getMyContacts,
    createPersonalContact,
    removePersonalContact,
    renamePersonalContact,
    setMyDisplayName,
  } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("PersonalContacts", () => {
  it("creates a contact using the email prefix when the name is blank", async () => {
    getMyContacts
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([contact])
    const user = userEvent.setup()
    render(<PersonalContacts />)

    await user.type(
      screen.getByRole("textbox", { name: "E-Mail-Adresse (optional)" }),
      "Nora@Example.com"
    )
    await user.click(screen.getByRole("button", { name: "Kontakt speichern" }))

    await waitFor(() => {
      expect(createPersonalContact).toHaveBeenCalledWith(
        "Nora",
        "nora@example.com"
      )
    })
    expect(await screen.findByText("Nora")).toBeTruthy()
    expect(
      await screen.findByText("Nora wurde deiner Freundesliste hinzugefügt.")
    ).toBeTruthy()
  })

  it("renames a contact and confirms its removal", async () => {
    getMyContacts.mockResolvedValue([contact])
    const user = userEvent.setup()
    render(<PersonalContacts />)

    await screen.findByText("Nora")
    await user.click(
      screen.getByRole("button", { name: "Nora bearbeiten" })
    )
    await user.clear(screen.getByRole("textbox", { name: "Anzeigename" }))
    await user.type(
      screen.getByRole("textbox", { name: "Anzeigename" }),
      "Nora M."
    )
    const saveButtons = screen.getAllByRole("button", {
      name: "Kontakt speichern",
    })
    await user.click(saveButtons[saveButtons.length - 1])

    await waitFor(() => {
      expect(renamePersonalContact).toHaveBeenCalledWith(
        "contact-1",
        "Nora M.",
        "nora@example.com"
      )
    })
    await user.click(
      screen.getByRole("button", {
        name: "Nora aus Freundesliste entfernen",
      })
    )
    await user.click(screen.getByRole("button", { name: "Bestätigen" }))

    await waitFor(() => {
      expect(removePersonalContact).toHaveBeenCalledWith("contact-1")
    })
  })
})
