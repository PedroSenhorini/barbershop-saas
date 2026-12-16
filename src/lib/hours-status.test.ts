import { describe, expect, it } from "vitest";
import { DEFAULT_WEEKLY_HOURS, openStatus, weekSchedule } from "@/lib/hours";
import { zonedDateTime } from "@/lib/time";
import type { WeeklyHours } from "@/lib/supabase/types";

const SP = "America/Sao_Paulo";
// 16/12/2026 é quarta-feira; 19/12 sábado; 20/12 domingo; 21/12 segunda.
const at = (date: string, time: string) => zonedDateTime(date, time, SP).getTime();

describe("openStatus", () => {
  it("aberto: diz até que horas", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-16", "15:00"))).toEqual({
      open: true,
      text: "Aberto agora · fecha às 19:00",
    });
  });

  it("antes de abrir: abre hoje", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-16", "08:00"))).toEqual({
      open: false,
      text: "Fechado · abre hoje às 09:00",
    });
  });

  it("depois de fechar: abre amanhã", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-16", "20:00")).text).toBe("Fechado · abre amanhã às 09:00");
  });

  it("fecha em 19:00 em ponto (o fim não é aberto)", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-16", "19:00")).open).toBe(false);
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-16", "09:00")).open).toBe(true);
  });

  it("sábado à noite, com domingo fechado: próximo dia aberto é segunda", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-19", "18:00")).text).toBe("Fechado · abre segunda às 09:00");
  });

  it("domingo fechado: abre amanhã (segunda)", () => {
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, at("2026-12-20", "12:00")).text).toBe("Fechado · abre amanhã às 09:00");
  });

  it("intervalo de almoço", () => {
    const lunch: WeeklyHours = DEFAULT_WEEKLY_HOURS.map((d) => (d ? { ...d, breakStart: "12:00", breakEnd: "13:00" } : d));
    expect(openStatus(lunch, SP, at("2026-12-16", "12:30"))).toEqual({ open: false, text: "Intervalo · volta às 13:00" });
    expect(openStatus(lunch, SP, at("2026-12-16", "13:00")).open).toBe(true);
    expect(openStatus(lunch, SP, at("2026-12-16", "11:59")).open).toBe(true);
  });

  it("usa o fuso da barbearia, não o do servidor (virada de dia em UTC)", () => {
    // O mesmo instante: 22:30 de quarta em São Paulo é 01:30 de quinta em UTC.
    const instant = at("2026-12-16", "22:30");
    expect(openStatus(DEFAULT_WEEKLY_HOURS, SP, instant).text).toBe("Fechado · abre amanhã às 09:00");
    expect(openStatus(DEFAULT_WEEKLY_HOURS, "UTC", instant).text).toBe("Fechado · abre hoje às 09:00");
  });

  it("semana toda fechada", () => {
    expect(openStatus(Array(7).fill(null), SP, at("2026-12-16", "10:00"))).toEqual({ open: false, text: "Fechado" });
  });
});

describe("weekSchedule", () => {
  it("segunda primeiro, domingo por último, e marca o dia de hoje", () => {
    const week = weekSchedule(DEFAULT_WEEKLY_HOURS, "2026-12-16");
    expect(week.map((l) => l.name)).toEqual(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]);
    expect(week.filter((l) => l.today).map((l) => l.name)).toEqual(["Quarta"]);
    expect(week[0].text).toBe("09:00–19:00");
    expect(week[5].text).toBe("09:00–17:00");
    expect(week[6].text).toBe("Fechado");
  });

  it("mostra o almoço", () => {
    const lunch: WeeklyHours = DEFAULT_WEEKLY_HOURS.map((d) => (d ? { ...d, breakStart: "12:00", breakEnd: "13:00" } : d));
    const monday = weekSchedule(lunch, "2026-12-16")[0];
    expect(monday.text).toBe("09:00–19:00");
    expect(monday.lunch).toBe("almoço 12:00–13:00");
    // Domingo fechado não tem almoço.
    expect(weekSchedule(lunch, "2026-12-16")[6].lunch).toBeNull();
  });
});
