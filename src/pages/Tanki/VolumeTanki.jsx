import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Box,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  Input,
  SimpleGrid,
  Spacer,
  Text,
  VStack,
  Skeleton,
} from "@chakra-ui/react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";
import {
  convertVolumeToAllUnits,
  formatVolumeNumber,
} from "../../lib/volumeSatuan";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const REFRESH_INTERVAL = 60000;

const getCapacityBarrel = (tanki) => {
  if (
    tanki?.kapasitas === null ||
    tanki?.kapasitas === undefined ||
    tanki?.kapasitas === ""
  ) {
    return null;
  }
  const converted = convertVolumeToAllUnits(
    tanki.kapasitas,
    tanki.satuanVolume?.satuan,
  );
  return converted ? converted.barrel : null;
};

const formatBarrel = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  return `${formatVolumeNumber(value)} barrel`;
};

const parseMeasurement = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const getTodayInputDate = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
};

const getNowInputTime = () => {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
};

const getMeasurementTime = (record) => {
  if (!record?.tanggal) return null;
  const date = String(record.tanggal).slice(0, 10);
  const jamMatch = String(record.jam || "").match(
    /^(\d{1,2}):(\d{2})(?::(\d{2}))?/,
  );
  const jam = jamMatch
    ? `${jamMatch[1].padStart(2, "0")}:${jamMatch[2]}:${jamMatch[3] || "00"}`
    : "00:00:00";
  return `${date}T${jam}`;
};

const calcVolumeBarrel = (height, tanki) => {
  const parsedHeight = parseMeasurement(height);
  const length = parseMeasurement(tanki?.panjang);
  const width = parseMeasurement(tanki?.lebar);
  if (
    parsedHeight === null ||
    length === null ||
    width === null ||
    length <= 0 ||
    width <= 0
  ) {
    return null;
  }
  const liter = (parsedHeight * length * width) / 1000;
  const converted = convertVolumeToAllUnits(liter, "liter");
  return converted ? converted.barrel : null;
};

