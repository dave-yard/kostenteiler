declare global {
  var consoleLogDev: (...args: Parameters<typeof console.log>) => void
}

globalThis.consoleLogDev = (...args) => {
  if (import.meta.env.DEV) {
    console.log(...args)
  }
}

export {}
