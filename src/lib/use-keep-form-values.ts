import { useEffect, type RefObject } from "react";

/**
 * O React limpa o formulário depois da ação. Campo de texto controlado por
 * estado sobrevive, mas <select>, caixinha e opção marcada voltam ao valor
 * inicial na tela, diferente do estado. Aqui a limpeza é cancelada.
 */
export function useKeepFormValues(ref: RefObject<HTMLFormElement | null>, enabled = true) {
  useEffect(() => {
    const form = ref.current;
    if (!form || !enabled) return;
    const cancel = (e: Event) => e.preventDefault();
    form.addEventListener("reset", cancel);
    return () => form.removeEventListener("reset", cancel);
  }, [ref, enabled]);
}
