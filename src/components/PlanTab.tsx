"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import GanttMini, { Action } from "@/components/GanttMini"

type SortKey = "what" | "who" | "deadline" | "status"

export default function PlanTab({ actions }: { actions: Action[] }) {
  /* ----------------------------- local state ----------------------------- */
  const [acts, setActs]  = useState<Action[]>(actions)
  const [sort, setSort]  = useState<SortKey>("deadline")
  const [dir, setDir]    = useState<1 | -1>(1)
  const [pending, start] = useTransition()
  const [error, setError] = useState("")

  /* ------------------------ helper: format date ------------------------- */
  const fmt = (d: string | Date) =>
    new Date(d).toLocaleDateString("vi-VN", {
      day: "2-digit", month: "2-digit", year: "numeric",
    })

  /* ------------------------------ sorting ------------------------------- */
  const sorted = [...acts].sort((a, b) => {
    const m = dir
    switch (sort) {
      case "what":   return m * a.what.localeCompare(b.what)
      case "who":    return m * (a.who ?? "").localeCompare(b.who ?? "")
      case "status": return m * (Number(a.done) - Number(b.done))
      default:       return m * (new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    }
  })
  const toggleSort = (k: SortKey) => {
    if (k === sort) setDir((dir * -1) as 1 | -1)
    else { setSort(k); setDir(1) }
  }

  /* ------------------------- optimistic toggle -------------------------- */
  const toggleDone = (id: string, cur: boolean) => {
    setActs((prev) => prev.map((a) => (a.id === id ? { ...a, done: !cur } : a)))
    fetch("/api/career/action/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, done: !cur }),
    })
      .then((r) => { if (!r.ok) throw 0 })
      .catch(() => {
        setActs((prev) => prev.map((a) => (a.id === id ? { ...a, done: cur } : a)))
      })
  }

  /* ----------------------------- quick add ------------------------------ */
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)

    const what = (fd.get("what") as string)?.trim()
    const who = (fd.get("who") as string)?.trim()
    const deadline = fd.get("deadline") as string
    if (!what || !deadline) return

    start(async () => {
      try {
        const res = await fetch("/api/career/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ what, who, deadline }),
        })
        if (!res.ok) throw 0
        const { id } = await res.json()

        setActs((prev) => [
          ...prev,
          { id, what, who, deadline, done: false },
        ])

        form.reset()
        form.querySelector<HTMLInputElement>('[name="what"]')?.focus()
        setError("")
      } catch (err) {
        console.error(err)
        setError("Chưa thêm được việc này. Bạn thử lại sau ít phút nhé.")
      }
    })
  }

  /* ------------------------------- UI ----------------------------------- */
  return (
    <div className="space-y-8">
      {!acts.length && (
        <p className="rounded-xl bg-brand-green-soft p-4">
          Chọn một nghề trong <Link href="/profile?step=compare" className="font-semibold underline underline-offset-4">bảng so sánh</Link> để
          tạo sẵn bốn việc cho 30 ngày, hoặc tự thêm việc bên dưới.
        </p>
      )}

      {/* Quick-add form --------------------------------------------------- */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
        <input name="what" aria-label="Việc cần làm" placeholder="Việc cần làm" className="min-w-[160px] flex-1 rounded border p-2" />
        <input name="who"  aria-label="Phần thưởng" placeholder="Phần thưởng (không bắt buộc)" className="min-w-[140px] flex-1 rounded border p-2" />
        <input name="deadline" aria-label="Hạn" type="date" lang="vi" className="rounded border p-2" />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-brand-green px-5 py-2 font-bold text-white hover:bg-brand-green-dark disabled:opacity-50"
        >
          {pending ? "Đang lưu…" : "Thêm"}
        </button>
      </form>
      {error && <p role="alert" className="font-semibold text-red-700">{error}</p>}

      {/* Tasks table ------------------------------------------------------ */}
      <div className="overflow-x-auto">
        <table className="w-full rounded border text-sm">
          <thead className="select-none bg-gray-50">
            <tr className="whitespace-nowrap">
              <Th label="Việc cần làm" sortKey="what" />
              <Th label="Phần thưởng"  sortKey="who" />
              <Th label="Hạn" sortKey="deadline" />
              <Th label="Trạng thái"   sortKey="status" />
            </tr>
          </thead>
          <tbody>
            {sorted.length ? (
              sorted.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="p-2">{a.what}</td>
                  <td className="p-2 text-center">{a.who}</td>
                  <td className="p-2 text-center">{fmt(a.deadline)}</td>
                  <td className="p-2 text-center">
                    <input type="checkbox" aria-label={`Đã xong: ${a.what}`} className="h-5 w-5" checked={a.done} onChange={() => toggleDone(a.id, a.done)} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="p-4 text-center italic text-gray-500">Chưa có hành động nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Progress chart --------------------------------------------------- */}
      <section>
        <GanttMini actions={acts} />
      </section>
    </div>
  )

  /* ---------- small helper ------------ */
  function Th({ label, sortKey }: { label: string; sortKey: SortKey }) {
    return (
      <th className="cursor-pointer p-2" onClick={() => toggleSort(sortKey)}>
        {label}{sort === sortKey && (dir === 1 ? " ▲" : " ▼")}
      </th>
    )
  }
}
