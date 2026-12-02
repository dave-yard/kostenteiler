import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useGroupOverview } from "@/components/contexts/GroupOverviewContext"
import { GroupInvitation } from "./GroupInvitation"

vi.mock("@/components/contexts/GroupOverviewContext", () => ({
  useGroupOverview: vi.fn(),
}))

const invitation = {
  groupId: "group-1",
  groupName: "WG Beispiel",
  displayName: "Alex",
}

const getGroupInvitation = vi.fn()
const acceptGroupInvitation = vi.fn()
const refreshGroups = vi.fn()

beforeEach(() => {
  getGroupInvitation.mockResolvedValue(invitation)
  acceptGroupInvitation.mockResolvedValue("group-1")
  refreshGroups.mockResolvedValue(undefined)
  vi.mocked(useGroupOverview).mockReturnValue({
    getGroupInvitation,
    acceptGroupInvitation,
    refreshGroups,
  } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("GroupInvitation", () => {
  it("loads and accepts an invitation before continuing", async () => {
    const onAccepted = vi.fn()
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(
      <GroupInvitation
        token="invite-token"
        onAccepted={onAccepted}
        onCancel={onCancel}
      />
    )

    expect(await screen.findByText("WG Beispiel")).toBeTruthy()
    await user.click(
      screen.getByRole("button", { name: "Einladung annehmen" })
    )

    await waitFor(() => {
      expect(acceptGroupInvitation).toHaveBeenCalledWith("invite-token")
      expect(refreshGroups).toHaveBeenCalled()
      expect(onAccepted).toHaveBeenCalled()
    })
    expect(onCancel).not.toHaveBeenCalled()
  })

  it("shows a load error without offering acceptance", async () => {
    getGroupInvitation.mockRejectedValue(new Error("Einladung abgelaufen"))
    render(
      <GroupInvitation
        token="expired-token"
        onAccepted={vi.fn()}
        onCancel={vi.fn()}
      />
    )

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Einladung abgelaufen"
    )
    expect(
      screen.queryByRole("button", { name: "Einladung annehmen" })
    ).toBeNull()
  })
})
