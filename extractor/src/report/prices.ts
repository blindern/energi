import { Temporal } from "@js-temporal/polyfill";
import * as R from "ramda";
import type { Data } from "../service/data-store.ts";
import { roundTwoDec, zeroForNaN } from "./helpers.ts";
import {
  dateHourIndexer,
  type IndexedData,
  yearMonthIndexer,
} from "./indexed-data.ts";

interface PriceConfigItem {
  mva: 0 | 0.25;
}

export const pricesConfig = {
  variableByKwh: {
    "Administrativt påslag": { mva: 0.25 },
    Forbruksavgift: { mva: 0.25 },
    Kraft: { mva: 0.25 },
    Nettleie: { mva: 0.25 },
    "Nettleie: Elavgift": { mva: 0.25 },
    "Nettleie: Energiledd": { mva: 0.25 },
    "Nettleie: Energifondet": { mva: 0.25 },
    "Nettleie: Forbruksavgift": { mva: 0.25 },
    Rabatt: { mva: 0.25 },
    "Strøm: Finansielt resultat": { mva: 0 },
    "Strøm: Kraft": { mva: 0.25 },
    "Strøm: Påslag": { mva: 0.25 },
    "Diverse: Nettleiehåndtering": { mva: 0.25 },
    Strømstøtte: { mva: 0 },
    Norgespris: { mva: 0 },
    "Unsupported price model": { mva: 0 },
  },
  static: {
    Fastledd: { mva: 0.25 },
    "Nettleie: Aktiv effekt": { mva: 0.25 },
    "Nettleie: Effekt": { mva: 0.25 },
    "Nettleie: Effektledd": { mva: 0.25 },
    "Nettleie: Energifondet fastavgift": { mva: 0.25 },
    "Nettleie: Enova påslag": { mva: 0.25 },
    "Nettleie: Fastledd lavspent Næring": { mva: 0.25 },
    "Nettleie: Fastledd": { mva: 0.25 },
    "Strøm: Fastbeløp": { mva: 0.25 },
    "Unsupported price model": { mva: 0 },
  },
} satisfies Record<string, Record<string, PriceConfigItem>>;

export interface UsagePrice {
  usageKwh: number;
  variableByKwh: Partial<
    Record<keyof typeof pricesConfig.variableByKwh, number>
  >;
  static: Partial<Record<keyof typeof pricesConfig.static, number>>;
}

// Fra og med april 2024 er denne fast 50 kr måned og ikke 600 i året delt på antall dager,
// så det er bittelitt avrundingsfeil forbundet med det.
// Sist fakturert for perioden november 2024.
export const stroemFastbeloepAar = 600 * 1.25;

// https://www.elvia.no/nettleie/alt-om-nettleiepriser/store-bedrifter-over-100-000-kwh/
const nettFastleddMaanedByMonth: Record<string, number | undefined> = {
  "2022-01": 340 * 1.25, // From invoice.
  "2022-02": 340 * 1.25, // From invoice.
  "2022-03": 340 * 1.25, // From invoice.
  "2022-04": 340 * 1.25, // From invoice.
  "2022-05": 340 * 1.25, // From invoice.
  "2022-06": 340 * 1.25, // From invoice.
  "2022-07": 340 * 1.25, // From invoice.
  "2022-08": 340 * 1.25, // From invoice.
  "2022-09": 340 * 1.25, // From invoice.
  "2022-10": 340 * 1.25, // From invoice.
  "2022-11": 340 * 1.25, // From invoice.
  "2022-12": 340 * 1.25, // From invoice.
  "2023-01": 340 * 1.25, // From invoice.
  "2023-02": 500 * 1.25, // From invoice.
  "2023-03": 500 * 1.25, // From invoice.
  // Fra april så er "Energifondet fastavgift" / "Enova påslag" egen linje.
  "2023-04": 433.33 * 1.25, // From invoice.
  "2023-05": 433.33 * 1.25, // From invoice.
  "2023-06": 433.33 * 1.25, // From invoice.
  "2023-07": 433.33 * 1.25, // From invoice.
  "2023-08": 433.33 * 1.25, // From invoice.
  "2023-09": 433.33 * 1.25, // From invoice.
  "2023-10": 433.33 * 1.25, // From invoice.
  "2023-11": 433.33 * 1.25, // From invoice.
  "2023-12": 433.33 * 1.25, // From invoice.
  "2024-01": 433.33 * 1.25, // From invoice.
  "2024-02": 433.33 * 1.25, // From invoice.
  "2024-03": 433.33 * 1.25, // From invoice.
  "2024-04": 433.33 * 1.25, // From invoice.
  "2024-05": 433.33 * 1.25, // From invoice.
  "2024-06": 433.33 * 1.25, // From invoice.
  "2024-07": 433.33 * 1.25, // From invoice.
  "2024-08": 433.33 * 1.25, // From invoice.
  "2024-09": 433.33 * 1.25, // From invoice.
  "2024-10": 433.33 * 1.25, // From invoice.
  "2024-11": 433.33 * 1.25, // From invoice.
  "2024-12": 433.33 * 1.25, // From invoice.
  "2025-01": 433.33 * 1.25, // From invoice.
  "2025-02": 433.33 * 1.25, // From invoice.
  "2025-03": 433.33 * 1.25, // From invoice.
  "2025-04": 433.33 * 1.25, // From invoice.
  "2025-05": 433.33 * 1.25, // From invoice.
  "2025-06": 433.33 * 1.25, // From invoice.
  "2025-07": 433.33 * 1.25, // From invoice.
  "2025-08": 433.33 * 1.25, // From invoice.
  "2025-09": 433.33 * 1.25, // From invoice.
  "2025-10": 433.33 * 1.25, // From invoice.
  "2025-11": 433.33 * 1.25, // From invoice.
  "2025-12": 433.33 * 1.25, // From invoice.
  "2026-01": 433.33 * 1.25, // From invoice.
  "2026-02": 433.33 * 1.25, // From invoice.
  "2026-03": 433.33 * 1.25, // From invoice.
  "2026-04": 433.33 * 1.25, // From invoice.
  "2026-05": 433.33 * 1.25, // From invoice.
  "2026-06": 433.33 * 1.25, // From invoice.
  "2026-07": 433.33 * 1.25, // From invoice.
  "2026-08": 433.33 * 1.25, // From invoice.
  "2026-09": 433.33 * 1.25, // From invoice.
  "2026-10": 433.33 * 1.25, // Assumption.
  "2026-11": 433.33 * 1.25, // Assumption.
  "2026-12": 433.33 * 1.25, // Assumption.
  // 515 kr/mnd inkl. Enova-påslag (800 kr/år).
  // https://www.elvia.no/siteassets/dokumenter/priser/2027/tariffblad-3_0-stor-naring-effekt-lavspent-2027.pdf
  "2027-01": 448.33 * 1.25,
  "2027-02": 448.33 * 1.25,
  "2027-03": 448.33 * 1.25,
  "2027-04": 448.33 * 1.25,
  "2027-05": 448.33 * 1.25,
  "2027-06": 448.33 * 1.25,
  "2027-07": 448.33 * 1.25,
  "2027-08": 448.33 * 1.25,
  "2027-09": 448.33 * 1.25,
  "2027-10": 448.33 * 1.25,
  "2027-11": 448.33 * 1.25,
  "2027-12": 448.33 * 1.25,
};

