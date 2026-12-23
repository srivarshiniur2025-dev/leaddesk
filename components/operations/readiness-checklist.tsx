"use client";

import { useState, type FormEvent } from "react";
import { ENVIRONMENT_LABELS, formatIst, Pill } from "@/components/operations/operations-ui";
import { Button } from "@/components/ui/button";
import { recordReadiness } from "@/lib/api-client/operations";
import { cn } from "@/lib/utils/cn";
import { READINESS_STATES, type ReadinessItem, type ReadinessState } from "@/types/operations";

const STATE_LABEL: Record<ReadinessState, string> = {
  not_checked: "Not checked",
  in_progress: "In progress",
  verified: "Verified",
  blocked: "Blocked",
};

const STATE_TONE = { not_checked: "neutral", in_progress: "info", verified: "success", blocked: "danger" } as const;

function RecordForm({ item, onSaved, onCancel }: { item: ReadinessItem; onSaved: () => void; onCancel: () => void }) {
  const [state, setState] = useState<ReadinessState>(item.state);
  const [note, setNote] = useState(item.evidence ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteRequired = state === "verified" || state === "blocked";

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await recordReadiness(item.id, state, note);
    setSaving(false);
    if (result.ok) onSaved();
    else setError(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 rounded-lg bg-ops-alt p-4">
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">State</span>
          <select
            value={state}
            onChange={(event) => setState(event.target.value as ReadinessState)}
            className="w-full cursor-pointer rounded-lg border border-ops-line bg-ops-surface px-3 py-2 text-sm text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-accent"
          >
            {READINESS_STATES.map((value) => (
              <option key={value} value={value}>
                {STATE_LABEL[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">
            What you checked{noteRequired ? "" : " (optional)"}
          </span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={300}
            required={noteRequired}
            placeholder="e.g. Signed in on production with the admin password"
            className="w-full rounded-lg border border-ops-line bg-ops-surface px-3 py-2 text-sm text-ops-ink placeholder:text-ops-muted focus-visible:outline-2 focus-visible:outline-ops-accent"
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-ops-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button type="submit" isLoading={saving} loadingText="Saving…" className="bg-ops-accent px-3.5 py-2 shadow-none hover:bg-ops-accent-hover disabled:hover:bg-ops-accent">
          Save
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function ReadinessChecklist({ items, onChanged }: { items: ReadinessItem[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const verified = items.filter((item) => item.state === "verified").length;
  const percent = items.length === 0 ? 0 : Math.round((verified / items.length) * 100);

  return (
    <section aria-labelledby="readiness" className="mt-10">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="readiness" className="text-lg font-semibold tracking-[-0.01em] text-ops-ink">
            Release readiness
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ops-secondary">
            Automatic items come from recorded system evidence. Manual items are verified only after you check them.
          </p>
        </div>
        <p className="text-sm text-ops-secondary">
          <span className="text-xl font-semibold tabular-nums text-ops-ink">{verified}</span>
          <span className="tabular-nums"> / {items.length}</span> verified
        </p>
      </div>

      <div className="rounded-xl border border-ops-line bg-ops-surface shadow-[0_1px_2px_rgba(23,26,31,0.04)]">
        <div className="px-5 pt-5 sm:px-6">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={verified}
            aria-label="Readiness items verified"
            className="h-1.5 overflow-hidden rounded-full bg-ops-alt ring-1 ring-inset ring-ops-line"
          >
            <div className="h-full rounded-full bg-ops-success transition-[width] duration-150" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <ul className="mt-2 divide-y divide-ops-line px-5 sm:px-6">
          {items.map((item) => (
            <li key={item.id} className="py-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-ops-ink">{item.label}</p>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.06em]",
                        item.source === "automatic" ? "bg-ops-info-bg text-ops-info" : "bg-ops-alt text-ops-secondary ring-1 ring-inset ring-ops-line",
                      )}
                    >
                      {item.source === "automatic" ? "Automatic" : "Manual"}
                    </span>
                  </div>
                  {item.evidence && <p className="mt-1 text-sm leading-relaxed text-ops-secondary">{item.evidence}</p>}
                  {item.updatedAt && (
                    <p className="mt-0.5 text-xs tabular-nums text-ops-muted">
                      {formatIst(item.updatedAt)}
                      {item.recordedIn && ` · recorded in ${ENVIRONMENT_LABELS[item.recordedIn]}`}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Pill tone={STATE_TONE[item.state]}>{STATE_LABEL[item.state]}</Pill>
                  {item.source === "manual" && editing !== item.id && (
                    <button
                      type="button"
                      onClick={() => setEditing(item.id)}
                      className="cursor-pointer rounded-lg px-2 py-1 text-sm font-medium text-ops-accent hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent"
                    >
                      Record
                      <span className="sr-only"> check for {item.label}</span>
                    </button>
                  )}
                </div>
              </div>
              {editing === item.id && (
                <RecordForm
                  item={item}
                  onCancel={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    onChanged();
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
