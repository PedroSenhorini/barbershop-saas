"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ActionButton, ActionForm, type FormState } from "@/components/action-form";
import { NativeSelect } from "@/components/native-select";
import { fieldClass } from "@/components/page-ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatMonth } from "@/lib/finance";
import { REGIMES, type RevenueItem } from "@/lib/fiscal";
import { formatCurrency } from "@/lib/format";
import type { FiscalRegime } from "@/lib/supabase/types";
import { formatDayMonth } from "@/lib/time";
import { issueMonthlyNote, issueNote, markNote, saveFiscalSettings, undoIssuedNote, unmarkNote } from "./actions";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * O item muda de lista quando dá certo e o botão some junto, antes de o aviso
 * do próprio botão aparecer: por isso o aviso sai daqui, dentro da ação.
 */
const withToast =
  (action: Action, message: string): Action =>
  async (prev, formData) => {
    const result = await action(prev, formData);
    if (result.ok) toast.success(message);
    return result;
  };

const saveSettings = withToast(saveFiscalSettings, "Salvo!");
const mark = withToast(markNote, "Marcado: está em “Falta emitir”.");
const unmark = withToast(unmarkNote, "Tirado da lista.");
const undo = withToast(undoIssuedNote, "Registro desfeito.");
const issue = withToast(issueNote, "Nota registrada.");
const issueMonthly = withToast(issueMonthlyNote, "Nota do mês registrada.");

export function SettingsForm({
  regime: savedRegime,
  openedMonth,
  openingOptions,
  year,
  priorServices,
  priorProducts,
}: {
  regime: FiscalRegime | null;
  openedMonth: string | null;
  openingOptions: string[];
  year: number;
  /** null = ainda não respondeu. */
  priorServices: number | null;
  priorProducts: number | null;
}) {
  const [regime, setRegime] = useState<FiscalRegime>(savedRegime ?? "mei");
  const [opened, setOpened] = useState(openedMonth ?? "");
  const [services, setServices] = useState(moneyText(priorServices));
  const [products, setProducts] = useState(moneyText(priorProducts));

  return (
    <ActionForm action={saveSettings} successMessage="" keepValues className="space-y-4">
      <input type="hidden" name="year" value={year} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Qual a situação da barbearia?</legend>
        {REGIMES.map((r) => (
          <label
            key={r.value}
            className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 has-checked:border-primary has-checked:bg-primary/5"
          >
            <input
              type="radio"
              name="regime"
              value={r.value}
              checked={regime === r.value}
              onChange={() => setRegime(r.value)}
              className="size-4 shrink-0 accent-primary"
            />
            <span className="min-w-0 text-sm">
              <span className="block font-medium">{r.label}</span>
              <span className="block text-xs text-muted-foreground">{r.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {regime === "mei" && (
        <label className="block space-y-1.5 text-sm">
          <span className="block font-medium">Quando você abriu o MEI?</span>
          <NativeSelect name="openedMonth" value={opened} onChange={(e) => setOpened(e.target.value)}>
            <option value="">Antes de 2026</option>
            {openingOptions.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </NativeSelect>
          <span className="block text-xs text-muted-foreground">No ano em que o MEI abre, o teto é menor.</span>
        </label>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Quanto você faturou em {year} fora do Talco?</legend>
        <p className="text-xs text-muted-foreground">
          O que entrou {regime === "mei" ? "já com o MEI aberto e " : ""}não foi lançado aqui. Se foi tudo pelo Talco, escreva 0.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">
            <span className="block">Serviços</span>
            <input name="priorServices" inputMode="decimal" placeholder="0,00" className={fieldClass} value={services} onChange={(e) => setServices(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="block">Produtos</span>
            <input name="priorProducts" inputMode="decimal" placeholder="0,00" className={fieldClass} value={products} onChange={(e) => setProducts(e.target.value)} />
          </label>
        </div>
      </fieldset>
    </ActionForm>
  );
}

const moneyText = (n: number | null) => (n === null ? "" : n.toFixed(2).replace(".", ","));

/** Pede número e data da nota que o dono acabou de emitir no site do governo. */
export function IssueDialog({
  fields,
  today,
  title,
  monthlyAmount,
}: {
  /** { id } de uma nota marcada, { kind, sourceId } de um serviço ou { month } da nota única. */
  fields: Record<string, string>;
  today: string;
  title: string;
  /** Só na nota única: valor sugerido, que o dono pode corrigir. */
  monthlyAmount?: number;
}) {
  const [number, setNumber] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(moneyText(monthlyAmount ?? null));
  const monthly = monthlyAmount !== undefined;

  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" className="h-9" />}>Já emiti</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <ActionForm action={monthly ? issueMonthly : issue} submitLabel="Registrar nota" successMessage="" submitClassName="w-full">
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {monthly && (
            <label className="block space-y-1 text-sm">
              <span className="block font-medium">Valor da nota</span>
              <input name="amount" inputMode="decimal" required className={fieldClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
          )}
          <label className="block space-y-1 text-sm">
            <span className="block font-medium">Número da nota</span>
            <input name="number" required maxLength={60} autoComplete="off" className={fieldClass} value={number} onChange={(e) => setNumber(e.target.value)} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="block font-medium">Data em que emitiu</span>
            <input name="issuedOn" type="date" required max={today} className={fieldClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function UnmarkButton({ id }: { id: string }) {
  return (
    <ActionButton action={unmark} fields={{ id }} variant="ghost" className="h-9">
      Tirar
    </ActionButton>
  );
}

export function UndoButton({ id }: { id: string }) {
  return (
    <ActionButton
      action={undo}
      fields={{ id }}
      variant="ghost"
      className="h-9"
      confirm="Desfazer este registro no Talco? A nota continua valendo no site do governo; para cancelar, é por lá."
    >
      Desfazer
    </ActionButton>
  );
}

const PAGE = 20;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Serviços do mês sem nota: MEI marca só quem precisa; Simples registra a nota de cada um. */
export function ServiceList({ items, mode, today }: { items: RevenueItem[]; mode: "marcar" | "emitir"; today: string }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const found = items.filter((i) => plain(`${i.customer} ${i.label}`).includes(plain(query.trim())));

  return (
    <div className="space-y-2">
      {items.length > PAGE && (
        <input
          type="search"
          aria-label="Buscar pelo nome do cliente"
          placeholder="Buscar pelo nome do cliente"
          className={fieldClass}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
      )}
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {found.slice(0, shown).map((i) => (
          <li key={`${i.kind}:${i.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate font-medium">{i.customer}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDayMonth(i.date)} · {i.label}
              </p>
            </div>
            <span className="font-medium tabular-nums">{formatCurrency(i.amount)}</span>
            {mode === "emitir" ? (
              <IssueDialog fields={{ kind: i.kind, sourceId: i.id }} today={today} title={`Nota de ${i.customer}`} />
            ) : (
              <div className="flex gap-2">
                <ActionButton action={mark} fields={{ kind: i.kind, sourceId: i.id, reason: "cnpj" }} className="h-9">
                  Tem CNPJ
                </ActionButton>
                <ActionButton action={mark} fields={{ kind: i.kind, sourceId: i.id, reason: "pedido" }} className="h-9">
                  Pediu nota
                </ActionButton>
              </div>
            )}
          </li>
        ))}
        {found.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Ninguém com esse nome neste mês.</li>}
      </ul>
      {found.length > shown && (
        <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setShown(shown + PAGE)}>
          Mostrar mais ({found.length - shown})
        </Button>
      )}
    </div>
  );
}
