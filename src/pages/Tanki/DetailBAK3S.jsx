import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import ExcelJS from "exceljs";
import {
  Alert,
  AlertDescription,
  AlertIcon,
  Badge,
  Box,
  Button,
  Center,
  Container,
  Flex,
  Heading,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Skeleton,
  Spinner,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
  VStack,
} from "@chakra-ui/react";
import { BsFileEarmarkExcel } from "react-icons/bs";
import { Link as RouterLink } from "react-router-dom";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";
import VolumeMultiSatuan from "../../Componets/VolumeMultiSatuan";
import {
  ProduksiStickyBar,
  ProduksiSumurList,
  VolumeSummary,
} from "../../Componets/KPBPN/ProduksiSumurInput";
import {
  LITER_PER_BARREL,
  convertProduksiInputsBySatuan,
  convertVolumeBetweenSatuan,
  convertVolumeToLiter,
  distributeEqualDifference,
  formatVolumeNumber,
  getVolumeAllSatuanLines,
  isVolumeEqual,
  isVolumeOver,
  parseProduksiNumber,
  roundVolumeNumber,
} from "../../lib/volumeSatuan";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;

const getDocumentUrl = (filePath) =>
  filePath ? `${API_BASE}${filePath}` : null;

const getDocumentName = (filePath) => {
  if (!filePath) return "";
  return String(filePath).split("/").pop();
};

const formatTanggal = (d) =>
  d
    ? new Date(d).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";

const formatJam = (value) => {
  if (!value) return "-";
  const str = String(value).trim();
  const timeOnly = str.match(/^(\d{2}:\d{2})(?::\d{2})?$/);
  if (timeOnly) return timeOnly[1];
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return str;
  return parsed.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatAngka = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const angka = Number(value);
  if (Number.isNaN(angka)) return String(value);
  return formatVolumeNumber(angka);
};

const airToBarrel = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const air = Number(value);
  if (!Number.isFinite(air)) return null;
  return roundVolumeNumber(air * 7.034, 3);
};

const formatAirBarrel = (value) => {
  const volumeBarrel = airToBarrel(value);
  return volumeBarrel === null ? "-" : `${formatAngka(volumeBarrel)} barrel`;
};

const getTotalVolumeBAK3S = (produksi, air) => {
  if (produksi === null || produksi === undefined || produksi === "") return null;
  const produksiBarrel = Number(produksi);
  if (!Number.isFinite(produksiBarrel)) return null;

  const airBarrel = airToBarrel(air);
  if (air !== null && air !== undefined && air !== "" && airBarrel === null) {
    return null;
  }
  return roundVolumeNumber(produksiBarrel + (airBarrel || 0), 3);
};

const excelNumber = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const angka = Number(value);
  return Number.isNaN(angka) ? String(value) : angka;
};

const sumRounded = (values) =>
  roundVolumeNumber(
    values.reduce((total, value) => total + (Number(value) || 0), 0),
    3,
  ) ?? 0;

/** Bagi produksi BAK3S (barrel) ke sumur. Total hasil sama dengan target. */
const allocateProduksiBak3sBarrel = (
  targetBarrel,
  sumurList,
  getSourceBarrel,
) => {
  const ids = (sumurList || []).map((sumur) => sumur.id);
  const target = roundVolumeNumber(Number(targetBarrel), 3) ?? 0;
  const allocated = distributeEqualDifference(
    target,
    sumurList,
    getSourceBarrel,
  );

  if (target <= 0 || !ids.length) return allocated;

  const total = sumRounded(ids.map((id) => allocated[id]));
  if (total === target) return allocated;

  if (!total) {
    const share = roundVolumeNumber(target / ids.length, 3) ?? 0;
    ids.forEach((id) => {
      allocated[id] = share;
    });
    const subtotal = sumRounded(ids.slice(0, -1).map((id) => allocated[id]));
    allocated[ids[ids.length - 1]] =
      roundVolumeNumber(target - subtotal, 3) ?? 0;
    return allocated;
  }

  const lastId =
    [...ids].reverse().find((id) => Number(allocated[id]) > 0) ||
    ids[ids.length - 1];
  const adjusted =
    roundVolumeNumber((Number(allocated[lastId]) || 0) + (target - total), 3) ??
    0;
  if (adjusted >= 0) allocated[lastId] = adjusted;
  return allocated;
};

const SectionCard = ({ title, action, children, ...rest }) => (
  <Box
    p={{ base: 3, sm: 4, md: 5 }}
    borderWidth="1px"
    borderRadius="lg"
    bg="gray.50"
    overflow="hidden"
    h="100%"
    minW={0}
    {...rest}
  >
    <Flex
      justify="space-between"
      align={{ base: "stretch", sm: "center" }}
      gap={2}
      mb={{ base: 3, md: 4 }}
      wrap="wrap"
    >
      <Heading size="sm" color="kpbpn" mb={0}>
        {title}
      </Heading>
      {action}
    </Flex>
    {children}
  </Box>
);

const EmptyText = ({ children }) => (
  <Text fontSize="sm" color="gray.500">
    {children}
  </Text>
);

const toLiter = (volume, satuan) => {
  if (volume === null || volume === undefined || volume === "") return null;
  const liter = convertVolumeToLiter(volume, satuan || "barrel");
  return liter === null || Number.isNaN(liter) ? null : liter;
};

const sumLiter = (values) => {
  const nums = values.filter((value) => value !== null && value !== undefined);
  if (!nums.length) return null;
  return nums.reduce((total, value) => total + value, 0);
};

const barrelFromLiter = (liter) => {
  if (liter === null || liter === undefined) return null;
  return roundVolumeNumber(liter / LITER_PER_BARREL, 3);
};

const selisihBarrel = (current, previous) => {
  if (current === null || previous === null) return null;
  return roundVolumeNumber(current - previous, 3);
};

const parseUkuranBA = (ukuranCairan, ukuranAir) => {
  const parsedUkuranCairan =
    ukuranCairan !== null && ukuranCairan !== undefined && ukuranCairan !== ""
      ? Number(ukuranCairan)
      : null;
  const parsedUkuranAir =
    ukuranAir !== null && ukuranAir !== undefined && ukuranAir !== ""
      ? Number(ukuranAir)
      : null;
  const uMin =
    parsedUkuranCairan !== null &&
    parsedUkuranAir !== null &&
    !Number.isNaN(parsedUkuranCairan) &&
    !Number.isNaN(parsedUkuranAir)
      ? parsedUkuranCairan - parsedUkuranAir
      : null;

  return { uMin };
};

const calcVolumeBarrel = (ukuranCairan, ukuranAir, factorTank) => {
  const { uMin } = parseUkuranBA(ukuranCairan, ukuranAir);
  const factor = Number(factorTank);
  if (uMin === null || Number.isNaN(factor) || factor <= 0) return null;
  return roundVolumeNumber(uMin * factor, 3);
};

const getUkuranForTanki = (ba, tangkiId) => {
  const details = ba?.BABongkarTankis || [];
  const match = details.find((detail) => detail.tangkiId === tangkiId);
  return {
    ukuranCairan: match?.ukuranCairan ?? ba?.ukuranCairan,
    ukuranAir: match?.ukuranAir ?? ba?.ukuranAir,
    ukuranCairanAkhir: match?.ukuranCairanAkhir,
    ukuranAirAkhir: match?.ukuranAirAkhir,
  };
};

const getPengisianKendaraan = (pengisian) => {
  const suratJalanList = (pengisian?.konfirmasiPenerimaans || [])
    .map((konfirmasi) => konfirmasi?.suratJalan)
    .filter(Boolean);
  const uniqueLabels = (values) =>
    [...new Set(values.filter(Boolean))].join(", ") || "-";

  return {
    supir: uniqueLabels(
      suratJalanList.map((suratJalan) => suratJalan.supir?.nama),
    ),
    plat: uniqueLabels(
      suratJalanList.map((suratJalan) => suratJalan.transportir?.plat),
    ),
  };
};

const getTotalVolumeBABongkar = (ba, pengisianList) => {
  const tankMap = new Map();
  const upsert = (tangkiId, tanki, ukuranCairan, ukuranAir) => {
    if (!tangkiId) return;
    const existing = tankMap.get(tangkiId) || {};
    tankMap.set(tangkiId, {
      kode: existing.kode || tanki?.kode,
      factorTank: existing.factorTank ?? tanki?.factorTank,
      ukuranCairan: existing.ukuranCairan ?? ukuranCairan,
      ukuranAir: existing.ukuranAir ?? ukuranAir,
    });
  };

  (ba?.BABongkarTankis || []).forEach((detail) => {
    upsert(
      detail.tangkiId ?? detail.tanki?.id,
      detail.tanki,
      detail.ukuranCairan ?? ba?.ukuranCairan,
      detail.ukuranAir ?? ba?.ukuranAir,
    );
  });

  (pengisianList || []).forEach((item) => {
    const tangkiId = item.tangkiId ?? item.tanki?.id;
    const ukuran = getUkuranForTanki(ba, tangkiId);
    upsert(tangkiId, item.tanki, ukuran.ukuranCairan, ukuran.ukuranAir);
  });

  const volumes = [...tankMap.values()]
    .map((tank) =>
      calcVolumeBarrel(tank.ukuranCairan, tank.ukuranAir, tank.factorTank),
    )
    .filter((volume) => volume !== null);

  return {
    jumlahTanki: tankMap.size,
    barrel: volumes.length ? sumRounded(volumes) : null,
  };
};

const getVolumeBongkarKeBAK3S = (ba, pengisianList) => {
  const tankMap = new Map();
  const upsert = (tangkiId, tanki, ukuran) => {
    if (!tangkiId) return;
    const existing = tankMap.get(tangkiId) || {};
    tankMap.set(tangkiId, {
      factorTank: existing.factorTank ?? tanki?.factorTank,
      ukuranCairan: existing.ukuranCairan ?? ukuran.ukuranCairan,
      ukuranAir: existing.ukuranAir ?? ukuran.ukuranAir,
      ukuranCairanAkhir: existing.ukuranCairanAkhir ?? ukuran.ukuranCairanAkhir,
      ukuranAirAkhir: existing.ukuranAirAkhir ?? ukuran.ukuranAirAkhir,
    });
  };

  (ba?.BABongkarTankis || []).forEach((detail) => {
    upsert(detail.tangkiId ?? detail.tanki?.id, detail.tanki, {
      ukuranCairan: detail.ukuranCairan ?? ba?.ukuranCairan,
      ukuranAir: detail.ukuranAir ?? ba?.ukuranAir,
      ukuranCairanAkhir: detail.ukuranCairanAkhir,
      ukuranAirAkhir: detail.ukuranAirAkhir,
    });
  });

  (pengisianList || []).forEach((item) => {
    const tangkiId = item.tangkiId ?? item.tanki?.id;
    upsert(tangkiId, item.tanki, getUkuranForTanki(ba, tangkiId));
  });

  const volumes = [...tankMap.values()].map((tank) => {
    const ukuranAwal = parseUkuranBA(tank.ukuranCairan, tank.ukuranAir).uMin;
    const ukuranAkhir = parseUkuranBA(
      tank.ukuranCairanAkhir,
      tank.ukuranAirAkhir,
    ).uMin;
    const factor = Number(tank.factorTank);

    if (
      ukuranAwal === null ||
      ukuranAkhir === null ||
      !Number.isFinite(ukuranAwal) ||
      !Number.isFinite(ukuranAkhir) ||
      !Number.isFinite(factor) ||
      factor <= 0
    ) {
      return null;
    }

    return roundVolumeNumber((ukuranAwal - ukuranAkhir) * factor, 3);
  });

  return {
    jumlahTanki: tankMap.size,
    barrel:
      volumes.length && volumes.every((volume) => volume !== null)
        ? sumRounded(volumes)
        : null,
  };
};

