import { describe, expect, it } from "vitest"
import { getActionErrorMessage } from "./errorMessage"

describe("getActionErrorMessage", () => {
  it("übersetzt bekannte Datenbankmeldungen", () => {
    expect(
      getActionErrorMessage({
        message: "Items can only be changed on open expense lists.",
      })
    ).toBe("Positionen können nur bei offenen Ausgabenlisten geändert werden.")
  })

  it("übersetzt neue Aufteilungsfehler", () => {
    expect(
      getActionErrorMessage({
        message: "Percentage shares must total exactly 100 percent.",
      })
    ).toBe("Die Prozentanteile müssen zusammen genau 100 % ergeben.")
  })

  it("übersetzt den RPC-Fehler für Unterpositionen über der Bon-Summe", () => {
    expect(
      getActionErrorMessage(
        new Error("Receipt sub-items exceed the receipt total.")
      )
    ).toBe("Die Unterpositionen übersteigen die Bon-Summe.")
  })

  it("übersetzt technische Fehler der Belegverarbeitung", () => {
    expect(
      getActionErrorMessage(
        new Error("Edge Function returned a non-2xx status code")
      )
    ).toBe(
      "Das Kontingent für die automatische Belegerkennung ist aktuell ausgeschöpft. Bitte warte einige Minuten, bevor du es erneut versuchst."
    )
  })

  it("weist auf einen unvollständigen Vorgang hin, wenn der Bon bereits angelegt wurde", () => {
    expect(
      getActionErrorMessage(
        new Error(
          "Bon abc wurde angelegt, aber der Vorgang wurde nicht vollständig abgeschlossen: Edge Function returned a non-2xx status code"
        )
      )
    ).toBe(
      "Der Bon wurde bereits angelegt, aber die Belegverarbeitung konnte nicht abgeschlossen werden. Bitte prüfe den Bon in der Ausgabenliste, bevor du erneut scannst."
    )
  })

  it("übersetzt typische Fehler bei Übertragungen", () => {
    expect(
      getActionErrorMessage(
        new Error("Source and target expense lists must be open.")
      )
    ).toBe("Übertragen ist nur zwischen offenen Listen möglich.")
    expect(
      getActionErrorMessage(
        new Error("This item has already been transferred.")
      )
    ).toBe("Diese Position wurde bereits übertragen.")
    expect(
      getActionErrorMessage(new Error("Receipt is not fully itemized."))
    ).toBe(
      "Der Bon muss vollständig aufgeschlüsselt sein, bevor er übertragen werden kann."
    )
  })

  it("lässt unbekannte Meldungen unverändert durch", () => {
    expect(getActionErrorMessage(new Error("Verbindung fehlgeschlagen"))).toBe(
      "Verbindung fehlgeschlagen"
    )
  })

  it("nutzt einen Standardtext ohne lesbare Meldung", () => {
    expect(getActionErrorMessage(null)).toBe(
      "Die Aktion konnte nicht ausgeführt werden."
    )
  })
})
