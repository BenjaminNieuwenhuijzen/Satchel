import "server-only";

export type ConvertContext = {
  /** Kopie van het bronbestand: <workDir>/input.<ext>. */
  input: string;
  /** Extensie van de bron en het doel, in canonieke vorm (zie lib/formats). */
  inputExt: string;
  target: string;
  /** Lege werkmap die na de conversie wordt weggegooid. */
  workDir: string;
  /** Naam van het bronbestand zonder extensie, voor documenttitels. */
  title: string;
};

export type ConvertResult = {
  path: string;
  /** Wijkt af van het doelformaat als het resultaat is ingepakt (zip). */
  ext: string;
  /** Achtervoegsel voor de bestandsnaam, bijvoorbeeld "-png" bij een zip met pagina's. */
  suffix?: string;
};
