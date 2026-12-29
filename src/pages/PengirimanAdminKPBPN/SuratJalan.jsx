import React, { useState, useEffect, useRef, useMemo } from "react";
import { Formik, Form } from "formik";
import * as Yup from "yup";
import axios from "axios";
import ReactPaginate from "react-paginate";
import {
  Box,
  Button,
  FormControl,
  FormLabel,
  Input,
  Text,
  VStack,
  useToast,
  Container,
  Thead,
  Table,
  Tr,
  Th,
  Td,
  Tbody,
  Heading,
  HStack,
  Divider,
  Badge,
  Flex,
  Spacer,
  SimpleGrid,
  Skeleton,
  Stack,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  FormErrorMessage,
  Textarea,
  useDisclosure,
  Image,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
  Collapse,
  AlertDialog,
  AlertDialogBody,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogContent,
  AlertDialogOverlay,
} from "@chakra-ui/react";
import { Select as Select2, AsyncSelect } from "chakra-react-select";
import { Link as RouterLink } from "react-router-dom";
import { BsChevronDown, BsChevronUp } from "react-icons/bs";
import { useSelector } from "react-redux";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";
import VolumeMultiSatuan from "../../Componets/VolumeMultiSatuan";
import {
  convertVolumeToLiter,
  formatVolumeNumber,
  LITER_PER_BARREL,
  LITER_PER_DRUM,
  roundVolumeNumber,
} from "../../lib/volumeSatuan";
import {
  userRedux,
  selectIsPetugasKeamananOnly,
} from "../../Redux/Reducers/auth";
import FotoPlaceholder from "../../assets/add_photo.png";
import "../../Style/pagination.css";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;

const getDownloadFileName = (contentDisposition, fallback) => {
  if (!contentDisposition) return fallback;
  const utf8Name = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Name?.[1]) {
    try {
      return decodeURIComponent(utf8Name[1]);
    } catch {
      return utf8Name[1];
    }
  }
  const quotedName = contentDisposition.match(/filename="([^"]+)"/i);
  if (quotedName?.[1]) return quotedName[1];
  const plainName = contentDisposition.match(/filename=([^;]+)/i);
  return plainName?.[1]?.trim() || fallback;
};

const readBlobError = async (error, fallback) => {
  if (error?.response?.data instanceof Blob) {
    try {
      const text = await error.response.data.text();
      const parsed = JSON.parse(text);
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return error?.response?.data?.error || fallback;
};

const getImageUrl = (path) => (path ? `${API_BASE}${path}` : null);

const createKonfirmasiKualitasJpg = async (ujiList, suratJalan) => {
  const ujis = Array.isArray(ujiList) ? ujiList : [ujiList];
  const getPhotoFields = (uji) => [
    { label: "Hasil Atas", value: uji.hasilAtas, field: "fotoAtas" },
    { label: "Hasil Tengah", value: uji.hasilTengah, field: "fotoTengah" },
    { label: "Hasil Bawah", value: uji.hasilBawah, field: "fotoBawah" },
  ];
  const photosByUji = await Promise.all(
    ujis.map((uji) =>
      Promise.all(
        getPhotoFields(uji).map(({ field, label }) => {
          const src = uji[`${field}Preview`] || getImageUrl(uji[field]);
          if (!src) return Promise.resolve(null);
          return new Promise((resolve, reject) => {
            const image = new window.Image();
            image.onload = () => resolve(image);
            image.onerror = () =>
              reject(new Error(`Foto ${label} gagal dimuat`));
            image.crossOrigin = "anonymous";
            image.src = src;
          });
        }),
      ),
    ),
  );

  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = Math.max(1160, 1160 + (ujis.length - 1) * 800);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Gagal menyiapkan gambar JPG");

  context.fillStyle = "#f3f6fa";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#17365d";
  context.fillRect(0, 0, canvas.width, 160);
  context.fillStyle = "#ffffff";
  context.font = "bold 40px Arial";
  context.fillText("KONFIRMASI KUALITAS", 64, 100);

  const suratJalanFields = [
    ["Nomor Surat Jalan", suratJalan?.nomor],
    ["Nomor Plat", suratJalan?.transportir?.plat],
    ["Nama Supir", suratJalan?.supir?.nama],
  ];
  const infoGap = 16;
  const infoWidth = (canvas.width - 128 - infoGap * 2) / 3;
  suratJalanFields.forEach(([label, value], index) => {
    const x = 64 + index * (infoWidth + infoGap);
    context.fillStyle = "#ffffff";
    context.fillRect(x, 205, infoWidth, 120);
    context.fillStyle = "#64748b";
    context.font = "bold 20px Arial";
    context.fillText(label, x + 20, 248);
    context.fillStyle = "#17365d";
    context.font = "bold 30px Arial";
    context.fillText(value || "-", x + 20, 294, infoWidth - 40);
  });

  const photoWidth = 480;
  const photoHeight = 640;
  ujis.forEach((uji, ujiIndex) => {
    const sectionTop = 365 + ujiIndex * 800;
    const photoTop = 475 + ujiIndex * 800;
    const average = getAverageHasilKualitas(uji);
    context.fillStyle = "#17365d";
    context.font = "bold 22px Arial";
    context.fillText(
      `UJI #${ujiIndex + 1}${
        uji.createdAt
          ? ` · ${new Date(uji.createdAt).toLocaleString("id-ID")}`
          : ""
      }`,
      64,
      sectionTop,
    );
    context.textAlign = "right";
    context.fillText(
      `Rata-rata: ${average === null ? "-" : formatVolumeNumber(average)}`,
      canvas.width - 64,
      sectionTop,
    );
    context.textAlign = "left";
    [
      ["SG", uji.sg],
      ["API", uji.api],
    ].forEach(([label, value], index) => {
      const metricWidth = (canvas.width - 128 - 16) / 2;
      const x = 64 + index * (metricWidth + 16);
      const metricTop = sectionTop + 20;
      context.fillStyle = "#ffffff";
      context.fillRect(x, metricTop, metricWidth, 70);
      context.fillStyle = "#64748b";
      context.font = "bold 18px Arial";
      context.fillText(label, x + 20, metricTop + 27);
      context.fillStyle = "#17365d";
      context.font = "bold 28px Arial";
      context.fillText(
        formatUjiLabMobilValue(value),
        x + 20,
        metricTop + 58,
        metricWidth - 40,
      );
    });
    getPhotoFields(uji).forEach(({ label, value }, index) => {
      const x = 64 + index * 496;
      context.fillStyle = "#ffffff";
      context.fillRect(x, photoTop, photoWidth, photoHeight);
      context.fillStyle = "#17365d";
      context.font = "bold 28px Arial";
      context.fillText(label, x + 20, photoTop + 48);
      context.fillStyle = "#64748b";
      context.font = "bold 30px Arial";
      context.fillText(
        value !== null && value !== undefined && value !== ""
          ? formatVolumeNumber(parseDecimalInput(value))
          : "-",
        x + 20,
        photoTop + 94,
      );
      const image = photosByUji[ujiIndex][index];
      if (image) {
        const imageX = x + 20;
        const imageY = photoTop + 125;
        const imageWidth = photoWidth - 40;
        const imageHeight = 490;
        const scale = Math.max(
          imageWidth / image.naturalWidth,
          imageHeight / image.naturalHeight,
        );
        const cropWidth = imageWidth / scale;
        const cropHeight = imageHeight / scale;
        context.drawImage(
          image,
          (image.naturalWidth - cropWidth) / 2,
          (image.naturalHeight - cropHeight) / 2,
          cropWidth,
          cropHeight,
          imageX,
          imageY,
          imageWidth,
          imageHeight,
        );
      } else {
        context.fillStyle = "#e8edf3";
        context.fillRect(x + 20, photoTop + 125, photoWidth - 40, 490);
        context.fillStyle = "#64748b";
        context.font = "22px Arial";
        context.textAlign = "center";
        context.fillText(
          "Foto tidak diunggah",
          x + photoWidth / 2,
          photoTop + 380,
        );
        context.textAlign = "left";
      }
    });
  });

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) =>
        result ? resolve(result) : reject(new Error("Gagal membuat file JPG")),
      "image/jpeg",
      0.92,
    );
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeName = String(suratJalan?.nomor || "surat-jalan").replace(
    /[\\/:*?"<>|]+/g,
    "-",
  );
  link.href = url;
  link.download = `konfirmasi-kualitas-${safeName}.jpg`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const isVolumeSamaTotalProduksi = (item) => {
  const rows = item?.produksiSumurs || [];
  if (!rows.length) return false;

  const volume = Number(item?.volume);
  if (!Number.isFinite(volume) || volume <= 0) return false;

  const satuanSurat = item?.satuanVolume?.satuan || "Barrel";
  const totalLiter = rows.reduce((sum, row) => {
    const liter = convertVolumeToLiter(
      row?.produksi,
      row?.satuanVolume?.satuan || satuanSurat,
    );
    return sum + (liter || 0);
  }, 0);
  const volumeLiter = convertVolumeToLiter(volume, satuanSurat);
  if (volumeLiter === null || totalLiter <= 0) return false;

  return (
    roundVolumeNumber(totalLiter / LITER_PER_BARREL, 3) ===
    roundVolumeNumber(volumeLiter / LITER_PER_BARREL, 3)
  );
};

const DECIMAL_INPUT_PATTERN = /^\d*[.,]?\d*$/;

const parseDecimalInput = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  let normalized = String(value).trim().replace(/\s/g, "");
  if (!normalized) return null;
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = normalized.replace(",", ".");
  }
  if (normalized === "." || normalized.endsWith(".")) {
    normalized = normalized.replace(/\.$/, "");
    if (!normalized) return null;
  }
  const num = parseFloat(normalized);
  return Number.isNaN(num) ? null : num;
};

const getAverageHasilKualitas = (uji) => {
  const values = [uji.hasilAtas, uji.hasilTengah, uji.hasilBawah].map(
    parseDecimalInput,
  );
  if (values.some((value) => value === null || !Number.isFinite(value))) {
    return null;
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
};

const getLatestUjiLabMobil = (konfirmasiPenerimaans) =>
  (konfirmasiPenerimaans || [])
    .flatMap((konfirmasi) => konfirmasi.ujiLabMobils || [])
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    )[0] || null;

const getLatestAverageHasilKualitas = (suratJalan) => {
  const latestUji = getLatestUjiLabMobil(suratJalan.konfirmasiPenerimaans);
  return latestUji ? getAverageHasilKualitas(latestUji) : null;
};

const formatUjiLabMobilValue = (value) => {
  const parsedValue = parseDecimalInput(value);
  return parsedValue === null ? "-" : formatVolumeNumber(parsedValue);
};

const toDecimalInput = (value) => {
  if (value === null || value === undefined || value === "") return "";
  return String(value).replace(".", ",");
};

const handleDecimalFieldChange = (setFieldValue, name) => (e) => {
  const raw = e.target.value;
  if (raw === "" || DECIMAL_INPUT_PATTERN.test(raw)) {
    setFieldValue(name, raw.replace(".", ","));
  }
};

const decimalFieldSchema = (label) =>
  Yup.string()
    .required(`${label} wajib diisi`)
    .test("is-decimal", `${label} harus angka valid`, (value) => {
      const str = String(value ?? "").trim();
      if (!str) return false;
      if (/^\d+[.,]$/.test(str)) return true;
      const num = parseDecimalInput(str);
      return num !== null && num >= 0;
    });

const optionalFotoSchema = (invalidMessage) =>
  Yup.mixed()
    .nullable()
    .test("is-file", invalidMessage, (value) => {
      if (!value) return true;
      return value instanceof File;
    });

const konfirmasiTibaSchema = Yup.object({
  jamKedatangan: Yup.string().required("Jam kedatangan wajib diisi"),
  foto: optionalFotoSchema("Foto tidak valid"),
});

const volumeSchema = Yup.number()
  .typeError("Volume harus angka")
  .positive("Volume harus lebih dari 0")
  .required("Volume wajib diisi");

const tinggiCairanSchema = Yup.string()
  .required("Tinggi cairan wajib diisi")
  .test("is-decimal", "Tinggi cairan harus angka valid", (value) => {
    const str = String(value ?? "").trim();
    if (!str) return false;
    if (/^\d+[.,]$/.test(str)) return true;
    const num = parseDecimalInput(str);
    return num !== null && num > 0;
  });

const volumeInputSchema = Yup.string()
  .required("Volume wajib diisi")
  .test("is-decimal", "Volume harus angka valid", (value) => {
    const str = String(value ?? "").trim();
    if (!str) return false;
    if (/^\d+[.,]$/.test(str)) return true;
    const num = parseDecimalInput(str);
    return num !== null && num > 0;
  });

const optionalPositiveDecimalFieldSchema = (label) =>
  Yup.string()
    .nullable()
    .test("is-decimal", `${label} harus angka lebih dari 0`, (value) => {
      const str = String(value ?? "").trim();
      if (!str) return true;
      if (/^\d+[.,]$/.test(str)) return true;
      const num = parseDecimalInput(str);
      return num !== null && num > 0;
    });

const isDimensiKosong = (value) => {
  if (value === null || value === undefined || value === "") return true;
  const num = parseDecimalInput(value);
  return num === null || num <= 0;
};

const calcVolumeDrum = (tinggiCm, panjangCm, lebarCm) => {
  const tinggi = parseDecimalInput(tinggiCm);
  const panjang = parseDecimalInput(panjangCm);
  const lebar = parseDecimalInput(lebarCm);
  if (
    tinggi === null ||
    panjang === null ||
    lebar === null ||
    tinggi <= 0 ||
    panjang <= 0 ||
    lebar <= 0
  ) {
    return null;
  }
  const liter = (tinggi * panjang * lebar) / 1000;
  return roundVolumeNumber(liter / LITER_PER_DRUM, 3);
};

const calcVolumeAkhir = (volume, volumeAir) => {
  const vol = parseDecimalInput(volume);
  const air = parseDecimalInput(volumeAir);
  if (vol === null || air === null || air > vol) return null;
  return roundVolumeNumber(vol - air, 3);
};

const volumeAirSchema = decimalFieldSchema("Volume air").test(
  "lte-volume",
  "Volume air tidak boleh lebih besar dari volume",
  function (value) {
    const air = parseDecimalInput(value);
    const volume = parseDecimalInput(this.parent.volume);
    if (air === null || volume === null) return true;
    return air <= volume;
  },
);

const konfirmasiBongkarSchema = Yup.object({
  tanggal: Yup.string().required("Tanggal wajib diisi"),
  catatan: Yup.string().nullable(),
  api: decimalFieldSchema("API"),
  BSNW: decimalFieldSchema("BSNW"),
  SG: decimalFieldSchema("SG"),
});

const konfirmasiVolumeBongkarSchema = konfirmasiBongkarSchema.shape({
  jamKedatangan: Yup.string().required("Jam wajib diisi"),
  tinggiCairan: tinggiCairanSchema,
  panjangTransportir: optionalPositiveDecimalFieldSchema("Panjang"),
  lebarTransportir: optionalPositiveDecimalFieldSchema("Lebar"),
  volume: volumeInputSchema,
  volumeAir: volumeAirSchema,
});

const konfirmasiEditSchema = konfirmasiBongkarSchema.shape({
  nomor: Yup.string().trim().required("Nomor konfirmasi wajib diisi"),
  volume: volumeSchema,
  volumeAir: volumeAirSchema,
});

const kualitasDecimalFieldSchema = (label) =>
  decimalFieldSchema(label).test(
    "decimal-precision",
    `${label} maksimal 2 angka desimal`,
    (value) => {
      const str = String(value ?? "")
        .trim()
        .replace(",", ".");
      const parsed = parseDecimalInput(value);
      return (
        parsed !== null &&
        parsed <= 99999999.99 &&
        /^\d+(?:\.\d{1,2})?$/.test(str)
      );
    },
  );

const ujiLabMobilSchema = Yup.object({
  hasilAtas: kualitasDecimalFieldSchema("Hasil atas"),
  hasilTengah: kualitasDecimalFieldSchema("Hasil tengah"),
  hasilBawah: kualitasDecimalFieldSchema("Hasil bawah"),
  sg: kualitasDecimalFieldSchema("SG"),
  api: kualitasDecimalFieldSchema("API"),
  fotoAtas: optionalFotoSchema("Foto atas tidak valid"),
  fotoTengah: optionalFotoSchema("Foto tengah tidak valid"),
  fotoBawah: optionalFotoSchema("Foto bawah tidak valid"),
});

const initialValuesKonfirmasi = {
  nomor: "",
  tanggal: "",
  jamKedatangan: "",
  userGougerId: null,
  userOperatorId: null,
  volume: "",
  tinggiCairan: "",
  panjangTransportir: "",
  lebarTransportir: "",
  volumeAir: "",
  volumeAkhir: "",
  catatan: "",
  api: "",
  BSNW: "",
  SG: "",
  foto: null,
  fotoPreview: "",
};