// https://www.celsio.no/fjernvarme-og-kjoling/
const fjernvarmeAdministativtPaaslagPerKwh = 0.035 * 1.25;
const fjernvarmeNettleiePerKwhByMonth: Record<string, number | undefined> = {
  "2022-01": 0.2315 * 1.25,
  "2022-02": 0.2315 * 1.25,
  "2022-03": 0.2315 * 1.25,
  "2022-04": 0.2315 * 1.25,
  "2022-05": 0.2315 * 1.25,
  "2022-06": 0.2315 * 1.25,
  "2022-07": 0.2315 * 1.25,
  "2022-08": 0.2315 * 1.25,
  "2022-09": 0.2315 * 1.25,
  "2022-10": 0.2315 * 1.25,
  "2022-11": 0.2315 * 1.25,
  "2022-12": 0.2315 * 1.25,
  "2023-01": 0.2315 * 1.25,
  "2023-02": 0.2315 * 1.25,
  "2023-03": 0.2315 * 1.25,
  "2023-04": 0.2315 * 1.25,
  "2023-05": 0.2315 * 1.25,
  "2023-06": 0.2315 * 1.25,
  "2023-07": 0.2315 * 1.25,
  "2023-08": 0.2315 * 1.25,
  "2023-09": 0.2315 * 1.25,
  // https://celsio.no/fjernvarme/prisjustering-fra-1-oktober
  "2023-10": 0.2569 * 1.25,
  "2023-11": 0.2569 * 1.25,
  "2023-12": 0.2569 * 1.25,
  // Fant ikke info når endringen fra januar skjedde, men regnet
  // meg frem til at det skjedde da.
  "2024-01": 0.2609 * 1.25,
  "2024-02": 0.2609 * 1.25,
  "2024-03": 0.2609 * 1.25,
  "2024-04": 0.2609 * 1.25,
  "2024-05": 0.2609 * 1.25,
  "2024-06": 0.2609 * 1.25,
  "2024-07": 0.2609 * 1.25,
  "2024-08": 0.2609 * 1.25,
  "2024-09": 0.2609 * 1.25,
  "2024-10": 0.2609 * 1.25,
  "2024-11": 0.2609 * 1.25,
  "2024-12": 0.2609 * 1.25,
  // https://www.hafslund.no/no/produkter-og-tjenester/fjernvarme/priser-fjernvarme/prismodell-for-fjernvarme-i-borettslag-og-sameier
  "2025-01": 0.269 * 1.25,
  "2025-02": 0.269 * 1.25,
  "2025-03": 0.269 * 1.25,
  "2025-04": 0.269 * 1.25,
  "2025-05": 0.269 * 1.25,
  "2025-06": 0.269 * 1.25,
  "2025-07": 0.269 * 1.25,
  "2025-08": 0.269 * 1.25,
  "2025-09": 0.269 * 1.25,
  "2025-10": 0.269 * 1.25,
  "2025-11": 0.269 * 1.25,
  "2025-12": 0.269 * 1.25,
  // https://www.hafslund.no/no/produkter-og-tjenester/fjernvarme/priser-fjernvarme/prismodell-for-fjernvarme-i-borettslag-og-sameier
  // > Nettleie for 2026 er fastsatt til 27,73 øre/kWh
  // > Alle priser eks. mva.
  "2026-01": 0.2773 * 1.25,
  "2026-02": 0.2773 * 1.25,
  "2026-03": 0.2773 * 1.25,
  "2026-04": 0.2773 * 1.25,
  "2026-05": 0.2773 * 1.25,
  "2026-06": 0.2773 * 1.25,
  "2026-07": 0.2773 * 1.25,
  "2026-08": 0.2773 * 1.25,
  "2026-09": 0.2773 * 1.25,
  "2026-10": 0.2773 * 1.25,
  "2026-11": 0.2773 * 1.25,
  "2026-12": 0.2773 * 1.25,
  // Sats for 2027 er ikke publisert per 2027-01-01. Bruker 2026-satsen.
  "2027-01": 0.2773 * 1.25, // Assumption.
  "2027-02": 0.2773 * 1.25, // Assumption.
  "2027-03": 0.2773 * 1.25, // Assumption.
  "2027-04": 0.2773 * 1.25, // Assumption.
  "2027-05": 0.2773 * 1.25, // Assumption.
  "2027-06": 0.2773 * 1.25, // Assumption.
  "2027-07": 0.2773 * 1.25, // Assumption.
  "2027-08": 0.2773 * 1.25, // Assumption.
  "2027-09": 0.2773 * 1.25, // Assumption.
  "2027-10": 0.2773 * 1.25, // Assumption.
  "2027-11": 0.2773 * 1.25, // Assumption.
  "2027-12": 0.2773 * 1.25, // Assumption.
};

export function fjernvarmeRabatt(
  month: Temporal.PlainYearMonth,
  spotpriceMonth: number,
  priceSupport: number,
) {
  const monthStr = month.toString();
  const cutoff2022 = "2022-11";
  const cutoff2023 = "2023-11";
  const cutoff2024 = "2024-01";
  const cutoff2025 = "2025-11";
  const priceWithSupport = spotpriceMonth - priceSupport;

  if (monthStr < cutoff2022) {
    return -priceWithSupport * 0.05;
  } else if (monthStr < cutoff2023) {
    // 5 % for 0-90 øre (eks mva)
    // 30 % for 90-250 øre (eks mva)
    // 60 % fra 250 øre (eks mva)

    const threshold1 = 0.9 * 1.25;
    const threshold2 = 2.5 * 1.25;

    const step1 = -Math.min(threshold1, priceWithSupport) * 0.05;
    const step2 =
      -Math.max(0, Math.min(threshold2, priceWithSupport) - threshold1) * 0.3;
    const step3 = -Math.max(0, priceWithSupport - threshold2) * 0.6;

    return step1 + step2 + step3;
  } else if (monthStr < cutoff2024) {
    // Fra nettsiden:
    // 1. november 2022 innførte vi i tillegg en ny trinnvis rabattordning for at du skal ha større forutsigbarhet i en tid med svært varierende energipriser. Stiger prisen, stiger også rabattsatsen.
    // Rabattsatsene gjelder etter at fjernvarmestøtten er trukket fra. Ordningen varer ut 2023.
    // Per 2024-05-31 står det at det fortsatt er rabatt på 5 % >50 øre.

    // https://celsio.no/fjernvarme/prisjustering-fra-1-oktober
    // 0 % for 0-50 øre (eks mva)
    // 5 % for 50-90 øre (eks mva)
    // 30 % for 90-250 øre (eks mva)
    // 60 % fra 250 øre (eks mva)

    const threshold0 = 0.5 * 1.25;
    const threshold1 = 0.9 * 1.25;
    const threshold2 = 2.5 * 1.25;

    const step1 =
      -Math.max(0, Math.min(threshold1, priceWithSupport) - threshold0) * 0.05;
    const step2 =
      -Math.max(0, Math.min(threshold2, priceWithSupport) - threshold1) * 0.3;
    const step3 = -Math.max(0, priceWithSupport - threshold2) * 0.6;

    return step1 + step2 + step3;
  } else if (monthStr < cutoff2025) {
    // 2024-05-31: https://celsio.no/fjernvarme/rabatt-pa-fjernvarme
    // 0 % for 0-50 øre (eks mva)
    // 5 % for 50- øre (eks mva)

    const threshold = 0.5 * 1.25;
    const step = -Math.max(0, priceWithSupport - threshold) * 0.05;

    return step;
  } else {
    // 2025-12-02: https://www.hafslund.no/no/produkter-og-tjenester/fjernvarme/endring-i-prismodellen-fra-1-november
    // 5 % => 5.25 %, cap at strømstøtte threshold, based on spotprice (not after strømstøtte)

    const threshold1 = 0.5 * 1.25;
    const threshold2 = getPriceSupportThreshold(monthStr) * 1.25;
    const step =
      -Math.max(0, Math.min(threshold2, spotpriceMonth) - threshold1) * 0.0525;

    return step;
  }
}

// øre/kWh lest fra faktura.
// Har ikke klart å regne meg frem til modellen bak dette tallet.
// Ofte er dette rundt 10 % ekstra utover spotprisen.
// Vi får ikke helt samme tall til slutt fordi vi beregner time-for-time,
// men dette gir i det minste et mye nærmere tall.
export const stroemKraftMonthlyAverage: Record<string, number | undefined> = {
  "2022-01": 1.4787 * 1.25,
  "2022-02": 1.267 * 1.25,
  "2022-03": 1.9414 * 1.25,
  "2022-04": 1.8068 * 1.25,
  "2022-05": 1.7191 * 1.25,
  "2022-06": 1.5684 * 1.25,
  "2022-07": 1.7358 * 1.25,
  "2022-08": 3.5868 * 1.25,
  "2022-09": 3.7164 * 1.25,
  "2022-10": 1.4163 * 1.25,
  "2022-11": 1.2457 * 1.25,
  "2022-12": 2.9962 * 1.25,
  "2023-01": 1.3578 * 1.25,
  "2023-02": 1.2154 * 1.25,
  "2023-03": 1.1863 * 1.25,
  "2023-04": 1.1614 * 1.25,
  "2023-05": 0.8342 * 1.25,
  "2023-06": 0.7781 * 1.25,
  "2023-07": 0.4098 * 1.25,
  "2023-08": 0.2467 * 1.25,
  "2023-09": 0.0538 * 1.25,
  "2023-10": 0.5151 * 1.25,
  "2023-11": 1.1387 * 1.25,
  "2023-12": 1.0759 * 1.25,
  "2024-01": 1.0017 * 1.25,
  "2024-02": 0.7345 * 1.25,
  "2024-03": 0.7384 * 1.25,
  "2024-04": 0.6582 * 1.25,
  "2024-05": 0.4177 * 1.25,
  "2024-06": 0.4356 * 1.25,
  "2024-07": 0.3285 * 1.25,
  "2024-08": 0.166 * 1.25,
  "2024-09": 0.2692 * 1.25,
  "2024-10": 0.458 * 1.25,
  "2024-11": 0.6346 * 1.25,
  "2024-12": 0.7898 * 1.25,
  // Fra og med 2025 regnes dette annerledes nedenfor.
};

