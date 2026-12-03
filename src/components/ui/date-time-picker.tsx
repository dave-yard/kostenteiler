import { useEffect, useRef, useState, type PointerEvent } from "react"
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Keyboard,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

interface DateTimePickerProps {
  id: string
  value: string
  onChange: (value: string) => void
}

const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
const outerClockRadius = 42
const innerClockRadius = 23
const innerClockSelectionThreshold = (outerClockRadius + innerClockRadius) / 100
const monthFormat = new Intl.DateTimeFormat("de-DE", {
  month: "long",
  year: "numeric",
})
const dayFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" })

function parseDateTime(value: string) {
  const match =
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{1,2}))?$/.exec(
      value.trim()
    )
  if (!match) return null

  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const hours = Number(match[4] ?? 0)
  const minutes = Number(match[5] ?? 0)
  const date = new Date(year, month - 1, day, hours, minutes)

  if (
    hours > 23 ||
    minutes > 59 ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }

  return date
}

function formatDateTime(date: Date) {
  const pad = (part: number) => String(part).padStart(2, "0")

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function getClockPosition(step: number, steps: number, radius: number) {
  const angle = (step / steps) * Math.PI * 2 - Math.PI / 2
  return {
    left: `${50 + Math.cos(angle) * radius}%`,
    top: `${50 + Math.sin(angle) * radius}%`,
  }
}

export function DateTimePicker({ id, value, onChange }: DateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const [draftDate, setDraftDate] = useState(
    () => parseDateTime(value) ?? new Date()
  )
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(draftDate.getFullYear(), draftDate.getMonth(), 1)
  )
  const [selectingMinutes, setSelectingMinutes] = useState(false)
  const [keyboardMode, setKeyboardMode] = useState(false)
  const [hoursText, setHoursText] = useState("")
  const [minutesText, setMinutesText] = useState("")
  const [keyboardError, setKeyboardError] = useState<string | null>(null)
  const hourInputRef = useRef<HTMLInputElement>(null)
  const activeClockPointer = useRef<number | null>(null)

  const hour = draftDate.getHours()
  const minute = draftDate.getMinutes()
  const clockStep = selectingMinutes ? Math.round(minute / 5) % 12 : hour % 12
  const clockAngle = selectingMinutes ? minute * 6 : clockStep * 30
  const clockRadius =
    !selectingMinutes && hour >= 12 ? innerClockRadius : outerClockRadius
  const firstWeekday =
    (new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay() +
      6) %
    7
  const daysInMonth = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0
  ).getDate()
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1
    return day > 0 && day <= daysInMonth ? day : null
  })

  useEffect(() => {
    if (open && keyboardMode) {
      hourInputRef.current?.focus()
    }
  }, [open, keyboardMode])

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const currentDate = parseDateTime(value) ?? new Date()
      setDraftDate(currentDate)
      setVisibleMonth(
        new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
      )
      setSelectingMinutes(false)
      setKeyboardMode(false)
      setKeyboardError(null)
    }
    setOpen(nextOpen)
  }

  function selectDay(day: number) {
    setDraftDate(
      new Date(
        visibleMonth.getFullYear(),
        visibleMonth.getMonth(),
        day,
        hour,
        minute
      )
    )
  }

  function selectClockPoint(
    event: PointerEvent<HTMLDivElement>,
    finishHourSelection = false
  ): Date | null {
    const bounds = event.currentTarget.getBoundingClientRect()
    if (!bounds.width) return null

    const x = event.clientX - (bounds.left + bounds.width / 2)
    const y = event.clientY - (bounds.top + bounds.height / 2)
    const angle = (Math.atan2(y, x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)
    const step = Math.round(angle / (Math.PI / 6)) % 12
    const nextDate = new Date(draftDate)

    if (selectingMinutes) {
      nextDate.setMinutes(Math.round((angle / (Math.PI * 2)) * 60) % 60)
    } else {
      const radius = Math.hypot(x, y) / (bounds.width / 2)
      nextDate.setHours(step + (radius < innerClockSelectionThreshold ? 12 : 0))
      if (finishHourSelection) setSelectingMinutes(true)
    }

    setDraftDate(nextDate)
    return nextDate
  }

  function handleClockPointerDown(event: PointerEvent<HTMLDivElement>) {
    activeClockPointer.current = event.pointerId
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    selectClockPoint(event)
  }

  function handleClockPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (activeClockPointer.current === event.pointerId) {
      selectClockPoint(event)
    }
  }

  function handleClockPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (activeClockPointer.current !== event.pointerId) return

    const selectedDate = selectClockPoint(event, true)
    activeClockPointer.current = null
    if (typeof event.currentTarget.releasePointerCapture === "function") {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (selectingMinutes && selectedDate) {
      commitDate(selectedDate)
    }
  }

  function commitDate(date: Date) {
    onChange(formatDateTime(date))
    setOpen(false)
  }

  function getKeyboardTime() {
    if (!/^\d{1,2}$/.test(hoursText) || !/^\d{1,2}$/.test(minutesText)) {
      return null
    }

    const nextHour = Number(hoursText)
    const nextMinute = Number(minutesText)
    if (nextHour > 23 || nextMinute > 59) return null

    return { hour: nextHour, minute: nextMinute }
  }

  function handleKeyboardModeChange() {
    if (!keyboardMode) {
      setHoursText(String(hour).padStart(2, "0"))
      setMinutesText(String(minute).padStart(2, "0"))
      setKeyboardError(null)
      setKeyboardMode(true)
      return
    }

    const time = getKeyboardTime()
    if (!time) {
      setKeyboardError("Bitte eine gültige Uhrzeit eingeben.")
      return
    }

    const nextDate = new Date(draftDate)
    nextDate.setHours(time.hour, time.minute)
    setDraftDate(nextDate)
    setKeyboardError(null)
    setKeyboardMode(false)
  }

  function handleConfirm() {
    let dateToSave = draftDate
    if (keyboardMode) {
      const time = getKeyboardTime()
      if (!time) {
        setKeyboardError("Bitte eine gültige Uhrzeit eingeben.")
        return
      }

      dateToSave = new Date(draftDate)
      dateToSave.setHours(time.hour, time.minute)
    }

    commitDate(dateToSave)
  }

  const displayedDate = value || "Datum und Uhrzeit auswählen"

  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={`Datum und Uhrzeit auswählen: ${displayedDate}`}
        className="h-11 w-full justify-between rounded-xl border-border bg-card px-4 text-left text-sm font-normal"
        id={id}
        onClick={() => handleOpenChange(true)}
        type="button"
        variant="outline"
      >
        <span className="truncate">{displayedDate}</span>
        <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
      </Button>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="grid max-h-[90dvh] max-w-sm gap-4 overflow-y-auto p-4">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg font-semibold">
              Datum und Uhrzeit
            </DialogTitle>
            <Button
              aria-label={
                keyboardMode
                  ? "Ziffernblatt anzeigen"
                  : "Uhrzeit per Tastatur eingeben"
              }
              className="size-9"
              onClick={handleKeyboardModeChange}
              type="button"
              variant="ghost"
            >
              {keyboardMode ? (
                <Clock3 aria-hidden="true" className="size-4" />
              ) : (
                <Keyboard aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>

          <section aria-label="Kalender" className="space-y-2">
            <div className="flex items-center justify-between">
              <Button
                aria-label="Vorheriger Monat"
                className="size-8"
                onClick={() =>
                  setVisibleMonth(
                    (month) =>
                      new Date(month.getFullYear(), month.getMonth() - 1, 1)
                  )
                }
                type="button"
                variant="ghost"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Button>
              <h3 className="text-sm font-semibold">
                {monthFormat.format(visibleMonth)}
              </h3>
              <Button
                aria-label="Nächster Monat"
                className="size-8"
                onClick={() =>
                  setVisibleMonth(
                    (month) =>
                      new Date(month.getFullYear(), month.getMonth() + 1, 1)
                  )
                }
                type="button"
                variant="ghost"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <div
              aria-label="Wochentage"
              className="grid grid-cols-7 text-center text-xs text-muted-foreground"
            >
              {weekdays.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>
            <div aria-label="Kalendertage" className="grid grid-cols-7 gap-1">
              {calendarCells.map((day, index) => {
                if (day === null) {
                  return <span aria-hidden="true" key={`empty-${index}`} />
                }

                const isSelected =
                  day === draftDate.getDate() &&
                  visibleMonth.getMonth() === draftDate.getMonth() &&
                  visibleMonth.getFullYear() === draftDate.getFullYear()
                const dateLabel = dayFormat.format(
                  new Date(
                    visibleMonth.getFullYear(),
                    visibleMonth.getMonth(),
                    day
                  )
                )

                return (
                  <Button
                    aria-label={dateLabel}
                    aria-pressed={isSelected}
                    className={`size-9 justify-self-center rounded-full p-0 ${isSelected ? "bg-brand-primary text-white hover:bg-brand-primary-hover" : ""}`}
                    key={day}
                    onClick={() => selectDay(day)}
                    type="button"
                    variant={isSelected ? "default" : "ghost"}
                  >
                    {day}
                  </Button>
                )
              })}
            </div>
          </section>

          <section
            aria-label="Uhrzeit"
            className="space-y-3 rounded-xl bg-muted p-3"
          >
            <div className="flex items-center justify-center gap-1">
              <Button
                aria-label={`Stunde ${String(hour).padStart(2, "0")}`}
                aria-pressed={!selectingMinutes}
                className={`h-12 min-w-16 rounded-lg text-3xl ${!selectingMinutes ? "bg-brand-primary text-white hover:bg-brand-primary-hover" : ""}`}
                onClick={() => setSelectingMinutes(false)}
                type="button"
                variant={!selectingMinutes ? "default" : "ghost"}
              >
                {String(hour).padStart(2, "0")}
              </Button>
              <span className="text-3xl font-semibold">:</span>
              <Button
                aria-label={`Minute ${String(minute).padStart(2, "0")}`}
                aria-pressed={selectingMinutes}
                className={`h-12 min-w-16 rounded-lg text-3xl ${selectingMinutes ? "bg-brand-primary text-white hover:bg-brand-primary-hover" : ""}`}
                onClick={() => setSelectingMinutes(true)}
                type="button"
                variant={selectingMinutes ? "default" : "ghost"}
              >
                {String(minute).padStart(2, "0")}
              </Button>
            </div>

            {keyboardMode ? (
              <div className="flex items-center justify-center gap-2">
                <label className="sr-only" htmlFor="picker-hour">
                  Stunde
                </label>
                <Input
                  autoComplete="off"
                  data-rfignore="true"
                  id="picker-hour"
                  inputMode="numeric"
                  maxLength={2}
                  onChange={(event) =>
                    setHoursText(
                      event.target.value.replace(/\D/g, "").slice(0, 2)
                    )
                  }
                  ref={hourInputRef}
                  value={hoursText}
                />
                <span aria-hidden="true">:</span>
                <label className="sr-only" htmlFor="picker-minute">
                  Minute
                </label>
                <Input
                  autoComplete="off"
                  data-rfignore="true"
                  id="picker-minute"
                  inputMode="numeric"
                  maxLength={2}
                  onChange={(event) =>
                    setMinutesText(
                      event.target.value.replace(/\D/g, "").slice(0, 2)
                    )
                  }
                  value={minutesText}
                />
              </div>
            ) : (
              <div
                aria-label={
                  selectingMinutes ? "Minuten auswählen" : "Stunden auswählen"
                }
                className="relative mx-auto size-60 rounded-full bg-background/70"
                onPointerCancel={() => {
                  activeClockPointer.current = null
                }}
                onPointerDown={handleClockPointerDown}
                onPointerMove={handleClockPointerMove}
                onPointerUp={handleClockPointerUp}
                role="group"
                style={{ touchAction: "none" }}
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-1/2 w-0.5 origin-top rounded-full bg-brand-primary/70"
                  style={{
                    height: `${clockRadius}%`,
                    transform: `translateX(-50%) rotate(${180 + clockAngle}deg)`,
                  }}
                />
                {(selectingMinutes
                  ? Array.from({ length: 12 }, (_, index) => index * 5)
                  : Array.from({ length: 24 }, (_, index) => index)
                ).map((number) => {
                  const step = selectingMinutes ? number / 5 : number % 12
                  const radius =
                    !selectingMinutes && number >= 12
                      ? innerClockRadius
                      : outerClockRadius
                  const isSelected = selectingMinutes
                    ? Math.round(minute / 5) % 12 === step
                    : hour === number

                  return (
                    <Button
                      aria-label={
                        selectingMinutes ? `${number} Minuten` : `${number} Uhr`
                      }
                      aria-pressed={isSelected}
                      className={`absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full p-0 ${isSelected ? "bg-brand-primary text-white hover:bg-brand-primary-hover" : ""}`}
                      key={number}
                      onClick={(event) => {
                        if (event.detail > 0) return

                        const nextDate = new Date(draftDate)
                        if (selectingMinutes) {
                          nextDate.setMinutes(number)
                          commitDate(nextDate)
                        } else {
                          nextDate.setHours(number)
                          setSelectingMinutes(true)
                        }
                        setDraftDate(nextDate)
                      }}
                      style={getClockPosition(step, 12, radius)}
                      type="button"
                      variant={isSelected ? "default" : "ghost"}
                    >
                      {selectingMinutes
                        ? String(number).padStart(2, "0")
                        : number}
                    </Button>
                  )
                })}
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-primary"
                />
              </div>
            )}
            {keyboardError && (
              <p className="text-sm text-danger-text" role="alert">
                {keyboardError}
              </p>
            )}
          </section>

          <div className="flex justify-end gap-2">
            <Button
              onClick={() => setOpen(false)}
              type="button"
              variant="outline"
            >
              Abbrechen
            </Button>
            <Button onClick={handleConfirm} type="button">
              Übernehmen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
