"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useFormStatus } from "react-dom";
import { formatMoney } from "@/lib/payroll-contract";
import { extraDayWagePresets } from "@/lib/payroll-adjustment-presets";

function AdjustmentSubmit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={disabled || pending}>{pending ? "新增中…" : "新增調整"}</button>;
}

export function PayrollAdjustmentForm({ entryId, idempotencyKey, dailyWageCents, payBasis, disabled, submit }: {
  entryId: string; idempotencyKey: string; dailyWageCents: number | null; payBasis: string | null;
  disabled: boolean; submit: (formData: FormData) => Promise<boolean>;
}) {
  const [kind, setKind] = useState("earning");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [submissionKey, setSubmissionKey] = useState(idempotencyKey);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const hintId = useId();
  const hasPreset = kind === "earning";
  const isExtraDayWage = hasPreset && extraDayWagePresets.includes(name);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !fieldRef.current?.contains(event.target)) {
        setOpen(false); setActive(-1);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  function applyPreset(preset: string) {
    setName(preset);
    setAmount(dailyWageCents === null ? "" : (dailyWageCents / 100).toFixed(0));
    inputRef.current?.focus();
    setOpen(false); setActive(-1);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (hasPreset && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault(); setOpen(true);
      setActive(current => current < 0
        ? event.key === "ArrowDown" ? 0 : extraDayWagePresets.length - 1
        : (current + (event.key === "ArrowDown" ? 1 : -1) + extraDayWagePresets.length) % extraDayWagePresets.length);
    } else if (open && active >= 0 && event.key === "Enter") {
      event.preventDefault(); applyPreset(extraDayWagePresets[active]);
    } else if (event.key === "Escape") {
      event.preventDefault(); setOpen(false); setActive(-1);
    }
  }

  return <form action={async formData => {
    if (await submit(formData)) {
      setName(""); setAmount(""); setNote(""); setOpen(false); setActive(-1);
      setSubmissionKey(crypto.randomUUID());
    }
  }} className="payroll-adjustment-form">
    <input type="hidden" name="entryId" value={entryId}/>
    <input type="hidden" name="idempotencyKey" value={submissionKey}/>
    <select name="kind" aria-label="加扣項類型" disabled={disabled} value={kind} onChange={event => {
      setKind(event.target.value); setOpen(false); setActive(-1);
      if (extraDayWagePresets.includes(name)) { setName(""); setAmount(""); }
    }}><option value="earning">加項</option><option value="deduction">扣項</option></select>
    <div className="payroll-adjustment-name" ref={fieldRef} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
    }}>
      <input ref={inputRef} name="name" placeholder="項目名稱" aria-label="項目名稱" maxLength={40} required autoComplete="off" disabled={disabled}
        role="combobox" aria-autocomplete="list" aria-expanded={hasPreset && open} aria-controls={hasPreset && open ? listId : undefined}
        aria-activedescendant={hasPreset && open && active >= 0 ? `${listId}-preset-${active}` : undefined}
        value={name} onFocus={() => { if (hasPreset) setOpen(true); }} onClick={() => { if (hasPreset) setOpen(true); }}
        onChange={event => {
          setName(event.target.value); setActive(-1);
          if (hasPreset && extraDayWagePresets.includes(event.target.value)) {
            setAmount(dailyWageCents === null ? "" : (dailyWageCents / 100).toFixed(0));
          }
        }} onKeyDown={handleKey}/>
      {hasPreset && open ? <div className="payroll-adjustment-options" role="listbox" id={listId} aria-label="加項常用項目">
        {extraDayWagePresets.map((preset, index) => <button key={preset} type="button" role="option" id={`${listId}-preset-${index}`} tabIndex={-1} aria-selected={active === index}
          onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => applyPreset(preset)}>
          {preset}
        </button>)}
      </div> : null}
    </div>
    <input name="amount" aria-label="金額" type="number" min="1" max="10000000" step="1" placeholder="金額" required disabled={disabled}
      onBlur={() => { if (amount !== "" && Number.isFinite(Number(amount))) setAmount(String(Math.round(Number(amount)))); }}
      value={amount} onChange={event => setAmount(event.target.value)} aria-describedby={isExtraDayWage ? hintId : undefined}/>
    <input name="note" aria-label="備註" placeholder="備註" maxLength={200} disabled={disabled} value={note} onChange={event => setNote(event.target.value)}/>
    <AdjustmentSubmit disabled={disabled}/>
    {isExtraDayWage ? <small className="payroll-adjustment-hint" id={hintId}>{dailyWageCents !== null
      ? `一日工資 ${formatMoney(dailyWageCents)}（本期月薪 ÷ 30，四捨五入至整數元），金額可調整。`
      : payBasis === "hourly" ? "時薪制請依該日正常出勤時數填入加發工資。" : "尚無可用的本期月薪，請手動填寫金額。"}</small> : null}
  </form>;
}