// Pris på strømfaktura for strøm inkludert påslag.
// Beløp er eks mva (og uten nettleie og diverse).
export const stroemFakturaPriceByMonthByMeterName: Record<
  string,
  Record<string, number>
> = {
  // "Gamle BS"
  "707057500051982349": {
    "2025-01": 52518.84 * 1.25,
    "2025-02": 54948.34 * 1.25,
    "2025-03": 40708.39 * 1.25,
    "2025-04": 31230.35 * 1.25,
    "2025-05": 37914.54 * 1.25,
    "2025-06": 29303.5 * 1.25,
    "2025-07": 19567.62 * 1.25,
    "2025-08": 31196.92 * 1.25,
    "2025-09": 28096.61 * 1.25,
    "2025-10": 34894.03 * 1.25,
    "2025-11": 45802.92 * 1.25,
    "2025-12": 38572.57 * 1.25,
    "2026-01": 57955.85 * 1.25,
    "2026-02": 54105.95 * 1.25,
    "2026-03": 60876.33 * 1.25,
    "2026-04": 48837.49 * 1.25,
    "2026-05": 47243.93 * 1.25,
    "2026-06": 32966.28 * 1.25,
    "2026-07": 36612.58 * 1.25,
    "2026-08": 50702.51 * 1.25,
    "2026-09": 49390.99 * 1.25,
  },
  // Nordfløy
  "707057500058091327": {
    "2025-06": 1, // Part of 2025-07.
    "2025-07": 2152.35 * 1.25,
    "2025-08": 4338.75 * 1.25,
    "2025-09": 6655.18 * 1.25,
    "2025-10": 8888.52 * 1.25,
    "2025-11": 11244.36 * 1.25,
    "2025-12": 9944.16 * 1.25,
    "2026-01": 14455.04 * 1.25,
    "2026-02": 13166.61 * 1.25,
    "2026-03": 15936.71 * 1.25,
    "2026-04": 12972.46 * 1.25,
    "2026-05": 12547.5 * 1.25,
    "2026-06": 10123.54 * 1.25,
    "2026-07": 11900.52 * 1.25,
    "2026-08": 15254.5 * 1.25,
    "2026-09": 14027.12 * 1.25,
  },
};

export const stroemKraftMonthlyDefaultFactor = 1.1;

// Uten MVA.
export const finansieltResultatPerKwhActualByMonth: Record<
  string,
  number | undefined
> = {
  "2022-01": -0.2187, // From invoice.
  "2022-02": -0.1847, // From invoice.
  "2022-03": -0.5855, // From invoice.
  "2022-04": -0.3521, // From invoice.
  "2022-05": -0.3289, // From invoice.
  "2022-06": -0.2549, // From invoice.
  "2022-07": -0.2177, // From invoice.
  "2022-08": -0.7912, // From invoice.
  "2022-09": -0.6712, // From invoice.
  "2022-10": 0.3261, // From invoice.
  "2022-11": 0.436, // From invoice.
  "2022-12": -0.4264, // From invoice.
  "2023-01": 0.7715, // From invoice.
  "2023-02": 0.9217, // From invoice.
  "2023-03": 0.9546, // From invoice.
  "2023-04": 0.0577, // From invoice.
  "2023-05": 0.2458, // From invoice.
  "2023-06": 0.2832, // From invoice.
  "2023-07": 0.3658, // From invoice.
  "2023-08": 0.383, // From invoice.
  "2023-09": 0.4694, // From invoice.
  "2023-10": 0.5772, // From invoice.
  "2023-11": 0.04, // From invoice.
  "2023-12": 0.0682, // From invoice.
  "2024-01": 0.0715, // From invoice.
  "2024-02": 0.2209, // From invoice.
  "2024-03": 0.1848, // From invoice.
  "2024-04": -0.0316, // From invoice.
  "2024-05": 0.0869, // From invoice.
  "2024-06": 0.0755, // From invoice.
  "2024-07": 0.1129, // From invoice.
  "2024-08": 0.1691, // From invoice.
  "2024-09": 0.1281, // From invoice.
  "2024-10": 0.2856, // From invoice.
  "2024-11": 0.1131, // From invoice.
  "2024-12": 0.1602, // From invoice.
  // Ikke noe finansielt resultat fra og med 2025 - endret strømavtale.
};

// https://www.elvia.no/nettleie/alt-om-nettleiepriser/store-bedrifter-over-100-000-kwh/
export const energileddPerKwhByMonth: Record<string, number | undefined> = {
  "2022-01": 0.07 * 1.25,
  "2022-02": 0.07 * 1.25,
  "2022-03": 0.07 * 1.25,
  "2022-04": 0.039 * 1.25,
  "2022-05": 0.06 * 1.25,
  "2022-06": 0.06 * 1.25,
  "2022-07": 0.06 * 1.25,
  "2022-08": 0.06 * 1.25,
  "2022-09": 0.06 * 1.25,
  "2022-10": 0.06 * 1.25,
  "2022-11": 0.085 * 1.25,
  "2022-12": 0.085 * 1.25,
  "2023-01": 0.085 * 1.25,
  "2023-02": 0.05 * 1.25,
  "2023-03": 0.05 * 1.25,
  "2023-04": 0.05 * 1.25,
  "2023-05": 0.05 * 1.25,
  "2023-06": 0.05 * 1.25,
  "2023-07": 0.05 * 1.25,
  "2023-08": 0.05 * 1.25,
  "2023-09": 0.05 * 1.25,
  "2023-10": 0.05 * 1.25,
  "2023-11": 0.05 * 1.25,
  "2023-12": 0.05 * 1.25,
  "2024-01": 0.05 * 1.25,
  "2024-02": 0.05 * 1.25,
  "2024-03": 0.05 * 1.25,
  "2024-04": 0.05 * 1.25,
  "2024-05": 0.05 * 1.25,
  "2024-06": 0.05 * 1.25,
  "2024-07": 0.05 * 1.25,
  "2024-08": 0.05 * 1.25,
  "2024-09": 0.05 * 1.25,
  "2024-10": 0.05 * 1.25,
  "2024-11": 0.05 * 1.25,
  "2024-12": 0.05 * 1.25,
  "2025-01": 0.05 * 1.25,
  "2025-02": 0.05 * 1.25,
  "2025-03": 0.05 * 1.25,
  "2025-04": 0.05 * 1.25,
  "2025-05": 0.05 * 1.25,
  "2025-06": 0.05 * 1.25,
  "2025-07": 0.05 * 1.25,
  "2025-08": 0.05 * 1.25,
  "2025-09": 0.05 * 1.25,
  "2025-10": 0.05 * 1.25,
  "2025-11": 0.05 * 1.25,
  "2025-12": 0.05 * 1.25,
  "2026-01": 0.05 * 1.25,
  "2026-02": 0.05 * 1.25,
  "2026-03": 0.05 * 1.25, // From invoice.
  "2026-04": 0.05 * 1.25, // From invoice.
  "2026-05": 0.05 * 1.25, // From invoice.
  "2026-06": 0.05 * 1.25, // From invoice.
  "2026-07": 0.05 * 1.25, // From invoice.
  "2026-08": 0.05 * 1.25, // From invoice.
  "2026-09": 0.05 * 1.25, // From invoice.
  "2026-10": 0.05 * 1.25, // Assumption.
  "2026-11": 0.05 * 1.25, // Assumption.
  "2026-12": 0.05 * 1.25, // Assumption.
  // https://www.elvia.no/siteassets/dokumenter/priser/2027/tariffblad-3_0-stor-naring-effekt-lavspent-2027.pdf
  "2027-01": 0.065 * 1.25,
  "2027-02": 0.065 * 1.25,
  "2027-03": 0.065 * 1.25,
  "2027-04": 0.065 * 1.25,
  "2027-05": 0.065 * 1.25,
  "2027-06": 0.065 * 1.25,
  "2027-07": 0.065 * 1.25,
  "2027-08": 0.065 * 1.25,
  "2027-09": 0.065 * 1.25,
  "2027-10": 0.065 * 1.25,
  "2027-11": 0.065 * 1.25,
  "2027-12": 0.065 * 1.25,
};

