export const c = {
  orange: s => `\x1b[38;5;214m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  purple: s => `\x1b[38;5;141m${s}\x1b[0m`,
  teal: s => `\x1b[38;5;80m${s}\x1b[0m`,
  dim: s => `\x1b[2m${s}\x1b[0m`,
}

export const clear = () => process.stdout.write('\r\x1b[K')

export const summarise = raw => {
  try {
    const a = JSON.parse(raw)
    return a.file_path || a.command || a.pattern || a.query || JSON.stringify(a).slice(0, 80)
  } catch {
    return ''
  }
}
