import React from "react";
import { Link as ChakraLink, Text } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import LaporanPage, { formatAngka, formatTanggal } from "./LaporanPage";

const formatPersen = (value) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "";
  }
  const num = Number(value);
  const prefix = num > 0 ? "+" : "";
  return ` (${prefix}${formatAngka(num, 2)}%)`;
};

const formatSelisih = (value, percent) => {
  if (value === null || value === undefined || value === "") return "-";
  const num = Number(value);
  if (Number.isNaN(num)) return "-";
  const prefix = num > 0 ? "+" : "";
  return `${prefix}${formatAngka(num)}${formatPersen(percent)}`;
};

const selisihColor = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return "gray.600";
  return num < 0 ? "red.600" : "orange.600";
};

const kolomVolume = (key, header) => ({
  key,
  header,
  isNumeric: true,
  render: (item) => formatAngka(item[key]),
  excelValue: (item) => item[key] ?? "-",
});

const kolomPersen = (key, header) => ({
  key,
  header,
  isNumeric: true,
  render: (item) =>
    item[key] === null || item[key] === undefined
      ? "-"
      : `${formatAngka(item[key])}%`,
  excelValue: (item) =>
    item[key] === null || item[key] === undefined
      ? "-"
      : `${formatAngka(item[key])}%`,
});

const kolomSelisih = (key, percentKey, header) => ({
  key,
  header,
  isNumeric: true,
  render: (item) => (
    <Text
      as="span"
      color={selisihColor(item[key])}
      fontWeight={item[key] ? "semibold" : "normal"}
      whiteSpace="nowrap"
    >
      {formatSelisih(item[key], item[percentKey])}
    </Text>
  ),
  excelValue: (item) => formatSelisih(item[key], item[percentKey]),
});

function LaporanPerubahanVolumeBAK3S() {
  return (
    <LaporanPage
      title="Rekap Perubahan Volume Minyak"
      description="Rekap perubahan volume minyak pada semua BAK3S: surat jalan, konfirmasi penerimaan, gross, nett, BSNW gabungan, produksi BAK3S, dan selisih keseluruhan."
      endpoint="/laporan-kpbpn/perubahan-volume-bak3s"
      searchPlaceholder="ID BAK3S, tanki, mitra, atau nomor BAST"
      tableMinW="1980px"
      columns={[
        {
          key: "id",
          header: "BAK3S",
          render: (item) => (
            <ChakraLink
              as={RouterLink}
              to={`/tanki-kpbpn/detail-bak3s/${item.id}`}
              color="blue.600"
              fontWeight="semibold"
            >
              #{item.id}
            </ChakraLink>
          ),
          excelValue: (item) => item.id,
        },
        {
          key: "tanggal",
          header: "Tanggal",
          render: (item) => formatTanggal(item.tanggal),
          excelValue: (item) => formatTanggal(item.tanggal),
        },
        { key: "tanki", header: "Tanki" },
        { key: "mitra", header: "Mitra" },
        { key: "nomorBAST", header: "Nomor BAST" },
        {
          key: "jumlahSuratJalan",
          header: "Jumlah SJ",
          isNumeric: true,
        },
        kolomVolume("volumeSuratJalan", "Surat Jalan (bbl)"),
        kolomVolume("volumeKonfirmasi", "Konfirmasi (bbl)"),
        kolomSelisih(
          "selisihKonfirmasi",
          "persenKonfirmasi",
          "Δ Konfirmasi vs SJ",
        ),
        kolomVolume("volumeGross", "Gross (bbl)"),
        kolomSelisih("selisihGross", "persenGross", "Δ Gross"),
        kolomVolume("volumeAir", "Air (bbl)"),
        kolomVolume("volumeNett", "Nett (bbl)"),
        kolomSelisih("selisihNett", "persenNett", "Δ Nett vs Gross"),
        kolomPersen("BSNWGabungan", "BSNW Gabungan (%)"),
        kolomVolume("volumeBak3s", "BAK3S (bbl)"),
        kolomSelisih("selisihBak3s", "persenBak3s", "Δ BAK3S vs Nett"),
        kolomSelisih(
          "selisihSjBak3s",
          "persenSjBak3s",
          "Δ Surat Jalan ke BAK3S",
        ),
      ]}
    />
  );
}

export default LaporanPerubahanVolumeBAK3S;