// https://www.skatteetaten.no/bedrift-og-organisasjon/avgifter/saravgifter/om/elektrisk-kraft/
export const forbruksavgiftPerKwhByMonth: Record<string, number | undefined> = {
  "2022-01": 0.0891 * 1.25,
  "2022-02": 0.0891 * 1.25,
  "2022-03": 0.0891 * 1.25,
  "2022-04": 0.1541 * 1.25,
  "2022-05": 0.1541 * 1.25,
  "2022-06": 0.1541 * 1.25,
  "2022-07": 0.1541 * 1.25,
  "2022-08": 0.1541 * 1.25,
  "2022-09": 0.1541 * 1.25,
  "2022-10": 0.1541 * 1.25,
  "2022-11": 0.1541 * 1.25,
  "2022-12": 0.1541 * 1.25,
  // https://www.regjeringen.no/no/aktuelt/lavere-elavgift-de-forste-tre-manedene-i-2023/id2951105/
  "2023-01": 0.0916 * 1.25,
  "2023-02": 0.0916 * 1.25,
  "2023-03": 0.0916 * 1.25,
  "2023-04": 0.1584 * 1.25,
  "2023-05": 0.1584 * 1.25,
  "2023-06": 0.1584 * 1.25,
  "2023-07": 0.1584 * 1.25,
  "2023-08": 0.1584 * 1.25,
  "2023-09": 0.1584 * 1.25,
  "2023-10": 0.1584 * 1.25,
  "2023-11": 0.1584 * 1.25,
  "2023-12": 0.1584 * 1.25,
  // https://www.regjeringen.no/no/tema/okonomi-og-budsjett/skatter-og-avgifter/avgiftssatser-2024/id2997383/
  "2024-01": 0.0951 * 1.25,
  "2024-02": 0.0951 * 1.25,
  "2024-03": 0.0951 * 1.25,
  "2024-04": 0.1644 * 1.25,
  "2024-05": 0.1644 * 1.25,
  "2024-06": 0.1644 * 1.25,
  "2024-07": 0.1644 * 1.25,
  "2024-08": 0.1644 * 1.25,
  "2024-09": 0.1644 * 1.25,
  "2024-10": 0.1644 * 1.25,
  "2024-11": 0.1644 * 1.25,
  "2024-12": 0.1644 * 1.25,
  // https://www.regjeringen.no/no/tema/okonomi-og-budsjett/skatter-og-avgifter/avgiftssatser-2025/id3057881/
  // "Avgift på elektrisk kraft"
  // https://www.hafslund.no/no/produkter-og-tjenester/fjernvarme/priser-fjernvarme/prismodell-for-fjernvarme-i-borettslag-og-sameier
  "2025-01": 0.0979 * 1.25,
  "2025-02": 0.0979 * 1.25,
  "2025-03": 0.0979 * 1.25,
  "2025-04": 0.1693 * 1.25,
  "2025-05": 0.1693 * 1.25,
  "2025-06": 0.1693 * 1.25,
  "2025-07": 0.1693 * 1.25,
  "2025-08": 0.1693 * 1.25,
  "2025-09": 0.1693 * 1.25,
  "2025-10": 0.1253 * 1.25,
  "2025-11": 0.1253 * 1.25,
  "2025-12": 0.1253 * 1.25,
  // https://www.regjeringen.no/no/aktuelt/foreslar-reduserte-stromutgifter/id3124548/
  // https://www.regjeringen.no/no/tema/okonomi-og-budsjett/skatter-og-avgifter/avgiftssatser-2026/id3121982/
  "2026-01": 0.0713 * 1.25,
  "2026-02": 0.0713 * 1.25,
  "2026-03": 0.0713 * 1.25,
  "2026-04": 0.0713 * 1.25,
  "2026-05": 0.0713 * 1.25,
  "2026-06": 0.0713 * 1.25,
  "2026-07": 0.0713 * 1.25,
  "2026-08": 0.0713 * 1.25,
  "2026-09": 0.0713 * 1.25,
  "2026-10": 0.0713 * 1.25, // Assumption.
  "2026-11": 0.0713 * 1.25, // Assumption.
  "2026-12": 0.0713 * 1.25, // Assumption.
  // https://www.elvia.no/nettleie/alt-om-nettleiepriser/store-bedrifter-over-100-000-kwh/
  "2027-01": 0.0732 * 1.25,
  "2027-02": 0.0732 * 1.25,
  "2027-03": 0.0732 * 1.25,
  "2027-04": 0.0732 * 1.25,
  "2027-05": 0.0732 * 1.25,
  "2027-06": 0.0732 * 1.25,
  "2027-07": 0.0732 * 1.25,
  "2027-08": 0.0732 * 1.25,
  "2027-09": 0.0732 * 1.25,
  "2027-10": 0.0732 * 1.25,
  "2027-11": 0.0732 * 1.25,
  "2027-12": 0.0732 * 1.25,
};

