// @vitest-environment jsdom
import { createRoot } from "react-dom/client";
import { act } from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DocsDialog, type DocsSnapshot } from "./docs-dialog";
import { Island } from "../stripe/gate";
import { DESIGN_STORAGE_KEY } from "../stripe/theme/types";

const sample = (): DocsSnapshot => ({
  name: "Анна",
  project: "Склад",
  category: "patent",
  busy: false,
  storage: "/Documents/Work Space",
  enabled: true,
  loaded: 1,
  reviewed: 0,
  total: 2,
  templates: [{ key: "patent", title: "Гражданин с патентом" }],
  items: [{
    key: "passport",
    title: "Паспорт — оригинал",
    hint: "Фото оригинала",
    checked: false,
    canReview: false,
    note: "",
    files: [{ id: "f1", name: "passport.pdf", meta: "120 КБ · файл проверен", bad: false }],
  }],
});

describe("stripe documents dialog", () => {
  it("keeps the checklist actions on the existing dialog listeners", async () => {
    const host = window as unknown as Window & { workSpaceContractDocsSnapshot: () => DocsSnapshot };
    host.workSpaceContractDocsSnapshot = sample;
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const root = document.createElement("div");
    document.body.append(root);
    await act(async () => { createRoot(root).render(<DocsDialog />); });
    expect(root.textContent).toContain("Анна · Склад");
    expect(root.textContent).toContain("Загружено 1 из 2");
    expect(root.textContent).toContain("passport.pdf");
    expect(root.querySelector("[data-doc-close]")).not.toBeNull();
    expect(root.querySelector("[data-doc-add='passport']")).not.toBeNull();
    expect(root.querySelector("[data-doc-reveal='f1']")).not.toBeNull();
    expect(root.querySelector("[data-doc-unlink='f1'][data-doc-kind='passport']")).not.toBeNull();
    expect(root.querySelector("[data-doc-category]")).not.toBeNull();
    expect(root.querySelector("[data-doc-reviewed='passport']")).not.toBeNull();
    root.remove();
  });

  it("stays off the classic documents dialog until stripe is chosen", async () => {
    const host = window as unknown as Window & { workSpaceContractDocsSnapshot: () => DocsSnapshot };
    host.workSpaceContractDocsSnapshot = sample;
    localStorage.removeItem(DESIGN_STORAGE_KEY);
    const classic = document.createElement("div");
    document.body.append(classic);
    await act(async () => { createRoot(classic).render(<Island classic={null} stripe={<DocsDialog />} />); });
    expect(classic.textContent).not.toContain("Документы для трудового договора");
    localStorage.setItem(DESIGN_STORAGE_KEY, "stripe");
    const stripe = document.createElement("div");
    document.body.append(stripe);
    await act(async () => { createRoot(stripe).render(<Island classic={null} stripe={<DocsDialog />} />); });
    expect(stripe.textContent).toContain("Паспорт — оригинал");
    classic.remove();
    stripe.remove();
  });

  it("restores the dialog scroll after the list is painted, not before", () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../Resources/documents.js"), "utf8");
    const start = source.indexOf(`body.innerHTML='<div id="ws-docs-root"></div>';`);
    const branch = source.slice(start, source.indexOf("return;", start));
    expect(start).toBeGreaterThan(-1);
    expect(branch.indexOf("window.workSpacePaint?.();")).toBeGreaterThan(-1);
    expect(branch.indexOf("body.scrollTop=scroll;")).toBeGreaterThan(branch.indexOf("window.workSpacePaint?.();"));
  });
});
