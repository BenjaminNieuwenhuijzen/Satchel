/** Resultaat van een formulieractie, zoals `useActionState` het teruggeeft. */
export type FormState = {
  /** Algemene foutmelding boven het formulier. */
  error?: string;
  /** Foutmelding per veld, op veldnaam. */
  fieldErrors?: Record<string, string>;
  /** Ingevulde waarden, zodat het formulier na een fout niet leeg is. */
  values?: Record<string, string>;
  /** Bevestiging na een geslaagde actie die op dezelfde pagina blijft. */
  success?: string;
};

export const EMPTY_FORM: FormState = {};