// https://www.elvia.no/nettleie/alt-om-nettleiepriser/store-bedrifter-over-100-000-kwh/
export const effektleddPerKwhByMonth: Record<string, number | undefined> = {
  "2022-01": 122 * 84 * 1.25, // From invoice.
  "2022-02": 141.6 * 84 * 1.25, // From invoice.
  "2022-03": 120.2 * 84 * 1.25, // From invoice.
  "2022-04": 106.8 * 35 * 1.25, // From invoice.
  "2022-05": 104.2 * 40 * 1.25, // From invoice.
  "2022-06": 102.4 * 40 * 1.25, // From invoice.
  "2022-07": 96.2 * 40 * 1.25, // From invoice.
  "2022-08": 112.8 * 40 * 1.25, // From invoice.
  "2022-09": 105.6 * 40 * 1.25, // From invoice.
  "2022-10": 117.6 * 40 * 1.25, // From invoice.
  "2022-11": 110.6 * 90 * 1.25, // From invoice.
  "2022-12": 113 * 90 * 1.25, // From invoice.
  "2023-01": 118.4 * 90 * 1.25, // From invoice.
  "2023-02": 126.6 * 75 * 1.25, // From invoice.
  "2023-03": 116.2 * 75 * 1.25, // From invoice.
  "2023-04": 108.4 * 32 * 1.25, // From invoice.
  "2023-05": 102.4 * 32 * 1.25, // From invoice.
  "2023-06": 94.2 * 32 * 1.25, // From invoice.
  "2023-07": 57.4 * 32 * 1.25, // From invoice.
  // Står nå som bare "Effekt" på faktura.
  "2023-08": 95.4 * 32 * 1.25, // From invoice.
  "2023-09": 107.6 * 32 * 1.25, // From invoice.
  // Prisjustering fra 1. oktober.
  "2023-10": 107.8 * 86 * 1.25, // From invoice.
  "2023-11": 114.4 * 86 * 1.25, // From invoice.
  "2023-12": 121 * 86 * 1.25, // From invoice.
  "2024-01": 118.2 * 86 * 1.25, // From invoice.
  "2024-02": 112.2 * 86 * 1.25, // From invoice.
  "2024-03": 104.4 * 86 * 1.25, // From invoice.
  "2024-04": 115.2 * 36 * 1.25, // From invoice.
  "2024-05": 106 * 36 * 1.25, // From invoice.
  "2024-06": 95.2 * 36 * 1.25, // From invoice.
  "2024-07": 71.2 * 36 * 1.25, // From invoice.
  "2024-08": 97.2 * 36 * 1.25, // From invoice.
  "2024-09": 98.4 * 36 * 1.25, // From invoice.
  // Prisjustering fra 1. oktober.
  "2024-10": 106.2 * 104 * 1.25, // From invoice.
  "2024-11": 107.2 * 104 * 1.25, // From invoice.
  "2024-12": 105.2 * 104 * 1.25, // From invoice.
  // https://assets.ctfassets.net/jbub5thfds15/3ZXkhgLNRYaCtyZoH4q6xz/5ea4057a4edc76bdd18171c76fa289b0/Tariffblad_3_0_Stor_n_ring_effekt_lavspent_20250101.pdf
  "2025-01": 118.8 * 92 * 1.25, // From invoice.
  "2025-02": 121 * 92 * 1.25, // From invoice.
  "2025-03": 107.2 * 92 * 1.25, // From invoice.
  "2025-04": 104 * 31 * 1.25, // From invoice.
  "2025-05": 117.6 * 31 * 1.25, // From invoice.
  "2025-06": 116.4 * 31 * 1.25, // From invoice.
  "2025-07": 70.2 * 31 * 1.25, // From invoice.
  "2025-08": 95 * 31 * 1.25, // From invoice.
  "2025-09": 107.4 * 31 * 1.25, // From invoice.
  // Antatt prisjustering fra 1. oktober.
  // https://www.elvia.no/siteassets/dokumenter/priser/2025/1-oktober-2025/tariffblad_3_0_stor-naring_effekt_lavspent_20251001.pdf
  "2025-10": 107.6 * 74 * 1.25, // From invoice.
  "2025-11": 115.2 * 74 * 1.25, // From invoice.
  "2025-12": 113.8 * 74 * 1.25, // From invoice.
  "2026-01": 112.8 * 74 * 1.25, // From invoice.
  "2026-02": 121.4 * 74 * 1.25, // From invoice.
  "2026-03": 107.2 * 74 * 1.25, // From invoice.
  "2026-04": 101.4 * 31 * 1.25, // From invoice.
  "2026-05": 99.2 * 31 * 1.25, // From invoice.
  "2026-06": 92.6 * 31 * 1.25, // From invoice.
  // Prisjustering fra 1. juli: sommer 31 -> 46, vinter 74 -> 111 kr/kW.
  // https://www.elvia.no/siteassets/dokumenter/priser/2026/1-juli-2026/tariffblad_3_0_stor-naring_effekt_lavspent_20260701.pdf
  "2026-07": 63 * 46 * 1.25, // From invoice.
  "2026-08": 89.6 * 46 * 1.25, // From invoice.
  "2026-09": 101.8 * 46 * 1.25, // From invoice.
  "2026-10": 107.6 * 111 * 1.25, // Assumption (fjorårets topp).
  "2026-11": 115.2 * 111 * 1.25, // Assumption (fjorårets topp).
  "2026-12": 113.8 * 111 * 1.25, // Assumption (fjorårets topp).
  // Prisjustering fra 1. januar: sommer 46 -> 52, vinter 111 -> 125 kr/kW.
  // https://www.elvia.no/siteassets/dokumenter/priser/2027/tariffblad-3_0-stor-naring-effekt-lavspent-2027.pdf
  "2027-01": 112.8 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-02": 121.4 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-03": 107.2 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-04": 101.4 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-05": 99.2 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-06": 92.6 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-07": 63 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-08": 89.6 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-09": 101.8 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-10": 107.6 * 125 * 1.25, // Assumption (topp fra 2025).
  "2027-11": 115.2 * 125 * 1.25, // Assumption (topp fra 2025).
  "2027-12": 113.8 * 125 * 1.25, // Assumption (topp fra 2025).
};

// https://www.regjeringen.no/no/aktuelt/vil-forlenge-stromstotten-til-husholdninger-ut-2023/id2930621/
const priceSupportPercentByMonth: Record<string, number | undefined> = {
  "2022-01": 0.8,
  "2022-02": 0.8,
  "2022-03": 0.8,
  "2022-04": 0.8,
  "2022-05": 0.8,
  "2022-06": 0.8,
  "2022-07": 0.8,
  "2022-08": 0.8,
  "2022-09": 0.9,
  "2022-10": 0.9,
  "2022-11": 0.9,
  "2022-12": 0.9,
  "2023-01": 0.9,
  "2023-02": 0.9,
  "2023-03": 0.9,
  "2023-04": 0.8,
  "2023-05": 0.8,
  "2023-06": 0.8,
  // https://www.regjeringen.no/no/tema/energi/regjeringens-stromtiltak/id2900232/?expand=factbox2900261
  // Utvidet til 90 % fra og med juni 2023 og ut 2024.
  "2023-07": 0.9,
  "2023-08": 0.9,
  // Fra september beregnes denne per time.
  "2023-09": 0.9,
  "2023-10": 0.9,
  "2023-11": 0.9,
  "2023-12": 0.9,
  "2024-01": 0.9,
  "2024-02": 0.9,
  "2024-03": 0.9,
  "2024-04": 0.9,
  "2024-05": 0.9,
  "2024-06": 0.9,
  "2024-07": 0.9,
  "2024-08": 0.9,
  "2024-09": 0.9,
  "2024-10": 0.9,
  "2024-11": 0.9,
  "2024-12": 0.9,
  // https://www.regjeringen.no/no/tema/energi/regjeringens-stromtiltak/id2900232/?expand=factbox2900261
  "2025-01": 0.9,
  "2025-02": 0.9,
  "2025-03": 0.9,
  "2025-04": 0.9,
  "2025-05": 0.9,
  "2025-06": 0.9,
  "2025-07": 0.9,
  "2025-08": 0.9,
  "2025-09": 0.9,
  "2025-10": 0.9,
  "2025-11": 0.9,
  "2025-12": 0.9,
  "2026-01": 0.9,
  "2026-02": 0.9,
  "2026-03": 0.9,
  "2026-04": 0.9,
  "2026-05": 0.9,
  "2026-06": 0.9,
  "2026-07": 0.9,
  "2026-08": 0.9,
  "2026-09": 0.9,
  "2026-10": 0.9,
  "2026-11": 0.9,
  "2026-12": 0.9,
  "2027-01": 0.9,
  "2027-02": 0.9,
  "2027-03": 0.9,
  "2027-04": 0.9,
  "2027-05": 0.9,
  "2027-06": 0.9,
  "2027-07": 0.9,
  "2027-08": 0.9,
  "2027-09": 0.9,
  "2027-10": 0.9,
  "2027-11": 0.9,
  "2027-12": 0.9,
};

// From 2025-12, subsidy (norgespris/strømstøtte) is capped per målepunkt per month
export const STROEM_SUBSIDY_CAP_KWH = 5000;
export const FJERNVARME_SUBSIDY_CAP_KWH = 4500;

export function getSubsidizedKwh(
  usageKwh: number,
  capKwh: number,
  cumulativeUsedKwh: number,
): number {
  const remaining = Math.max(0, capKwh - cumulativeUsedKwh);
  return Math.min(usageKwh, remaining);
}

const norgesprisFrom: Record<string, string> = {
  "707057500051982349": "2025-10-24",
  "707057500058091327": "2025-10-31",
};

// Norgespris må bestilles på nytt hvert år. Antar at den fornyes fra 1. januar 2027.
function getNorgesprisPerKwh(date: string) {
  return (date < "2027" ? 0.4 : 0.45) * 1.25;
}

// Nordfløy lå på standard næringstariff (effekttrinn) frem til 17. april 2026,
// da måleren ble flyttet over på samme lavspent uttak (effekttariff) som Gamle BS.
// Kilde: Fortum-fakturaer (inneholder Elvia-spesifikasjonen).
const nordfloyMeterId = "707057500058091327";
const nordfloyLavspentFrom = "2026-04-17";

const nordfloyEnergileddDagPerKwh = 0.2099 * 1.25;
const nordfloyEnergileddNattPerKwh = 0.1299 * 1.25;