const persenPerubahan = (current, previous) => {
  if (current === null || previous === null || !previous) return null;
  return ((current - previous) / previous) * 100;
};

const formatPersen = (value) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return null;
  }
  const rounded = Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  const prefix = rounded > 0 ? "+" : "";
  const label = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rounded);
  return `${prefix}${label}%`;
};

const EXCEL_HEADER_STYLE = {
  font: { bold: true, color: { argb: "FFFFFF" } },
  fill: {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "4472C4" },
  },
  alignment: { horizontal: "center", vertical: "middle", wrapText: true },
  border: {
    top: { style: "thin" },
    left: { style: "thin" },
    bottom: { style: "thin" },
    right: { style: "thin" },
  },
};

const EXCEL_DATA_STYLE = {
  border: {
    top: { style: "thin" },
    left: { style: "thin" },
    bottom: { style: "thin" },
    right: { style: "thin" },
  },
  alignment: { vertical: "middle", wrapText: true },
};

const EXCEL_LABEL_STYLE = {
  font: { bold: true },
  fill: {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "D9E2F3" },
  },
  border: EXCEL_DATA_STYLE.border,
  alignment: { vertical: "middle" },
};

const EXCEL_TOTAL_STYLE = {
  font: { bold: true },
  fill: {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "D9E2F3" },
  },
  border: EXCEL_DATA_STYLE.border,
  alignment: { vertical: "middle" },
};

const volumeLabelExcel = (volume, satuan) => {
  const lines = getVolumeAllSatuanLines(volume, satuan || "barrel");
  if (!lines) return "-";
  return lines.map((line) => line.label).join(" | ");
};

const volumeBarrelExcel = (volume, satuan) => {
  const barrel = barrelFromLiter(toLiter(volume, satuan || "barrel"));
  return barrel === null ? "" : barrel;
};

const formatSelisihExcel = (value, percent) => {
  if (value === null || value === undefined) return "-";
  const rounded = roundVolumeNumber(value, 3);
  const persen = formatPersen(percent);
  const prefix = rounded > 0 ? "+" : "";
  return `${prefix}${formatAngka(rounded)} barrel${persen ? ` (${persen})` : ""}`;
};

const autofitWorksheet = (worksheet, maxWidth = 42) => {
  worksheet.columns.forEach((column) => {
    let maxLength = 12;
    column.eachCell({ includeEmpty: true }, (cell) => {
      const raw = cell.value;
      const text =
        raw && typeof raw === "object" && raw.formula
          ? String(raw.result ?? "")
          : String(raw ?? "");
      if (text.length > maxLength) maxLength = text.length;
    });
    column.width = Math.min(maxLength + 2, maxWidth);
  });
};

const addExcelHeaderRow = (worksheet, headers) => {
  const row = worksheet.addRow(headers);
  row.height = 22;
  row.eachCell((cell) => {
    cell.style = EXCEL_HEADER_STYLE;
  });
  return row;
};

const addExcelDataRow = (worksheet, values, numberCols = []) => {
  const row = worksheet.addRow(values);
  row.eachCell((cell) => {
    cell.style = EXCEL_DATA_STYLE;
  });
  numberCols.forEach((col) => {
    if (typeof row.getCell(col).value === "number") {
      row.getCell(col).numFmt = "#,##0.000";
    }
  });
  return row;
};

const addEmptySheetNote = (worksheet, message) => {
  const row = worksheet.addRow([message]);
  row.getCell(1).font = { italic: true, color: { argb: "666666" } };
};

const downloadWorkbook = async (workbook, filename) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.URL.revokeObjectURL(url);
};

const VolumeBlock = ({ label, volume, satuan }) => (
  <Box>
    {label ? (
      <Text fontSize="xs" color="gray.500" mb={0.5}>
        {label}
      </Text>
    ) : null}
    <VolumeMultiSatuan
      volume={volume}
      satuan={satuan || "barrel"}
      primarySatuan="barrel"
    />
  </Box>
);

const SelisihVolume = ({ value, caption, percent }) => {
  const persenLabel = formatPersen(percent);

  if (value === null || value === undefined) {
    return (
      <Text fontSize="sm" color="gray.500">
        -
      </Text>
    );
  }

  const rounded = roundVolumeNumber(value, 3);
  const color =
    rounded === 0 ? "gray.500" : rounded < 0 ? "red.600" : "orange.600";

  if (rounded === 0) {
    return (
      <Box>
        {caption ? (
          <Text fontSize="xs" color="gray.500" mb={0.5}>
            {caption}
          </Text>
        ) : null}
        <Text fontSize="sm" color="gray.500" fontWeight="semibold">
          0{persenLabel ? ` (${persenLabel})` : ""}
        </Text>
      </Box>
    );
  }

  const lines = getVolumeAllSatuanLines(rounded, "barrel") || [];
  const prefix = rounded > 0 ? "+" : "";

  return (
    <Box>
      {caption ? (
        <Text fontSize="xs" color="gray.500" mb={0.5}>
          {caption}
        </Text>
      ) : null}
      <VStack align="start" spacing={0}>
        {lines.map(({ key, label }, index) => (
          <Text
            key={key}
            fontSize={index === 0 ? "md" : "xs"}
            fontWeight={index === 0 ? "semibold" : "normal"}
            color={index === 0 ? color : "gray.500"}
            lineHeight="short"
            whiteSpace="nowrap"
          >
            {prefix}
            {label}
            {index === 0 && persenLabel ? ` (${persenLabel})` : ""}
          </Text>
        ))}
      </VStack>
    </Box>
  );
};