const initialValuesUjiLabMobil = {
  hasilAtas: "",
  hasilTengah: "",
  hasilBawah: "",
  sg: "",
  api: "",
  fotoAtas: null,
  fotoAtasPreview: "",
  fotoTengah: null,
  fotoTengahPreview: "",
  fotoBawah: null,
  fotoBawahPreview: "",
};

const getInitialValuesUjiLabMobil = (uji) =>
  uji
    ? {
        hasilAtas: toDecimalInput(uji.hasilAtas),
        hasilTengah: toDecimalInput(uji.hasilTengah),
        hasilBawah: toDecimalInput(uji.hasilBawah),
        sg: toDecimalInput(uji.sg),
        api: toDecimalInput(uji.api),
        fotoAtas: null,
        fotoAtasPreview: getImageUrl(uji.fotoAtas) || "",
        fotoTengah: null,
        fotoTengahPreview: getImageUrl(uji.fotoTengah) || "",
        fotoBawah: null,
        fotoBawahPreview: getImageUrl(uji.fotoBawah) || "",
      }
    : { ...initialValuesUjiLabMobil };

const FileUploadField = ({
  label,
  preview,
  onChange,
  error,
  touched,
  isRequired = true,
}) => {
  const inputRef = useRef(null);

  return (
    <FormControl isInvalid={touched && error} isRequired={isRequired}>
      <FormLabel>{label}</FormLabel>
      <Input
        ref={inputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg"
        capture="environment"
        display="none"
        required={false}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onChange(file);
            e.target.value = "";
          }
        }}
      />
      <Image
        src={preview || FotoPlaceholder}
        alt={label}
        w="100%"
        maxH="200px"
        objectFit="cover"
        borderRadius="md"
        border="1px solid"
        borderColor="gray.200"
        mb={2}
        cursor="pointer"
        onClick={() => inputRef.current?.click()}
      />
      <Button
        type="button"
        variant="secondary"
        w="100%"
        size="sm"
        onClick={() => inputRef.current?.click()}
      >
        Pilih Foto
      </Button>
      <FormErrorMessage>{error}</FormErrorMessage>
    </FormControl>
  );
};

const selectStyles = {
  menuPortalTarget: typeof document !== "undefined" ? document.body : undefined,
  styles: {
    menuPortal: (base) => ({ ...base, zIndex: 2000 }),
  },
  components: {
    DropdownIndicator: () => null,
    IndicatorSeparator: () => null,
  },
  chakraStyles: {
    container: (provided) => ({
      ...provided,
      borderRadius: "6px",
    }),
    control: (provided) => ({
      ...provided,
      backgroundColor: "terang",
      border: "0px",
      height: "50px",
      _hover: { borderColor: "yellow.700" },
      minHeight: "40px",
    }),
    option: (provided, state) => ({
      ...provided,
      bg: state.isFocused ? "kpbpn" : "white",
      color: state.isFocused ? "white" : "black",
    }),
  },
};

const filterSelectStyles = {
  menuPortalTarget: typeof document !== "undefined" ? document.body : undefined,
  styles: {
    menuPortal: (base) => ({ ...base, zIndex: 2000 }),
  },
  chakraStyles: {
    container: (provided) => ({
      ...provided,
      width: "100%",
    }),
    control: (provided) => ({
      ...provided,
      bg: "white",
      border: "1px solid",
      borderColor: "gray.200",
      borderRadius: "md",
      minH: "44px",
      h: "44px",
      boxShadow: "none",
      fontSize: "sm",
      _hover: { borderColor: "kpbpn" },
    }),
    valueContainer: (provided) => ({
      ...provided,
      px: 3,
    }),
    placeholder: (provided) => ({
      ...provided,
      color: "gray.400",
      fontSize: "sm",
    }),
    singleValue: (provided) => ({
      ...provided,
      fontSize: "sm",
      color: "gray.800",
    }),
    dropdownIndicator: (provided) => ({
      ...provided,
      bg: "transparent",
      color: "gray.500",
      px: 2,
    }),
    clearIndicator: (provided) => ({
      ...provided,
      color: "gray.400",
      px: 1,
    }),
    indicatorSeparator: (provided) => ({
      ...provided,
      display: "none",
    }),
    menuList: (provided) => ({
      ...provided,
      py: 1,
    }),
    option: (provided, state) => ({
      ...provided,
      fontSize: "sm",
      bg: state.isSelected ? "kpbpn" : state.isFocused ? "orange.50" : "white",
      color: state.isSelected ? "white" : "gray.800",
    }),
  },
};

const filterInputProps = {
  bg: "white",
  h: "44px",
  borderColor: "gray.200",
  borderRadius: "md",
  fontSize: "sm",
  _hover: { borderColor: "kpbpn" },
  _focusVisible: {
    borderColor: "kpbpn",
    boxShadow: "0 0 0 1px var(--chakra-colors-kpbpn)",
  },
};

const selectedFilterOption = (options, id) =>
  options.find((option) => option.value === id) || null;

const fullModalContentProps = {
  mx: { base: 0, md: 4 },
  my: { base: 0, md: "auto" },
  borderRadius: { base: 0, md: "md" },
  w: { base: "100%", md: "100%" },
  maxW: { base: "100vw", md: "xl" },
  h: { base: "100dvh", md: "auto" },
  minH: { base: "100dvh", md: "auto" },
  maxH: { base: "100dvh", md: "90vh" },
  minW: 0,
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  containerProps: {
    p: 0,
    alignItems: { base: "stretch", md: "center" },
    justifyContent: { base: "flex-start", md: "center" },
  },
};

const fullModalFormProps = {
  display: "flex",
  flexDirection: "column",
  flex: "1",
  minH: "0",
  overflow: "hidden",
};

const fullModalHeaderProps = {
  px: { base: 4, md: 6 },
  pr: 12,
  fontSize: { base: "lg", md: "xl" },
  flexShrink: 0,
};

const fullModalBodyProps = {
  px: { base: 4, md: 6 },
  flex: "1",
  overflowY: "auto",
  overflowX: "hidden",
  minH: "0",
};

const fullModalFooterProps = {
  flexDirection: { base: "column-reverse", sm: "row" },
  gap: { base: 2, sm: 3 },
  px: { base: 4, md: 6 },
  py: { base: 3, md: 4 },
  pb: { base: "max(12px, env(safe-area-inset-bottom))", md: 4 },
  flexShrink: 0,
};

const suratJalanSchema = Yup.object({
  nomor: Yup.string().nullable(),
  tanggal: Yup.string().required("Tanggal wajib diisi"),
  mitraId: Yup.mixed().nullable().required("Mitra wajib dipilih"),
  transportirId: Yup.mixed().nullable().required("Transportir wajib dipilih"),
  stasiunPengumpulMinyakId: Yup.mixed()
    .nullable()
    .required("Stasiun pengumpul minyak wajib dipilih"),
  asalMinyakId: Yup.mixed().nullable().required("Asal minyak wajib dipilih"),
  volume: Yup.number()
    .typeError("Volume harus angka")
    .positive("Volume harus lebih dari 0")
    .required("Volume wajib diisi"),
  satuanVolumeId: Yup.mixed()
    .nullable()
    .required("Satuan volume wajib dipilih"),
  supirId: Yup.mixed().nullable().required("Supir wajib dipilih"),
  jamDatang: Yup.string().required("Jam datang wajib diisi"),
  jamPergi: Yup.string().required("Jam pergi wajib diisi"),
});

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const toTimeInput = (value) => {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, "0")}:${String(
      value.getMinutes(),
    ).padStart(2, "0")}`;
  }
  const str = String(value).trim();
  const timeOnly = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (timeOnly) {
    return `${timeOnly[1].padStart(2, "0")}:${timeOnly[2]}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
};

const formatJam = (value) => toTimeInput(value) || "-";

const toDateTimeLocalInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

const markPriority = (item, label) =>
  Number(item?.prioritas) === 1 ? `${label} ★` : label;

const formatTransportirLabel = (val) => {
  if (!val) return "";
  const satuan = val?.satuanVolume?.satuan;
  const kapasitas = val?.kapasitas;
  let label = val.plat || `Transportir #${val.id}`;
  if (kapasitas) {
    label += ` (${kapasitas}${satuan ? ` ${satuan}` : ""})`;
  }
  return markPriority(val, label);
};

const formatSupirLabel = (val) => {
  if (!val) return "";
  const label = val.nama || `Supir #${val.id}`;
  return markPriority(val, label);
};

const formatMitraLabel = (val) => {
  if (!val) return "";
  return val.kode
    ? `${val.nama} (${val.kode})`
    : val.nama || `Mitra #${val.id}`;
};

const statusBadgeColor = (status) => {
  const value = String(status || "").toUpperCase();
  if (value === "TIBA") return "green";
  if (value === "TREATMENT") return "teal";
  if (value === "VOLUME") return "purple";
  if (value === "BONGKAR") return "orange";
  if (value === "KIRIM") return "blue";
  if (value === "BATAL") return "red";
  return "gray";
};

const formatAsalMinyakLabel = (val) => {
  if (!val) return "";
  if (val.nomor && val.asal) return `${val.nomor} - ${val.asal}`;
  return val.asal || val.nomor || `Asal #${val.id}`;
};

const KENDARAAN_OPERASIONAL_GROUPS = [
  {
    key: "dalamPerjalanan",
    title: "Dalam Perjalanan",
    hint: "Status KIRIM",
    color: "blue",
  },
  {
    key: "tiba",
    title: "Tiba",
    hint: "Status TIBA",
    color: "green",
  },
  {
    key: "bongkar",
    title: "Bongkar",
    hint: "Belum ada pengisian tangki",
    color: "orange",
  },
];

const KendaraanOperasionalBoard = ({ data, isLoading }) => (
  <SimpleGrid columns={{ base: 1, lg: 3 }} spacing={4} mb={6}>
    {KENDARAAN_OPERASIONAL_GROUPS.map((group) => {
      const items = data?.[group.key] || [];

      return (
        <Box
          key={group.key}
          border="1px solid"
          borderColor={`${group.color}.200`}
          borderRadius="lg"
          bg="white"
          overflow="hidden"
        >
          <Flex
            px={4}
            py={3}
            bg={`${group.color}.50`}
            align="center"
            justify="space-between"
            gap={3}
          >
            <Box>
              <Text fontWeight="bold" color={`${group.color}.700`}>
                {group.title}
              </Text>
              <Text fontSize="xs" color="gray.600">
                {group.hint}
              </Text>
            </Box>
            <Badge
              colorScheme={group.color}
              borderRadius="full"
              px={2.5}
              py={0.5}
            >
              {isLoading ? "…" : items.length}
            </Badge>
          </Flex>
          <Box maxH="280px" overflowY="auto" px={3} py={3}>
            {isLoading ? (
              <Stack spacing={3}>
                <Skeleton height="64px" borderRadius="md" />
                <Skeleton height="64px" borderRadius="md" />
              </Stack>
            ) : items.length === 0 ? (
              <Text fontSize="sm" color="gray.500" py={6} textAlign="center">
                Tidak ada kendaraan
              </Text>
            ) : (
              <Stack spacing={2}>
                {items.map((item) => (
                  <Box
                    key={item.id}
                    as={RouterLink}
                    to={`/pengiriman-kpbpn/detail-surat-jalan/${item.id}`}
                    display="block"
                    p={3}
                    borderRadius="md"
                    border="1px solid"
                    borderColor="gray.100"
                    _hover={{
                      bg: `${group.color}.50`,
                      borderColor: `${group.color}.200`,
                      textDecoration: "none",
                    }}
                  >
                    <Flex justify="space-between" align="start" gap={2}>
                      <Text fontWeight="bold" fontSize="sm" color="gray.800">
                        {item.plat || "Tanpa plat"}
                      </Text>
                      <Text
                        fontSize="xs"
                        color="gray.500"
                        textAlign="right"
                        flexShrink={0}
                      >
                        {item.nomor || "-"}
                      </Text>
                    </Flex>
                    <Text fontSize="xs" color="gray.600" mt={1}>
                      {[item.supir, item.mitra].filter(Boolean).join(" · ") ||
                        "-"}
                    </Text>
                    <Text fontSize="xs" color="gray.500" mt={1}>
                      {item.stasiun || "-"}
                      {" · "}
                      {item.volume != null
                        ? `${formatVolumeNumber(item.volume)} ${item.satuan || "Barrel"}`
                        : "-"}
                    </Text>
                  </Box>
                ))}
              </Stack>
            )}
          </Box>
        </Box>
      );
    })}
  </SimpleGrid>
);

const MobileField = ({ label, children }) => (
  <Box>
    <Text
      fontSize="xs"
      color="gray.500"
      fontWeight="semibold"
      textTransform="uppercase"
      letterSpacing="wide"
      mb={0.5}
    >
      {label}
    </Text>
    <Box fontSize="sm" color="gray.700">
      {children}
    </Box>
  </Box>
);