const VolumeTanki = () => {
  const [dataTanki, setDataTanki] = useState([]);
  const [volumeData, setVolumeData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [tanggal, setTanggal] = useState(getTodayInputDate);
  const [jam, setJam] = useState(getNowInputTime);
  const volumeRequestId = useRef(0);

  const fetchVolumeData = useCallback(async (
    tankiList = dataTanki,
    tanggalTerpilih = tanggal,
    jamTerpilih = jam,
  ) => {
    const requestId = ++volumeRequestId.current;
    if (!tankiList.length) {
      setVolumeData([]);
      setUpdatedAt(new Date());
      setIsLoading(false);
      return;
    }

    try {
      const res = await axios.get(`${API_BASE}/tanki/get/volume-terbaru`, {
        params: {
          startDate: tanggalTerpilih,
          endDate: tanggalTerpilih,
          endTime: jamTerpilih,
        },
      });
      if (requestId !== volumeRequestId.current) return;
      const latestByTanki = new Map(
        (res.data.result || []).map((item) => [item.tankiId, item]),
      );

      setVolumeData(
        tankiList.map((tanki) => {
          const measurements = latestByTanki.get(tanki.id);
          const stockOpname = measurements?.stockOpname;
          const pengisian = measurements?.pengisian;
          const stockTime = getMeasurementTime(stockOpname);
          const pengisianTime = getMeasurementTime(pengisian);
          const useStockOpname =
            stockTime !== null &&
            (pengisianTime === null || stockTime >= pengisianTime);
          const selectedTime = useStockOpname ? stockTime : pengisianTime;
          const heightMinyak = useStockOpname
            ? stockOpname?.tinggiMinyak
            : parseMeasurement(pengisian?.cairanAkhir) ??
              parseMeasurement(pengisian?.cairanAwal);
          const heightAir = useStockOpname
            ? stockOpname?.tinggiAir
            : parseMeasurement(pengisian?.airAkhir) ??
              parseMeasurement(pengisian?.airAwal);
          const tinggiMinyakBersih =
            heightMinyak === null ||
            heightMinyak === undefined ||
            heightAir === null ||
            heightAir === undefined
              ? null
              : Number(heightMinyak) - Number(heightAir);
          const volumeMinyak = calcVolumeBarrel(tinggiMinyakBersih, tanki);
          const volumeAir = calcVolumeBarrel(heightAir, tanki);
          const baBongkar = (measurements?.baBongkar || []).filter(
            (item) =>
              selectedTime &&
              String(item.tanggal || "").slice(0, 10) >=
                selectedTime.slice(0, 10),
          );
          const volumeMinyakTerukur = volumeMinyak;
          const penguranganVolume = baBongkar.reduce(
            (total, item) => total + (parseMeasurement(item.volume) || 0),
            0,
          );
          const volumeMinyakTersisa =
            volumeMinyakTerukur === null
              ? null
              : Math.max(volumeMinyakTerukur - penguranganVolume, 0);
          const kapasitasBarrel = getCapacityBarrel(tanki);
          const sisaKapasitas =
            volumeMinyakTersisa === null ||
            volumeAir === null ||
            kapasitasBarrel === null
              ? null
              : Math.max(
                  kapasitasBarrel - volumeMinyakTersisa - volumeAir,
                  0,
                );

          return {
            tankiId: tanki.id,
            kode: tanki.kode || `Tanki #${tanki.id}`,
            volumeMinyak: volumeMinyakTersisa,
            volumeMinyakTerukur,
            penguranganVolume,
            volumeAir,
            heightAir,
            heightMinyak,
            kapasitasBarrel,
            sisaKapasitas,
            measurementSource:
              selectedTime === null
                ? null
                : useStockOpname
                  ? "Stok opname"
                  : "Pengisian tanki",
            measurementTime: selectedTime,
          };
        }),
      );
      if (requestId !== volumeRequestId.current) return;
      setUpdatedAt(new Date());
      setErrorMessage("");
    } catch (error) {
      if (requestId !== volumeRequestId.current) return;
      setErrorMessage(
        error.response?.data?.error || error.message || "Terjadi kesalahan",
      );
    } finally {
      if (requestId === volumeRequestId.current) setIsLoading(false);
    }
  }, [dataTanki, tanggal, jam]);

  useEffect(() => {
    let active = true;

    const loadTanki = async () => {
      try {
        const res = await axios.get(`${API_BASE}/tanki/get/tanki`);
        if (!active) return;
        const tankiList = res.data.result || [];
        setDataTanki(tankiList);
        if (!tankiList.length) {
          setVolumeData([]);
          setUpdatedAt(new Date());
          setIsLoading(false);
        }
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error.response?.data?.error || error.message || "Terjadi kesalahan",
        );
        setIsLoading(false);
      }
    };

    loadTanki();
    return () => {
      active = false;
      volumeRequestId.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!dataTanki.length) return;
    fetchVolumeData(dataTanki, tanggal, jam);
  }, [dataTanki, tanggal, jam, fetchVolumeData]);

  useEffect(() => {
    if (!dataTanki.length) return undefined;
    const intervalId = window.setInterval(
      () => fetchVolumeData(dataTanki, tanggal, jam),
      REFRESH_INTERVAL,
    );
    return () => window.clearInterval(intervalId);
  }, [dataTanki, tanggal, jam, fetchVolumeData]);

  const chartData = useMemo(
    () => ({
      labels: volumeData.map((item) => item.kode),
      datasets: [
        {
          label: "Volume air",
          data: volumeData.map((item) => item.volumeAir),
          backgroundColor: "rgba(66, 153, 225, 0.75)",
          borderColor: "#3182ce",
          borderWidth: 1,
          borderRadius: 4,
          stack: "kapasitas",
        },
        {
          label: "Minyak tersedia (setelah BA)",
          data: volumeData.map((item) => item.volumeMinyak),
          backgroundColor: "rgba(56, 161, 105, 0.75)",
          borderColor: "#2f855a",
          borderWidth: 1,
          borderRadius: 4,
          stack: "kapasitas",
        },
        {
          label: "Sisa kapasitas",
          data: volumeData.map((item) => item.sisaKapasitas),
          backgroundColor: "rgba(113, 128, 150, 0.45)",
          borderColor: "#718096",
          borderWidth: 1,
          borderRadius: 4,
          stack: "kapasitas",
        },
        {
          label: "Pengurangan volume (BA Bongkar)",
          data: volumeData.map((item) => -item.penguranganVolume),
          backgroundColor: "rgba(229, 62, 62, 0.7)",
          borderColor: "#c53030",
          borderWidth: 1,
          borderRadius: 4,
          stack: "kapasitas",
        },
      ],
    }),
    [volumeData],
  );

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top" },
        tooltip: {
          callbacks: {
            label: (context) => {
              const item = volumeData[context.dataIndex];
              if (!item) return "";
              if (context.datasetIndex === 0) {
                return `Volume air: ${formatBarrel(item.volumeAir)}`;
              }
              if (context.datasetIndex === 1) {
                return `Minyak tersedia (setelah BA): ${formatBarrel(item.volumeMinyak)}`;
              }
              if (context.datasetIndex === 2) {
                return `Sisa kapasitas: ${formatBarrel(item.sisaKapasitas)}`;
              }
              return `Pengurangan volume (BA Bongkar): ${formatBarrel(item.penguranganVolume)}`;
            },
            afterBody: (items) => {
              const item = volumeData[items[0]?.dataIndex];
              if (!item) return "";
              return [
                `Kapasitas penuh: ${formatBarrel(item.kapasitasBarrel)}`,
                `Minyak sebelum BA: ${formatBarrel(item.volumeMinyakTerukur)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: {
          beginAtZero: true,
          stacked: true,
          title: { display: true, text: "Volume (barrel)" },
        },
      },
    }),
    [volumeData],
  );

  return (
    <LayoutKPBPN>
      <Box
        bgColor="secondary"
        pb={{ base: 6, md: "40px" }}
        px={{ base: 3, sm: 4, md: 6, lg: "30px" }}
        minH="90vh"
        overflowX="hidden"
      >
        <Container
          variant="primary"
          maxW="100%"
          p={{ base: 4, sm: 5, md: 6, lg: "30px" }}
          my={{ base: 4, md: "30px" }}
        >
          <Flex
            direction={{ base: "column", sm: "row" }}
            align={{ base: "start", sm: "center" }}
            mb={6}
            gap={3}
          >
            <VStack align={{ base: "start", sm: "start" }} spacing={1}>
              <Heading color="kpbpn" size={{ base: "md", md: "lg" }}>
                Volume Tanki
              </Heading>
              <Text fontSize="sm" color="gray.500">
                Volume dihitung dari pengukuran stok opname atau pengisian,
                dikurangi volume BA Bongkar setelah pengukuran.
              </Text>
            </VStack>
            <Spacer />
            <Text
              fontSize="sm"
              color={errorMessage ? "red.600" : "gray.500"}
              textAlign={{ base: "left", sm: "right" }}
            >
              {errorMessage
                ? `Gagal memperbarui: ${errorMessage}`
                : updatedAt
                  ? `Diperbarui ${updatedAt.toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}`
                  : "Memuat data volume..."}
            </Text>
          </Flex>

          <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={4} mb={6}>
            <FormControl>
              <FormLabel fontSize="sm" fontWeight="medium">Tanggal</FormLabel>
              <Input
                bgColor="terang"
                height="50px"
                type="date"
                value={tanggal}
                onChange={(event) => {
                  setTanggal(event.target.value || getTodayInputDate());
                  setIsLoading(true);
                }}
              />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm" fontWeight="medium">Jam</FormLabel>
              <Input
                bgColor="terang"
                height="50px"
                type="time"
                value={jam}
                onChange={(event) => {
                  setJam(event.target.value || getNowInputTime());
                  setIsLoading(true);
                }}
              />
            </FormControl>
          </SimpleGrid>

          {isLoading ? (
            <Skeleton h={{ base: "260px", md: "360px" }} borderRadius="lg" />
          ) : volumeData.length ? (
            <Box
              p={{ base: 3, md: 5 }}
              border="1px solid"
              borderColor="gray.200"
              borderRadius="lg"
              boxShadow="sm"
              bg="white"
            >
              <Box h={{ base: "260px", md: "360px" }}>
                <Bar data={chartData} options={chartOptions} />
              </Box>

              <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} spacing={4} mt={5}>
                {volumeData.map((item) => (
                  <Box
                    key={item.tankiId}
                    p={4}
                    border="1px solid"
                    borderColor="gray.200"
                    borderRadius="md"
                  >
                    <Heading size="sm" color="kpbpn" mb={3}>
                      {item.kode}
                    </Heading>
                    <Text fontSize="sm">
                      Tinggi air:{" "}
                      <strong>
                        {item.heightAir === null || item.heightAir === undefined
                          ? "-"
                          : formatVolumeNumber(item.heightAir)}
                      </strong>
                    </Text>
                    <Text fontSize="sm">
                      Minyak tersedia:{" "}
                      <strong>{formatBarrel(item.volumeMinyak)}</strong>
                    </Text>
                    <Text fontSize="sm">
                      Pengurangan BA Bongkar:{" "}
                      <strong>{formatBarrel(item.penguranganVolume)}</strong>
                    </Text>
                    <Text fontSize="sm">
                      Air: <strong>{formatBarrel(item.volumeAir)}</strong>
                    </Text>
                    <Text fontSize="sm">
                      Sisa kapasitas:{" "}
                      <strong>{formatBarrel(item.sisaKapasitas)}</strong>
                    </Text>
                    <Text fontSize="sm" color="gray.500">
                      Kapasitas: {formatBarrel(item.kapasitasBarrel)}
                    </Text>
                    <Text fontSize="xs" color="gray.500" mt={2}>
                      {item.measurementSource
                        ? `${item.measurementSource} · ${item.measurementTime.replace("T", " ")}`
                        : "Belum ada data pengukuran"}
                    </Text>
                  </Box>
                ))}
              </SimpleGrid>
            </Box>
          ) : (
            <Flex
              h="220px"
              align="center"
              justify="center"
              bg="gray.50"
              borderRadius="md"
            >
              <Text fontSize="sm" color="gray.500" textAlign="center" px={4}>
                Belum ada data tanki untuk ditampilkan.
              </Text>
            </Flex>
          )}
        </Container>
      </Box>
    </LayoutKPBPN>
  );
};

export default VolumeTanki;