// Månedlig fastledd inkl. mva, dekker trinn × månedssats fra faktura.
const nordfloyNettleieFastleddByMonth: Record<string, number | undefined> = {
  "2025-06": 100 * 1.25, // From invoice (30.06 kun, 1 dag i 0-2 kW trinn).
  "2025-07": 328 * 1.25, // From invoice (10-15 kW).
  "2025-08": 416 * 1.25, // From invoice (15-20 kW).
  "2025-09": 940 * 1.25, // From invoice (25-50 kW).
  "2025-10": 940 * 1.25, // From invoice.
  "2025-11": 940 * 1.25, // From invoice.
  "2025-12": 940 * 1.25, // From invoice.
  "2026-01": 940 * 1.25, // From invoice.
  "2026-02": 940 * 1.25, // From invoice.
  "2026-03": 940 * 1.25, // From invoice.
  "2026-04": 940 * 1.25, // From invoice (trinnet gjaldt bare til 17.04).
};

// Nordfløy har egne effektuttak, og deler derfor ikke effektledd med Gamle BS.
const nordfloyEffektleddByMonth: Record<string, number | undefined> = {
  // Elvia avregnet 17.04-01.05 med effekttoppen prorata (35,80 kW * 14/30 =
  // 16,71 kW). Her står hele månedens topp fordi modellen fordeler statiske
  // ledd over måneden og treffer de samme 14 dagene.
  "2026-04": 35.8 * 31 * 1.25, // From invoice.
  "2026-05": 34.9 * 31 * 1.25, // From invoice.
  "2026-06": 37.05 * 31 * 1.25, // From invoice.
  "2026-07": 30.3 * 46 * 1.25, // From invoice.
  "2026-08": 35.25 * 46 * 1.25, // From invoice.
  "2026-09": 35.95 * 46 * 1.25, // From invoice.
  "2026-10": 35.25 * 111 * 1.25, // Assumption (fjorårets topp).
  "2026-11": 38.9 * 111 * 1.25, // Assumption (fjorårets topp).
  "2026-12": 34.65 * 111 * 1.25, // Assumption (fjorårets topp).
  "2027-01": 32.05 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-02": 34.45 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-03": 32.95 * 125 * 1.25, // Assumption (fjorårets topp).
  "2027-04": 35.8 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-05": 34.9 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-06": 37.05 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-07": 30.3 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-08": 35.25 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-09": 35.95 * 52 * 1.25, // Assumption (fjorårets topp).
  "2027-10": 35.25 * 125 * 1.25, // Assumption (topp fra 2025).
  "2027-11": 38.9 * 125 * 1.25, // Assumption (topp fra 2025).
  "2027-12": 34.65 * 125 * 1.25, // Assumption (topp fra 2025).
};

// Norske offentlige helligdager 2025..2030. Bevegelige datoer beregnet
// fra påskesøndag (2025-04-20, 2026-04-05, 2027-03-28, 2028-04-16,
// 2029-04-01, 2030-04-21).
const norskeHelligdager: ReadonlySet<string> = new Set([
  "2025-01-01",
  "2025-04-17",
  "2025-04-18",
  "2025-04-20",
  "2025-04-21",
  "2025-05-01",
  "2025-05-17",
  "2025-05-29",
  "2025-06-08",
  "2025-06-09",
  "2025-12-25",
  "2025-12-26",
  "2026-01-01",
  "2026-04-02",
  "2026-04-03",
  "2026-04-05",
  "2026-04-06",
  "2026-05-01",
  "2026-05-14",
  "2026-05-17",
  "2026-05-24",
  "2026-05-25",
  "2026-12-25",
  "2026-12-26",
  "2027-01-01",
  "2027-03-25",
  "2027-03-26",
  "2027-03-28",
  "2027-03-29",
  "2027-05-01",
  "2027-05-06",
  "2027-05-16",
  "2027-05-17",
  "2027-12-25",
  "2027-12-26",
  "2028-01-01",
  "2028-04-13",
  "2028-04-14",
  "2028-04-16",
  "2028-04-17",
  "2028-05-01",
  "2028-05-17",
  "2028-05-25",
  "2028-06-04",
  "2028-06-05",
  "2028-12-25",
  "2028-12-26",
  "2029-01-01",
  "2029-03-29",
  "2029-03-30",
  "2029-04-01",
  "2029-04-02",
  "2029-05-01",
  "2029-05-10",
  "2029-05-17",
  "2029-05-20",
  "2029-05-21",
  "2029-12-25",
  "2029-12-26",
  "2030-01-01",
  "2030-04-18",
  "2030-04-19",
  "2030-04-21",
  "2030-04-22",
  "2030-05-01",
  "2030-05-17",
  "2030-05-30",
  "2030-06-09",
  "2030-06-10",
  "2030-12-25",
  "2030-12-26",
]);

function isNordfloyDaytime(date: string, hour: number): boolean {
  if (hour < 6 || hour >= 22) return false;
  if (norskeHelligdager.has(date)) return false;
  const dow = Temporal.PlainDate.from(date).dayOfWeek;
  return dow <= 5;
}

function getPriceSupportThreshold(yearMonth: string) {
  if (yearMonth < "2024") return 0.7;
  if (yearMonth < "2025") return 0.73;
  if (yearMonth < "2026") return 0.75;
  if (yearMonth < "2027") return 0.77;
  return 0.79;
}

function getPriceSupportOfMonthPerKwh(
  yearMonth: string,
  averageSpotPrice: number,
): number {
  const percent = priceSupportPercentByMonth[yearMonth];
  if (percent == null) {
    return 0;
  }

  return Math.max(
    0,
    (averageSpotPrice - getPriceSupportThreshold(yearMonth) * 1.25) * percent,
  );
}

function getPriceSupportOfHourPerKwh(
  yearMonth: string,
  spotpriceHourPerKwh: number,
) {
  const percent = priceSupportPercentByMonth[yearMonth];
  if (percent == null) {
    return 0;
  }

  return Math.max(
    0,
    (spotpriceHourPerKwh - getPriceSupportThreshold(yearMonth) * 1.25) *
      percent,
  );
}

