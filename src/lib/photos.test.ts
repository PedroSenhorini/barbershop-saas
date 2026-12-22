import { describe, expect, it } from "vitest";
import { fitContain, fitCover, isJpeg, logoBackground, newPhotoPath, photoUrl } from "./photos";

const SHOP = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";

describe("photoUrl", () => {
  const base = "https://x.supabase.co";
  it("monta o endereço público do arquivo", () => {
    expect(photoUrl(`${SHOP}/${FILE}.jpg`, base)).toBe(
      `https://x.supabase.co/storage/v1/object/public/fotos/${SHOP}/${FILE}.jpg`,
    );
  });
  it("sem foto ou com valor estranho não mostra nada", () => {
    expect(photoUrl(null, base)).toBeNull();
    expect(photoUrl("https://site-alheio.com/a.jpg", base)).toBeNull();
    expect(photoUrl(`../${SHOP}/${FILE}.jpg`, base)).toBeNull();
    expect(photoUrl(`${SHOP}/${FILE}.svg`, base)).toBeNull();
  });
  it("o caminho novo é aceito e fica na pasta da barbearia", () => {
    const path = newPhotoPath(SHOP);
    expect(path.startsWith(`${SHOP}/`)).toBe(true);
    expect(photoUrl(path, base)).not.toBeNull();
    expect(newPhotoPath(SHOP)).not.toBe(path);
  });
});

describe("isJpeg", () => {
  it("confere pelos primeiros bytes, não pelo nome", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new TextEncoder().encode("<svg onload=alert(1)>"))).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });
});

describe("enquadramento", () => {
  it("foto de pessoa preenche o quadrado e corta a sobra", () => {
    expect(fitCover(2000, 1000, 500)).toEqual({ x: -250, y: 0, w: 1000, h: 500 });
  });
  it("logo aparece inteira", () => {
    expect(fitContain(2000, 1000, 500)).toEqual({ x: 0, y: 125, w: 500, h: 250 });
  });
});

describe("logoBackground", () => {
  const px = (...p: number[][]) => new Uint8ClampedArray(p.flat());
  it("logo branca com fundo transparente ganha fundo escuro", () => {
    expect(logoBackground(px([255, 255, 255, 255], [0, 0, 0, 0]))).toBe("#111827");
  });
  it("logo escura ganha fundo branco", () => {
    expect(logoBackground(px([10, 10, 10, 255], [0, 0, 0, 0]))).toBe("#ffffff");
  });
  it("imagem toda transparente não quebra", () => {
    expect(logoBackground(px([0, 0, 0, 0]))).toBe("#ffffff");
  });
});