function DetailBAK3S({ match }) {
  const bak3sId = match.params.id;
  const toast = useToast();

  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [sumurTidakValid, setSumurTidakValid] = useState([]);
  const [produksiPanel, setProduksiPanel] = useState({
    loading: false,
    saving: false,
    hasSavedProduksi: false,
    sumurList: [],
    inputs: {},
    satuanVolumeId: null,
    satuanVolumeOptions: [],
    relatedMitra: [],
    defaultProduksi: {},
    sumberReferensi: {},
    usedSumberDefault: false,
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editSnapshot, setEditSnapshot] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isHapusProduksiOpen, setIsHapusProduksiOpen] = useState(false);
  const [isDeletingProduksi, setIsDeletingProduksi] = useState(false);

  const fetchDetail = async () => {
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/tanki/get/bak3s/${bak3sId}`);
      setData(res.data.result || null);
    } catch (err) {
      console.error(err);
      setData(null);
      toast({
        title: "Gagal memuat data",
        description: err.response?.data?.error || err.message,
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProduksiPanel = async () => {
    if (!bak3sId) return;

    setProduksiPanel((prev) => ({
      ...prev,
      loading: true,
      hasSavedProduksi: false,
      sumurList: [],
      inputs: {},
      defaultProduksi: {},
      sumberReferensi: {},
      usedSumberDefault: false,
    }));

    try {
      const res = await axios.get(
        `${API_BASE}/tanki/get/produksi-sumur-k3s/${bak3sId}`,
      );

      const sumurList = res.data.resultSumurMinyak || [];
      const existingProduksi = res.data.resultProduksi || [];
      const defaultProduksiList = res.data.defaultProduksi || [];
      const satuanVolumeOptions = res.data.resultSatuanVolume || [];
      const existingBySumur = new Map(
        existingProduksi.map((item) => [item.sumurMinyakId, item]),
      );
      const defaultProduksi = {};
      defaultProduksiList.forEach((item) => {
        if (item?.sumurMinyakId && item?.produksi) {
          defaultProduksi[item.sumurMinyakId] = item.produksi;
        }
      });
      const sumberReferensi = {};
      (res.data.resultProduksiSumber || []).forEach((item) => {
        const sumurId = item?.sumurMinyakId;
        if (!sumurId) return;
        const nomor =
          item.suratJalan?.nomor ||
          (item.suratJalanId ? `SJ #${item.suratJalanId}` : null);
        if (!nomor) return;
        if (!sumberReferensi[sumurId]) sumberReferensi[sumurId] = [];
        if (!sumberReferensi[sumurId].includes(nomor)) {
          sumberReferensi[sumurId].push(nomor);
        }
      });
      Object.keys(sumberReferensi).forEach((sumurId) => {
        sumberReferensi[sumurId] = sumberReferensi[sumurId].join(", ");
      });
      const hasSavedProduksi = existingProduksi.length > 0;
      const inputs = {};
      let usedSumberDefault = false;

      sumurList.forEach((sumur) => {
        const existing = existingBySumur.get(sumur.id);
        const fromSumber = defaultProduksi[sumur.id];

        if (
          existing?.produksi !== null &&
          existing?.produksi !== undefined &&
          existing?.produksi !== ""
        ) {
          inputs[sumur.id] = existing.produksi;
        } else if (!hasSavedProduksi && fromSumber) {
          inputs[sumur.id] = fromSumber;
          usedSumberDefault = true;
        } else {
          inputs[sumur.id] = "";
        }
      });

      const defaultSatuanVolumeId =
        existingProduksi.find((p) => p.satuanVolumeId)?.satuanVolumeId ??
        res.data.defaultSatuanVolumeId ??
        satuanVolumeOptions[0]?.id ??
        null;

      setProduksiPanel((prev) => ({
        ...prev,
        loading: false,
        hasSavedProduksi: hasSavedProduksi,
        sumurList,
        inputs,
        satuanVolumeId: defaultSatuanVolumeId,
        satuanVolumeOptions,
        relatedMitra: res.data.relatedMitra || [],
        defaultProduksi,
        sumberReferensi,
        usedSumberDefault,
      }));
      setSumurTidakValid([]);
      setIsEditing(existingProduksi.length === 0);
      setEditSnapshot(null);
    } catch (err) {
      console.error(err);
      setProduksiPanel((prev) => ({ ...prev, loading: false }));
      toast({
        title: "Gagal memuat produksi",
        description:
          err.response?.data?.error || "Gagal memuat data produksi sumur",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    }
  };

  useEffect(() => {
    fetchDetail();
    fetchProduksiPanel();
  }, [bak3sId]);

  const handleProduksiInputChange = (sumurMinyakId, value) => {
    setProduksiPanel((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        [sumurMinyakId]: value,
      },
    }));
    if (!(parseProduksiNumber(value) > 0)) {
      setSumurTidakValid((prev) =>
        prev.filter((item) => item.id !== Number(sumurMinyakId)),
      );
    }
  };

  const labelSumurTidakValid = (item) => {
    const nama = item?.nama || `Sumur #${item?.id}`;
    return item?.nomor ? `${nama} (${item.nomor})` : nama;
  };

  const kosongkanSumurTidakValid = () => {
    const invalidIds = new Set(sumurTidakValid.map((item) => Number(item.id)));
    setProduksiPanel((prev) => {
      const inputs = { ...prev.inputs };
      Object.keys(inputs).forEach((key) => {
        if (invalidIds.has(Number(key))) inputs[key] = "";
      });
      return { ...prev, inputs };
    });
    setSumurTidakValid([]);
    toast({
      title: "Produksi sumur tidak valid dikosongkan",
      description:
        "Hanya produksi sumur yang ditolak yang dikosongkan. Produksi sumur lain, satuan, dan data BAK3S tidak diubah. Simpan kembali setelah nilai ini sesuai.",
      status: "info",
      duration: 6000,
      isClosable: true,
    });
  };

  const handleSatuanChange = (e) => {
    const nextId = e.target.value ? Number(e.target.value) : null;
    setProduksiPanel((prev) => {
      const fromSatuan = prev.satuanVolumeOptions.find(
        (opt) => opt.id === prev.satuanVolumeId,
      )?.satuan;
      const toSatuan = prev.satuanVolumeOptions.find(
        (opt) => opt.id === nextId,
      )?.satuan;

      return {
        ...prev,
        satuanVolumeId: nextId,
        inputs: convertProduksiInputsBySatuan(
          prev.inputs,
          fromSatuan,
          toSatuan,
        ),
        defaultProduksi: convertProduksiInputsBySatuan(
          prev.defaultProduksi,
          fromSatuan,
          toSatuan,
        ),
      };
    });
  };

  const totalProduksiInput = useMemo(() => {
    const total = Object.values(produksiPanel.inputs).reduce((sum, val) => {
      return sum + parseProduksiNumber(val);
    }, 0);
    return roundVolumeNumber(total, 3) ?? 0;
  }, [produksiPanel.inputs]);

  const produksiSatuanLabel = useMemo(() => {
    const selected = produksiPanel.satuanVolumeOptions.find(
      (opt) => opt.id === produksiPanel.satuanVolumeId,
    );
    return selected?.satuan || "Barrel";
  }, [produksiPanel.satuanVolumeOptions, produksiPanel.satuanVolumeId]);

  const isProduksiOverLimit = useMemo(
    () =>
      isVolumeOver(
        totalProduksiInput,
        produksiSatuanLabel,
        data?.produksi,
        "barrel",
      ),
    [totalProduksiInput, produksiSatuanLabel, data?.produksi],
  );

  const isProduksiExact = useMemo(
    () =>
      isVolumeEqual(
        totalProduksiInput,
        produksiSatuanLabel,
        data?.produksi,
        "barrel",
      ),
    [totalProduksiInput, produksiSatuanLabel, data?.produksi],
  );

  const produksiComparison = isProduksiOverLimit
    ? "over"
    : isProduksiExact
      ? "equal"
      : "under";

  const showMitraColumn = useMemo(() => {
    const ids = new Set(
      produksiPanel.sumurList.map((sumur) => sumur.mitraId).filter(Boolean),
    );
    return ids.size > 1;
  }, [produksiPanel.sumurList]);

  const startEditProduksi = () => {
    setEditSnapshot({
      inputs: { ...produksiPanel.inputs },
      satuanVolumeId: produksiPanel.satuanVolumeId,
    });

    setProduksiPanel((prev) => {
      const nextInputs = { ...prev.inputs };
      let usedSumberDefault = prev.usedSumberDefault;

      prev.sumurList.forEach((sumur) => {
        const current = nextInputs[sumur.id];
        const kosong =
          current === "" || current === null || current === undefined;
        const fromSumber = prev.defaultProduksi?.[sumur.id];
        if (kosong && fromSumber) {
          nextInputs[sumur.id] = fromSumber;
          usedSumberDefault = true;
        }
      });

      return {
        ...prev,
        inputs: nextInputs,
        usedSumberDefault,
      };
    });
    setIsEditing(true);
  };

  const cancelEditProduksi = () => {
    if (editSnapshot) {
      setProduksiPanel((prev) => ({
        ...prev,
        inputs: editSnapshot.inputs,
        satuanVolumeId: editSnapshot.satuanVolumeId,
        usedSumberDefault: false,
      }));
    }
    setIsEditing(false);
    setEditSnapshot(null);
    setSumurTidakValid([]);
  };

  const autoFillProduksiSumur = () => {
    const sumurList = produksiPanel.sumurList;
    if (sumurList.length === 0) {
      toast({
        title: "Tidak ada sumur",
        description: "Tidak ada data sumur minyak untuk diisi otomatis.",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    const defaultProduksi = produksiPanel.defaultProduksi || {};
    const hasSumberProduksi = sumurList.some(
      (sumur) => Number(defaultProduksi[sumur.id]) > 0,
    );
    if (!hasSumberProduksi) {
      toast({
        title: "Produksi surat jalan kosong",
        description:
          "Tidak ada produksi sumur dari surat jalan sebagai rujukan isi otomatis.",
        status: "warning",
        duration: 5000,
        isClosable: true,
      });
      return;
    }

    if (!produksiPanel.satuanVolumeId) {
      toast({
        title: "Satuan belum dipilih",
        description: "Pilih satuan volume produksi terlebih dahulu.",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    const targetVolume = convertVolumeBetweenSatuan(
      data?.produksi,
      "barrel",
      produksiSatuanLabel,
    );

    if (targetVolume == null || targetVolume <= 0) {
      toast({
        title: "Produksi BAK3S tidak valid",
        description: "Produksi BAK3S harus lebih dari 0 untuk isi otomatis.",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    setProduksiPanel((prev) => ({
      ...prev,
      inputs: distributeEqualDifference(
        targetVolume,
        sumurList,
        (sumur) => defaultProduksi[sumur.id],
      ),
    }));

    toast({
      title: "Isi otomatis",
      description:
        "Produksi K3S diisi dari produksi surat jalan dikurangi selisih (total produksi − produksi BAK3S) yang dibagi rata ke sumur.",
      status: "success",
      duration: 4000,
      isClosable: true,
    });
  };

  const saveProduksiSumur = async () => {
    const items = Object.entries(produksiPanel.inputs)
      .map(([sumurMinyakId, produksi]) => ({
        sumurMinyakId: parseInt(sumurMinyakId, 10),
        produksi: parseProduksiNumber(produksi),
      }))
      .filter((item) => item.produksi > 0);

    if (!produksiPanel.satuanVolumeId) {
      toast({
        title: "Satuan belum dipilih",
        description: "Pilih satuan volume produksi terlebih dahulu.",
        status: "warning",
        duration: 5000,
        isClosable: true,
      });
      return;
    }

    if (isProduksiOverLimit) {
      toast({
        title: "Total produksi melebihi acuan",
        description: `Total produksi tidak boleh lebih dari produksi BAK3S (${formatAngka(data?.produksi)} barrel)`,
        status: "warning",
        duration: 5000,
        isClosable: true,
      });
      return;
    }

    setProduksiPanel((prev) => ({ ...prev, saving: true }));

    try {
      await axios.post(`${API_BASE}/tanki/post/produksi-sumur-k3s`, {
        BAK3SId: bak3sId,
        satuanVolumeId: produksiPanel.satuanVolumeId,
        items,
      });

      toast({
        title: "Berhasil",
        description: "Produksi sumur K3S berhasil disimpan.",
        status: "success",
        duration: 4000,
        isClosable: true,
      });

      await Promise.all([fetchDetail(), fetchProduksiPanel()]);
      setIsEditing(false);
      setEditSnapshot(null);
      setSumurTidakValid([]);
    } catch (err) {
      console.error(err);
      const tidakValid = Array.isArray(err.response?.data?.sumurTidakValid)
        ? err.response.data.sumurTidakValid
            .map((item) => ({
              id: Number(item?.id),
              nama: item?.nama || null,
              nomor: item?.nomor || null,
            }))
            .filter((item) => Number.isInteger(item.id) && item.id > 0)
        : [];
      setSumurTidakValid(tidakValid);
      const namaSumur = tidakValid.map(labelSumurTidakValid).join(", ");
      toast({
        title: "Gagal menyimpan",
        description: tidakValid.length
          ? `${err.response?.data?.error}. Kosongkan produksi: ${namaSumur}. Data lain tidak perlu diubah.`
          : err.response?.data?.error || "Gagal menyimpan produksi sumur",
        status: "error",
        duration: 7000,
        isClosable: true,
      });
    } finally {
      setProduksiPanel((prev) => ({ ...prev, saving: false }));
    }
  };

  const hapusProduksiSumur = async () => {
    setIsDeletingProduksi(true);
    try {
      const res = await axios.post(
        `${API_BASE}/tanki/delete/produksi-sumur-k3s/${bak3sId}`,
      );
      const deletedProduksi = Number(res.data?.deletedProduksi) || 0;

      toast({
        title: deletedProduksi > 0 ? "Berhasil" : "Tidak ada data",
        description:
          deletedProduksi > 0
            ? `${deletedProduksi} data produksi sumur K3S dihapus.`
            : "Tidak ada data produksi sumur K3S pada BAK3S ini.",
        status: deletedProduksi > 0 ? "success" : "info",
        duration: 4000,
        isClosable: true,
      });

      setIsHapusProduksiOpen(false);
      await Promise.all([fetchDetail(), fetchProduksiPanel()]);
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal menghapus",
        description:
          err.response?.data?.error || "Gagal menghapus produksi sumur K3S",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsDeletingProduksi(false);
    }
  };

  const fillProduksiSheet = (worksheet) => {
    const rows = produksiPanel.sumurList.map((sumur) => ({
      sumur,
      produksi: parseProduksiNumber(produksiPanel.inputs[sumur.id]),
      produksiSuratJalan: parseProduksiNumber(
        produksiPanel.defaultProduksi?.[sumur.id],
      ),
      suratJalan: produksiPanel.sumberReferensi?.[sumur.id] || "-",
      mitra: sumur.mitra?.nama || "-",
    }));

    const satuanLabel = produksiSatuanLabel || "Barrel";
    const targetBarrel = roundVolumeNumber(Number(data?.produksi), 3) ?? 0;
    const toBarrelFromSatuan = (value) =>
      convertVolumeBetweenSatuan(
        parseProduksiNumber(value),
        satuanLabel,
        "barrel",
      );
    const hasInputProduksi = produksiPanel.sumurList.some(
      (sumur) => parseProduksiNumber(produksiPanel.inputs?.[sumur.id]) > 0,
    );
    const produksiBak3sBarrel = allocateProduksiBak3sBarrel(
      targetBarrel,
      produksiPanel.sumurList,
      (sumur) =>
        toBarrelFromSatuan(
          hasInputProduksi
            ? produksiPanel.inputs?.[sumur.id]
            : produksiPanel.defaultProduksi?.[sumur.id],
        ),
    );

    addExcelHeaderRow(worksheet, [
      "No",
      "Nama Sumur",
      "Mitra",
      "Koordinat X",
      "Koordinat Y",
      "Surat Jalan",
      `Produksi Surat Jalan (${satuanLabel})`,
      `Produksi BAK3S (${satuanLabel})`,
      "Produksi BAK3S (Barrel)",
    ]);

    if (!rows.length) {
      addEmptySheetNote(worksheet, "Tidak ada data produksi sumur K3S.");
      autofitWorksheet(worksheet);
      return;
    }

    rows.forEach((item, index) => {
      const dataRow = addExcelDataRow(worksheet, [
        index + 1,
        item.sumur.nama || "-",
        item.mitra,
        excelNumber(item.sumur.longitude),
        excelNumber(item.sumur.latitude),
        item.suratJalan,
        item.produksiSuratJalan,
        item.produksi,
        produksiBak3sBarrel[item.sumur.id] ?? 0,
      ]);
      [4, 5].forEach((col) => {
        if (typeof dataRow.getCell(col).value === "number") {
          dataRow.getCell(col).numFmt = "0.00000000";
        }
      });
      [7, 8, 9].forEach((col) => {
        if (typeof dataRow.getCell(col).value === "number") {
          dataRow.getCell(col).numFmt = "#,##0.000";
        }
      });
    });

    const lastDataRow = rows.length + 1;
    const totalRow = worksheet.addRow([
      "",
      "Total",
      "",
      "",
      "",
      "",
      { formula: `SUM(G2:G${lastDataRow})` },
      { formula: `SUM(H2:H${lastDataRow})` },
      { formula: `SUM(I2:I${lastDataRow})` },
    ]);
    totalRow.eachCell((cell) => {
      cell.style = EXCEL_TOTAL_STYLE;
    });
    [7, 8, 9].forEach((col) => {
      totalRow.getCell(col).numFmt = "#,##0.000";
    });
    autofitWorksheet(worksheet);
  };

  const exportProduksiExcel = async () => {
    if (!produksiPanel.sumurList.length) {
      toast({
        title: "Tidak ada data",
        description: "Tidak ada data produksi sumur K3S untuk diekspor",
        status: "info",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    setIsExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      fillProduksiSheet(workbook.addWorksheet("Produksi Sumur K3S"));
      await downloadWorkbook(
        workbook,
        `Produksi_Sumur_K3S_BAK3S_${bak3sId}_${
          new Date().toISOString().split("T")[0]
        }.xlsx`,
      );

      toast({
        title: "Berhasil",
        description: "File Excel produksi sumur K3S berhasil diunduh",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal",
        description: err.message || "Gagal mengekspor data ke Excel",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const ba = data?.BABongkar;
  const tankiList = ba?.BABongkarTankis || [];
  const pengisianList = ba?.pengisianTankis || [];
  const tinggiPengukuranRows = useMemo(() => {
    const tankMap = new Map();
    const addTank = (tangkiId, tanki) => {
      if (tangkiId === null || tangkiId === undefined) return;
      const key = String(tangkiId);
      const existing = tankMap.get(key) || {};
      tankMap.set(key, {
        tangkiId,
        tanki: existing.tanki || tanki,
      });
    };

    tankiList.forEach((detail) => {
      addTank(detail.tangkiId ?? detail.tanki?.id, detail.tanki);
    });
    pengisianList.forEach((item) => {
      addTank(item.tangkiId ?? item.tanki?.id, item.tanki);
    });

    const rows = [];
    tankMap.forEach(({ tangkiId, tanki }, key) => {
      const pengisianByTank = pengisianList.filter(
        (item) => String(item.tangkiId ?? item.tanki?.id) === key,
      );
      const detail = tankiList.find(
        (item) => String(item.tangkiId ?? item.tanki?.id) === key,
      );
      const baValues = {
        ukuranCairan: detail?.ukuranCairan ?? ba?.ukuranCairan,
        ukuranAir: detail?.ukuranAir ?? ba?.ukuranAir,
        ukuranCairanAkhir: detail?.ukuranCairanAkhir,
        ukuranAirAkhir: detail?.ukuranAirAkhir,
      };

      if (pengisianByTank.length === 0) {
        rows.push({
          key: `tanki-${key}`,
          tangkiId,
          tanki,
          pengisian: null,
          baValues,
        });
        return;
      }

      pengisianByTank.forEach((pengisian) => {
        const kendaraan = getPengisianKendaraan(pengisian);
        rows.push({
          key: `pengisian-${pengisian.id}`,
          tangkiId,
          tanki,
          pengisian,
          ...kendaraan,
          baValues,
        });
      });
    });

    const sortedRows = rows.sort((a, b) => {
      const kodeA = a.tanki?.kode || `Tangki #${a.tangkiId}`;
      const kodeB = b.tanki?.kode || `Tangki #${b.tangkiId}`;
      const tankiOrder = String(kodeA).localeCompare(String(kodeB), "id", {
        numeric: true,
        sensitivity: "base",
      });
      if (tankiOrder !== 0) return tankiOrder;

      const cairanA = a.pengisian?.cairanAwal;
      const cairanB = b.pengisian?.cairanAwal;
      const hasCairanA =
        cairanA !== null &&
        cairanA !== undefined &&
        cairanA !== "" &&
        Number.isFinite(Number(cairanA));
      const hasCairanB =
        cairanB !== null &&
        cairanB !== undefined &&
        cairanB !== "" &&
        Number.isFinite(Number(cairanB));

      if (hasCairanA !== hasCairanB) return hasCairanA ? -1 : 1;
      if (!hasCairanA) return 0;
      return Number(cairanB) - Number(cairanA);
    });

    return sortedRows.map((row, index) => {
      const previousRow = sortedRows[index - 1];
      const isFirstForTank =
        !previousRow || String(previousRow.tangkiId) !== String(row.tangkiId);
      if (!isFirstForTank) return { ...row, isFirstForTank, tankRowSpan: 0 };

      let tankRowSpan = 1;
      while (
        sortedRows[index + tankRowSpan] &&
        String(sortedRows[index + tankRowSpan].tangkiId) ===
          String(row.tangkiId)
      ) {
        tankRowSpan += 1;
      }

      return { ...row, isFirstForTank, tankRowSpan };
    });
  }, [ba, tankiList, pengisianList]);
  const pengisianSuratJalanRows = useMemo(() => {
    const rows = [];
    pengisianList.forEach((pt) => {
      const konfirmasi = pt.konfirmasiPenerimaans || [];
      if (!konfirmasi.length) {
        rows.push({ key: `pt-${pt.id}`, pt, kp: null });
        return;
      }
      konfirmasi.forEach((kp) => {
        rows.push({
          key: `pt-${pt.id}-kp-${kp?.id || "empty"}`,
          pt,
          kp,
        });
      });
    });
    return rows;
  }, [pengisianList]);

  const perubahanVolume = useMemo(() => {
    const bak3sLiter = toLiter(data?.produksi, "barrel");
    const suratJalanMap = new Map();
    const konfirmasiMap = new Map();
    const grossList = [];
    const airList = [];

    pengisianList.forEach((pt) => {
      const satuan = pt.satuanVolume?.satuan || "Barrel";
      const grossLiter = toLiter(pt.gross, satuan);
      const airLiter = toLiter(pt.kandunganAir, satuan);
      grossList.push(grossLiter);
      airList.push(airLiter);

      (pt.konfirmasiPenerimaans || []).forEach((kp) => {
        const sj = kp.suratJalan;
        if (sj?.id && !suratJalanMap.has(sj.id)) {
          suratJalanMap.set(
            sj.id,
            toLiter(sj.volume, sj.satuanVolume?.satuan || "Barrel"),
          );
        }
        if (kp?.id && !konfirmasiMap.has(kp.id)) {
          const satuanKonfirmasi =
            kp.satuanVolume?.satuan || sj?.satuanVolume?.satuan || "Drum";
          konfirmasiMap.set(kp.id, toLiter(kp.volume, satuanKonfirmasi));
        }
      });
    });

    const totalSuratJalan = sumLiter(Array.from(suratJalanMap.values()));
    const totalKonfirmasi = sumLiter(Array.from(konfirmasiMap.values()));
    const totalGross = sumLiter(grossList);
    const totalAir = sumLiter(airList);
    const totalNett = totalGross === null ? null : totalGross - (totalAir || 0);

    const stage = (volumeLiter, satuan = "liter") => ({
      volume: satuan === "barrel" ? barrelFromLiter(volumeLiter) : volumeLiter,
      satuan,
      barrel: barrelFromLiter(volumeLiter),
    });

    const suratJalan = stage(totalSuratJalan);
    const konfirmasi = stage(totalKonfirmasi);
    const gross = stage(totalGross);
    const acuanGross =
      konfirmasi.barrel !== null ? konfirmasi.barrel : suratJalan.barrel;
    const captionGross =
      konfirmasi.barrel !== null
        ? "terhadap konfirmasi penerimaan"
        : "terhadap surat jalan";
    const nett = stage(totalNett);
    const totalBaBongkar = getTotalVolumeBABongkar(ba, pengisianList);
    const baBongkarBarrel = totalBaBongkar.barrel;
    const baBongkar = {
      volume: baBongkarBarrel,
      satuan: "barrel",
      barrel: baBongkarBarrel,
    };
    const baBongkarKeBAK3S = getVolumeBongkarKeBAK3S(ba, pengisianList);
    const bak3s = {
      volume: data?.produksi ?? null,
      satuan: "barrel",
      barrel: barrelFromLiter(bak3sLiter),
    };

    return [
      {
        key: "surat-jalan",
        tahap: "Surat Jalan",
        keterangan: `${suratJalanMap.size} surat jalan`,
        ...suratJalan,
        selisih: null,
        persen: null,
        selisihCaption: "Tahap awal",
      },
      {
        key: "konfirmasi",
        tahap: "Konfirmasi Penerimaan",
        keterangan: `${konfirmasiMap.size} konfirmasi, gross pengukuran`,
        ...konfirmasi,
        selisih: selisihBarrel(konfirmasi.barrel, suratJalan.barrel),
        persen: persenPerubahan(konfirmasi.barrel, suratJalan.barrel),
        selisihCaption: "terhadap surat jalan",
      },
      {
        key: "gross",
        tahap: "Gross",
        keterangan: `${pengisianList.length} pengisian`,
        ...gross,
        selisih: selisihBarrel(gross.barrel, acuanGross),
        persen: persenPerubahan(gross.barrel, acuanGross),
        selisihCaption: captionGross,
      },
      {
        key: "nett",
        tahap: "Nett",
        keterangan: "Gross − air",
        ...nett,
        air: totalAir,
        selisih: selisihBarrel(nett.barrel, gross.barrel),
        persen: persenPerubahan(nett.barrel, gross.barrel),
        selisihCaption: "terhadap gross",
      },
      {
        key: "ba-bongkar",
        tahap: "BA Bongkar",
        keterangan: `${totalBaBongkar.jumlahTanki} tangki, (ukuran cairan − ukuran air) × factor tank`,
        ...baBongkar,
        selisih: selisihBarrel(baBongkar.barrel, nett.barrel),
        persen: persenPerubahan(baBongkar.barrel, nett.barrel),
        selisihCaption: "terhadap nett",
      },
      {
        key: "bak3s",
        tahap: "BAK3S",
        keterangan: data?.id ? `Produksi BAK3S #${data.id}` : "Produksi",
        ...bak3s,
        selisih: selisihBarrel(bak3s.barrel, nett.barrel),
        persen: persenPerubahan(bak3s.barrel, nett.barrel),
        selisihCaption: "terhadap nett",
      },
      {
        key: "ba-bak3s",
        tahap: "BA Bongkar ke BAK3S",
        keterangan: `${baBongkarKeBAK3S.jumlahTanki} tanki, ((cairan awal − air awal) − (cairan akhir − air akhir)) × factor tank per tanki`,
        volume: null,
        satuan: "barrel",
        highlight: true,
        selisih: selisihBarrel(bak3s.barrel, baBongkarKeBAK3S.barrel),
        persen: persenPerubahan(bak3s.barrel, baBongkarKeBAK3S.barrel),
        selisihCaption: "terhadap volume bongkar",
      },
      {
        key: "sj-bak3s",
        tahap: "Surat Jalan ke BAK3S",
        keterangan: "Selisih keseluruhan",
        volume: null,
        satuan: "barrel",
        highlight: true,
        selisih: selisihBarrel(bak3s.barrel, suratJalan.barrel),
        persen: persenPerubahan(bak3s.barrel, suratJalan.barrel),
        selisihCaption: "terhadap surat jalan",
      },
    ];
  }, [ba, data, pengisianList]);

  const tankiLabels =
    tankiList
      .map((item) => item.tanki?.kode)
      .filter(Boolean)
      .join(", ") ||
    pengisianList
      .map((item) => item.tanki?.kode)
      .filter(Boolean)
      .join(", ") ||
    "-";

  const relatedMitraLabel =
    produksiPanel.relatedMitra
      .map((item) => item.nama || `Mitra #${item.id}`)
      .join(", ") || "-";

  const exportArsipBak3sExcel = async () => {
    if (!data) {
      toast({
        title: "Tidak ada data",
        description: "Data BAK3S belum dimuat.",
        status: "info",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    setIsExporting(true);
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "KPBPN";
      workbook.created = new Date();
      workbook.title = `Arsip BAK3S #${data.id}`;

      const uniqueSuratJalan = [];
      const seenSj = new Set();
      const uniqueKonfirmasi = [];
      const seenKp = new Set();
      pengisianList.forEach((pt) => {
        (pt.konfirmasiPenerimaans || []).forEach((kp) => {
          const sj = kp?.suratJalan;
          if (sj?.id && !seenSj.has(sj.id)) {
            seenSj.add(sj.id);
            uniqueSuratJalan.push(sj);
          }
          if (kp?.id && !seenKp.has(kp.id)) {
            seenKp.add(kp.id);
            uniqueKonfirmasi.push(kp);
          }
        });
      });

      const tankMap = new Map();
      const upsertTank = (tangkiId, tankiItem, ukuranCairan, ukuranAir) => {
        if (!tangkiId) return;
        const existing = tankMap.get(tangkiId) || {};
        tankMap.set(tangkiId, {
          kode: existing.kode || tankiItem?.kode,
          factorTank: existing.factorTank ?? tankiItem?.factorTank,
          ukuranCairan: existing.ukuranCairan ?? ukuranCairan,
          ukuranAir: existing.ukuranAir ?? ukuranAir,
        });
      };
      (ba?.BABongkarTankis || []).forEach((detail) => {
        upsertTank(
          detail.tangkiId ?? detail.tanki?.id,
          detail.tanki,
          detail.ukuranCairan ?? ba?.ukuranCairan,
          detail.ukuranAir ?? ba?.ukuranAir,
        );
      });
      pengisianList.forEach((item) => {
        const tangkiId = item.tangkiId ?? item.tanki?.id;
        const ukuran = getUkuranForTanki(ba, tangkiId);
        upsertTank(tangkiId, item.tanki, ukuran.ukuranCairan, ukuran.ukuranAir);
      });
      const baBongkarTotal = getTotalVolumeBABongkar(ba, pengisianList);

      const ringkasan = workbook.addWorksheet("Ringkasan");
      ringkasan.mergeCells("A1:B1");
      const titleCell = ringkasan.getCell("A1");
      titleCell.value = `Laporan Arsip BAK3S #${data.id}`;
      titleCell.font = { bold: true, size: 16, color: { argb: "1F4E79" } };
      ringkasan.getRow(1).height = 24;
      ringkasan.addRow([]);

      const ringkasanPairs = [
        ["Dicetak", new Date().toLocaleString("id-ID")],
        ["ID BAK3S", data.id],
        ["Tanggal BAK3S", formatTanggal(data.tanggal)],
        ["API", formatAngka(data.api)],
        ["BSNW", formatAngka(data.BSNW)],
        ["Produksi BAK3S", volumeLabelExcel(data.produksi, "barrel")],
        ["SG", formatAngka(data.sg)],
        ["Air BAK3S", formatAirBarrel(data.air)],
        ["Dibuat oleh", data.userKPBPN?.nama || "-"],
        ["Dokumen BAK3S", getDocumentName(data.dokumen) || "-"],
        ["ID BA Bongkar", ba?.id || "-"],
        ["Tanggal BA Bongkar", formatTanggal(ba?.tanggal)],
        ["Tangki", tankiLabels],
        ["Mitra terkait", relatedMitraLabel],
        ["Jumlah pengisian (BAST)", pengisianList.length],
        ["Jumlah surat jalan", uniqueSuratJalan.length],
        ["Jumlah konfirmasi penerimaan", uniqueKonfirmasi.length],
        [
          "Total volume BA Bongkar",
          volumeLabelExcel(baBongkarTotal.barrel, "barrel"),
        ],
        ["Dibuat oleh BA Bongkar", ba?.userKPBPN?.nama || "-"],
      ];
      ringkasanPairs.forEach(([label, value]) => {
        const row = ringkasan.addRow([label, value ?? "-"]);
        row.getCell(1).style = EXCEL_LABEL_STYLE;
        row.getCell(2).style = EXCEL_DATA_STYLE;
      });
      ringkasan.addRow([]);
      ringkasan.addRow(["Perubahan Volume Minyak"]).getCell(1).font = {
        bold: true,
        size: 12,
        color: { argb: "1F4E79" },
      };
      addExcelHeaderRow(ringkasan, [
        "No",
        "Tahap",
        "Keterangan",
        "Volume",
        "Volume (Barrel)",
        "Perubahan",
      ]);
      perubahanVolume.forEach((row, index) => {
        addExcelDataRow(
          ringkasan,
          [
            index + 1,
            row.tahap,
            row.keterangan,
            row.volume === null && row.air === undefined
              ? "-"
              : [
                  row.volume !== null && row.volume !== undefined
                    ? volumeLabelExcel(row.volume, row.satuan)
                    : null,
                  row.air !== undefined
                    ? `Air: ${volumeLabelExcel(row.air, "liter")}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" | ") || "-",
            row.barrel ?? "",
            row.selisih === null
              ? row.selisihCaption || "-"
              : formatSelisihExcel(row.selisih, row.persen),
          ],
          [5],
        );
      });
      autofitWorksheet(ringkasan, 55);
      ringkasan.getColumn(1).width = 32;
      ringkasan.getColumn(2).width = 36;

      const alur = workbook.addWorksheet("Pengisian Tanki SJ Penerimaan");
      addExcelHeaderRow(alur, [
        "No",
        "Nomor Surat Jalan",
        "Tanggal SJ",
        "Mitra",
        "Volume SJ",
        "Volume SJ (Barrel)",
        "Plat",
        "Supir",
        "Status SJ",
        "Tanggal Terima",
        "Jam Kedatangan",
        "Volume Diterima",
        "Volume Diterima (Barrel)",
        "Petugas PK",
        "Petugas Lab",
        "Uji Lab Mobil",
        "API Konfirmasi",
        "BSNW Konfirmasi",
        "Tanki",
        "Nomor Surat BAST",
        "Tanggal Pengisian",
        "Gross",
        "Gross (Barrel)",
        "Net",
        "Net (Barrel)",
        "Kandungan Air",
        "Saksi",
        "Catatan",
      ]);
      if (!pengisianSuratJalanRows.length) {
        addEmptySheetNote(alur, "Tidak ada data alur pengiriman.");
      } else {
        pengisianSuratJalanRows.forEach((row, index) => {
          const { pt, kp } = row;
          const sj = kp?.suratJalan;
          const satuanSj =
            sj?.satuanVolume?.satuan || kp?.satuanVolume?.satuan || "Barrel";
          const satuanPt = pt.satuanVolume?.satuan || "Barrel";
          const catatan = [kp?.catatan, pt.catatan].filter(Boolean).join(" • ");
          const ujiLabMobil = [...(kp?.ujiLabMobils || [])]
            .sort(
              (a, b) =>
                new Date(a.createdAt || 0).getTime() -
                new Date(b.createdAt || 0).getTime(),
            )
            .map((uji, ujiIndex) => {
              const waktuUji = uji.createdAt
                ? ` (${formatTanggal(uji.createdAt)} ${formatJam(uji.createdAt)})`
                : "";
              return `Uji #${ujiIndex + 1}${waktuUji}: Atas ${formatAngka(uji.hasilAtas)} | Tengah ${formatAngka(uji.hasilTengah)} | Bawah ${formatAngka(uji.hasilBawah)} | SG ${formatAngka(uji.sg)} | API ${formatAngka(uji.api)}`;
            })
            .join("\n");
          addExcelDataRow(
            alur,
            [
              index + 1,
              sj?.nomor || (sj?.id ? `Surat Jalan #${sj.id}` : "-"),
              formatTanggal(sj?.tanggal),
              sj?.mitra?.nama || "-",
              volumeLabelExcel(sj?.volume, satuanSj),
              volumeBarrelExcel(sj?.volume, satuanSj),
              sj?.transportir?.plat || "-",
              sj?.supir?.nama || "-",
              sj?.statusSuratJalan?.status || "-",
              formatTanggal(kp?.tanggal),
              formatJam(kp?.jamKedatangan),
              volumeLabelExcel(kp?.volume, satuanSj),
              volumeBarrelExcel(kp?.volume, satuanSj),
              kp?.userPK?.nama || "-",
              kp?.userLab?.nama || "-",
              ujiLabMobil || "-",
              excelNumber(kp?.api),
              excelNumber(kp?.BSNW),
              pt.tanki?.kode || (pt.id ? `#${pt.id}` : "-"),
              pt.nomorSurat || "-",
              formatTanggal(pt.tanggal),
              volumeLabelExcel(pt.gross, satuanPt),
              volumeBarrelExcel(pt.gross, satuanPt),
              volumeLabelExcel(pt.net, satuanPt),
              volumeBarrelExcel(pt.net, satuanPt),
              excelNumber(pt.kandunganAir),
              pt.saksi || "-",
              catatan || "-",
            ],
            [6, 13, 17, 18, 23, 25, 26],
          );
        });
      }
      autofitWorksheet(alur, 36);

      const sheetSj = workbook.addWorksheet("Surat Jalan");
      addExcelHeaderRow(sheetSj, [
        "No",
        "ID",
        "Nomor",
        "Tanggal",
        "Mitra",
        "Volume",
        "Volume (Barrel)",
        "Satuan",
        "Plat",
        "Supir",
        "Status",
      ]);
      if (!uniqueSuratJalan.length) {
        addEmptySheetNote(sheetSj, "Tidak ada surat jalan terkait.");
      } else {
        uniqueSuratJalan.forEach((sj, index) => {
          const satuan = sj.satuanVolume?.satuan || "Barrel";
          addExcelDataRow(
            sheetSj,
            [
              index + 1,
              sj.id,
              sj.nomor || "-",
              formatTanggal(sj.tanggal),
              sj.mitra?.nama || "-",
              excelNumber(sj.volume),
              volumeBarrelExcel(sj.volume, satuan),
              satuan,
              sj.transportir?.plat || "-",
              sj.supir?.nama || "-",
              sj.statusSuratJalan?.status || "-",
            ],
            [6, 7],
          );
        });
      }
      autofitWorksheet(sheetSj);

      const sheetKp = workbook.addWorksheet("Konfirmasi Penerimaan");
      addExcelHeaderRow(sheetKp, [
        "No",
        "ID",
        "Nomor",
        "Nomor Surat Jalan",
        "Tanggal Terima",
        "Jam Kedatangan",
        "Volume Diterima",
        "Volume Diterima (Barrel)",
        "Tinggi Cairan",
        "Volume Air",
        "Volume Akhir",
        "SG",
        "API",
        "BSNW",
        "Petugas PK",
        "Petugas Lab",
        "Catatan",
      ]);
      if (!uniqueKonfirmasi.length) {
        addEmptySheetNote(sheetKp, "Tidak ada konfirmasi penerimaan terkait.");
      } else {
        uniqueKonfirmasi.forEach((kp, index) => {
          const sj = kp.suratJalan;
          const satuan =
            kp.satuanVolume?.satuan || sj?.satuanVolume?.satuan || "Drum";
          addExcelDataRow(
            sheetKp,
            [
              index + 1,
              kp.id,
              kp.nomor || "-",
              sj?.nomor || (sj?.id ? `Surat Jalan #${sj.id}` : "-"),
              formatTanggal(kp.tanggal),
              formatJam(kp.jamKedatangan),
              excelNumber(kp.volume),
              volumeBarrelExcel(kp.volume, satuan),
              excelNumber(kp.tinggiCairan),
              excelNumber(kp.volumeAir),
              excelNumber(kp.volumeAkhir),
              excelNumber(kp.SG),
              excelNumber(kp.api),
              excelNumber(kp.BSNW),
              kp.userPK?.nama || "-",
              kp.userLab?.nama || "-",
              kp.catatan || "-",
            ],
            [7, 8, 9, 10, 11, 12, 13, 14],
          );
        });
      }
      autofitWorksheet(sheetKp);

      const sheetBast = workbook.addWorksheet("Pengisian Tanki BAST");
      addExcelHeaderRow(sheetBast, [
        "No",
        "ID",
        "Nomor Surat BAST",
        "Tanggal Pengisian",
        "Jam",
        "Tanki",
        "Gross",
        "Gross (Barrel)",
        "Net",
        "Net (Barrel)",
        "Kandungan Air",
        "BSW",
        "Penampilan Visual",
        "Warna",
        "Flow Meter",
        "Saksi",
        "Surat Jalan terkait",
        "Catatan",
      ]);
      if (!pengisianList.length) {
        addEmptySheetNote(sheetBast, "Tidak ada data pengisian tanki (BAST).");
      } else {
        pengisianList.forEach((pt, index) => {
          const satuan = pt.satuanVolume?.satuan || "Barrel";
          const sjNomor = (pt.konfirmasiPenerimaans || [])
            .map((kp) => kp.suratJalan?.nomor)
            .filter(Boolean)
            .join(", ");
          addExcelDataRow(
            sheetBast,
            [
              index + 1,
              pt.id,
              pt.nomorSurat || "-",
              formatTanggal(pt.tanggal),
              formatJam(pt.jam),
              pt.tanki?.kode || "-",
              excelNumber(pt.gross),
              volumeBarrelExcel(pt.gross, satuan),
              excelNumber(pt.net),
              volumeBarrelExcel(pt.net, satuan),
              excelNumber(pt.kandunganAir),
              excelNumber(pt.BSW),
              pt.penampilanVisual || "-",
              pt.warna || "-",
              excelNumber(pt.flowMeter),
              pt.saksi || "-",
              sjNomor || "-",
              pt.catatan || "-",
            ],
            [7, 8, 9, 10, 11, 12, 15],
          );
        });
      }
      autofitWorksheet(sheetBast);

      const sheetBa = workbook.addWorksheet("BA Bongkar");
      addExcelHeaderRow(sheetBa, [
        "ID BA",
        "Tanggal",
        "Tangki",
        "Mitra terkait",
        "Jumlah pengisian",
        "Total volume",
        "Dibuat oleh",
      ]);
      addExcelDataRow(
        sheetBa,
        [
          ba?.id ? `BA #${ba.id}` : "-",
          formatTanggal(ba?.tanggal),
          tankiLabels,
          relatedMitraLabel,
          pengisianList.length,
          volumeLabelExcel(baBongkarTotal.barrel, "barrel"),
          ba?.userKPBPN?.nama || "-",
        ],
        [5],
      );
      autofitWorksheet(sheetBa);

      const sheetBaDetail = workbook.addWorksheet("Detail Tanki BA Bongkar");
      addExcelHeaderRow(sheetBaDetail, [
        "No",
        "ID BA",
        "Tanggal",
        "Tangki",
        "Ukuran Cairan (cm)",
        "Ukuran Air (cm)",
        "Factor Tank",
        "Volume (Barrel)",
        "Volume",
        "Dibuat oleh",
      ]);
      const tankRows = [...tankMap.entries()];
      if (!tankRows.length) {
        addExcelDataRow(
          sheetBaDetail,
          [
            1,
            ba?.id || "-",
            formatTanggal(ba?.tanggal),
            tankiLabels,
            excelNumber(ba?.ukuranCairan),
            excelNumber(ba?.ukuranAir),
            "-",
            baBongkarTotal.barrel ?? "",
            volumeLabelExcel(baBongkarTotal.barrel, "barrel"),
            ba?.userKPBPN?.nama || "-",
          ],
          [5, 6, 8],
        );
      } else {
        tankRows.forEach(([tangkiId, tank], index) => {
          const volume = calcVolumeBarrel(
            tank.ukuranCairan,
            tank.ukuranAir,
            tank.factorTank,
          );
          addExcelDataRow(
            sheetBaDetail,
            [
              index + 1,
              ba?.id || "-",
              formatTanggal(ba?.tanggal),
              tank.kode || `#${tangkiId}`,
              excelNumber(tank.ukuranCairan),
              excelNumber(tank.ukuranAir),
              excelNumber(tank.factorTank),
              volume ?? "",
              volumeLabelExcel(volume, "barrel"),
              ba?.userKPBPN?.nama || "-",
            ],
            [5, 6, 7, 8],
          );
        });
      }
      autofitWorksheet(sheetBaDetail);

      const sheetTinggi = workbook.addWorksheet("Tinggi Pengukuran Tangki");
      addExcelHeaderRow(sheetTinggi, [
        "No",
        "Tangki",
        "ID Pengisian",
        "Supir",
        "Plat",
        "Cairan Awal Pengisian (cm)",
        "Cairan Akhir Pengisian (cm)",
        "Air Awal Pengisian (cm)",
        "Air Akhir Pengisian (cm)",
        "Cairan Awal BA Bongkar (cm)",
        "Cairan Akhir BA Bongkar (cm)",
        "Air Awal BA Bongkar (cm)",
        "Air Akhir BA Bongkar (cm)",
      ]);
      if (!tinggiPengukuranRows.length) {
        addEmptySheetNote(
          sheetTinggi,
          "Tidak ada data tinggi pengukuran tangki.",
        );
      } else {
        tinggiPengukuranRows.forEach((row, index) => {
          addExcelDataRow(
            sheetTinggi,
            [
              index + 1,
              row.tanki?.kode || `Tangki #${row.tangkiId}`,
              row.pengisian ? `#${row.pengisian.id}` : "-",
              row.supir || "-",
              row.plat || "-",
              excelNumber(row.pengisian?.cairanAwal),
              excelNumber(row.pengisian?.cairanAkhir),
              excelNumber(row.pengisian?.airAwal),
              excelNumber(row.pengisian?.airAkhir),
              excelNumber(row.baValues.ukuranCairan),
              excelNumber(row.baValues.ukuranCairanAkhir),
              excelNumber(row.baValues.ukuranAir),
              excelNumber(row.baValues.ukuranAirAkhir),
            ],
            [6, 7, 8, 9, 10, 11, 12, 13],
          );
        });
      }
      autofitWorksheet(sheetTinggi);

      const ujiLabList = ba?.ujiLabK3S || [];
      const sheetLab = workbook.addWorksheet("Uji Lab K3S");
      addExcelHeaderRow(sheetLab, [
        "No",
        "Tanggal",
        "Tangki",
        "API",
        "BSNW",
        "Suhu",
        "SG",
        "Kualitas",
      ]);
      if (!ujiLabList.length) {
        addEmptySheetNote(sheetLab, "Tidak ada data uji lab K3S.");
      } else {
        ujiLabList.forEach((lab, index) => {
          addExcelDataRow(
            sheetLab,
            [
              index + 1,
              formatTanggal(lab.tanggal),
              lab.tanki?.kode || "-",
              excelNumber(lab.api),
              excelNumber(lab.BSNW),
              excelNumber(lab.suhu),
              excelNumber(lab.sg),
              lab.kualitas || "-",
            ],
            [4, 5, 6, 7],
          );
        });
      }
      autofitWorksheet(sheetLab);

      fillProduksiSheet(workbook.addWorksheet("Produksi Sumur K3S"));

      const tanggalFile = data.tanggal
        ? new Date(data.tanggal).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0];
      await downloadWorkbook(
        workbook,
        `Arsip_BAK3S_${data.id}_${tanggalFile}.xlsx`,
      );

      toast({
        title: "Berhasil",
        description:
          "File Excel arsip BAK3S berhasil diunduh (surat jalan sampai BAK3S).",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal",
        description: err.message || "Gagal mengekspor arsip BAK3S ke Excel",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const renderDokumen = (dokumen) => {
    if (!dokumen) return "-";
    return (
      <Button
        as="a"
        href={getDocumentUrl(dokumen)}
        target="_blank"
        rel="noreferrer"
        size="xs"
        variant="link"
        colorScheme="orange"
      >
        {getDocumentName(dokumen) || "Unduh dokumen"}
      </Button>
    );
  };

  return (
    <LayoutKPBPN>
      <Box
        bgColor="secondary"
        pb={{ base: 6, md: "40px" }}
        px={{ base: 3, sm: 4, md: 6, lg: "30px" }}
        minH="90vh"
        maxW="100%"
      >
        <Container
          variant="primary"
          maxW="100%"
          p={{ base: 3, sm: 5, md: 6, lg: "30px" }}
          my={{ base: 3, md: "30px" }}
          minW={0}
        >
          <VStack align="stretch" spacing={2} mb={{ base: 4, md: 6 }}>
            <Button
              as={RouterLink}
              to="/tanki-kpbpn/ba-bongkar"
              variant="ghost"
              size="sm"
              alignSelf="flex-start"
              px={2}
              ml={-2}
            >
              ← Kembali ke BA Bongkar
            </Button>
            <Flex
              justify="space-between"
              align={{ base: "stretch", md: "flex-start" }}
              gap={3}
              wrap="wrap"
            >
              <Box minW={0}>
                <Heading
                  color="kpbpn"
                  size={{ base: "md", md: "lg" }}
                  wordBreak="break-word"
                >
                  Detail BAK3S
                </Heading>
                {data && (
                  <HStack mt={2} spacing={2} flexWrap="wrap">
                    <Text color="gray.600" fontWeight="medium" fontSize="sm">
                      BAK3S #{data.id}
                    </Text>
                    <Badge colorScheme="green">
                      BA Bongkar #{data.BABongkarId}
                    </Badge>
                  </HStack>
                )}
              </Box>
              {data ? (
                <Button
                  leftIcon={<BsFileEarmarkExcel />}
                  colorScheme="green"
                  size="sm"
                  onClick={exportArsipBak3sExcel}
                  isLoading={isExporting}
                  loadingText="Menyiapkan arsip..."
                  isDisabled={isLoading}
                  w={{ base: "full", sm: "auto" }}
                >
                  Unduh Laporan Excel
                </Button>
              ) : null}
            </Flex>
          </VStack>

          {isLoading ? (
            <Center py={10}>
              <Spinner size="lg" color="kpbpn" />
            </Center>
          ) : !data ? (
            <EmptyText>Data BAK3S tidak ditemukan.</EmptyText>
          ) : (
            <Stack spacing={{ base: 4, md: 5 }}>
              <SectionCard title="Data BAK3S">
                <Box overflowX="auto" maxW="100%">
                  <Table size="sm" variant="simple" minW="920px" bg="white">
                    <Thead bg="white">
                      <Tr>
                        <Th textTransform="capitalize">Tanggal</Th>
                        <Th textTransform="capitalize">API</Th>
                        <Th textTransform="capitalize">BSNW</Th>
                        <Th textTransform="capitalize">Produksi</Th>
                        <Th textTransform="capitalize">SG</Th>
                        <Th textTransform="capitalize">Air (barrel)</Th>
                        <Th textTransform="capitalize">Total volume</Th>
                        <Th textTransform="capitalize">Dibuat oleh</Th>
                        <Th textTransform="capitalize">Dokumen</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      <Tr>
                        <Td whiteSpace="nowrap">
                          {formatTanggal(data.tanggal)}
                        </Td>
                        <Td>{formatAngka(data.api)}</Td>
                        <Td>{formatAngka(data.BSNW)}</Td>
                        <Td>
                          <VolumeSummary
                            volume={data.produksi}
                            satuan="barrel"
                            compact={false}
                          />
                        </Td>
                        <Td>{formatAngka(data.sg)}</Td>
                        <Td>{formatAirBarrel(data.air)}</Td>
                        <Td>
                          <VolumeSummary
                            volume={getTotalVolumeBAK3S(data.produksi, data.air)}
                            satuan="barrel"
                            compact={false}
                          />
                        </Td>
                        <Td>{data.userKPBPN?.nama || "-"}</Td>
                        <Td>{renderDokumen(data.dokumen)}</Td>
                      </Tr>
                    </Tbody>
                  </Table>
                </Box>
              </SectionCard>

              <SectionCard title="BA Bongkar">
                <Box overflowX="auto" maxW="100%">
                  <Table size="sm" variant="simple" minW="860px" bg="white">
                    <Thead bg="white">
                      <Tr>
                        <Th textTransform="capitalize">ID BA</Th>
                        <Th textTransform="capitalize">Tanggal</Th>
                        <Th textTransform="capitalize">Tangki</Th>
                        <Th textTransform="capitalize">Mitra terkait</Th>
                        <Th textTransform="capitalize">Jumlah pengisian</Th>
                        <Th textTransform="capitalize">Total volume</Th>
                        <Th textTransform="capitalize">Dibuat oleh</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      <Tr>
                        <Td whiteSpace="nowrap">
                          {ba?.id ? `BA #${ba.id}` : "-"}
                        </Td>
                        <Td whiteSpace="nowrap">
                          {formatTanggal(ba?.tanggal)}
                        </Td>
                        <Td>{tankiLabels}</Td>
                        <Td>{relatedMitraLabel}</Td>
                        <Td>{pengisianList.length}</Td>
                        <Td>
                          <VolumeBlock
                            volume={
                              getTotalVolumeBABongkar(ba, pengisianList).barrel
                            }
                            satuan="barrel"
                          />
                        </Td>
                        <Td>{ba?.userKPBPN?.nama || "-"}</Td>
                      </Tr>
                    </Tbody>
                  </Table>
                </Box>
              </SectionCard>

              <SectionCard title="Tinggi Pengukuran Tangki">
                {tinggiPengukuranRows.length === 0 ? (
                  <EmptyText>
                    Belum ada data tinggi pengukuran tangki.
                  </EmptyText>
                ) : (
                  <>
                    <Text fontSize="sm" color="gray.600" mb={3}>
                      Pengisian Tanki dan BA Bongkar ditampilkan dalam cm.
                    </Text>
                    <Box overflowX="auto" maxW="100%">
                      <Table
                        size="sm"
                        variant="simple"
                        minW="1400px"
                        bg="white"
                      >
                        <Thead bg="white">
                          <Tr>
                            <Th rowSpan={3} textTransform="capitalize">
                              Tangki
                            </Th>
                            <Th rowSpan={3} textTransform="capitalize">
                              Pengisian
                            </Th>
                            <Th rowSpan={3} textTransform="capitalize">
                              Supir
                            </Th>
                            <Th rowSpan={3} textTransform="capitalize">
                              Plat
                            </Th>
                            <Th colSpan={4}>Pengisian Tanki (cm)</Th>
                            <Th colSpan={4}>BA Bongkar Tanki (cm)</Th>
                          </Tr>
                          <Tr>
                            <Th colSpan={2}>Cairan</Th>
                            <Th colSpan={2}>Air</Th>
                            <Th colSpan={2}>Cairan</Th>
                            <Th colSpan={2}>Air</Th>
                          </Tr>
                          <Tr>
                            <Th textTransform="capitalize">Awal</Th>
                            <Th textTransform="capitalize">Akhir</Th>
                            <Th textTransform="capitalize">Awal</Th>
                            <Th textTransform="capitalize">Akhir</Th>
                            <Th textTransform="capitalize">Awal</Th>
                            <Th textTransform="capitalize">Akhir</Th>
                            <Th textTransform="capitalize">Awal</Th>
                            <Th textTransform="capitalize">Akhir</Th>
                          </Tr>
                        </Thead>
                        <Tbody>
                          {tinggiPengukuranRows.map((row) => (
                            <Tr key={row.key}>
                              {row.isFirstForTank && (
                                <Td
                                  rowSpan={row.tankRowSpan}
                                  whiteSpace="nowrap"
                                >
                                  {row.tanki?.kode || `Tangki #${row.tangkiId}`}
                                </Td>
                              )}
                              <Td whiteSpace="nowrap">
                                {row.pengisian ? `#${row.pengisian.id}` : "-"}
                              </Td>
                              <Td>{row.supir || "-"}</Td>
                              <Td whiteSpace="nowrap">{row.plat || "-"}</Td>
                              <Td textAlign="left">
                                {formatAngka(row.pengisian?.cairanAwal)}
                              </Td>
                              <Td textAlign="left">
                                {formatAngka(row.pengisian?.cairanAkhir)}
                              </Td>
                              <Td textAlign="left">
                                {formatAngka(row.pengisian?.airAwal)}
                              </Td>
                              <Td textAlign="left">
                                {formatAngka(row.pengisian?.airAkhir)}
                              </Td>
                              {row.isFirstForTank && (
                                <>
                                  <Td
                                    rowSpan={row.tankRowSpan}
                                    textAlign="left"
                                  >
                                    {formatAngka(row.baValues.ukuranCairan)}
                                  </Td>
                                  <Td
                                    rowSpan={row.tankRowSpan}
                                    textAlign="left"
                                  >
                                    {formatAngka(
                                      row.baValues.ukuranCairanAkhir,
                                    )}
                                  </Td>
                                  <Td
                                    rowSpan={row.tankRowSpan}
                                    textAlign="left"
                                  >
                                    {formatAngka(row.baValues.ukuranAir)}
                                  </Td>
                                  <Td
                                    rowSpan={row.tankRowSpan}
                                    textAlign="left"
                                  >
                                    {formatAngka(row.baValues.ukuranAirAkhir)}
                                  </Td>
                                </>
                              )}
                            </Tr>
                          ))}
                        </Tbody>
                      </Table>
                    </Box>
                  </>
                )}
              </SectionCard>

              <SectionCard title="Perubahan Volume Minyak">
                <Text fontSize="sm" color="gray.600" mb={3}>
                  Urutan volume dimulai dari total surat jalan, gross konfirmasi
                  penerimaan, total gross pengisian, total nett (gross dikurangi
                  air), total volume BA Bongkar, sampai volume BAK3S. Perubahan
                  menampilkan selisih volume dan persentasenya. Baris konfirmasi
                  penerimaan membandingkan volume surat jalan dengan gross
                  pengukuran. Baris BAK3S membandingkan produksi terhadap nett.
                  Baris BA Bongkar memakai (ukuran cairan − ukuran air) × factor
                  tank per tangki. Baris BA Bongkar ke BAK3S memakai selisih
                  volume netto awal dan akhir per tangki, dikalikan factor tank,
                  lalu membandingkannya dengan produksi BAK3S. Baris terakhir
                  membandingkan BAK3S dengan surat jalan.
                </Text>
                <Box overflowX="auto" maxW="100%">
                  <Table size="sm" variant="simple" minW="640px" bg="white">
                    <Thead bg="white">
                      <Tr>
                        <Th textTransform="capitalize">No.</Th>
                        <Th textTransform="capitalize">Tahap</Th>
                        <Th textTransform="capitalize">Keterangan</Th>
                        <Th textTransform="capitalize">Volume</Th>
                        <Th textTransform="capitalize">Perubahan</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {perubahanVolume.map((row, index) => (
                        <Tr
                          key={row.key}
                          bg={row.highlight ? "orange.50" : undefined}
                        >
                          <Td>{index + 1}</Td>
                          <Td fontWeight="semibold" whiteSpace="nowrap">
                            {row.tahap}
                          </Td>
                          <Td>{row.keterangan}</Td>
                          <Td>
                            {row.volume === null && row.air === undefined ? (
                              "-"
                            ) : (
                              <Stack spacing={2}>
                                <VolumeBlock
                                  volume={row.volume}
                                  satuan={row.satuan}
                                />
                                {row.air !== undefined ? (
                                  <VolumeBlock
                                    label="Air"
                                    volume={row.air}
                                    satuan="liter"
                                  />
                                ) : null}
                              </Stack>
                            )}
                          </Td>
                          <Td>
                            {row.selisih === null ? (
                              <Text fontSize="sm" color="gray.500">
                                {row.selisihCaption}
                              </Text>
                            ) : (
                              <SelisihVolume
                                value={row.selisih}
                                percent={row.persen}
                                caption={row.selisihCaption}
                              />
                            )}
                          </Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </Box>
              </SectionCard>

              <SectionCard title="Pengisian Tanki, Surat Jalan & Penerimaan">
                {pengisianSuratJalanRows.length === 0 ? (
                  <EmptyText>
                    Belum ada data pengisian tanki, surat jalan, atau penerimaan
                    yang terhubung dengan BAK3S ini.
                  </EmptyText>
                ) : (
                  <Box overflowX="auto" maxW="100%">
                    <Table size="sm" variant="simple" minW="1640px" bg="white">
                      <Thead bg="white">
                        <Tr>
                          <Th textTransform="capitalize">No.</Th>
                          <Th textTransform="capitalize">Surat Jalan</Th>
                          <Th textTransform="capitalize">Tanggal SJ</Th>
                          <Th textTransform="capitalize">Mitra</Th>
                          <Th textTransform="capitalize">Volume SJ</Th>
                          <Th textTransform="capitalize">Plat</Th>
                          <Th textTransform="capitalize">Supir</Th>
                          <Th textTransform="capitalize">Tanggal Terima</Th>
                          <Th textTransform="capitalize">Jam</Th>
                          <Th textTransform="capitalize">Volume Diterima</Th>
                          <Th textTransform="capitalize">Petugas PK</Th>
                          <Th textTransform="capitalize">Petugas Lab</Th>
                          <Th textTransform="capitalize">Uji Lab Mobil</Th>
                          <Th textTransform="capitalize">API</Th>
                          <Th textTransform="capitalize">BSNW</Th>
                          <Th textTransform="capitalize">Tanki</Th>
                          <Th textTransform="capitalize">Nomor Surat</Th>
                          <Th textTransform="capitalize">Tanggal Pengisian</Th>
                          <Th textTransform="capitalize">Gross</Th>
                          <Th textTransform="capitalize">Net</Th>
                          <Th textTransform="capitalize">Kandungan Air</Th>
                          <Th textTransform="capitalize">Saksi</Th>
                          <Th textTransform="capitalize">Catatan</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {pengisianSuratJalanRows.map((row, index) => {
                          const { pt, kp } = row;
                          const sj = kp?.suratJalan;
                          const satuanSj =
                            sj?.satuanVolume?.satuan ||
                            kp?.satuanVolume?.satuan ||
                            "Barrel";
                          const satuanPt = pt.satuanVolume?.satuan || "Barrel";
                          const catatan = [kp?.catatan, pt.catatan]
                            .filter(Boolean)
                            .join(" • ");

                          return (
                            <Tr key={row.key}>
                              <Td>{index + 1}</Td>
                              <Td whiteSpace="nowrap">
                                {sj?.id ? (
                                  <Button
                                    as={RouterLink}
                                    to={`/pengiriman-kpbpn/detail-surat-jalan/${sj.id}`}
                                    size="xs"
                                    variant="link"
                                    colorScheme="orange"
                                    fontWeight="semibold"
                                  >
                                    {sj.nomor || `Surat Jalan #${sj.id}`}
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </Td>
                              <Td whiteSpace="nowrap">
                                {formatTanggal(sj?.tanggal)}
                              </Td>
                              <Td>{sj?.mitra?.nama || "-"}</Td>
                              <Td>
                                <VolumeMultiSatuan
                                  volume={sj?.volume}
                                  satuan={satuanSj}
                                />
                              </Td>
                              <Td whiteSpace="nowrap">
                                {sj?.transportir?.plat || "-"}
                              </Td>
                              <Td>{sj?.supir?.nama || "-"}</Td>
                              <Td whiteSpace="nowrap">
                                {formatTanggal(kp?.tanggal)}
                              </Td>
                              <Td>{formatJam(kp?.jamKedatangan)}</Td>
                              <Td>
                                <VolumeMultiSatuan
                                  volume={kp?.volume}
                                  satuan={satuanSj}
                                />
                              </Td>
                              <Td>{kp?.userPK?.nama || "-"}</Td>
                              <Td>{kp?.userLab?.nama || "-"}</Td>
                              <Td minW="240px">
                                {(kp?.ujiLabMobils || []).length ? (
                                  <Stack spacing={2}>
                                    {[...kp.ujiLabMobils]
                                      .sort(
                                        (a, b) =>
                                          new Date(a.createdAt || 0).getTime() -
                                          new Date(b.createdAt || 0).getTime(),
                                      )
                                      .map((uji, ujiIndex) => (
                                        <Box key={uji.id || ujiIndex}>
                                          <Text
                                            fontSize="xs"
                                            fontWeight="semibold"
                                          >
                                            Uji #{ujiIndex + 1}
                                            {uji.createdAt
                                              ? ` · ${formatTanggal(uji.createdAt)} ${formatJam(uji.createdAt)}`
                                              : ""}
                                          </Text>
                                          <Text fontSize="xs">
                                            Atas: {formatAngka(uji.hasilAtas)} ·
                                            Tengah:{" "}
                                            {formatAngka(uji.hasilTengah)} ·
                                            Bawah: {formatAngka(uji.hasilBawah)}
                                          </Text>
                                          <Text fontSize="xs">
                                            SG: {formatAngka(uji.sg)} · API:{" "}
                                            {formatAngka(uji.api)}
                                          </Text>
                                        </Box>
                                      ))}
                                  </Stack>
                                ) : (
                                  "-"
                                )}
                              </Td>
                              <Td>{formatAngka(kp?.api)}</Td>
                              <Td>{formatAngka(kp?.BSNW)}</Td>
                              <Td whiteSpace="nowrap">
                                {pt.tanki?.kode || `#${pt.id}`}
                              </Td>
                              <Td whiteSpace="nowrap">
                                {pt.nomorSurat || "-"}
                              </Td>
                              <Td whiteSpace="nowrap">
                                {formatTanggal(pt.tanggal)}
                              </Td>
                              <Td>
                                <VolumeMultiSatuan
                                  volume={pt.gross}
                                  satuan={satuanPt}
                                />
                              </Td>
                              <Td>
                                <VolumeMultiSatuan
                                  volume={pt.net}
                                  satuan={satuanPt}
                                />
                              </Td>
                              <Td>{formatAngka(pt.kandunganAir)}</Td>
                              <Td>{pt.saksi || "-"}</Td>
                              <Td maxW="220px" whiteSpace="normal">
                                {catatan || "-"}
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  </Box>
                )}
              </SectionCard>

              <SectionCard
                title="Input Produksi Sumur"
                overflow="visible"
                minW={0}
                action={
                  produksiPanel.sumurList.length > 0 ? (
                    <Button
                      leftIcon={<BsFileEarmarkExcel />}
                      variant="outline"
                      colorScheme="green"
                      size="sm"
                      onClick={exportProduksiExcel}
                      isLoading={isExporting}
                      loadingText="Mengekspor..."
                      isDisabled={produksiPanel.loading}
                      w={{ base: "full", sm: "auto" }}
                    >
                      Export Excel
                    </Button>
                  ) : null
                }
              >
                {produksiPanel.loading ? (
                  <Stack spacing={3}>
                    <Skeleton height="20px" />
                    <Skeleton height="36px" />
                    <Skeleton height="36px" />
                  </Stack>
                ) : produksiPanel.sumurList.length === 0 ? (
                  <EmptyText>
                    Tidak ada sumur minyak terkait. Pastikan BA Bongkar
                    terhubung dengan pengisian tanki dan surat jalan mitra.
                  </EmptyText>
                ) : (
                  <>
                    <ProduksiStickyBar
                      totalProduksiInput={totalProduksiInput}
                      produksiSatuanLabel={produksiSatuanLabel}
                      acuanVolume={data.produksi}
                      acuanSatuan="barrel"
                      acuanLabel="Produksi BAK3S"
                      comparison={produksiComparison}
                      satuanVolumeId={produksiPanel.satuanVolumeId}
                      satuanVolumeOptions={produksiPanel.satuanVolumeOptions}
                      onSatuanChange={handleSatuanChange}
                      isEditing={isEditing}
                      saving={produksiPanel.saving}
                      canSave={
                        isEditing &&
                        !isProduksiOverLimit &&
                        Boolean(produksiPanel.satuanVolumeId) &&
                        !produksiPanel.loading
                      }
                      onEdit={startEditProduksi}
                      onCancel={cancelEditProduksi}
                      onSave={saveProduksiSumur}
                      onAutoFill={autoFillProduksiSumur}
                      showAutoFillButton={isEditing}
                      onDelete={() => setIsHapusProduksiOpen(true)}
                      showDeleteButton={
                        produksiPanel.hasSavedProduksi && !isEditing
                      }
                      deleting={isDeletingProduksi}
                    />

                    {produksiPanel.usedSumberDefault && (
                      <Text fontSize="sm" color="gray.600" mb={3}>
                        Nilai awal diisi dari produksi sumur surat jalan dengan
                        satuan aslinya. Mengubah satuan akan mengonversi nilai
                        produksi. Data yang sudah tersimpan di BAK3S tetap
                        diutamakan.
                      </Text>
                    )}

                    {sumurTidakValid.length > 0 && (
                      <Alert
                        status="error"
                        borderRadius="md"
                        mb={3}
                        alignItems="flex-start"
                      >
                        <AlertIcon />
                        <Box flex="1">
                          <AlertDescription fontSize="sm">
                            Sumur berikut tidak valid untuk mitra terkait:{" "}
                            {sumurTidakValid
                              .map(labelSumurTidakValid)
                              .join(", ")}
                            . Kosongkan produksinya, lalu simpan kembali.
                            Produksi sumur lain, satuan, surat jalan, dan data
                            BAK3S tidak diubah.
                          </AlertDescription>
                          <Button
                            mt={3}
                            size="sm"
                            colorScheme="red"
                            variant="outline"
                            onClick={kosongkanSumurTidakValid}
                          >
                            Kosongkan sumur tidak valid
                          </Button>
                        </Box>
                      </Alert>
                    )}

                    <ProduksiSumurList
                      sumurList={produksiPanel.sumurList}
                      inputs={produksiPanel.inputs}
                      isEditing={isEditing}
                      produksiSatuanLabel={produksiSatuanLabel}
                      showMitraColumn={showMitraColumn}
                      onInputChange={handleProduksiInputChange}
                      showSumberColumn
                      sumberInputs={produksiPanel.defaultProduksi}
                      sumberReferensi={produksiPanel.sumberReferensi}
                      invalidSumurIds={sumurTidakValid.map((item) => item.id)}
                    />
                  </>
                )}
              </SectionCard>
            </Stack>
          )}
        </Container>
      </Box>
      <Modal
        isOpen={isHapusProduksiOpen}
        onClose={() => {
          if (!isDeletingProduksi) setIsHapusProduksiOpen(false);
        }}
        isCentered
        closeOnOverlayClick={!isDeletingProduksi}
        closeOnEsc={!isDeletingProduksi}
      >
        <ModalOverlay />
        <ModalContent
          mx={4}
          w="auto"
          maxW={{ base: "calc(100vw - 2rem)", md: "md" }}
        >
          <ModalHeader pr={12} fontSize={{ base: "lg", md: "xl" }}>
            Hapus Produksi Sumur
          </ModalHeader>
          <ModalCloseButton isDisabled={isDeletingProduksi} />
          <ModalBody>
            <Text>
              Semua data produksi sumur K3S pada BAK3S{" "}
              <Text as="span" fontWeight="bold">
                #{bak3sId}
              </Text>{" "}
              akan dihapus. Data BAK3S dan produksi pada surat jalan tidak
              berubah.
            </Text>
          </ModalBody>
          <ModalFooter flexDir={{ base: "column-reverse", sm: "row" }} gap={2}>
            <Button
              variant="outline"
              w={{ base: "full", sm: "auto" }}
              onClick={() => setIsHapusProduksiOpen(false)}
              isDisabled={isDeletingProduksi}
            >
              Tutup
            </Button>
            <Button
              colorScheme="red"
              w={{ base: "full", sm: "auto" }}
              onClick={hapusProduksiSumur}
              isLoading={isDeletingProduksi}
            >
              Hapus Produksi
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </LayoutKPBPN>
  );
}

export default DetailBAK3S;
