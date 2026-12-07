/** Aparece na hora ao trocar de tela, enquanto os dados chegam do banco. */
export default function Loading() {
  return (
    <div role="status" className="mx-auto w-full max-w-2xl animate-pulse space-y-4 p-4 md:p-6">
      <span className="sr-only">Carregando…</span>
      <div className="h-7 w-40 rounded-md bg-muted" />
      <div className="h-20 rounded-xl bg-muted" />
      <div className="h-20 rounded-xl bg-muted" />
      <div className="h-20 rounded-xl bg-muted" />
    </div>
  );
}