const SuratJalan = () => {
  const toast = useToast();
  const user = useSelector(userRedux);
  const isPetugasKeamanan = useSelector(selectIsPetugasKeamananOnly);
  const dataListRef = useRef(null);
  const formikRefKonfirmasi = useRef(null);
  const formikRefEdit = useRef(null);
  const formikRefKualitas = useRef(null);
  const cancelDeleteUjiLabMobilRef = useRef(null);
  const {
    isOpen: isEditOpen,
    onOpen: onEditOpen,
    onClose: onEditClose,
  } = useDisclosure();
  const {
    isOpen: isKonfirmasiOpen,
    onOpen: onKonfirmasiOpen,
    onClose: onKonfirmasiClose,
  } = useDisclosure();
  const {
    isOpen: isKualitasOpen,
    onOpen: onKualitasOpen,
    onClose: onKualitasClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteUjiLabMobilOpen,
    onOpen: onDeleteUjiLabMobilOpen,
    onClose: onDeleteUjiLabMobilClose,
  } = useDisclosure();
  const {
    isOpen: isDetailKonfirmasiOpen,
    onOpen: onDetailKonfirmasiOpen,
    onClose: onDetailKonfirmasiClose,
  } = useDisclosure();
  const {
    isOpen: isDeleteOpen,
    onOpen: onDeleteOpen,
    onClose: onDeleteClose,
  } = useDisclosure();
  const {
    isOpen: isBatalOpen,
    onOpen: onBatalOpen,
    onClose: onBatalClose,
  } = useDisclosure();
  const { isOpen: isFilterOpen, onToggle: onFilterToggle } = useDisclosure({
    defaultIsOpen: false,
  });
  const [selectedSuratJalan, setSelectedSuratJalan] = useState(null);
  const [editingSuratJalan, setEditingSuratJalan] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [batalTarget, setBatalTarget] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [selectedSuratJalanDetail, setSelectedSuratJalanDetail] =
    useState(null);
  const [dataKonfirmasi, setDataKonfirmasi] = useState([]);
  const [loadingDetailKonfirmasi, setLoadingDetailKonfirmasi] = useState(false);
  const [editingKonfirmasi, setEditingKonfirmasi] = useState(null);
  const [konfirmasiMode, setKonfirmasiMode] = useState("tiba");
  const [selectedKonfirmasiKualitas, setSelectedKonfirmasiKualitas] =
    useState(null);
  const [editingUjiLabMobil, setEditingUjiLabMobil] = useState(null);
  const [deleteUjiLabMobilTarget, setDeleteUjiLabMobilTarget] = useState(null);
  const [isDeletingUjiLabMobil, setIsDeletingUjiLabMobil] = useState(false);
  const [isExportingKualitas, setIsExportingKualitas] = useState(false);

  const [dataSuratJalan, setDataSuratJalan] = useState([]);
  const [kendaraanOperasional, setKendaraanOperasional] = useState({
    dalamPerjalanan: [],
    tiba: [],
    bongkar: [],
  });
  const [loadingKendaraan, setLoadingKendaraan] = useState(false);
  const [dataSeed, setDataSeed] = useState(null);
  const [userKPBPNOptions, setUserKPBPNOptions] = useState([]);
  const [page, setPage] = useState(0);
  const [limit] = useState(50);
  const [pages, setPages] = useState(0);
  const [rows, setRows] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const [mitraFilterId, setMitraFilterId] = useState(0);
  const [transportirFilterId, setTransportirFilterId] = useState(0);
  const [supirFilterId, setSupirFilterId] = useState(0);
  const [stasiunPengumpulMinyakFilterId, setStasiunPengumpulMinyakFilterId] =
    useState(0);
  const [asalMinyakFilterId, setAsalMinyakFilterId] = useState(0);
  const [statusSuratJalanFilterId, setStatusSuratJalanFilterId] = useState(0);
  const [tanggalAwal, setTanggalAwal] = useState("");
  const [tanggalAkhir, setTanggalAkhir] = useState("");
  const [sortBy, setSortBy] = useState("id");
  const [sortOrder, setSortOrder] = useState("DESC");

  const allSupir = dataSeed?.resultSupir || [];
  const mitraOptions = useMemo(
    () =>
      (dataSeed?.resultMitra || []).map((val) => ({
        value: val.id,
        label: val.nama || `Mitra #${val.id}`,
      })),
    [dataSeed],
  );
  const transportirOptions = useMemo(
    () =>
      (dataSeed?.resultTransportir || []).map((val) => ({
        value: val.id,
        label: markPriority(val, val.plat || `Transportir #${val.id}`),
      })),
    [dataSeed],
  );
  const supirOptions = useMemo(
    () =>
      allSupir.map((val) => ({
        value: val.id,
        label: formatSupirLabel(val),
      })),
    [allSupir],
  );
  const stasiunOptions = useMemo(
    () =>
      (dataSeed?.resultStasiunPengumpulMinyak || []).map((val) => ({
        value: val.id,
        label: val.nama,
      })),
    [dataSeed],
  );
  const statusOptions = useMemo(
    () =>
      (dataSeed?.resultStatusSuratJalan || []).map((val) => ({
        value: val.id,
        label: val.status || `Status #${val.id}`,
      })),
    [dataSeed],
  );
  const sortByOptions = [
    { value: "id", label: "Index" },
    { value: "tanggal", label: "Tanggal" },
    { value: "nomor", label: "Nomor" },
    { value: "volume", label: "Volume" },
  ];
  const sortOrderOptions =
    sortBy === "volume"
      ? [
          { value: "DESC", label: "Volume Terbesar" },
          { value: "ASC", label: "Volume Terkecil" },
        ]
      : sortBy === "nomor"
        ? [
            { value: "ASC", label: "Nomor A-Z" },
            { value: "DESC", label: "Nomor Z-A" },
          ]
        : sortBy === "tanggal"
          ? [
              { value: "DESC", label: "Tanggal Terbaru" },
              { value: "ASC", label: "Tanggal Terlama" },
            ]
          : [
              { value: "DESC", label: "Index Terbesar" },
              { value: "ASC", label: "Index Terkecil" },
            ];

  const initialValuesEdit = useMemo(() => {
    if (!editingSuratJalan) {
      return {
        nomor: "",
        tanggal: "",
        mitraId: null,
        transportirId: null,
        stasiunPengumpulMinyakId: null,
        asalMinyakId: null,
        volume: "",
        satuanVolumeId: null,
        supirId: null,
        jamDatang: "",
        jamPergi: "",
      };
    }

    return {
      nomor: editingSuratJalan.nomor || "",
      tanggal: toDateInput(editingSuratJalan.tanggal),
      mitraId: editingSuratJalan.mitraId || null,
      transportirId: editingSuratJalan.transportirId || null,
      stasiunPengumpulMinyakId:
        editingSuratJalan.stasiunPengumpulMinyakId || null,
      asalMinyakId: editingSuratJalan.asalMinyakId || null,
      volume: editingSuratJalan.volume ?? "",
      satuanVolumeId: editingSuratJalan.satuanVolumeId || null,
      supirId: editingSuratJalan.supirId || null,
      jamDatang: toDateTimeLocalInput(editingSuratJalan.jamDatang),
      jamPergi: toDateTimeLocalInput(editingSuratJalan.jamPergi),
    };
  }, [editingSuratJalan]);

  const initialValuesKonfirmasiForm = useMemo(() => {
    if (editingKonfirmasi) {
      return {
        tanggal:
          toDateInput(editingKonfirmasi.tanggal) || toDateInput(new Date()),
        jamKedatangan:
          toTimeInput(editingKonfirmasi.jamKedatangan) ||
          toTimeInput(new Date()),
        volume:
          konfirmasiMode === "volume-bongkar"
            ? toDecimalInput(editingKonfirmasi.volume)
            : (editingKonfirmasi.volume ?? selectedSuratJalan?.volume ?? ""),
        panjangTransportir: toDecimalInput(
          selectedSuratJalan?.transportir?.panjang,
        ),
        lebarTransportir: toDecimalInput(
          selectedSuratJalan?.transportir?.lebar,
        ),
        tinggiCairan: toDecimalInput(editingKonfirmasi.tinggiCairan),
        volumeAir: toDecimalInput(editingKonfirmasi.volumeAir),
        volumeAkhir: toDecimalInput(editingKonfirmasi.volumeAkhir),
        nomor: editingKonfirmasi.nomor || "",
        catatan: editingKonfirmasi.catatan || "",
        userGougerId: editingKonfirmasi.userGougerId ?? null,
        userOperatorId: editingKonfirmasi.userOperatorId ?? null,
        api: toDecimalInput(editingKonfirmasi.api),
        BSNW: toDecimalInput(editingKonfirmasi.BSNW),
        SG: toDecimalInput(editingKonfirmasi.SG),
        foto: null,
        fotoPreview: getImageUrl(editingKonfirmasi.foto) || "",
      };
    }

    return {
      ...initialValuesKonfirmasi,
      jamKedatangan: toTimeInput(new Date()),
      volume:
        konfirmasiMode === "volume-bongkar"
          ? ""
          : (selectedSuratJalan?.volume ?? ""),
    };
  }, [editingKonfirmasi, selectedSuratJalan, konfirmasiMode]);

  const formatTanggal = (d) =>
    d
      ? new Date(d).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "-";

  const scrollToDataList = () => {
    dataListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const changePage = ({ selected }) => {
    setPage(selected);
    scrollToDataList();
  };

  const fetchSeed = async () => {
    try {
      const res = await axios.get(`${API_BASE}/pengiriman/get/seed`);
      setDataSeed(res.data);
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description: "Gagal memuat data filter surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const fetchKendaraanOperasional = async () => {
    setLoadingKendaraan(true);
    try {
      const res = await axios.get(
        `${API_BASE}/pengiriman/get/kendaraan-operasional`,
      );
      setKendaraanOperasional({
        dalamPerjalanan: res.data.dalamPerjalanan || [],
        tiba: res.data.tiba || [],
        bongkar: res.data.bongkar || [],
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description: "Gagal memuat informasi kendaraan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setLoadingKendaraan(false);
    }
  };

  const fetchDataSuratJalan = async () => {
    setIsLoading(true);
    fetchKendaraanOperasional();
    try {
      const res = await axios.get(`${API_BASE}/pengiriman/get`, {
        params: {
          page,
          limit,
          mitraId: mitraFilterId || undefined,
          transportirId: transportirFilterId || undefined,
          supirId: supirFilterId || undefined,
          stasiunPengumpulMinyakId: stasiunPengumpulMinyakFilterId || undefined,
          asalMinyakId: asalMinyakFilterId || undefined,
          statusSuratJalanId: statusSuratJalanFilterId || undefined,
          startDate: tanggalAwal || undefined,
          endDate: tanggalAkhir || undefined,
          sortBy,
          sortOrder,
        },
      });
      setDataSuratJalan(res.data.result || []);
      setPage(res.data.page ?? page);
      setPages(res.data.totalPage || 0);
      setRows(res.data.totalRows || 0);
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description: "Gagal memuat data surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const verifikasiSuratJalan = async (id, mitraId) => {
    try {
      await axios.post(`${API_BASE}/pengiriman/verifikasi/${id}`, { mitraId });
      toast({
        title: "Berhasil",
        description: "Surat jalan berhasil diverifikasi",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
      fetchDataSuratJalan();
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error || "Gagal memverifikasi surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const ubahStatusTreatment = async (id) => {
    try {
      await axios.post(`${API_BASE}/pengiriman/treatment/${id}`);
      toast({
        title: "Berhasil",
        description: "Status surat jalan berhasil diubah menjadi TREATMENT",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
      fetchDataSuratJalan();
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          "Gagal mengubah status surat jalan menjadi TREATMENT",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const denyPetugasKeamanan = (description) => {
    if (!isPetugasKeamanan) return false;
    toast({
      title: "Akses ditolak",
      description,
      status: "error",
      duration: 4000,
      isClosable: true,
    });
    return true;
  };

  const openEditModal = (item) => {
    if (
      denyPetugasKeamanan("Petugas Keamanan tidak dapat mengubah surat jalan")
    ) {
      return;
    }
    setEditingSuratJalan(item);
    onEditOpen();
  };

  const handleCloseEditModal = () => {
    formikRefEdit.current?.resetForm();
    setEditingSuratJalan(null);
    onEditClose();
  };

  const openDeleteModal = (item) => {
    if (
      denyPetugasKeamanan("Petugas Keamanan tidak dapat menghapus surat jalan")
    ) {
      return;
    }
    setDeleteTarget(item);
    onDeleteOpen();
  };

  const handleCloseDeleteModal = () => {
    if (isDeleting) return;
    setDeleteTarget(null);
    onDeleteClose();
  };

  const openBatalModal = (item) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat membatalkan surat jalan",
      )
    ) {
      return;
    }
    if (item.statusSuratJalanId === 4) {
      toast({
        title: "Tidak dapat dibatalkan",
        description: "Surat jalan sudah berstatus BATAL",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }
    setBatalTarget(item);
    onBatalOpen();
  };

  const handleCloseBatalModal = () => {
    if (isCancelling) return;
    setBatalTarget(null);
    onBatalClose();
  };

  const handleBatalSuratJalan = async () => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat membatalkan surat jalan",
      )
    ) {
      return;
    }
    if (!batalTarget?.id) return;

    setIsCancelling(true);
    try {
      const res = await axios.post(
        `${API_BASE}/pengiriman/batal/${batalTarget.id}`,
      );
      const deletedProduksi = Number(res.data?.deletedProduksi) || 0;
      toast({
        title: "Berhasil",
        description:
          deletedProduksi > 0
            ? `Surat jalan berhasil dibatalkan. ${deletedProduksi} data produksi sumur dihapus.`
            : "Surat jalan berhasil dibatalkan",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
      setBatalTarget(null);
      onBatalClose();
      fetchDataSuratJalan();
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal membatalkan",
        description:
          err.response?.data?.error ||
          err.response?.data?.message ||
          "Gagal membatalkan surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDeleteSuratJalan = async () => {
    if (
      denyPetugasKeamanan("Petugas Keamanan tidak dapat menghapus surat jalan")
    ) {
      return;
    }
    if (!deleteTarget?.id) return;

    setIsDeleting(true);
    try {
      await axios.post(`${API_BASE}/pengiriman/delete/${deleteTarget.id}`);
      toast({
        title: "Berhasil",
        description: "Surat jalan berhasil dihapus",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
      setDeleteTarget(null);
      onDeleteClose();
      if (dataSuratJalan.length === 1 && page > 0) {
        setPage((prev) => prev - 1);
      } else {
        fetchDataSuratJalan();
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal menghapus",
        description:
          err.response?.data?.error ||
          err.response?.data?.message ||
          "Gagal menghapus surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const submitEditSuratJalan = async (values, { setSubmitting, resetForm }) => {
    if (!editingSuratJalan?.id) return;

    try {
      await axios.post(`${API_BASE}/pengiriman/edit/${editingSuratJalan.id}`, {
        nomor: values.nomor,
        tanggal: values.tanggal,
        mitraId: values.mitraId,
        transportirId: values.transportirId,
        stasiunPengumpulMinyakId: values.stasiunPengumpulMinyakId,
        asalMinyakId: values.asalMinyakId,
        volume: values.volume,
        satuanVolumeId: values.satuanVolumeId,
        supirId: values.supirId,
        jamDatang: values.jamDatang,
        jamPergi: values.jamPergi,
      });

      toast({
        title: "Berhasil",
        description: "Surat jalan berhasil diperbarui",
        status: "success",
        duration: 4000,
        isClosable: true,
      });

      resetForm();
      handleCloseEditModal();
      fetchDataSuratJalan();
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error || "Gagal memperbarui surat jalan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const openKonfirmasiModal = (item) => {
    if (isPetugasKeamanan && item.statusSuratJalanId !== 2) {
      denyPetugasKeamanan(
        "Petugas Keamanan hanya dapat melakukan konfirmasi kedatangan",
      );
      return;
    }
    setKonfirmasiMode("tiba");
    setEditingKonfirmasi(null);
    setSelectedSuratJalan(item);
    onKonfirmasiOpen();
  };

  const handleCloseKonfirmasiModal = () => {
    formikRefKonfirmasi.current?.resetForm();
    setEditingKonfirmasi(null);
    setSelectedSuratJalan(null);
    setKonfirmasiMode("tiba");
    onKonfirmasiClose();
  };

  const refreshDataKonfirmasi = async (suratJalanId) => {
    if (!suratJalanId) return;
    const res = await axios.get(
      `${API_BASE}/pengiriman/get/konfirmasi/${suratJalanId}`,
    );
    setDataKonfirmasi(res.data.result || []);
  };

  const openEditKonfirmasiModal = (kp, suratJalanItem, mode = "edit") => {
    const parentSuratJalan =
      suratJalanItem || selectedSuratJalanDetail || kp?.suratJalan || null;
    setKonfirmasiMode(mode);
    setEditingKonfirmasi(kp);
    setSelectedSuratJalan(parentSuratJalan);
    onKonfirmasiOpen();
  };

  const loadKonfirmasiForSuratJalan = async (item) => {
    const res = await axios.get(
      `${API_BASE}/pengiriman/get/konfirmasi/${item.id}`,
    );
    const list = res.data.result || [];
    if (!list.length) {
      toast({
        title: "Tidak ada konfirmasi",
        description:
          "Belum ada data konfirmasi penerimaan untuk surat jalan ini",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return null;
    }
    setSelectedSuratJalanDetail(item);
    setDataKonfirmasi(list);
    return list[0];
  };

  const openKonfirmasiKualitasFromList = async (item) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat melakukan konfirmasi kualitas",
      )
    ) {
      return;
    }

    try {
      const kp = await loadKonfirmasiForSuratJalan(item);
      if (!kp) return;
      setSelectedKonfirmasiKualitas(kp);
      setEditingUjiLabMobil(null);
      onKualitasOpen();
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error || "Gagal memuat data konfirmasi kualitas",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const handleCloseKualitasModal = () => {
    formikRefKualitas.current?.resetForm();
    setSelectedKonfirmasiKualitas(null);
    setEditingUjiLabMobil(null);
    onKualitasClose();
  };

  const openEditUjiLabMobil = (konfirmasi, uji) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat mengubah konfirmasi kualitas",
      )
    ) {
      return;
    }
    setSelectedKonfirmasiKualitas(konfirmasi);
    setEditingUjiLabMobil(uji);
    onKualitasOpen();
  };

  const openDeleteUjiLabMobil = (konfirmasi, uji) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat menghapus konfirmasi kualitas",
      )
    ) {
      return;
    }
    setDeleteUjiLabMobilTarget({ konfirmasi, uji });
    onDeleteUjiLabMobilOpen();
  };

  const handleCloseDeleteUjiLabMobil = () => {
    if (isDeletingUjiLabMobil) return;
    setDeleteUjiLabMobilTarget(null);
    onDeleteUjiLabMobilClose();
  };

  const handleDeleteUjiLabMobil = async () => {
    const target = deleteUjiLabMobilTarget;
    if (!target?.uji?.id) return;

    setIsDeletingUjiLabMobil(true);
    try {
      await axios.post(
        `${API_BASE}/pengiriman/delete/konfirmasi-kualitas/${target.uji.id}`,
      );
      setDeleteUjiLabMobilTarget(null);
      onDeleteUjiLabMobilClose();
      toast({
        title: "Berhasil",
        description: "Hasil uji kualitas berhasil dihapus",
        status: "success",
        duration: 4000,
        isClosable: true,
      });

      const suratJalanId =
        target.konfirmasi.suratJalanId || selectedSuratJalanDetail?.id;
      if (suratJalanId) {
        try {
          await refreshDataKonfirmasi(suratJalanId);
        } catch (refreshErr) {
          console.error(refreshErr);
          toast({
            title: "Data sudah dihapus",
            description:
              "Riwayat gagal dimuat ulang. Silakan buka kembali detailnya.",
            status: "warning",
            duration: 5000,
            isClosable: true,
          });
        }
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal menghapus",
        description:
          err.response?.data?.error || "Gagal menghapus hasil uji kualitas",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsDeletingUjiLabMobil(false);
    }
  };

  const unduhKonfirmasiKualitas = async (uji, suratJalan) => {
    setIsExportingKualitas(true);
    try {
      await createKonfirmasiKualitasJpg(uji, suratJalan);
      toast({
        title: "Berhasil",
        description: "Konfirmasi kualitas berhasil diunduh sebagai JPG",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal mengunduh",
        description: err.message || "Gagal membuat gambar konfirmasi kualitas",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsExportingKualitas(false);
    }
  };

  const openKonfirmasiVolumeBongkarFromList = async (item) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat melakukan konfirmasi volume dan bongkar",
      )
    ) {
      return;
    }
    try {
      const kp = await loadKonfirmasiForSuratJalan(item);
      if (!kp) return;
      openEditKonfirmasiModal(kp, item, "volume-bongkar");
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          "Gagal memuat data konfirmasi penerimaan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const openKonfirmasiBongkarFromList = async (item) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat melakukan konfirmasi bongkar",
      )
    ) {
      return;
    }
    try {
      const kp = await loadKonfirmasiForSuratJalan(item);
      if (!kp) return;
      openEditKonfirmasiModal(kp, item, "bongkar");
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          "Gagal memuat data konfirmasi penerimaan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const openEditKonfirmasiFromList = async (item) => {
    if (
      denyPetugasKeamanan(
        "Petugas Keamanan tidak dapat mengubah konfirmasi bongkar",
      )
    ) {
      return;
    }
    try {
      const kp = await loadKonfirmasiForSuratJalan(item);
      if (!kp) return;
      openEditKonfirmasiModal(kp, item, "edit");
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          "Gagal memuat data konfirmasi penerimaan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const handleCloseDetailKonfirmasiModal = () => {
    setSelectedSuratJalanDetail(null);
    setDataKonfirmasi([]);
    onDetailKonfirmasiClose();
  };

  const unduhBeritaAcara = async (konfirmasiId) => {
    const res = await axios.get(
      `${API_BASE}/pengiriman/get/cetak-konfirmasi/${konfirmasiId}`,
      { responseType: "blob" },
    );
    const url = window.URL.createObjectURL(
      new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      getDownloadFileName(
        res.headers?.["content-disposition"],
        `berita-acara-pengukuran-${konfirmasiId}.docx`,
      ),
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const unduhBeritaAcaraDenganPesan = async (konfirmasiId) => {
    try {
      await unduhBeritaAcara(konfirmasiId);
      toast({
        title: "Berhasil",
        description: "Berita acara pengukuran minyak bumi berhasil diunduh",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal",
        description: await readBlobError(
          err,
          "Gagal mengunduh berita acara pengukuran",
        ),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const unduhBeritaAcaraSuratJalan = async (suratJalanId) => {
    try {
      const lookup = await axios.get(
        `${API_BASE}/pengiriman/get/konfirmasi/${suratJalanId}`,
      );
      const kp = (lookup.data.result || []).find(
        (item) =>
          item.volume !== null &&
          item.volume !== undefined &&
          item.volume !== "",
      );
      if (!kp?.id) {
        toast({
          title: "Gagal",
          description: "Konfirmasi volume belum tersedia",
          status: "error",
          duration: 4000,
          isClosable: true,
        });
        return;
      }
      await unduhBeritaAcara(kp.id);
      toast({
        title: "Berhasil",
        description: "Berita acara pengukuran minyak bumi berhasil diunduh",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      console.error(err);
      toast({
        title: "Gagal",
        description: await readBlobError(
          err,
          "Gagal mengunduh berita acara pengukuran",
        ),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const openDetailKonfirmasiModal = async (item) => {
    setSelectedSuratJalanDetail(item);
    setLoadingDetailKonfirmasi(true);
    onDetailKonfirmasiOpen();

    try {
      const res = await axios.get(
        `${API_BASE}/pengiriman/get/konfirmasi/${item.id}`,
      );
      setDataKonfirmasi(res.data.result || []);
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          "Gagal memuat data konfirmasi penerimaan",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
      handleCloseDetailKonfirmasiModal();
    } finally {
      setLoadingDetailKonfirmasi(false);
    }
  };

  const submitKonfirmasiPenerimaan = async (
    values,
    { setSubmitting, resetForm },
  ) => {
    const isEdit = Boolean(editingKonfirmasi?.id);
    const suratJalanId = isEdit
      ? editingKonfirmasi.suratJalanId || selectedSuratJalan?.id
      : selectedSuratJalan?.id;

    if (!suratJalanId && !isEdit) {
      setSubmitting(false);
      toast({
        title: "Error!",
        description: "Surat jalan tidak ditemukan",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    if (konfirmasiMode !== "tiba" && !editingKonfirmasi?.id) {
      setSubmitting(false);
      toast({
        title: "Error!",
        description: "Data konfirmasi penerimaan tidak ditemukan",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    try {
      const formData = new FormData();
      const isTiba = konfirmasiMode === "tiba";
      const isVolumeBongkar = konfirmasiMode === "volume-bongkar";
      const isBongkar = isVolumeBongkar || konfirmasiMode === "bongkar";

      if (isPetugasKeamanan && !isTiba) {
        setSubmitting(false);
        toast({
          title: "Akses ditolak",
          description:
            "Petugas Keamanan hanya dapat melakukan konfirmasi kedatangan",
          status: "error",
          duration: 4000,
          isClosable: true,
        });
        return;
      }

      if (isTiba) {
        if (values.foto instanceof File) formData.append("foto", values.foto);
        formData.append("suratJalanId", suratJalanId);
        formData.append("jamKedatangan", values.jamKedatangan);
        if (user?.id) formData.append("userPKId", user.id);
        await axios.post(`${API_BASE}/pengiriman/post/konfirmasi`, formData);
      } else {
        formData.append("tahap", konfirmasiMode);
        if (isVolumeBongkar) {
          formData.append(
            "tinggiCairan",
            parseDecimalInput(values.tinggiCairan),
          );
          formData.append("volume", parseDecimalInput(values.volume));
          formData.append("volumeAir", parseDecimalInput(values.volumeAir));
          const panjang = parseDecimalInput(values.panjangTransportir);
          const lebar = parseDecimalInput(values.lebarTransportir);
          if (panjang !== null) formData.append("panjangTransportir", panjang);
          if (lebar !== null) formData.append("lebarTransportir", lebar);
        }
        formData.append("tanggal", values.tanggal);
        if (isVolumeBongkar) {
          formData.append("jamKedatangan", values.jamKedatangan);
        }
        formData.append("catatan", values.catatan || "");
        formData.append("api", parseDecimalInput(values.api) ?? "");
        formData.append("BSNW", parseDecimalInput(values.BSNW) ?? "");
        formData.append("SG", parseDecimalInput(values.SG) ?? "");
        formData.append("userGougerId", values.userGougerId ?? "");
        formData.append("userOperatorId", values.userOperatorId ?? "");
        if (!isBongkar) {
          formData.append("nomor", String(values.nomor || "").trim());
          const volumeAkhir = calcVolumeAkhir(values.volume, values.volumeAir);
          if (volumeAkhir === null) {
            setSubmitting(false);
            toast({
              title: "Volume akhir tidak valid",
              description: "Volume air tidak boleh lebih besar dari volume",
              status: "error",
              duration: 5000,
              isClosable: true,
            });
            return;
          }
          formData.append("volume", values.volume);
          formData.append(
            "volumeAir",
            parseDecimalInput(values.volumeAir) ?? "",
          );
          formData.append("volumeAkhir", volumeAkhir);
        }
        if (isBongkar && user?.id) formData.append("userLabId", user.id);
        if (values.foto instanceof File) formData.append("foto", values.foto);

        await axios.post(
          `${API_BASE}/pengiriman/edit/konfirmasi/${editingKonfirmasi.id}`,
          formData,
        );
      }

      let dokumenGagal = "";
      if (isVolumeBongkar) {
        try {
          await unduhBeritaAcara(editingKonfirmasi.id);
        } catch (downloadErr) {
          console.error(downloadErr);
          dokumenGagal = await readBlobError(
            downloadErr,
            "Berita acara pengukuran gagal diunduh",
          );
        }
      }

      toast({
        title: dokumenGagal ? "Sebagian berhasil" : "Berhasil",
        description: dokumenGagal
          ? `Konfirmasi volume dan bongkar tersimpan. ${dokumenGagal}`
          : isTiba
            ? "Konfirmasi kedatangan berhasil disimpan"
            : isVolumeBongkar
              ? "Konfirmasi volume dan bongkar berhasil disimpan. Berita acara pengukuran diunduh"
              : isBongkar
                ? "Konfirmasi bongkar berhasil disimpan"
                : "Konfirmasi penerimaan berhasil diperbarui",
        status: dokumenGagal ? "warning" : "success",
        duration: 4000,
        isClosable: true,
      });

      const detailSuratJalanId =
        selectedSuratJalanDetail?.id || (isEdit ? suratJalanId : null);

      if (isBongkar) {
        setSelectedSuratJalanDetail((current) =>
          current?.id === suratJalanId
            ? {
                ...current,
                statusSuratJalanId: 5,
                statusSuratJalan: {
                  ...current.statusSuratJalan,
                  status: "BONGKAR",
                },
              }
            : current,
        );
      }
      resetForm();
      handleCloseKonfirmasiModal();
      fetchDataSuratJalan();

      if (isEdit && detailSuratJalanId) {
        try {
          await refreshDataKonfirmasi(detailSuratJalanId);
        } catch (refreshErr) {
          console.error(refreshErr);
        }
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          (konfirmasiMode === "tiba"
            ? "Gagal menyimpan konfirmasi kedatangan"
            : konfirmasiMode === "volume-bongkar"
              ? "Gagal menyimpan konfirmasi volume dan bongkar"
              : konfirmasiMode === "bongkar"
                ? "Gagal menyimpan konfirmasi bongkar"
                : "Gagal memperbarui konfirmasi penerimaan"),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitUjiLabMobil = async (values, { setSubmitting }) => {
    const konfirmasiId = selectedKonfirmasiKualitas?.id;
    const isEdit = Boolean(editingUjiLabMobil?.id);
    if (!konfirmasiId) {
      setSubmitting(false);
      toast({
        title: "Error!",
        description: "Data konfirmasi penerimaan tidak ditemukan",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    try {
      const formData = new FormData();
      ["hasilAtas", "hasilTengah", "hasilBawah", "sg", "api"].forEach((field) =>
        formData.append(field, parseDecimalInput(values[field])),
      );
      ["fotoAtas", "fotoTengah", "fotoBawah"].forEach((field) => {
        if (values[field] instanceof File)
          formData.append(field, values[field]);
      });

      await axios.post(
        isEdit
          ? `${API_BASE}/pengiriman/edit/konfirmasi-kualitas/${editingUjiLabMobil.id}`
          : `${API_BASE}/pengiriman/post/konfirmasi-kualitas/${konfirmasiId}`,
        formData,
      );

      toast({
        title: "Berhasil",
        description: isEdit
          ? "Hasil uji kualitas berhasil diperbarui"
          : "Konfirmasi kualitas berhasil disimpan",
        status: "success",
        duration: 4000,
        isClosable: true,
      });
      const suratJalanId = selectedKonfirmasiKualitas.suratJalanId;
      onKualitasClose();
      setSelectedKonfirmasiKualitas(null);
      setEditingUjiLabMobil(null);
      if (suratJalanId) {
        try {
          await refreshDataKonfirmasi(suratJalanId);
        } catch (refreshErr) {
          console.error(refreshErr);
          toast({
            title: "Hasil sudah disimpan",
            description:
              "Riwayat gagal dimuat ulang. Silakan buka kembali detailnya.",
            status: "warning",
            duration: 5000,
            isClosable: true,
          });
        }
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Error!",
        description:
          err.response?.data?.error ||
          (isEdit
            ? "Gagal memperbarui hasil uji kualitas"
            : "Gagal menyimpan konfirmasi kualitas"),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetFilter = () => {
    setMitraFilterId(0);
    setTransportirFilterId(0);
    setSupirFilterId(0);
    setStasiunPengumpulMinyakFilterId(0);
    setAsalMinyakFilterId(0);
    setStatusSuratJalanFilterId(0);
    setTanggalAwal("");
    setTanggalAkhir("");
    setSortBy("id");
    setSortOrder("DESC");
  };
  ///catatan/
  const hasActiveFilter =
    mitraFilterId ||
    transportirFilterId ||
    supirFilterId ||
    stasiunPengumpulMinyakFilterId ||
    asalMinyakFilterId ||
    statusSuratJalanFilterId ||
    tanggalAwal ||
    tanggalAkhir ||
    sortBy !== "id" ||
    sortOrder !== "DESC";

  const renderAksi = (item, fullWidth = false) => {
    if (isPetugasKeamanan) {
      return (
        <Menu isLazy placement="bottom-end" strategy="fixed">
          <MenuButton
            as={Button}
            size="sm"
            variant="outline"
            rightIcon={<BsChevronDown />}
            w={fullWidth ? "full" : "auto"}
          >
            Aksi
          </MenuButton>
          <MenuList minW="200px" zIndex={20}>
            {item.statusSuratJalanId === 2 && (
              <MenuItem onClick={() => openKonfirmasiModal(item)}>
                Konfirmasi
              </MenuItem>
            )}
            <MenuItem onClick={() => openDetailKonfirmasiModal(item)}>
              Detail Konfirmasi
            </MenuItem>
          </MenuList>
        </Menu>
      );
    }

    const actions = [
      {
        key: "detail",
        label: "Detail",
        to: `/pengiriman-kpbpn/detail-surat-jalan/${item.id}`,
      },
      {
        key: "edit",
        label: "Edit",
        onClick: () => openEditModal(item),
      },
      {
        key: "detail-konfirmasi",
        label: "Detail Konfirmasi",
        onClick: () => openDetailKonfirmasiModal(item),
      },
    ];

    if (item.statusSuratJalanId === 1) {
      actions.push({
        key: "verifikasi",
        label: "Verifikasi",
        onClick: () => verifikasiSuratJalan(item.id, item.mitraId),
      });
    }

    if (item.statusSuratJalanId === 2) {
      actions.push({
        key: "konfirmasi",
        label: "Konfirmasi",
        onClick: () => openKonfirmasiModal(item),
      });
    }

    if (item.statusSuratJalanId === 3) {
      actions.push({
        key: "treatment",
        label: "Ubah ke Treatment",
        onClick: () => ubahStatusTreatment(item.id),
      });
    }

    if ([3, 7].includes(item.statusSuratJalanId)) {
      actions.push(
        {
          key: "konfirmasi-volume-bongkar",
          label: "Konfirmasi Volume dan Bongkar",
          onClick: () => openKonfirmasiVolumeBongkarFromList(item),
        },
        {
          key: "konfirmasi-kualitas",
          label: "Konfirmasi Kualitas",
          onClick: () => openKonfirmasiKualitasFromList(item),
        },
      );
    }

    if (item.statusSuratJalanId === 6) {
      actions.push(
        {
          key: "konfirmasi-bongkar",
          label: "Konfirmasi Bongkar",
          onClick: () => openKonfirmasiBongkarFromList(item),
        },
        {
          key: "konfirmasi-kualitas",
          label: "Konfirmasi Kualitas",
          onClick: () => openKonfirmasiKualitasFromList(item),
        },
        {
          key: "unduh-berita-acara",
          label: "Unduh Berita Acara",
          onClick: () => unduhBeritaAcaraSuratJalan(item.id),
        },
      );
    }

    if (item.statusSuratJalanId === 5) {
      actions.push(
        {
          key: "konfirmasi-kualitas",
          label: "Konfirmasi Kualitas",
          onClick: () => openKonfirmasiKualitasFromList(item),
        },
        {
          key: "unduh-berita-acara",
          label: "Unduh Berita Acara",
          onClick: () => unduhBeritaAcaraSuratJalan(item.id),
        },
        {
          key: "edit-konfirmasi",
          label: "Edit Konfirmasi",
          onClick: () => openEditKonfirmasiFromList(item),
        },
      );
    }

    if (item.statusSuratJalanId !== 4) {
      actions.push({
        key: "batal",
        label: "Batalkan",
        onClick: () => openBatalModal(item),
        destructive: true,
      });
    }

    actions.push({
      key: "hapus",
      label: "Hapus",
      onClick: () => openDeleteModal(item),
      destructive: true,
    });

    const destructiveIndex = actions.findIndex((action) => action.destructive);

    return (
      <Menu isLazy placement="bottom-end" strategy="fixed">
        <MenuButton
          as={Button}
          size="sm"
          variant="outline"
          rightIcon={<BsChevronDown />}
          w={fullWidth ? "full" : "auto"}
        >
          Aksi
        </MenuButton>
        <MenuList minW="200px" zIndex={20}>
          {actions.map((action, index) => (
            <React.Fragment key={action.key}>
              {destructiveIndex === index && index > 0 && <MenuDivider />}
              <MenuItem
                as={action.to ? RouterLink : undefined}
                to={action.to}
                onClick={action.onClick}
                color={action.destructive ? "red.500" : undefined}
                fontWeight={action.destructive ? "medium" : "normal"}
              >
                {action.label}
              </MenuItem>
            </React.Fragment>
          ))}
        </MenuList>
      </Menu>
    );
  };

  useEffect(() => {
    fetchSeed();
    const fetchUserKPBPN = async () => {
      try {
        const res = await axios.get(`${API_BASE}/user-kpbpn/get/user`, {
          params: { page: 0, limit: 1000 },
        });
        setUserKPBPNOptions(
          (res.data.result || []).map((item) => ({
            value: item.id,
            label: item.nama || item.namaPengguna || `Pengguna #${item.id}`,
          })),
        );
      } catch (err) {
        console.error(err);
        toast({
          title: "Error!",
          description: "Gagal memuat daftar petugas",
          status: "error",
          duration: 5000,
          isClosable: true,
        });
      }
    };
    fetchUserKPBPN();
  }, []);

  useEffect(() => {
    setPage(0);
  }, [
    mitraFilterId,
    transportirFilterId,
    supirFilterId,
    stasiunPengumpulMinyakFilterId,
    asalMinyakFilterId,
    statusSuratJalanFilterId,
    tanggalAwal,
    tanggalAkhir,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    fetchDataSuratJalan();
  }, [
    page,
    limit,
    mitraFilterId,
    transportirFilterId,
    supirFilterId,
    stasiunPengumpulMinyakFilterId,
    asalMinyakFilterId,
    statusSuratJalanFilterId,
    tanggalAwal,
    tanggalAkhir,
    sortBy,
    sortOrder,
  ]);

  const latestUjiLabMobil = getLatestUjiLabMobil(dataKonfirmasi);

  return (
    <LayoutKPBPN>
      <Box
        bgColor="secondary"
        pb={{ base: 6, md: "40px" }}
        px={{ base: 3, sm: 4, md: 6, lg: "30px" }}
        minH="90vh"
      >
        <Container
          variant="primary"
          maxW="100%"
          p={{ base: 4, sm: 5, md: 6, lg: "30px" }}
          my={{ base: 4, md: "30px" }}
        >
          <Flex
            align={{ base: "stretch", sm: "center" }}
            direction={{ base: "column", sm: "row" }}
            gap={{ base: 2, sm: 0 }}
            mb={6}
          >
            <VStack align={{ base: "center", sm: "start" }} spacing={1}>
              <Heading
                color="kpbpn"
                size={{ base: "md", md: "lg" }}
                textAlign={{ base: "center", sm: "left" }}
              >
                Daftar Surat Jalan
              </Heading>
              <Text fontSize="sm" color="gray.500">
                Total: {rows} data
              </Text>
            </VStack>
            <Spacer />
          </Flex>

          <Divider mb={6} />
          {/* 
          <KendaraanOperasionalBoard
            data={kendaraanOperasional}
            isLoading={loadingKendaraan}
          /> */}

          <Box
            mb={6}
            p={{ base: 4, md: 5 }}
            border="1px solid"
            borderColor="gray.200"
            borderRadius="lg"
            bg="gray.50"
          >
            <Flex
              align={{ base: "stretch", sm: "center" }}
              justify="space-between"
              direction={{ base: "column", sm: "row" }}
              gap={3}
              mb={isFilterOpen ? 4 : 0}
            >
              <Heading size="sm" color="kpbpn">
                Filter Pencarian
              </Heading>
              <HStack spacing={2} alignSelf={{ base: "stretch", sm: "center" }}>
                <Button
                  size="sm"
                  variant="outline"
                  colorScheme="kpbpn"
                  leftIcon={isFilterOpen ? <BsChevronUp /> : <BsChevronDown />}
                  onClick={onFilterToggle}
                  flex={{ base: 1, sm: "auto" }}
                >
                  {isFilterOpen ? "Sembunyikan" : "Tampilkan Filter"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  colorScheme="red"
                  onClick={resetFilter}
                  isDisabled={!hasActiveFilter}
                  flex={{ base: 1, sm: "auto" }}
                >
                  Reset Filter
                </Button>
              </HStack>
            </Flex>
            <Collapse in={isFilterOpen} animateOpacity>
              <SimpleGrid columns={{ base: 1, md: 2, xl: 4 }} spacing={4}>
                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Mitra
                  </FormLabel>
                  <Select2
                    options={mitraOptions}
                    placeholder="Semua mitra"
                    isClearable
                    value={selectedFilterOption(mitraOptions, mitraFilterId)}
                    onChange={(opt) => setMitraFilterId(opt?.value || 0)}
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Transportir
                  </FormLabel>
                  <Select2
                    options={transportirOptions}
                    placeholder="Semua transportir"
                    isClearable
                    value={selectedFilterOption(
                      transportirOptions,
                      transportirFilterId,
                    )}
                    onChange={(opt) => setTransportirFilterId(opt?.value || 0)}
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Supir
                  </FormLabel>
                  <Select2
                    options={supirOptions}
                    placeholder="Semua supir"
                    isClearable
                    value={selectedFilterOption(supirOptions, supirFilterId)}
                    onChange={(opt) => setSupirFilterId(opt?.value || 0)}
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Stasiun Pengumpul Minyak
                  </FormLabel>
                  <Select2
                    options={stasiunOptions}
                    placeholder="Semua stasiun"
                    isClearable
                    value={selectedFilterOption(
                      stasiunOptions,
                      stasiunPengumpulMinyakFilterId,
                    )}
                    onChange={(opt) =>
                      setStasiunPengumpulMinyakFilterId(opt?.value || 0)
                    }
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Status Surat Jalan
                  </FormLabel>
                  <Select2
                    options={statusOptions}
                    placeholder="Semua status"
                    isClearable
                    value={selectedFilterOption(
                      statusOptions,
                      statusSuratJalanFilterId,
                    )}
                    onChange={(opt) =>
                      setStatusSuratJalanFilterId(opt?.value || 0)
                    }
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Tanggal Awal
                  </FormLabel>
                  <Input
                    type="date"
                    value={tanggalAwal}
                    onChange={(e) => setTanggalAwal(e.target.value)}
                    {...filterInputProps}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Tanggal Akhir
                  </FormLabel>
                  <Input
                    type="date"
                    value={tanggalAkhir}
                    onChange={(e) => setTanggalAkhir(e.target.value)}
                    {...filterInputProps}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Urutkan Berdasarkan
                  </FormLabel>
                  <Select2
                    options={sortByOptions}
                    value={selectedFilterOption(sortByOptions, sortBy)}
                    onChange={(opt) => setSortBy(opt?.value || "id")}
                    {...filterSelectStyles}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="sm" fontWeight="medium" mb={1.5}>
                    Urutan
                  </FormLabel>
                  <Select2
                    options={sortOrderOptions}
                    value={selectedFilterOption(sortOrderOptions, sortOrder)}
                    onChange={(opt) => setSortOrder(opt?.value || "DESC")}
                    {...filterSelectStyles}
                  />
                </FormControl>
              </SimpleGrid>
            </Collapse>
          </Box>

          <Divider mb={6} />

          <HStack spacing={2} mb={4} color="gray.600">
            <Box
              w="14px"
              h="14px"
              borderRadius="sm"
              bg="green.100"
              border="1px solid"
              borderColor="green.400"
              flexShrink={0}
            />
            <Text fontSize="sm">
              Warna hijau: volume surat jalan sudah sama dengan total produksi
              sumur
            </Text>
          </HStack>

          <Box ref={dataListRef} scrollMarginTop={{ base: "72px", md: "88px" }}>
            {/* Tampilan kartu — mobile & tablet */}
            <Box display={{ base: "block", lg: "none" }}>
              {isLoading ? (
                <Stack spacing={4}>
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <Box
                      key={idx}
                      p={4}
                      borderRadius="lg"
                      border="1px solid"
                      borderColor="gray.200"
                      bg="white"
                    >
                      <Skeleton height="20px" mb={3} width="60%" />
                      <SimpleGrid columns={2} spacing={3}>
                        {Array.from({ length: 6 }).map((__, i) => (
                          <Skeleton key={i} height="36px" />
                        ))}
                      </SimpleGrid>
                    </Box>
                  ))}
                </Stack>
              ) : dataSuratJalan?.length > 0 ? (
                <Stack spacing={4}>
                  {dataSuratJalan.map((item, index) => {
                    const volumeSesuaiProduksi =
                      isVolumeSamaTotalProduksi(item);
                    const rataRataUjiTerakhir =
                      getLatestAverageHasilKualitas(item);

                    return (
                      <Box
                        key={item.id}
                        p={4}
                        borderRadius="lg"
                        border="1px solid"
                        borderColor={
                          volumeSesuaiProduksi ? "green.300" : "gray.200"
                        }
                        bg={volumeSesuaiProduksi ? "green.50" : "white"}
                        boxShadow={
                          volumeSesuaiProduksi
                            ? "inset 4px 0 0 var(--chakra-colors-green-400)"
                            : "sm"
                        }
                      >
                        <HStack
                          justify="space-between"
                          align="start"
                          mb={3}
                          flexWrap="wrap"
                          gap={2}
                        >
                          <VStack align="start" spacing={1}>
                            <Text fontSize="xs" color="gray.500">
                              No. {page * limit + index + 1}
                            </Text>
                            <Text fontWeight="bold" color="kpbpn" fontSize="sm">
                              {item.nomor || "-"}
                            </Text>
                            {volumeSesuaiProduksi && (
                              <Badge colorScheme="green" variant="subtle">
                                Produksi sesuai
                              </Badge>
                            )}
                          </VStack>
                          <Badge
                            colorScheme={statusBadgeColor(
                              item.statusSuratJalan?.status,
                            )}
                            variant="subtle"
                          >
                            {item.statusSuratJalan?.status || "-"}
                          </Badge>
                        </HStack>
                        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
                          <MobileField label="Tanggal">
                            {formatTanggal(item.tanggal)}
                          </MobileField>
                          <MobileField label="Mitra">
                            {item.mitra?.nama || "-"}
                          </MobileField>
                          <MobileField label="Transportir">
                            {formatTransportirLabel(item.transportir) || "-"}
                          </MobileField>
                          <MobileField label="Rata-rata BSNW Terakhir">
                            {rataRataUjiTerakhir === null
                              ? "-"
                              : formatVolumeNumber(rataRataUjiTerakhir)}
                          </MobileField>
                          <MobileField label="Asal Minyak">
                            {formatAsalMinyakLabel(item.asalMinyak) || "-"}
                          </MobileField>
                          <MobileField label="Volume">
                            <VolumeMultiSatuan
                              volume={item.volume}
                              satuan={item.satuanVolume?.satuan || "Barrel"}
                              primarySatuan="drum"
                            />
                          </MobileField>
                          <MobileField label="Supir">
                            {formatSupirLabel(item.supir) || "-"}
                          </MobileField>
                        </SimpleGrid>
                        <Box mt={4}>{renderAksi(item, true)}</Box>
                      </Box>
                    );
                  })}
                </Stack>
              ) : (
                <Box
                  py={10}
                  textAlign="center"
                  borderRadius="lg"
                  border="1px solid"
                  borderColor="gray.200"
                  bg="white"
                >
                  <Text fontSize="lg" color="gray.500">
                    Tidak ada data surat jalan
                  </Text>
                </Box>
              )}
            </Box>

            {/* Tampilan tabel — desktop */}
            <Box
              display={{ base: "none", lg: "block" }}
              borderRadius="8px"
              overflow="hidden"
              overflowX="auto"
              border="1px solid"
              borderColor="gray.200"
            >
              <Table variant="simple" size="md" minW="1000px">
                <Thead bg="gray.50">
                  <Tr>
                    <Th textTransform="capitalize">No.</Th>
                    <Th textTransform="capitalize">Nomor</Th>
                    <Th textTransform="capitalize">Tanggal</Th>
                    <Th textTransform="capitalize">Mitra</Th>
                    <Th textTransform="capitalize">Transportir</Th>
                    <Th textTransform="capitalize">Rata-rata Uji Terakhir</Th>
                    {/* <Th textTransform="capitalize">Asal Minyak</Th> */}
                    <Th textTransform="capitalize" isNumeric>
                      Volume
                    </Th>
                    <Th textTransform="capitalize">Supir</Th>
                    <Th textTransform="capitalize">Status</Th>
                    <Th textTransform="capitalize">Aksi</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <Tr key={idx}>
                        {Array.from({ length: 10 }).map((__, i) => (
                          <Td key={i}>
                            <Skeleton height="20px" />
                          </Td>
                        ))}
                      </Tr>
                    ))
                  ) : dataSuratJalan?.length > 0 ? (
                    dataSuratJalan.map((item, index) => {
                      const volumeSesuaiProduksi =
                        isVolumeSamaTotalProduksi(item);
                      const rataRataUjiTerakhir =
                        getLatestAverageHasilKualitas(item);

                      return (
                        <Tr
                          key={item.id}
                          bg={volumeSesuaiProduksi ? "green.50" : undefined}
                          boxShadow={
                            volumeSesuaiProduksi
                              ? "inset 4px 0 0 var(--chakra-colors-green-400)"
                              : undefined
                          }
                        >
                          <Td fontWeight="medium">
                            {page * limit + index + 1}
                          </Td>
                          <Td fontWeight="medium">
                            <VStack align="start" spacing={1}>
                              <Text>{item.nomor || "-"}</Text>
                              {volumeSesuaiProduksi && (
                                <Badge colorScheme="green" variant="subtle">
                                  Produksi sesuai
                                </Badge>
                              )}
                            </VStack>
                          </Td>
                          <Td>{formatTanggal(item.tanggal)}</Td>
                          <Td>{item.mitra?.nama || "-"}</Td>
                          <Td>
                            {formatTransportirLabel(item.transportir) || "-"}
                          </Td>
                          <Td>
                            {rataRataUjiTerakhir === null
                              ? "-"
                              : formatVolumeNumber(rataRataUjiTerakhir)}
                          </Td>
                          {/* <Td>{formatAsalMinyakLabel(item.asalMinyak) || "-"}</Td> */}
                          <Td>
                            <VolumeMultiSatuan
                              volume={item.volume}
                              satuan={item.satuanVolume?.satuan || "Barrel"}
                              primarySatuan="drum"
                            />
                          </Td>
                          <Td>{formatSupirLabel(item.supir) || "-"}</Td>
                          <Td>
                            <Badge
                              colorScheme={statusBadgeColor(
                                item.statusSuratJalan?.status,
                              )}
                              variant="subtle"
                            >
                              {item.statusSuratJalan?.status || "-"}
                            </Badge>
                          </Td>
                          <Td whiteSpace="nowrap">{renderAksi(item)}</Td>
                        </Tr>
                      );
                    })
                  ) : (
                    <Tr>
                      <Td colSpan={10} textAlign="center" py={10}>
                        <VStack spacing={2}>
                          <Text fontSize="lg" color="gray.500">
                            Tidak ada data surat jalan
                          </Text>
                        </VStack>
                      </Td>
                    </Tr>
                  )}
                </Tbody>
              </Table>
            </Box>
          </Box>

          {!isLoading && (
            <Flex
              className="pengeluaran-pagination"
              mt={6}
              pt={4}
              borderTop="1px solid"
              borderColor="gray.200"
              justify="space-between"
              align={{ base: "stretch", md: "center" }}
              direction={{ base: "column", md: "row" }}
              gap={4}
            >
              <Text
                fontSize="sm"
                color="gray.600"
                textAlign={{ base: "center", md: "left" }}
              >
                {rows > 0 ? (
                  <>
                    Menampilkan {page * limit + 1}–
                    {Math.min((page + 1) * limit, rows)} dari {rows} data
                    {pages > 1 && (
                      <>
                        {" "}
                        · Halaman {page + 1} dari {pages}
                      </>
                    )}
                  </>
                ) : (
                  "Tidak ada data untuk ditampilkan"
                )}
              </Text>
              {rows > 0 && (
                <Box
                  overflowX="auto"
                  py={1}
                  w={{ base: "full", md: "auto" }}
                  display="flex"
                  justifyContent={{ base: "center", md: "flex-end" }}
                >
                  <ReactPaginate
                    previousLabel="←"
                    nextLabel="→"
                    pageCount={Math.max(pages, 1)}
                    onPageChange={changePage}
                    forcePage={page}
                    activeClassName="item active"
                    breakClassName="item break-me"
                    breakLabel="..."
                    containerClassName="pagination"
                    disabledClassName="disabled-page"
                    marginPagesDisplayed={1}
                    nextClassName="item next"
                    pageClassName="item pagination-page"
                    pageRangeDisplayed={2}
                    previousClassName="item previous"
                  />
                </Box>
              )}
            </Flex>
          )}
        </Container>
      </Box>

      <Modal
        isOpen={isEditOpen}
        onClose={handleCloseEditModal}
        size="xl"
        scrollBehavior="inside"
        isCentered
      >
        <ModalOverlay />
        <ModalContent {...fullModalContentProps}>
          <ModalHeader {...fullModalHeaderProps}>Edit Surat Jalan</ModalHeader>
          <ModalCloseButton />
          <Formik
            innerRef={formikRefEdit}
            initialValues={initialValuesEdit}
            enableReinitialize
            validationSchema={suratJalanSchema}
            onSubmit={submitEditSuratJalan}
          >
            {({
              values,
              errors,
              touched,
              setFieldValue,
              isSubmitting,
              handleChange,
              handleBlur,
            }) => (
              <Box as={Form} {...fullModalFormProps}>
                <ModalBody {...fullModalBodyProps}>
                  <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                    <FormControl
                      isInvalid={touched.nomor && errors.nomor}
                      gridColumn={{ md: "span 2" }}
                    >
                      <FormLabel>Nomor Surat Jalan</FormLabel>
                      <Input
                        name="nomor"
                        type="text"
                        bgColor="terang"
                        value={values.nomor}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        placeholder="Masukkan nomor surat jalan"
                      />
                      <FormErrorMessage>{errors.nomor}</FormErrorMessage>
                    </FormControl>

                    <FormControl isInvalid={touched.tanggal && errors.tanggal}>
                      <FormLabel>Tanggal</FormLabel>
                      <Input
                        name="tanggal"
                        type="date"
                        bgColor="terang"
                        value={values.tanggal}
                        onChange={handleChange}
                        onBlur={handleBlur}
                      />
                      <FormErrorMessage>{errors.tanggal}</FormErrorMessage>
                    </FormControl>

                    <FormControl isInvalid={touched.mitraId && errors.mitraId}>
                      <FormLabel>Mitra</FormLabel>
                      <Select2
                        options={(dataSeed?.resultMitra || []).map((val) => ({
                          value: val.id,
                          label: formatMitraLabel(val),
                        }))}
                        placeholder="Pilih Mitra"
                        value={
                          values.mitraId
                            ? {
                                value: values.mitraId,
                                label: formatMitraLabel(
                                  (dataSeed?.resultMitra || []).find(
                                    (m) => m.id === values.mitraId,
                                  ),
                                ),
                              }
                            : null
                        }
                        onChange={(opt) => {
                          setFieldValue("mitraId", opt?.value || null);
                        }}
                        {...selectStyles}
                      />
                      <FormErrorMessage>{errors.mitraId}</FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={touched.transportirId && errors.transportirId}
                    >
                      <FormLabel>Transportir</FormLabel>
                      <Select2
                        options={(dataSeed?.resultTransportir || []).map(
                          (val) => ({
                            value: val.id,
                            label: formatTransportirLabel(val),
                          }),
                        )}
                        placeholder="Pilih Transportir"
                        value={
                          values.transportirId
                            ? {
                                value: values.transportirId,
                                label: formatTransportirLabel(
                                  (dataSeed?.resultTransportir || []).find(
                                    (t) => t.id === values.transportirId,
                                  ),
                                ),
                              }
                            : null
                        }
                        onChange={(opt) => {
                          setFieldValue("transportirId", opt?.value || null);
                          const selectedTransportir = (
                            dataSeed?.resultTransportir || []
                          ).find((t) => t.id === opt?.value);
                          if (selectedTransportir?.satuanVolumeId) {
                            setFieldValue(
                              "satuanVolumeId",
                              selectedTransportir.satuanVolumeId,
                            );
                          }
                        }}
                        {...selectStyles}
                      />
                      <FormErrorMessage>
                        {errors.transportirId}
                      </FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={
                        touched.stasiunPengumpulMinyakId &&
                        errors.stasiunPengumpulMinyakId
                      }
                    >
                      <FormLabel>Stasiun Pengumpul Minyak</FormLabel>
                      <Select2
                        options={(
                          dataSeed?.resultStasiunPengumpulMinyak || []
                        ).map((val) => ({
                          value: val.id,
                          label: val.nama,
                        }))}
                        placeholder="Pilih Stasiun Pengumpul Minyak"
                        value={
                          values.stasiunPengumpulMinyakId
                            ? {
                                value: values.stasiunPengumpulMinyakId,
                                label:
                                  (
                                    dataSeed?.resultStasiunPengumpulMinyak || []
                                  ).find(
                                    (s) =>
                                      s.id === values.stasiunPengumpulMinyakId,
                                  )?.nama || "",
                              }
                            : null
                        }
                        onChange={(opt) =>
                          setFieldValue(
                            "stasiunPengumpulMinyakId",
                            opt?.value || null,
                          )
                        }
                        {...selectStyles}
                      />
                      <FormErrorMessage>
                        {errors.stasiunPengumpulMinyakId}
                      </FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={touched.asalMinyakId && errors.asalMinyakId}
                    >
                      <FormLabel>Asal Minyak</FormLabel>
                      <Select2
                        options={(dataSeed?.resultAsalMinyak || []).map(
                          (val) => ({
                            value: val.id,
                            label: formatAsalMinyakLabel(val),
                          }),
                        )}
                        placeholder="Pilih Asal Minyak"
                        value={
                          values.asalMinyakId
                            ? {
                                value: values.asalMinyakId,
                                label: formatAsalMinyakLabel(
                                  (dataSeed?.resultAsalMinyak || []).find(
                                    (a) => a.id === values.asalMinyakId,
                                  ),
                                ),
                              }
                            : null
                        }
                        onChange={(opt) =>
                          setFieldValue("asalMinyakId", opt?.value || null)
                        }
                        {...selectStyles}
                      />
                      <FormErrorMessage>{errors.asalMinyakId}</FormErrorMessage>
                    </FormControl>

                    <FormControl isInvalid={touched.volume && errors.volume}>
                      <FormLabel>Volume</FormLabel>
                      <Input
                        name="volume"
                        type="number"
                        bgColor="terang"
                        value={values.volume}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        placeholder="Masukkan volume"
                      />
                      <FormErrorMessage>{errors.volume}</FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={
                        touched.satuanVolumeId && errors.satuanVolumeId
                      }
                    >
                      <FormLabel>Satuan Volume</FormLabel>
                      <Select2
                        options={(dataSeed?.resultSatuanVolume || []).map(
                          (val) => ({
                            value: val.id,
                            label: val.satuan || `Satuan #${val.id}`,
                          }),
                        )}
                        placeholder="Pilih satuan volume"
                        value={
                          values.satuanVolumeId
                            ? {
                                value: values.satuanVolumeId,
                                label:
                                  (dataSeed?.resultSatuanVolume || []).find(
                                    (s) => s.id === values.satuanVolumeId,
                                  )?.satuan ||
                                  `Satuan #${values.satuanVolumeId}`,
                              }
                            : null
                        }
                        onChange={(opt) =>
                          setFieldValue("satuanVolumeId", opt?.value || null)
                        }
                        {...selectStyles}
                      />
                      <FormErrorMessage>
                        {errors.satuanVolumeId}
                      </FormErrorMessage>
                    </FormControl>

                    <FormControl isInvalid={touched.supirId && errors.supirId}>
                      <FormLabel>Supir</FormLabel>
                      <Select2
                        options={allSupir.map((val) => ({
                          value: val.id,
                          label: formatSupirLabel(val),
                        }))}
                        placeholder="Pilih Supir"
                        value={
                          values.supirId
                            ? {
                                value: values.supirId,
                                label:
                                  formatSupirLabel(
                                    allSupir.find(
                                      (s) => s.id === values.supirId,
                                    ),
                                  ) || `Supir #${values.supirId}`,
                              }
                            : null
                        }
                        onChange={(opt) =>
                          setFieldValue("supirId", opt?.value || null)
                        }
                        {...selectStyles}
                      />
                      <FormErrorMessage>{errors.supirId}</FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={touched.jamPergi && errors.jamPergi}
                      minW={0}
                    >
                      <FormLabel>Jam Pergi</FormLabel>
                      <Input
                        name="jamPergi"
                        type="datetime-local"
                        bgColor="terang"
                        w="100%"
                        minW={0}
                        value={values.jamPergi}
                        onChange={handleChange}
                        onBlur={handleBlur}
                      />
                      <FormErrorMessage>{errors.jamPergi}</FormErrorMessage>
                    </FormControl>

                    <FormControl
                      isInvalid={touched.jamDatang && errors.jamDatang}
                      minW={0}
                    >
                      <FormLabel>Jam Datang</FormLabel>
                      <Input
                        name="jamDatang"
                        type="datetime-local"
                        bgColor="terang"
                        w="100%"
                        minW={0}
                        value={values.jamDatang}
                        onChange={handleChange}
                        onBlur={handleBlur}
                      />
                      <FormErrorMessage>{errors.jamDatang}</FormErrorMessage>
                    </FormControl>
                  </SimpleGrid>
                </ModalBody>
                <ModalFooter {...fullModalFooterProps}>
                  <Button
                    variant="ghost"
                    mr={{ base: 0, sm: 3 }}
                    onClick={handleCloseEditModal}
                    w={{ base: "full", sm: "auto" }}
                  >
                    Batal
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    isLoading={isSubmitting}
                    w={{ base: "full", sm: "auto" }}
                  >
                    Simpan Perubahan
                  </Button>
                </ModalFooter>
              </Box>
            )}
          </Formik>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isKonfirmasiOpen}
        onClose={handleCloseKonfirmasiModal}
        size="xl"
        scrollBehavior="inside"
        isCentered
      >
        <ModalOverlay />
        <ModalContent {...fullModalContentProps}>
          <ModalHeader {...fullModalHeaderProps}>
            {konfirmasiMode === "tiba"
              ? "Konfirmasi Penerimaan"
              : konfirmasiMode === "volume-bongkar"
                ? "Konfirmasi Volume dan Bongkar"
                : konfirmasiMode === "bongkar"
                  ? "Konfirmasi Bongkar"
                  : "Edit Konfirmasi Penerimaan"}
          </ModalHeader>
          <ModalCloseButton />
          {selectedSuratJalan && (
            <Box px={{ base: 4, md: 6 }} pb={2} flexShrink={0}>
              <Text fontSize="sm" color="gray.500">
                Surat Jalan: {selectedSuratJalan.nomor || "-"}
              </Text>
              <Text fontSize="xs" color="gray.400" mt={1}>
                {konfirmasiMode === "tiba"
                  ? "Isi jam kedatangan. Foto bukti penerimaan opsional."
                  : konfirmasiMode === "volume-bongkar"
                    ? "Isi hasil pengukuran volume dan data bongkar. Foto lab opsional."
                    : konfirmasiMode === "bongkar"
                      ? "Isi data bongkar. Foto lab opsional."
                      : "Perbarui data konfirmasi penerimaan"}
              </Text>
              {konfirmasiMode !== "edit" && (
                <Text fontSize="xs" color="gray.500" mt={1}>
                  {konfirmasiMode === "tiba"
                    ? "Dicatat sebagai petugas penerima (PK): "
                    : "Dicatat sebagai petugas lab: "}
                  <Text as="span" fontWeight="semibold" color="gray.700">
                    {user?.nama || "-"}
                  </Text>
                </Text>
              )}
            </Box>
          )}
          <Formik
            innerRef={formikRefKonfirmasi}
            initialValues={initialValuesKonfirmasiForm}
            enableReinitialize
            validationSchema={
              konfirmasiMode === "tiba"
                ? konfirmasiTibaSchema
                : konfirmasiMode === "volume-bongkar"
                  ? konfirmasiVolumeBongkarSchema
                  : konfirmasiMode === "bongkar"
                    ? konfirmasiBongkarSchema
                    : konfirmasiEditSchema
            }
            onSubmit={submitKonfirmasiPenerimaan}
          >
            {({
              values,
              errors,
              touched,
              setFieldValue,
              isSubmitting,
              handleChange,
              handleBlur,
              submitForm,
              validateForm,
              setTouched,
              setFieldTouched,
            }) => (
              <Box
                as={Form}
                id="form-konfirmasi-penerimaan"
                {...fullModalFormProps}
              >
                <ModalBody {...fullModalBodyProps}>
                  {konfirmasiMode === "volume-bongkar" && (
                    <Box
                      mb={4}
                      p={4}
                      borderWidth="1px"
                      borderColor="blue.200"
                      borderRadius="md"
                      bg="blue.50"
                    >
                      <Flex
                        justify="space-between"
                        align="center"
                        gap={2}
                        wrap="wrap"
                        mb={3}
                      >
                        <Text fontWeight="semibold">
                          Hasil Uji Lab Mobil Terakhir
                        </Text>
                        <Text fontSize="xs" color="gray.600">
                          {latestUjiLabMobil?.createdAt
                            ? formatTanggal(latestUjiLabMobil.createdAt)
                            : ""}
                        </Text>
                      </Flex>
                      {latestUjiLabMobil ? (
                        <SimpleGrid columns={{ base: 2, sm: 3 }} spacing={3}>
                          {[
                            ["Hasil Atas", latestUjiLabMobil.hasilAtas],
                            ["Hasil Tengah", latestUjiLabMobil.hasilTengah],
                            ["Hasil Bawah", latestUjiLabMobil.hasilBawah],
                            ["SG", latestUjiLabMobil.sg],
                            ["API", latestUjiLabMobil.api],
                            [
                              "Rata-rata Hasil",
                              getAverageHasilKualitas(latestUjiLabMobil),
                            ],
                          ].map(([label, value]) => (
                            <Box
                              key={label}
                              p={3}
                              borderWidth="1px"
                              borderColor="blue.100"
                              borderRadius="md"
                              bg="white"
                            >
                              <Text
                                fontSize="xs"
                                color="gray.500"
                                fontWeight="semibold"
                              >
                                {label}
                              </Text>
                              <Text fontWeight="semibold">
                                {formatUjiLabMobilValue(value)}
                              </Text>
                            </Box>
                          ))}
                        </SimpleGrid>
                      ) : (
                        <Text fontSize="sm" color="gray.600">
                          Belum ada data uji Lab Mobil.
                        </Text>
                      )}
                    </Box>
                  )}
                  <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                    {konfirmasiMode === "edit" && (
                      <FormControl
                        isInvalid={touched.nomor && errors.nomor}
                        gridColumn={{ md: "span 2" }}
                      >
                        <FormLabel>Nomor Konfirmasi</FormLabel>
                        <Input
                          name="nomor"
                          bgColor="terang"
                          value={values.nomor}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          placeholder="Masukkan nomor konfirmasi"
                        />
                        <FormErrorMessage>{errors.nomor}</FormErrorMessage>
                      </FormControl>
                    )}

                    {konfirmasiMode === "volume-bongkar" && (
                      <>
                        <FormControl
                          isInvalid={
                            touched.panjangTransportir &&
                            errors.panjangTransportir
                          }
                        >
                          <FormLabel>Panjang transportir (cm)</FormLabel>
                          {isDimensiKosong(
                            selectedSuratJalan?.transportir?.panjang,
                          ) ? (
                            <>
                              <Input
                                name="panjangTransportir"
                                type="text"
                                inputMode="decimal"
                                lang="id-ID"
                                autoComplete="off"
                                bgColor="terang"
                                value={values.panjangTransportir}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (
                                    raw !== "" &&
                                    !DECIMAL_INPUT_PATTERN.test(raw)
                                  ) {
                                    return;
                                  }
                                  const nextPanjang = raw.replace(".", ",");
                                  setFieldValue(
                                    "panjangTransportir",
                                    nextPanjang,
                                  );
                                  const volumeDrum = calcVolumeDrum(
                                    values.tinggiCairan,
                                    nextPanjang,
                                    values.lebarTransportir,
                                  );
                                  if (volumeDrum != null) {
                                    setFieldValue(
                                      "volume",
                                      toDecimalInput(volumeDrum),
                                    );
                                  }
                                }}
                                onBlur={handleBlur}
                                placeholder="Masukkan panjang"
                              />
                              <Text fontSize="xs" color="gray.500" mt={1}>
                                Belum ada di data transportir. Nilai yang diisi
                                akan disimpan
                              </Text>
                            </>
                          ) : (
                            <Input
                              isReadOnly
                              bgColor="gray.50"
                              value={formatVolumeNumber(
                                Number(selectedSuratJalan.transportir.panjang),
                              )}
                            />
                          )}
                          <FormErrorMessage>
                            {errors.panjangTransportir}
                          </FormErrorMessage>
                        </FormControl>
                        <FormControl
                          isInvalid={
                            touched.lebarTransportir && errors.lebarTransportir
                          }
                        >
                          <FormLabel>Lebar transportir (cm)</FormLabel>
                          {isDimensiKosong(
                            selectedSuratJalan?.transportir?.lebar,
                          ) ? (
                            <>
                              <Input
                                name="lebarTransportir"
                                type="text"
                                inputMode="decimal"
                                lang="id-ID"
                                autoComplete="off"
                                bgColor="terang"
                                value={values.lebarTransportir}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (
                                    raw !== "" &&
                                    !DECIMAL_INPUT_PATTERN.test(raw)
                                  ) {
                                    return;
                                  }
                                  const nextLebar = raw.replace(".", ",");
                                  setFieldValue("lebarTransportir", nextLebar);
                                  const volumeDrum = calcVolumeDrum(
                                    values.tinggiCairan,
                                    values.panjangTransportir,
                                    nextLebar,
                                  );
                                  if (volumeDrum != null) {
                                    setFieldValue(
                                      "volume",
                                      toDecimalInput(volumeDrum),
                                    );
                                  }
                                }}
                                onBlur={handleBlur}
                                placeholder="Masukkan lebar"
                              />
                              <Text fontSize="xs" color="gray.500" mt={1}>
                                Belum ada di data transportir. Nilai yang diisi
                                akan disimpan
                              </Text>
                            </>
                          ) : (
                            <Input
                              isReadOnly
                              bgColor="gray.50"
                              value={formatVolumeNumber(
                                Number(selectedSuratJalan.transportir.lebar),
                              )}
                            />
                          )}
                          <FormErrorMessage>
                            {errors.lebarTransportir}
                          </FormErrorMessage>
                        </FormControl>
                        <FormControl
                          isInvalid={
                            touched.tinggiCairan && errors.tinggiCairan
                          }
                          gridColumn={{ md: "span 2" }}
                        >
                          <FormLabel>Tinggi Cairan (cm)</FormLabel>
                          <Input
                            name="tinggiCairan"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.tinggiCairan}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (
                                raw !== "" &&
                                !DECIMAL_INPUT_PATTERN.test(raw)
                              ) {
                                return;
                              }
                              const nextTinggi = raw.replace(".", ",");
                              setFieldValue("tinggiCairan", nextTinggi);
                              const volumeDrum = calcVolumeDrum(
                                nextTinggi,
                                values.panjangTransportir,
                                values.lebarTransportir,
                              );
                              if (volumeDrum != null) {
                                setFieldValue(
                                  "volume",
                                  toDecimalInput(volumeDrum),
                                );
                              }
                            }}
                            onBlur={handleBlur}
                            placeholder="Masukkan tinggi cairan"
                          />
                          <Text fontSize="xs" color="gray.500" mt={1}>
                            Volume drum = tinggi × panjang × lebar ÷ 1.000 ÷ 200
                          </Text>
                          <FormErrorMessage>
                            {errors.tinggiCairan}
                          </FormErrorMessage>
                        </FormControl>
                        <FormControl
                          isInvalid={touched.volume && errors.volume}
                          gridColumn={{ md: "span 2" }}
                        >
                          <FormLabel>Volume (drum)</FormLabel>
                          <Input
                            name="volume"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.volume}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              "volume",
                            )}
                            onBlur={handleBlur}
                            placeholder="Terisi otomatis, bisa diubah"
                          />
                          <Text fontSize="xs" color="gray.500" mt={1}>
                            Terisi otomatis dari tinggi cairan. Nilai ini tetap
                            bisa diubah manual
                          </Text>
                          <FormErrorMessage>{errors.volume}</FormErrorMessage>
                        </FormControl>
                      </>
                    )}

                    {(konfirmasiMode === "volume-bongkar" ||
                      konfirmasiMode === "edit") && (
                      <>
                        {konfirmasiMode === "edit" && (
                          <FormControl
                            isInvalid={touched.volume && errors.volume}
                          >
                            <FormLabel>Volume</FormLabel>
                            <Input
                              name="volume"
                              type="number"
                              bgColor="terang"
                              value={values.volume}
                              onChange={handleChange}
                              onBlur={handleBlur}
                              placeholder="Masukkan volume diterima"
                            />
                            <FormErrorMessage>{errors.volume}</FormErrorMessage>
                          </FormControl>
                        )}

                        <FormControl
                          isInvalid={touched.volumeAir && errors.volumeAir}
                        >
                          <FormLabel>Volume Air</FormLabel>
                          <Input
                            name="volumeAir"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.volumeAir}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              "volumeAir",
                            )}
                            onBlur={handleBlur}
                            placeholder="Isi 0 jika tidak ada air"
                          />
                          <FormErrorMessage>
                            {errors.volumeAir}
                          </FormErrorMessage>
                        </FormControl>

                        <FormControl>
                          <FormLabel>Volume Akhir</FormLabel>
                          <Input
                            isReadOnly
                            bgColor="gray.50"
                            value={(() => {
                              const akhir = calcVolumeAkhir(
                                values.volume,
                                values.volumeAir,
                              );
                              return akhir == null
                                ? ""
                                : formatVolumeNumber(akhir);
                            })()}
                          />
                          <Text fontSize="xs" color="gray.500" mt={1}>
                            Volume akhir = volume − volume air
                          </Text>
                        </FormControl>
                      </>
                    )}

                    {konfirmasiMode !== "tiba" && (
                      <>
                        <FormControl>
                          <FormLabel>Petugas Gouger</FormLabel>
                          <Select2
                            options={userKPBPNOptions}
                            placeholder="Pilih petugas Gouger"
                            value={
                              userKPBPNOptions.find(
                                (option) =>
                                  option.value === values.userGougerId,
                              ) || null
                            }
                            onChange={(option) =>
                              setFieldValue(
                                "userGougerId",
                                option?.value ?? null,
                              )
                            }
                            {...selectStyles}
                          />
                        </FormControl>

                        <FormControl>
                          <FormLabel>Petugas Operator</FormLabel>
                          <Select2
                            options={userKPBPNOptions}
                            placeholder="Pilih petugas Operator"
                            value={
                              userKPBPNOptions.find(
                                (option) =>
                                  option.value === values.userOperatorId,
                              ) || null
                            }
                            onChange={(option) =>
                              setFieldValue(
                                "userOperatorId",
                                option?.value ?? null,
                              )
                            }
                            {...selectStyles}
                          />
                        </FormControl>

                        <FormControl
                          isInvalid={touched.tanggal && errors.tanggal}
                        >
                          <FormLabel>Tanggal</FormLabel>
                          <Input
                            name="tanggal"
                            type="date"
                            bgColor="terang"
                            value={values.tanggal}
                            onChange={handleChange}
                            onBlur={handleBlur}
                          />
                          <FormErrorMessage>{errors.tanggal}</FormErrorMessage>
                        </FormControl>

                        {konfirmasiMode === "volume-bongkar" && (
                          <FormControl
                            isInvalid={
                              touched.jamKedatangan && errors.jamKedatangan
                            }
                          >
                            <FormLabel>Jam Konfirmasi</FormLabel>
                            <Input
                              name="jamKedatangan"
                              type="time"
                              bgColor="terang"
                              value={values.jamKedatangan}
                              onChange={handleChange}
                              onBlur={handleBlur}
                            />
                            <FormErrorMessage>
                              {errors.jamKedatangan}
                            </FormErrorMessage>
                          </FormControl>
                        )}

                        <FormControl isInvalid={touched.api && errors.api}>
                          <FormLabel>API</FormLabel>
                          <Input
                            name="api"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.api}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              "api",
                            )}
                            onBlur={handleBlur}
                            placeholder="Contoh: 0,5"
                          />
                          <FormErrorMessage>{errors.api}</FormErrorMessage>
                        </FormControl>

                        <FormControl isInvalid={touched.BSNW && errors.BSNW}>
                          <FormLabel>BSNW</FormLabel>
                          <Input
                            name="BSNW"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.BSNW}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              "BSNW",
                            )}
                            onBlur={handleBlur}
                            placeholder="Contoh: 0,5"
                          />
                          <FormErrorMessage>{errors.BSNW}</FormErrorMessage>
                        </FormControl>

                        <FormControl isInvalid={touched.SG && errors.SG}>
                          <FormLabel>SG</FormLabel>
                          <Input
                            name="SG"
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values.SG}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              "SG",
                            )}
                            onBlur={handleBlur}
                            placeholder="Contoh: 0,850"
                          />
                          <FormErrorMessage>{errors.SG}</FormErrorMessage>
                        </FormControl>

                        <FormControl gridColumn={{ md: "span 2" }}>
                          <FormLabel>Catatan</FormLabel>
                          <Textarea
                            name="catatan"
                            bgColor="terang"
                            value={values.catatan}
                            onChange={handleChange}
                            onBlur={handleBlur}
                            placeholder="Catatan tambahan (opsional)"
                            rows={3}
                          />
                        </FormControl>
                      </>
                    )}

                    {konfirmasiMode === "tiba" && (
                      <>
                        <FormControl
                          isRequired
                          isInvalid={
                            touched.jamKedatangan && errors.jamKedatangan
                          }
                        >
                          <FormLabel>Jam Kedatangan</FormLabel>
                          <Input
                            name="jamKedatangan"
                            type="time"
                            bgColor="terang"
                            value={values.jamKedatangan}
                            onChange={handleChange}
                            onBlur={handleBlur}
                          />
                          <FormErrorMessage>
                            {errors.jamKedatangan}
                          </FormErrorMessage>
                        </FormControl>
                        <Box gridColumn={{ md: "span 2" }}>
                          <FileUploadField
                            label="Foto Bukti Penerimaan"
                            preview={values.fotoPreview}
                            touched={touched.foto}
                            error={errors.foto}
                            isRequired={false}
                            onChange={(file) => {
                              setFieldValue("foto", file);
                              setFieldValue(
                                "fotoPreview",
                                file ? URL.createObjectURL(file) : "",
                              );
                              setFieldTouched("foto", true);
                            }}
                          />
                        </Box>
                      </>
                    )}
                  </SimpleGrid>
                </ModalBody>
                <ModalFooter {...fullModalFooterProps}>
                  <Button
                    type="button"
                    variant="ghost"
                    mr={{ base: 0, sm: 3 }}
                    onClick={handleCloseKonfirmasiModal}
                    w={{ base: "full", sm: "auto" }}
                  >
                    Batal
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    form="form-konfirmasi-penerimaan"
                    isLoading={isSubmitting}
                    w={{ base: "full", sm: "auto" }}
                    onClick={async (e) => {
                      e.preventDefault();
                      const formErrors = await validateForm();
                      setTouched(
                        konfirmasiMode === "tiba"
                          ? { jamKedatangan: true }
                          : konfirmasiMode === "volume-bongkar"
                            ? {
                                tinggiCairan: true,
                                panjangTransportir: true,
                                lebarTransportir: true,
                                volume: true,
                                volumeAir: true,
                                tanggal: true,
                                api: true,
                                BSNW: true,
                                SG: true,
                              }
                            : konfirmasiMode === "bongkar"
                              ? {
                                  tanggal: true,
                                  api: true,
                                  BSNW: true,
                                  SG: true,
                                }
                              : {
                                  nomor: true,
                                  tanggal: true,
                                  volume: true,
                                  volumeAir: true,
                                  api: true,
                                  BSNW: true,
                                  SG: true,
                                },
                      );
                      if (Object.keys(formErrors || {}).length) {
                        toast({
                          title: "Form belum lengkap",
                          description: "Periksa kembali isian yang wajib diisi",
                          status: "warning",
                          duration: 4000,
                          isClosable: true,
                        });
                        return;
                      }
                      await submitForm();
                    }}
                  >
                    {konfirmasiMode === "edit"
                      ? "Simpan Perubahan"
                      : konfirmasiMode === "volume-bongkar"
                        ? "Simpan Volume dan Bongkar"
                        : "Simpan"}
                  </Button>
                </ModalFooter>
              </Box>
            )}
          </Formik>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isKualitasOpen}
        onClose={handleCloseKualitasModal}
        size="xl"
        scrollBehavior="inside"
        isCentered
      >
        <ModalOverlay />
        <ModalContent {...fullModalContentProps}>
          <ModalHeader {...fullModalHeaderProps}>
            {editingUjiLabMobil
              ? "Edit Hasil Uji Kualitas"
              : "Konfirmasi Kualitas"}
          </ModalHeader>
          <ModalCloseButton />
          {selectedKonfirmasiKualitas && (
            <Box px={{ base: 4, md: 6 }} pb={2} flexShrink={0}>
              <Text fontSize="sm" color="gray.500">
                Surat Jalan:{" "}
                {selectedKonfirmasiKualitas.suratJalan?.nomor ||
                  selectedSuratJalanDetail?.nomor ||
                  "-"}
              </Text>
              <Text fontSize="xs" color="gray.400" mt={1}>
                {editingUjiLabMobil
                  ? "Perbarui hasil pengujian dan foto tiap titik. Foto bersifat opsional."
                  : "Isi hasil pengujian bagian atas, tengah, bawah, SG, dan API. Foto untuk tiap titik bersifat opsional. Setiap penyimpanan menambahkan hasil uji baru ke riwayat."}
              </Text>
            </Box>
          )}
          <Formik
            innerRef={formikRefKualitas}
            initialValues={getInitialValuesUjiLabMobil(editingUjiLabMobil)}
            enableReinitialize
            validationSchema={ujiLabMobilSchema}
            onSubmit={submitUjiLabMobil}
          >
            {({
              values,
              errors,
              touched,
              setFieldValue,
              setFieldTouched,
              isSubmitting,
              validateForm,
              setTouched,
              submitForm,
            }) => (
              <Box as={Form} id="form-uji-lab-mobil" {...fullModalFormProps}>
                <ModalBody {...fullModalBodyProps}>
                  <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                    {[
                      {
                        field: "hasilAtas",
                        label: "Hasil Atas",
                        fotoField: "fotoAtas",
                        fotoLabel: "Foto Hasil Atas",
                      },
                      {
                        field: "hasilTengah",
                        label: "Hasil Tengah",
                        fotoField: "fotoTengah",
                        fotoLabel: "Foto Hasil Tengah",
                      },
                      {
                        field: "hasilBawah",
                        label: "Hasil Bawah",
                        fotoField: "fotoBawah",
                        fotoLabel: "Foto Hasil Bawah",
                      },
                    ].map(({ field, label, fotoField, fotoLabel }) => (
                      <Box
                        key={field}
                        p={4}
                        border="1px solid"
                        borderColor="gray.200"
                        borderRadius="md"
                        bg="white"
                      >
                        <FormControl
                          mb={4}
                          isRequired
                          isInvalid={touched[field] && errors[field]}
                        >
                          <FormLabel>{label}</FormLabel>
                          <Input
                            name={field}
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values[field]}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              field,
                            )}
                            onBlur={() => setFieldTouched(field, true)}
                            placeholder={`Masukkan ${label.toLowerCase()}`}
                          />
                          <FormErrorMessage>{errors[field]}</FormErrorMessage>
                        </FormControl>
                        <FileUploadField
                          label={fotoLabel}
                          preview={values[`${fotoField}Preview`]}
                          touched={touched[fotoField]}
                          error={errors[fotoField]}
                          isRequired={false}
                          onChange={(file) => {
                            setFieldValue(fotoField, file);
                            setFieldValue(
                              `${fotoField}Preview`,
                              file ? URL.createObjectURL(file) : "",
                            );
                            setFieldTouched(fotoField, true);
                          }}
                        />
                      </Box>
                    ))}
                    {[
                      ["sg", "SG"],
                      ["api", "API"],
                    ].map(([field, label]) => (
                      <Box
                        key={field}
                        p={4}
                        border="1px solid"
                        borderColor="gray.200"
                        borderRadius="md"
                        bg="white"
                      >
                        <FormControl
                          isRequired
                          isInvalid={touched[field] && errors[field]}
                        >
                          <FormLabel>{label}</FormLabel>
                          <Input
                            name={field}
                            type="text"
                            inputMode="decimal"
                            lang="id-ID"
                            autoComplete="off"
                            bgColor="terang"
                            value={values[field]}
                            onChange={handleDecimalFieldChange(
                              setFieldValue,
                              field,
                            )}
                            onBlur={() => setFieldTouched(field, true)}
                            placeholder={`Masukkan ${label.toLowerCase()}`}
                          />
                          <FormErrorMessage>{errors[field]}</FormErrorMessage>
                        </FormControl>
                      </Box>
                    ))}
                  </SimpleGrid>
                </ModalBody>
                <ModalFooter {...fullModalFooterProps}>
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={isExportingKualitas}
                    onClick={() =>
                      unduhKonfirmasiKualitas(
                        values,
                        selectedSuratJalanDetail ||
                          selectedKonfirmasiKualitas.suratJalan,
                      )
                    }
                    w={{ base: "full", sm: "auto" }}
                  >
                    Unduh JPG
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    mr={{ base: 0, sm: 3 }}
                    onClick={handleCloseKualitasModal}
                    w={{ base: "full", sm: "auto" }}
                  >
                    Batal
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    form="form-uji-lab-mobil"
                    isLoading={isSubmitting}
                    w={{ base: "full", sm: "auto" }}
                    onClick={async (event) => {
                      event.preventDefault();
                      const formErrors = await validateForm();
                      setTouched({
                        hasilAtas: true,
                        hasilTengah: true,
                        hasilBawah: true,
                        sg: true,
                        api: true,
                      });
                      if (Object.keys(formErrors || {}).length) {
                        toast({
                          title: "Form belum lengkap",
                          description:
                            "Periksa kembali hasil pengujian yang wajib diisi",
                          status: "warning",
                          duration: 4000,
                          isClosable: true,
                        });
                        return;
                      }
                      await submitForm();
                    }}
                  >
                    {editingUjiLabMobil
                      ? "Simpan Perubahan"
                      : "Simpan Konfirmasi Kualitas"}
                  </Button>
                </ModalFooter>
              </Box>
            )}
          </Formik>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isDetailKonfirmasiOpen}
        onClose={handleCloseDetailKonfirmasiModal}
        size="xl"
        scrollBehavior="inside"
        isCentered
      >
        <ModalOverlay />
        <ModalContent
          {...fullModalContentProps}
          mx={0}
          my={0}
          w="100vw"
          maxW="100vw"
          h="100dvh"
          minH="100dvh"
          maxH="100dvh"
          borderRadius={0}
        >
          <ModalHeader {...fullModalHeaderProps}>
            Detail Konfirmasi Penerimaan
          </ModalHeader>
          <ModalCloseButton />
          {selectedSuratJalanDetail && (
            <Box px={{ base: 4, md: 6 }} pb={2} flexShrink={0}>
              <Text fontSize="sm" color="gray.500">
                Surat Jalan: {selectedSuratJalanDetail.nomor || "-"}
              </Text>
            </Box>
          )}
          <ModalBody {...fullModalBodyProps}>
            {loadingDetailKonfirmasi ? (
              <Stack spacing={4}>
                <Skeleton height="24px" width="50%" />
                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={4}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} height="48px" />
                  ))}
                </SimpleGrid>
              </Stack>
            ) : dataKonfirmasi.length > 0 ? (
              <Stack spacing={6}>
                {dataKonfirmasi.map((kp) => (
                  <Box
                    key={kp.id}
                    p={4}
                    borderRadius="lg"
                    border="1px solid"
                    borderColor="gray.200"
                    bg="gray.50"
                  >
                    {selectedSuratJalanDetail?.statusSuratJalanId === 5 && (
                      <Flex justify="flex-end" mb={3} gap={2}>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => unduhBeritaAcaraDenganPesan(kp.id)}
                        >
                          Unduh Berita Acara
                        </Button>
                        {!isPetugasKeamanan && (
                          <Button
                            size="sm"
                            variant="outline"
                            colorScheme="yellow"
                            onClick={() =>
                              openEditKonfirmasiModal(
                                kp,
                                selectedSuratJalanDetail,
                                "edit",
                              )
                            }
                          >
                            Edit
                          </Button>
                        )}
                      </Flex>
                    )}
                    {[3, 7].includes(
                      selectedSuratJalanDetail?.statusSuratJalanId,
                    ) &&
                      !isPetugasKeamanan && (
                        <Flex justify="flex-end" mb={3}>
                          <Button
                            size="sm"
                            variant="outline"
                            colorScheme="purple"
                            onClick={() =>
                              openEditKonfirmasiModal(
                                kp,
                                selectedSuratJalanDetail,
                                "volume-bongkar",
                              )
                            }
                          >
                            Konfirmasi Volume dan Bongkar
                          </Button>
                        </Flex>
                      )}
                    {selectedSuratJalanDetail?.statusSuratJalanId === 6 && (
                      <Flex justify="flex-end" mb={3} gap={2}>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => unduhBeritaAcaraDenganPesan(kp.id)}
                        >
                          Unduh Berita Acara
                        </Button>
                        {!isPetugasKeamanan && (
                          <Button
                            size="sm"
                            variant="outline"
                            colorScheme="orange"
                            onClick={() =>
                              openEditKonfirmasiModal(
                                kp,
                                selectedSuratJalanDetail,
                                "bongkar",
                              )
                            }
                          >
                            Konfirmasi Bongkar
                          </Button>
                        )}
                      </Flex>
                    )}
                    <SimpleGrid
                      columns={{
                        base: 1,
                        lg: (kp.ujiLabMobils || []).length > 0 ? 2 : 1,
                      }}
                      spacing={4}
                      alignItems="start"
                    >
                      <Box minW={0}>
                        <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={4}>
                          <MobileField label="Nomor Konfirmasi">
                            {kp.nomor || "-"}
                          </MobileField>
                          <MobileField label="Tanggal">
                            {formatTanggal(kp.tanggal)}
                          </MobileField>
                          <MobileField label="Jam Kedatangan">
                            {formatJam(kp.jamKedatangan)}
                          </MobileField>
                          <MobileField label="Volume Diterima">
                            <VolumeMultiSatuan
                              volume={kp.volume}
                              satuan={
                                kp.suratJalan?.satuanVolume?.satuan ||
                                selectedSuratJalanDetail?.satuanVolume
                                  ?.satuan ||
                                "Barrel"
                              }
                              primarySatuan="drum"
                            />
                          </MobileField>
                          <MobileField label="Volume Air">
                            {kp.volumeAir != null && kp.volumeAir !== ""
                              ? formatVolumeNumber(Number(kp.volumeAir))
                              : "-"}
                          </MobileField>
                          <MobileField label="Volume Akhir">
                            {kp.volumeAkhir != null && kp.volumeAkhir !== ""
                              ? formatVolumeNumber(Number(kp.volumeAkhir))
                              : "-"}
                          </MobileField>

                          <MobileField label="API">
                            {kp.api != null && kp.api !== ""
                              ? formatVolumeNumber(Number(kp.api))
                              : "-"}
                          </MobileField>
                          <MobileField label="BSNW">
                            {kp.BSNW != null && kp.BSNW !== ""
                              ? formatVolumeNumber(Number(kp.BSNW))
                              : "-"}
                          </MobileField>
                          <MobileField label="SG">
                            {kp.SG != null && kp.SG !== ""
                              ? formatVolumeNumber(Number(kp.SG))
                              : "-"}
                          </MobileField>
                          <MobileField label="Mitra">
                            {kp.suratJalan?.mitra?.nama ||
                              selectedSuratJalanDetail?.mitra?.nama ||
                              "-"}
                          </MobileField>
                          <MobileField label="Petugas Penerima (PK)">
                            {kp.userPK?.nama || "-"}
                          </MobileField>
                          <MobileField label="Petugas Lab">
                            {kp.userLab?.nama || "-"}
                          </MobileField>
                          <MobileField label="Status Pengisian Tanki">
                            {(kp.pengisianTankis || []).length > 0
                              ? `Sudah diisi (${
                                  Array.from(
                                    new Set(
                                      (kp.pengisianTankis || [])
                                        .map((item) => item.tanki?.kode)
                                        .filter(Boolean),
                                    ),
                                  ).join(", ") ||
                                  `${kp.pengisianTankis.length} pengisian`
                                })`
                              : "Belum diisi tanki"}
                          </MobileField>
                          <Box gridColumn={{ sm: "span 2" }}>
                            <MobileField label="Catatan">
                              {kp.catatan || "-"}
                            </MobileField>
                          </Box>
                          <Box>
                            <MobileField label="Foto Bukti Penerimaan">
                              {kp.foto ? (
                                <Image
                                  src={getImageUrl(kp.foto)}
                                  alt={`Foto konfirmasi ${kp.nomor || kp.id}`}
                                  w="100%"
                                  maxH="220px"
                                  objectFit="cover"
                                  borderRadius="md"
                                  border="1px solid"
                                  borderColor="gray.200"
                                />
                              ) : (
                                "-"
                              )}
                            </MobileField>
                          </Box>
                          <Box>
                            <MobileField label="Foto Lab">
                              {kp.fotoLab ? (
                                <Image
                                  src={getImageUrl(kp.fotoLab)}
                                  alt={`Foto lab ${kp.nomor || kp.id}`}
                                  w="100%"
                                  maxH="220px"
                                  objectFit="cover"
                                  borderRadius="md"
                                  border="1px solid"
                                  borderColor="gray.200"
                                />
                              ) : (
                                "-"
                              )}
                            </MobileField>
                          </Box>
                        </SimpleGrid>
                      </Box>
                      {(kp.ujiLabMobils || []).length > 0 && (
                        <Box
                          p={3}
                          borderRadius="md"
                          bg="white"
                          border="1px solid"
                          borderColor="gray.200"
                        >
                          <Flex
                            mb={3}
                            align={{ base: "stretch", sm: "center" }}
                            justify="space-between"
                            gap={3}
                            direction={{ base: "column", sm: "row" }}
                          >
                            <Text fontWeight="semibold">
                              Riwayat Hasil Uji Kualitas
                            </Text>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              isLoading={isExportingKualitas}
                              onClick={() =>
                                unduhKonfirmasiKualitas(
                                  [...kp.ujiLabMobils].sort(
                                    (a, b) =>
                                      new Date(a.createdAt || 0) -
                                      new Date(b.createdAt || 0),
                                  ),
                                  selectedSuratJalanDetail || kp.suratJalan,
                                )
                              }
                              w={{ base: "full", sm: "auto" }}
                            >
                              Unduh Semua Riwayat JPG
                            </Button>
                          </Flex>
                          <Stack spacing={3}>
                            {[...kp.ujiLabMobils]
                              .sort(
                                (a, b) =>
                                  new Date(a.createdAt || 0) -
                                  new Date(b.createdAt || 0),
                              )
                              .map((uji, index) => (
                                <Box
                                  key={uji.id}
                                  p={3}
                                  borderWidth="1px"
                                  borderColor="gray.200"
                                  borderRadius="md"
                                >
                                  <Flex
                                    mb={3}
                                    justify="space-between"
                                    align="center"
                                    gap={3}
                                    wrap="wrap"
                                  >
                                    <Text fontSize="sm" fontWeight="semibold">
                                      Uji #{index + 1}
                                      {uji.createdAt
                                        ? ` · ${formatTanggal(uji.createdAt)}`
                                        : ""}
                                    </Text>
                                    <HStack spacing={2} wrap="wrap">
                                      <Text
                                        fontSize="sm"
                                        fontWeight="semibold"
                                        color="blue.700"
                                      >
                                        Rata-rata:{" "}
                                        {getAverageHasilKualitas(uji) === null
                                          ? "-"
                                          : formatVolumeNumber(
                                              getAverageHasilKualitas(uji),
                                            )}
                                      </Text>
                                      {!isPetugasKeamanan && (
                                        <>
                                          <Button
                                            type="button"
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                              openEditUjiLabMobil(kp, uji)
                                            }
                                          >
                                            Edit
                                          </Button>
                                          <Button
                                            type="button"
                                            size="xs"
                                            colorScheme="red"
                                            variant="outline"
                                            onClick={() =>
                                              openDeleteUjiLabMobil(kp, uji)
                                            }
                                          >
                                            Hapus
                                          </Button>
                                        </>
                                      )}
                                    </HStack>
                                  </Flex>
                                  <SimpleGrid
                                    columns={{ base: 1, sm: 2, md: 3 }}
                                    spacing={3}
                                  >
                                    {[
                                      {
                                        label: "Hasil Atas",
                                        value: uji.hasilAtas,
                                        foto: uji.fotoAtas,
                                      },
                                      {
                                        label: "Hasil Tengah",
                                        value: uji.hasilTengah,
                                        foto: uji.fotoTengah,
                                      },
                                      {
                                        label: "Hasil Bawah",
                                        value: uji.hasilBawah,
                                        foto: uji.fotoBawah,
                                      },
                                    ].map(
                                      ({ label, value, foto, fotoLabel }) => (
                                        <Box
                                          key={label}
                                          p={3}
                                          border="1px solid"
                                          borderColor="gray.200"
                                          borderRadius="md"
                                        >
                                          <MobileField label={label}>
                                            {value != null && value !== ""
                                              ? formatVolumeNumber(
                                                  Number(value),
                                                )
                                              : "-"}
                                          </MobileField>
                                          <Box mt={3}>
                                            <Text
                                              fontSize="xs"
                                              color="gray.500"
                                              fontWeight="semibold"
                                              mb={1}
                                            >
                                              {fotoLabel}
                                            </Text>
                                            {foto ? (
                                              <Image
                                                src={getImageUrl(foto)}
                                                alt={fotoLabel}
                                                w="100%"
                                                maxH="180px"
                                                objectFit="cover"
                                                borderRadius="md"
                                                border="1px solid"
                                                borderColor="gray.200"
                                              />
                                            ) : (
                                              <Text
                                                fontSize="sm"
                                                color="gray.500"
                                              >
                                                Foto tidak diunggah
                                              </Text>
                                            )}
                                          </Box>
                                        </Box>
                                      ),
                                    )}
                                    {[
                                      ["SG", uji.sg],
                                      ["API", uji.api],
                                    ].map(([label, value]) => (
                                      <Box
                                        key={label}
                                        p={3}
                                        border="1px solid"
                                        borderColor="gray.200"
                                        borderRadius="md"
                                      >
                                        <MobileField label={label}>
                                          {value != null && value !== ""
                                            ? formatVolumeNumber(Number(value))
                                            : "-"}
                                        </MobileField>
                                      </Box>
                                    ))}
                                  </SimpleGrid>
                                </Box>
                              ))}
                          </Stack>
                        </Box>
                      )}
                    </SimpleGrid>
                  </Box>
                ))}
              </Stack>
            ) : (
              <Box py={8} textAlign="center">
                <Text color="gray.500">
                  Belum ada data konfirmasi penerimaan untuk surat jalan ini.
                </Text>
              </Box>
            )}
          </ModalBody>
          <ModalFooter {...fullModalFooterProps}>
            <Button
              variant="primary"
              onClick={handleCloseDetailKonfirmasiModal}
              w={{ base: "full", sm: "auto" }}
            >
              Tutup
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <AlertDialog
        isOpen={isDeleteUjiLabMobilOpen}
        leastDestructiveRef={cancelDeleteUjiLabMobilRef}
        onClose={handleCloseDeleteUjiLabMobil}
        closeOnOverlayClick={!isDeletingUjiLabMobil}
        closeOnEsc={!isDeletingUjiLabMobil}
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="lg" fontWeight="bold">
              Hapus Hasil Uji Kualitas
            </AlertDialogHeader>
            <AlertDialogBody>
              Hapus hasil uji kualitas #
              {deleteUjiLabMobilTarget?.uji?.id || "-"} beserta foto-fotonya?
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogBody>
            <AlertDialogFooter>
              <Button
                ref={cancelDeleteUjiLabMobilRef}
                onClick={handleCloseDeleteUjiLabMobil}
                isDisabled={isDeletingUjiLabMobil}
              >
                Batal
              </Button>
              <Button
                colorScheme="red"
                onClick={handleDeleteUjiLabMobil}
                isLoading={isDeletingUjiLabMobil}
                ml={3}
              >
                Hapus
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>

      <Modal
        isOpen={isDeleteOpen}
        onClose={handleCloseDeleteModal}
        isCentered
        closeOnOverlayClick={!isDeleting}
        closeOnEsc={!isDeleting}
      >
        <ModalOverlay />
        <ModalContent
          mx={4}
          w="auto"
          maxW={{ base: "calc(100vw - 2rem)", md: "md" }}
        >
          <ModalHeader pr={12} fontSize={{ base: "lg", md: "xl" }}>
            Hapus Surat Jalan
          </ModalHeader>
          <ModalCloseButton isDisabled={isDeleting} />
          <ModalBody>
            <Text>
              Apakah Anda yakin ingin menghapus surat jalan{" "}
              <Text as="span" fontWeight="bold">
                {deleteTarget?.nomor || `#${deleteTarget?.id || "-"}`}
              </Text>{" "}
              tanggal{" "}
              <Text as="span" fontWeight="bold">
                {formatTanggal(deleteTarget?.tanggal)}
              </Text>
              ?
            </Text>
            <Text fontSize="sm" color="gray.500" mt={2}>
              Konfirmasi penerimaan dan data produksi sumur terkait juga akan
              dihapus. Surat jalan yang sudah dipakai pada pengisian tanki tidak
              dapat dihapus.
            </Text>
          </ModalBody>
          <ModalFooter
            flexDir={{ base: "column-reverse", sm: "row" }}
            gap={2}
            px={{ base: 4, md: 6 }}
          >
            <Button
              variant="outline"
              w={{ base: "full", sm: "auto" }}
              onClick={handleCloseDeleteModal}
              isDisabled={isDeleting}
            >
              Batal
            </Button>
            <Button
              colorScheme="red"
              w={{ base: "full", sm: "auto" }}
              onClick={handleDeleteSuratJalan}
              isLoading={isDeleting}
            >
              Hapus
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isBatalOpen}
        onClose={handleCloseBatalModal}
        isCentered
        closeOnOverlayClick={!isCancelling}
        closeOnEsc={!isCancelling}
      >
        <ModalOverlay />
        <ModalContent
          mx={4}
          w="auto"
          maxW={{ base: "calc(100vw - 2rem)", md: "md" }}
        >
          <ModalHeader pr={12} fontSize={{ base: "lg", md: "xl" }}>
            Batalkan Surat Jalan
          </ModalHeader>
          <ModalCloseButton isDisabled={isCancelling} />
          <ModalBody>
            <Text>
              Apakah Anda yakin ingin membatalkan surat jalan{" "}
              <Text as="span" fontWeight="bold">
                {batalTarget?.nomor || `#${batalTarget?.id || "-"}`}
              </Text>{" "}
              tanggal{" "}
              <Text as="span" fontWeight="bold">
                {formatTanggal(batalTarget?.tanggal)}
              </Text>
              ?
            </Text>
            <Text fontSize="sm" color="gray.500" mt={2}>
              Status surat jalan akan diubah menjadi BATAL. Seluruh data
              produksi sumur pada surat jalan ini, termasuk hasil isi otomatis,
              akan dihapus. Pembatalan dapat dilakukan kapan saja, termasuk
              setelah tiba, volume dikonfirmasi, dibongkar, atau dipakai pada
              pengisian tanki.
            </Text>
          </ModalBody>
          <ModalFooter
            flexDir={{ base: "column-reverse", sm: "row" }}
            gap={2}
            px={{ base: 4, md: 6 }}
          >
            <Button
              variant="outline"
              w={{ base: "full", sm: "auto" }}
              onClick={handleCloseBatalModal}
              isDisabled={isCancelling}
            >
              Tutup
            </Button>
            <Button
              colorScheme="red"
              w={{ base: "full", sm: "auto" }}
              onClick={handleBatalSuratJalan}
              isLoading={isCancelling}
            >
              Batalkan
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </LayoutKPBPN>
  );
};

export default SuratJalan;
