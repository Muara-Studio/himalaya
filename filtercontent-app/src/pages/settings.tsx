// #/settings: reset the demo, about this demo, which rules are automatic and which are human, and the version.
import { useState } from "react"
import { Info, LinkIcon, ListCheck, Refresh, Settings } from "@/components/icons"
import { Button, DetailList, Dialog, Field, Grid, Input, Notice, PageHead, Panel, Pill, Table, toast } from "@/components/ui"
import { readerUrl, saveReaderUrl, savedReaderUrl, validReaderUrl } from "@/lib/link-reader"
import { PROGRAMME_RULES, resetGuide } from "@/features/guide"
import { setCreatorId } from "@/app/role"
import { gql, queryClient } from "@/gql/client"
import { RULES_ONLY_LINE } from "@/lib/checks"
import { PREFIX } from "@/store/store"
import { SEED_VERSION } from "@/store/seed"
import { version } from "../../package.json"

/** Bytes this demo keeps in localStorage (keys that start with "hcf:"). */
function storedKb() {
  try {
    let bytes = 0
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(PREFIX)) bytes += (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2
    }
    return Math.max(1, Math.round(bytes / 1024))
  } catch { return 0 }
}

export function SettingsPage() {
  const [confirm, setConfirm] = useState(false)
  const [kb, setKb] = useState(storedKb)

  const reset = async () => {
    await gql(`mutation { resetDemo }`)
    resetGuide()
    setCreatorId(null)
    await queryClient.resetQueries()
    setConfirm(false)
    setKb(storedKb())
    toast("Demo reset to the sample data")
  }

  return <>
    <PageHead title="Settings" subtitle="Reset the demo, and read how it works." />
    <div className="hcf-stack">
      <Grid cols={2}>
        <Panel title="Reset demo" icon={Refresh} tour="settings-reset" className="h-full">
          <div className="flex flex-col gap-4 h-full">
            <p className="sec">Every change you made goes back to the sample data: decisions, uploads, videos, samples, tier upgrades and guide progress.</p>
            <div className="mt-auto"><Button variant="primary" icon={Refresh} onClick={() => setConfirm(true)}>Reset demo</Button></div>
          </div>
        </Panel>
        <Panel title="About this demo" icon={Info} className="h-full">
          <DetailList items={[
            ["Runs", "In your browser. There is no server. Network calls: TikTok for a pasted TikTok link's caption and creator, and the link reader when one is set (Advanced, below)."],
            ["Your data", `Stays in this browser (localStorage, about ${kb} KB). Video files are never uploaded.`],
            ["Face tag", "A small face detector (MediaPipe, BlazeFace) runs in this browser. Its files come from this site, not a third party."],
            ["Data", "Sample data. Names, handles, followers and GMV are made up. Totals match the programme plan."],
            ["Built by", "Albarsha, for Himalaya. Desha 17 is the agency. Agency B and Agency C are neutral samples."],
          ]} />
        </Panel>
      </Grid>

      <Panel title="Automatic or human" icon={ListCheck} pad={false} count={PROGRAMME_RULES.length}
        hint={`${RULES_ONLY_LINE} A person makes every decision.`}>
        <Table label="Rules and who applies them" rows={PROGRAMME_RULES} rowKey={(r) => r.rule} columns={[
          { key: "rule", label: "Rule", cell: (r) => <span className="font-medium">{r.rule}</span> },
          { key: "who", label: "Applied by", cell: (r) => r.automatic ? <Pill tone="brand">Automatic</Pill> : <Pill tone="info">Human</Pill> },
          { key: "where", label: "Where", hide: "phone", cell: (r) => <span className="whitespace-nowrap">{r.where}</span> },
          { key: "detail", label: "What it does", hide: "tablet", cell: (r) => <span className="sec">{r.detail}</span> },
        ]} />
      </Panel>

      <LinkReaderSettings />

      <Panel title="Version" icon={Settings}>
        <DetailList items={[
          ["App", `Content Filter demo ${version}`],
          ["Sample data", `Version ${SEED_VERSION}, today is set to 16 December 2026`],
          ["Built", "17 December 2026"],
          ["Made with", "React, TypeScript, GraphQL in the browser, Tabler icons, Inter"],
        ]} />
      </Panel>
    </div>

    <Dialog open={confirm} onClose={() => setConfirm(false)} title="Reset the demo?"
      footer={<><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" onClick={reset}>Reset demo</Button></>}>
      <p className="sec">Every change you made in this browser goes back to the sample data. Nothing leaves your browser.</p>
    </Dialog>
  </>
}

/** Advanced: the link reader URL (17 Dec 2026). Saved in this browser. The build value VITE_LINK_READER_URL is the fallback. */
function LinkReaderSettings() {
  const [value, setValue] = useState(savedReaderUrl)
  const [active, setActive] = useState(readerUrl)
  const bad = !!value.trim() && !validReaderUrl(value.trim())
  const save = (next: string) => { saveReaderUrl(next); setValue(next); setActive(readerUrl()); toast(next ? "Link reader saved" : "Link reader cleared") }
  return <Panel title="Advanced" icon={LinkIcon} tour="settings-advanced">
    <div className="grid gap-3 max-w-[640px]">
      <Field label="Link reader URL" hint="Reads the caption, creator and length from Shopee Video and TikTok short links. Shopee and TikTok do not let a web page read them directly. Leave empty to paste them by hand.">
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://link-reader.example.workers.dev/" inputMode="url" name="link-reader-url" />
      </Field>
      {bad && <Notice tone="warning">Use an address that starts with https:// or http://.</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => save(value.trim())} disabled={bad}>Save</Button>
        {value && <Button variant="ghost" onClick={() => save("")}>Clear</Button>}
        <span className="muted text-xs" data-reader-active={active ? "on" : "off"}>{active ? `In use: ${active}` : "No link reader. Captions from Shopee links are pasted by hand."}</span>
      </div>
    </div>
  </Panel>
}
