// CSV export and import. Exports guard against spreadsheet formulas.

function cell(value: string | number | boolean | null | undefined) {
  const text = value === null || value === undefined ? "" : String(value)
  const safe = typeof value === "string" && /^(?:[\t\r\n]|\s*[=+@-])/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function toCsv(rows: (string | number | boolean | null | undefined)[][]) {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n")
}

export function downloadCsv(filename: string, rows: (string | number | boolean | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob(["﻿", toCsv(rows)], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename.endsWith(".csv") ? filename : filename + ".csv"
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Parses CSV or pasted rows (comma, semicolon or tab). Quoted cells are supported. */
export function parseCsv(text: string): string[][] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return []
  const sep = [",", ";", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0]
  return lines.map((line) => {
    const out: string[] = []
    let cur = "", quoted = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
        else if (ch === '"') quoted = false
        else cur += ch
      } else if (ch === '"') quoted = true
      else if (ch === sep) { out.push(cur.trim()); cur = "" }
      else cur += ch
    }
    out.push(cur.trim())
    return out
  })
}
