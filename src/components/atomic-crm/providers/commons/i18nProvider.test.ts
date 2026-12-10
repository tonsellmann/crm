import { afterEach, describe, expect, it, vi } from "vitest";
import { getInitialLocale, i18nProvider } from "./i18nProvider";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("i18nProvider", () => {
  it("registers pt-BR, en and fr locales", () => {
    expect(i18nProvider.getLocales?.()).toEqual([
      { locale: "pt-BR", name: "Português" },
      { locale: "en", name: "English" },
      { locale: "fr", name: "Français" },
    ]);
  });

  it("translates the language key in french", async () => {
    await i18nProvider.changeLocale("fr");

    expect(i18nProvider.translate("crm.language")).toBe("Langue");
  });

  it("falls back to portuguese for unknown locales", async () => {
    await i18nProvider.changeLocale("es");

    expect(i18nProvider.translate("crm.language")).toBe("Idioma");
  });

  it("translates react-admin and crm keys in portuguese", async () => {
    await i18nProvider.changeLocale("pt-BR");

    expect(i18nProvider.translate("ra.action.save")).toBe("Salvar");
    expect(i18nProvider.translate("resources.deals.fields.amount")).toBe(
      "Valor",
    );
  });

  it("uses customized password reset overrides for en and fr", async () => {
    await i18nProvider.changeLocale("en");
    expect(i18nProvider.translate("ra-supabase.auth.password_reset")).toBe(
      "Check your emails for a Reset Password message.",
    );

    await i18nProvider.changeLocale("fr");
    expect(i18nProvider.translate("ra-supabase.auth.password_reset")).toBe(
      "Consultez vos emails pour trouver le message de reinitialisation du mot de passe.",
    );
  });

  it("translates recently added fr crm keys", async () => {
    await i18nProvider.changeLocale("fr");

    expect(i18nProvider.translate("resources.deals.empty.title")).toBe(
      "Aucune affaire trouvée",
    );
  });

  it("always starts in portuguese, whatever the browser language", () => {
    vi.stubGlobal("navigator", {
      language: "en-US",
      languages: ["en-US", "fr-FR"],
    });

    expect(getInitialLocale()).toBe("pt-BR");
  });
});