function calculateStroemHourlyPricePre2023Apr(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
}): UsagePrice {
  const stroemPaaslagPerKwh = 0.02 * 1.25;

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);
  const dateHour = dateHourIndexer(props);

  const spotpriceHourPerKwh =
    props.indexedData.spotpriceByHour[dateHour] ?? NaN;

  return {
    usageKwh: props.usageKwh,
    variableByKwh: multiplyWithUsage(props.usageKwh, {
      "Strøm: Kraft":
        spotpriceHourPerKwh *
        (props.indexedData.stroemSpotpriceFactorByMonth[yearMonth] ??
          stroemKraftMonthlyDefaultFactor),
      "Strøm: Finansielt resultat":
        finansieltResultatPerKwhActualByMonth[yearMonth] ?? 0,
      "Strøm: Påslag": stroemPaaslagPerKwh,
      "Nettleie: Energiledd": energileddPerKwhByMonth[yearMonth] ?? NaN,
      "Nettleie: Forbruksavgift": forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
      Strømstøtte: -getPriceSupportOfMonthPerKwh(
        yearMonth,
        props.indexedData.spotpriceByMonth[yearMonth] ?? 0,
      ),
    }),
    static: {
      "Strøm: Fastbeløp": stroemFastbeloepAar / plainDate.daysInYear / 24,
      "Nettleie: Fastledd":
        (nettFastleddMaanedByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
      "Nettleie: Effektledd":
        (effektleddPerKwhByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
    },
  };
}

function calculateStroemHourlyPriceFrom2023Apr(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
}): UsagePrice {
  const stroemPaaslagPerKwh = 0.02 * 1.25;

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);
  const dateHour = dateHourIndexer(props);

  const spotpriceHourPerKwh =
    props.indexedData.spotpriceByHour[dateHour] ?? NaN;

  const hourlyPriceSupport = props.date >= "2023-09";

  return {
    usageKwh: props.usageKwh,
    variableByKwh: multiplyWithUsage(props.usageKwh, {
      "Strøm: Kraft":
        spotpriceHourPerKwh *
        (props.indexedData.stroemSpotpriceFactorByMonth[yearMonth] ??
          stroemKraftMonthlyDefaultFactor),
      "Strøm: Finansielt resultat":
        finansieltResultatPerKwhActualByMonth[yearMonth] ?? 0,
      "Strøm: Påslag": stroemPaaslagPerKwh,
      "Nettleie: Energiledd": energileddPerKwhByMonth[yearMonth] ?? NaN,
      "Nettleie: Elavgift": forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
      Strømstøtte: hourlyPriceSupport
        ? -getPriceSupportOfHourPerKwh(yearMonth, spotpriceHourPerKwh)
        : -getPriceSupportOfMonthPerKwh(
            yearMonth,
            props.indexedData.spotpriceByMonth[yearMonth] ?? 0,
          ),
    }),
    static: {
      "Strøm: Fastbeløp": stroemFastbeloepAar / plainDate.daysInYear / 24,
      "Nettleie: Energifondet fastavgift": (800 * 1.25) / 365 / 24,
      "Nettleie: Fastledd lavspent Næring":
        (nettFastleddMaanedByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
      "Nettleie: Aktiv effekt":
        (effektleddPerKwhByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
    },
  };
}

function calculateNordfloyStroemHourlyPrice(
  props: {
    data: Data;
    indexedData: IndexedData;
    date: string;
    hour: number;
    usageKwh: number;
    meterName: string;
    subsidizedKwh?: number | undefined;
  },
  stroemPaaslagPerKwh: number,
): UsagePrice {
  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);
  const dateHour = dateHourIndexer(props);

  const spotpriceHourPerKwh =
    props.indexedData.spotpriceByHour[dateHour] ?? NaN;

  let kraftPerKwh =
    props.indexedData.stroemFakturaPricePerKwhByMonthByMeterName[
      props.meterName
    ]?.[yearMonth];
  if (kraftPerKwh != null) {
    kraftPerKwh -= stroemPaaslagPerKwh;
  } else {
    kraftPerKwh = spotpriceHourPerKwh * stroemKraftMonthlyDefaultFactor;
  }

  const isNorgespris = norgesprisFrom[props.meterName]
    ? props.date >= norgesprisFrom[props.meterName]!
    : false;

  const energileddPerKwh = isNordfloyDaytime(props.date, props.hour)
    ? nordfloyEnergileddDagPerKwh
    : nordfloyEnergileddNattPerKwh;

  // Fra des 2025 erstattet Energifondet (1 øre/kWh) Enova påslag (800 kr/år).
  const useEnergifondet = props.date >= "2025-12";

  const variableByKwh = multiplyWithUsage(props.usageKwh, {
    "Strøm: Kraft": kraftPerKwh,
    "Strøm: Påslag": stroemPaaslagPerKwh,
    "Diverse: Nettleiehåndtering": 0.0025 * 1.25,
    "Nettleie: Energiledd": energileddPerKwh,
    ...(useEnergifondet ? { "Nettleie: Energifondet": 0.01 * 1.25 } : {}),
    "Nettleie: Elavgift": forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
    Strømstøtte: isNorgespris
      ? 0
      : -getPriceSupportOfHourPerKwh(yearMonth, spotpriceHourPerKwh),
    Norgespris: isNorgespris
      ? getNorgesprisPerKwh(props.date) - spotpriceHourPerKwh
      : 0,
  });

  if (
    props.subsidizedKwh != null &&
    props.subsidizedKwh < props.usageKwh &&
    props.usageKwh > 0
  ) {
    const factor = props.subsidizedKwh / props.usageKwh;
    if (variableByKwh.Strømstøtte) variableByKwh.Strømstøtte *= factor;
    if (variableByKwh.Norgespris) variableByKwh.Norgespris *= factor;
  }

  const fastleddMnd = nordfloyNettleieFastleddByMonth[yearMonth] ?? NaN;

  return {
    usageKwh: props.usageKwh,
    variableByKwh,
    static: {
      "Nettleie: Fastledd": fastleddMnd / plainDate.daysInMonth / 24,
      ...(useEnergifondet
        ? {}
        : { "Nettleie: Enova påslag": (800 * 1.25) / 365 / 24 }),
    },
  };
}

function calculateStroemHourlyPriceFrom2025Jan(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
  meterName: string;
  subsidizedKwh?: number | undefined;
}): UsagePrice {
  const stroemPaaslagPerKwh = 0.0165 * 1.25;

  if (props.meterName === nordfloyMeterId) {
    return calculateNordfloyStroemHourlyPrice(props, stroemPaaslagPerKwh);
  }

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);
  const dateHour = dateHourIndexer(props);

  const spotpriceHourPerKwh =
    props.indexedData.spotpriceByHour[dateHour] ?? NaN;

  let kraftPerKwh =
    props.indexedData.stroemFakturaPricePerKwhByMonthByMeterName[
      props.meterName
    ]?.[yearMonth];
  if (kraftPerKwh != null) {
    kraftPerKwh -= stroemPaaslagPerKwh;
  } else {
    kraftPerKwh = spotpriceHourPerKwh * stroemKraftMonthlyDefaultFactor;
  }

  const isNorgespris = norgesprisFrom[props.meterName]
    ? props.date >= norgesprisFrom[props.meterName]!
    : false;

  // Fra des 2025 ble Enova påslag (800 kr/år fastavgift) erstattet av
  // Energifondet (1 øre/kWh) — trolig pga. reklassifisering til husholdning.
  const isEnergifondetKwh = props.date >= "2025-12";

  const variableByKwh = multiplyWithUsage(props.usageKwh, {
    "Strøm: Kraft": kraftPerKwh,
    "Strøm: Påslag": stroemPaaslagPerKwh,
    "Diverse: Nettleiehåndtering": 0.0025 * 1.25,
    "Nettleie: Energiledd": energileddPerKwhByMonth[yearMonth] ?? NaN,
    "Nettleie: Energifondet": isEnergifondetKwh ? 0.01 * 1.25 : 0,
    "Nettleie: Elavgift": forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
    Strømstøtte: isNorgespris
      ? 0
      : -getPriceSupportOfHourPerKwh(yearMonth, spotpriceHourPerKwh),
    Norgespris: isNorgespris
      ? getNorgesprisPerKwh(props.date) - spotpriceHourPerKwh
      : 0,
  });

  if (
    props.subsidizedKwh != null &&
    props.subsidizedKwh < props.usageKwh &&
    props.usageKwh > 0
  ) {
    const factor = props.subsidizedKwh / props.usageKwh;
    if (variableByKwh.Strømstøtte) variableByKwh.Strømstøtte *= factor;
    if (variableByKwh.Norgespris) variableByKwh.Norgespris *= factor;
  }

  return {
    usageKwh: props.usageKwh,
    variableByKwh,
    static: {
      "Nettleie: Enova påslag": isEnergifondetKwh ? 0 : (800 * 1.25) / 365 / 24,
      "Nettleie: Fastledd":
        (nettFastleddMaanedByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
      "Nettleie: Effekt":
        (effektleddPerKwhByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
    },
  };
}

function calculateStroemHourlyPriceFrom2026Jan(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
  meterName: string;
  subsidizedKwh?: number | undefined;
}): UsagePrice {
  const stroemPaaslagPerKwh = 0.0145 * 1.25;

  if (
    props.meterName === nordfloyMeterId &&
    props.date < nordfloyLavspentFrom
  ) {
    return calculateNordfloyStroemHourlyPrice(props, stroemPaaslagPerKwh);
  }

  const effektleddByMonth =
    props.meterName === nordfloyMeterId
      ? nordfloyEffektleddByMonth
      : effektleddPerKwhByMonth;

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);
  const dateHour = dateHourIndexer(props);

  const spotpriceHourPerKwh =
    props.indexedData.spotpriceByHour[dateHour] ?? NaN;

  let kraftPerKwh =
    props.indexedData.stroemFakturaPricePerKwhByMonthByMeterName[
      props.meterName
    ]?.[yearMonth];
  if (kraftPerKwh != null) {
    kraftPerKwh -= stroemPaaslagPerKwh;
  } else {
    kraftPerKwh = spotpriceHourPerKwh * stroemKraftMonthlyDefaultFactor;
  }

  const isNorgespris = norgesprisFrom[props.meterName]
    ? props.date >= norgesprisFrom[props.meterName]!
    : false;

  const variableByKwh = multiplyWithUsage(props.usageKwh, {
    "Strøm: Kraft": kraftPerKwh,
    "Strøm: Påslag": stroemPaaslagPerKwh,
    "Diverse: Nettleiehåndtering": 0.0025 * 1.25,
    "Nettleie: Energiledd": energileddPerKwhByMonth[yearMonth] ?? NaN,
    "Nettleie: Energifondet": 0.01 * 1.25,
    "Nettleie: Elavgift": forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
    Strømstøtte: isNorgespris
      ? 0
      : -getPriceSupportOfHourPerKwh(yearMonth, spotpriceHourPerKwh),
    Norgespris: isNorgespris
      ? getNorgesprisPerKwh(props.date) - spotpriceHourPerKwh
      : 0,
  });

  if (
    props.subsidizedKwh != null &&
    props.subsidizedKwh < props.usageKwh &&
    props.usageKwh > 0
  ) {
    const factor = props.subsidizedKwh / props.usageKwh;
    if (variableByKwh.Strømstøtte) variableByKwh.Strømstøtte *= factor;
    if (variableByKwh.Norgespris) variableByKwh.Norgespris *= factor;
  }

  return {
    usageKwh: props.usageKwh,
    variableByKwh,
    static: {
      "Nettleie: Fastledd":
        (nettFastleddMaanedByMonth[yearMonth] ?? NaN) /
        plainDate.daysInMonth /
        24,
      "Nettleie: Effekt":
        (effektleddByMonth[yearMonth] ?? NaN) / plainDate.daysInMonth / 24,
    },
  };
}

export function calculateStroemHourlyPrice(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
  meterName: string;
  subsidizedKwh?: number | undefined;
}): UsagePrice {
  // Different price model before 2022 not implemented.
  if (Number(props.date.slice(0, 4)) < 2022) {
    return {
      usageKwh: props.usageKwh,
      variableByKwh: {
        "Unsupported price model": NaN,
      },
      static: {
        "Unsupported price model": NaN,
      },
    };
  }

  if (props.date >= "2026-01") {
    return calculateStroemHourlyPriceFrom2026Jan(props);
  } else if (props.date >= "2025-01") {
    return calculateStroemHourlyPriceFrom2025Jan(props);
  } else if (props.date >= "2023-04") {
    return calculateStroemHourlyPriceFrom2023Apr(props);
  } else {
    return calculateStroemHourlyPricePre2023Apr(props);
  }
}

export function calculateFjernvarmeHourlyPricePre2025Jan(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
}): UsagePrice | null {
  const fjernvarmeFastleddAar = 3000 * 1.25;

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);

  const priceSupport = getPriceSupportOfMonthPerKwh(
    yearMonth,
    props.indexedData.spotpriceByMonth[yearMonth] ?? 0,
  );

  const spotpriceMonth = props.indexedData.spotpriceByMonth[yearMonth] ?? NaN;

  return {
    usageKwh: props.usageKwh,
    variableByKwh: multiplyWithUsage(props.usageKwh, {
      Kraft: spotpriceMonth,
      Rabatt: fjernvarmeRabatt(
        plainDate.toPlainYearMonth(),
        spotpriceMonth,
        priceSupport,
      ),
      "Administrativt påslag": fjernvarmeAdministativtPaaslagPerKwh,
      Nettleie: fjernvarmeNettleiePerKwhByMonth[yearMonth] ?? NaN,
      Forbruksavgift: forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
      Strømstøtte: -priceSupport,
    }),
    static: {
      Fastledd: fjernvarmeFastleddAar / plainDate.daysInYear / 24,
    },
  };
}

export function calculateFjernvarmeHourlyPriceFrom2025Jan(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
  subsidizedKwh?: number | undefined;
}): UsagePrice | null {
  const fjernvarmeFastleddAar = 6000 * 1.25;

  const plainDate = Temporal.PlainDate.from(props.date);
  const yearMonth = yearMonthIndexer(props);

  const priceSupport = getPriceSupportOfMonthPerKwh(
    yearMonth,
    props.indexedData.spotpriceByMonth[yearMonth] ?? 0,
  );

  const spotpriceMonth = props.indexedData.spotpriceByMonth[yearMonth] ?? NaN;

  const variableByKwh = multiplyWithUsage(props.usageKwh, {
    Kraft: spotpriceMonth,
    Rabatt: fjernvarmeRabatt(
      plainDate.toPlainYearMonth(),
      spotpriceMonth,
      priceSupport,
    ),
    "Administrativt påslag": fjernvarmeAdministativtPaaslagPerKwh,
    Nettleie: fjernvarmeNettleiePerKwhByMonth[yearMonth] ?? NaN,
    Forbruksavgift: forbruksavgiftPerKwhByMonth[yearMonth] ?? NaN,
    Strømstøtte: -priceSupport,
  });

  if (
    props.subsidizedKwh != null &&
    props.subsidizedKwh < props.usageKwh &&
    props.usageKwh > 0
  ) {
    const factor = props.subsidizedKwh / props.usageKwh;
    if (variableByKwh.Strømstøtte) variableByKwh.Strømstøtte *= factor;
  }

  return {
    usageKwh: props.usageKwh,
    variableByKwh,
    static: {
      Fastledd: fjernvarmeFastleddAar / plainDate.daysInYear / 24,
    },
  };
}

export function calculateFjernvarmeHourlyPrice(props: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  usageKwh: number;
  subsidizedKwh?: number | undefined;
}): UsagePrice | null {
  // Different price model before 2022 not implemented.
  if (Number(props.date.slice(0, 4)) < 2022) {
    return {
      usageKwh: props.usageKwh,
      variableByKwh: {
        "Unsupported price model": NaN,
      },
      static: {
        "Unsupported price model": NaN,
      },
    };
  }

  if (props.date >= "2025-01") {
    return calculateFjernvarmeHourlyPriceFrom2025Jan(props);
  } else {
    return calculateFjernvarmeHourlyPricePre2025Jan(props);
  }
}

export function calculateHourlyPrice({
  data,
  indexedData,
  date,
  hour,
  stroem,
  fjernvarme,
  stroemSubsidizedKwh,
  fjernvarmeSubsidizedKwh,
}: {
  data: Data;
  indexedData: IndexedData;
  date: string;
  hour: number;
  stroem: Record<string, number>;
  fjernvarme: number;
  stroemSubsidizedKwh?: Record<string, number> | undefined;
  fjernvarmeSubsidizedKwh?: number | undefined;
}) {
  let result = 0;

  for (const [meterName, usageKwh] of Object.entries(stroem)) {
    result += sumPrice(
      calculateStroemHourlyPrice({
        data,
        indexedData,
        date,
        hour,
        usageKwh,
        meterName,
        subsidizedKwh: stroemSubsidizedKwh?.[meterName],
      }),
    );
  }

  result += sumPrice(
    calculateFjernvarmeHourlyPrice({
      data,
      indexedData,
      date,
      hour,
      usageKwh: fjernvarme,
      subsidizedKwh: fjernvarmeSubsidizedKwh,
    }),
  );

  return result;
}

function addPricesInner(
  one: Record<string, number>,
  two: Record<string, number>,
): Record<string, number> {
  const result: Record<string, number> = {};

  for (const key of new Set([...Object.keys(one), ...Object.keys(two)])) {
    result[key] = zeroForNaN(one[key]!) + zeroForNaN(two[key]!);
  }

  return result;
}

export function addPrices(one: UsagePrice, two: UsagePrice): UsagePrice {
  return {
    usageKwh: one.usageKwh + two.usageKwh,
    variableByKwh: addPricesInner(one.variableByKwh, two.variableByKwh),
    static: addPricesInner(one.static, two.static),
  };
}

export function sumPrice(usagePrice: UsagePrice | null): number {
  if (usagePrice == null) {
    return NaN;
  }
  return roundTwoDec(
    R.sum(Object.values(usagePrice.variableByKwh)) +
      R.sum(Object.values(usagePrice.static)),
  );
}

export function flattenPrices(items: UsagePrice[]): UsagePrice {
  if (items.length === 0) {
    return {
      usageKwh: 0,
      variableByKwh: {},
      static: {},
    };
  }
  return items.reduce(addPrices);
}

export function multiplyWithUsage(
  usage: number,
  values: UsagePrice["variableByKwh"],
): UsagePrice["variableByKwh"] {
  return R.mapObjIndexed((it) => it * usage, values);
}
