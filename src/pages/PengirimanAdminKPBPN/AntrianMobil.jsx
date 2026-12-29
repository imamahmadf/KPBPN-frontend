import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  Badge,
  Box,
  Button,
  Container,
  Flex,
  Heading,
  HStack,
  Image,
  Skeleton,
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
import { Link as RouterLink } from "react-router-dom";
import { BsStarFill } from "react-icons/bs";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const PAGE_LIMIT = 100;
const QUEUE_STATUSES = ["TIBA", "TREATMENT"];

const getImageUrl = (path) => (path ? `${API_BASE}${path}` : null);

const getQueueTimeRange = () => {
  const now = new Date();
  const start = new Date(now);
  start.setMonth(start.getMonth() - 1);
  return { start, end: now };
};

const getArrivalDate = (item) => {
  const date = String(item?.tanggal || "").slice(0, 10);
  const time = String(item?.jamKedatangan || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);

  if (!date || !time) return null;

  const value = new Date(
    `${date}T${time[1].padStart(2, "0")}:${time[2]}:${time[3] || "00"}`,
  );
  return Number.isNaN(value.getTime()) ? null : value;
};

const formatArrivalDate = (item) => {
  const date = getArrivalDate(item);
  if (!date) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getPriorityCount = (suratJalan) =>
  [suratJalan?.transportir?.prioritas, suratJalan?.supir?.prioritas].reduce(
    (count, priority) => count + (Number(priority) === 1 ? 1 : 0),
    0,
  );

const renderPriorityBadge = (priorityCount) => (
  <Badge
    colorScheme={priorityCount > 0 ? "orange" : "gray"}
    display="inline-flex"
    alignItems="center"
    gap={1}
  >
    {priorityCount > 0 && <BsStarFill aria-hidden="true" />}
    {priorityCount > 0 ? `Prioritas ${priorityCount}/2` : "Normal"}
  </Badge>
);

const statusColor = (status) =>
  String(status || "").toUpperCase() === "TREATMENT" ? "teal" : "green";

function AntrianMobil() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchRows = useCallback(async () => {
    setIsLoading(true);
    try {
      const seedResponse = await axios.get(`${API_BASE}/pengiriman/get/seed`);
      const statuses = seedResponse.data?.resultStatusSuratJalan || [];
      const targetStatuses = statuses.filter((status) =>
        QUEUE_STATUSES.includes(String(status.status || "").toUpperCase()),
      );

      const statusRows = await Promise.all(
        targetStatuses.map(async (status) => {
          const params = {
            page: 0,
            limit: PAGE_LIMIT,
            statusSuratJalanId: status.id,
            sortBy: "tanggal",
            sortOrder: "ASC",
          };
          const firstResponse = await axios.get(
            `${API_BASE}/pengiriman/get/daftar-konfirmasi`,
            { params },
          );
          const result = firstResponse.data?.result || [];
          const totalPage = firstResponse.data?.totalPage || 0;

          for (let page = 1; page < totalPage; page += 1) {
            const response = await axios.get(
              `${API_BASE}/pengiriman/get/daftar-konfirmasi`,
              { params: { ...params, page } },
            );
            result.push(...(response.data?.result || []));
          }

          return result;
        }),
      );

      const queueBySuratJalan = new Map();
      const { start: queueStart, end: queueEnd } = getQueueTimeRange();
      statusRows.flat().forEach((item) => {
        const suratJalan = item?.suratJalan;
        const status = String(
          suratJalan?.statusSuratJalan?.status || "",
        ).toUpperCase();
        if (!suratJalan || !QUEUE_STATUSES.includes(status)) return;

        const arrivalDate = getArrivalDate(item);
        if (
          !arrivalDate ||
          arrivalDate < queueStart ||
          arrivalDate > queueEnd
        ) {
          return;
        }

        const key = suratJalan.id;
        const existing = queueBySuratJalan.get(key);
        const arrival = getArrivalDate(item)?.getTime() ?? Infinity;
        const existingArrival = existing
          ? (getArrivalDate(existing)?.getTime() ?? Infinity)
          : Infinity;

        if (!existing || arrival < existingArrival) {
          queueBySuratJalan.set(key, item);
        }
      });

      setRows(
        [...queueBySuratJalan.values()].sort((first, second) => {
          const priorityDifference =
            getPriorityCount(second.suratJalan) -
            getPriorityCount(first.suratJalan);
          const firstTime = getArrivalDate(first)?.getTime() ?? Infinity;
          const secondTime = getArrivalDate(second)?.getTime() ?? Infinity;
          return (
            priorityDifference ||
            firstTime - secondTime ||
            Number(first.suratJalan.id) - Number(second.suratJalan.id)
          );
        }),
      );
    } catch (error) {
      console.error(error);
      toast({
        title: "Gagal memuat antrian mobil",
        description:
          error.response?.data?.error || "Silakan coba muat ulang halaman.",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  const renderVehicle = (item) => {
    const suratJalan = item.suratJalan;
    const transportir = suratJalan.transportir;
    return (
      <Box
        as={RouterLink}
        to={`/pengiriman-kpbpn/detail-surat-jalan/${suratJalan.id}`}
        display="block"
        _hover={{ textDecoration: "none", bg: "gray.50" }}
      >
        <HStack align="center" spacing={3}>
          {transportir?.foto ? (
            <Image
              src={getImageUrl(transportir.foto)}
              alt={transportir.plat || "Foto kendaraan"}
              boxSize="64px"
              minW="64px"
              objectFit="cover"
              borderRadius="md"
              border="1px solid"
              borderColor="gray.200"
              bg="gray.50"
            />
          ) : (
            <Box
              boxSize="64px"
              minW="64px"
              borderRadius="md"
              border="1px solid"
              borderColor="gray.200"
              bg="gray.50"
              display="flex"
              alignItems="center"
              justifyContent="center"
            >
              <Text fontSize="xs" color="gray.400" textAlign="center">
                Tidak ada
                <br />
                foto
              </Text>
            </Box>
          )}
          <Box>
            <Text fontWeight="semibold" color="kpbpn">
              {transportir?.plat || "Tanpa plat"}
            </Text>
            <Text fontSize="sm" color="gray.600">
              {suratJalan.nomor || "-"}
            </Text>
          </Box>
        </HStack>
      </Box>
    );
  };

  return (
    <LayoutKPBPN>
      <Box
        bg="secondary"
        minH="90vh"
        px={{ base: 3, md: 6 }}
        py={{ base: 5, md: 8 }}
      >
        <Container maxW="100%" p={{ base: 4, md: 6 }} variant="primary">
          <Flex
            align={{ base: "stretch", sm: "center" }}
            direction={{ base: "column", sm: "row" }}
            gap={3}
            mb={6}
          >
            <VStack align="start" spacing={1}>
              <Heading color="kpbpn" size={{ base: "md", md: "lg" }}>
                Antrian Mobil
              </Heading>
              <Text fontSize="sm" color="gray.500">
                Status TIBA dan TREATMENT · 1 bulan terakhir · Total {rows.length} mobil
              </Text>
              <Text fontSize="sm" color="gray.500">
                Prioritas kendaraan dan supir dijumlahkan; skor lebih tinggi
                didahulukan, lalu diurutkan berdasarkan waktu tiba.
              </Text>
            </VStack>
            <Button
              onClick={fetchRows}
              isLoading={isLoading}
              variant="outline"
              colorScheme="kpbpn"
              alignSelf={{ base: "stretch", sm: "center" }}
              ml={{ sm: "auto" }}
            >
              Muat Ulang
            </Button>
          </Flex>

          <Box display={{ base: "block", lg: "none" }}>
            {isLoading ? (
              <Stack spacing={3}>
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} height="150px" borderRadius="lg" />
                ))}
              </Stack>
            ) : rows.length === 0 ? (
              <Text color="gray.500" textAlign="center" py={8}>
                Belum ada mobil yang tiba dalam 1 bulan terakhir dengan status
                TIBA atau TREATMENT.
              </Text>
            ) : (
              <Stack spacing={3}>
                {rows.map((item, index) => {
                  const suratJalan = item.suratJalan;
                  const status = suratJalan.statusSuratJalan?.status;
                  const priorityCount = getPriorityCount(suratJalan);
                  return (
                    <Box
                      key={suratJalan.id}
                      border="1px solid"
                      borderColor="gray.200"
                      borderRadius="lg"
                      bg="white"
                      p={4}
                    >
                      <HStack justify="space-between" mb={3}>
                        <Text fontSize="xs" color="gray.500">
                          Antrian #{index + 1}
                        </Text>
                        <HStack spacing={2}>
                          {renderPriorityBadge(priorityCount)}
                          <Badge colorScheme={statusColor(status)}>
                            {status}
                          </Badge>
                        </HStack>
                      </HStack>
                      {renderVehicle(item)}
                      <Text fontSize="sm" color="gray.600" mt={2}>
                        Supir: {suratJalan.supir?.nama || "-"}
                      </Text>
                      <Text fontSize="sm" color="gray.600">
                        Mitra: {suratJalan.mitra?.nama || "-"}
                      </Text>
                      <Text fontSize="sm" color="gray.600">
                        Waktu tiba: {formatArrivalDate(item)}
                      </Text>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
          <Box
            display={{ base: "none", lg: "block" }}
            overflowX="auto"
            border="1px solid"
            borderColor="gray.200"
            borderRadius="lg"
          >
            <Table variant="simple">
              <Thead bg="gray.50">
                <Tr>
                  <Th>No.</Th>
                  <Th>Mobil / Surat Jalan</Th>
                  <Th>Supir</Th>
                  <Th>Prioritas</Th>
                  <Th>Mitra</Th>
                  <Th>Waktu Tiba</Th>
                  <Th>Status</Th>
                </Tr>
              </Thead>
              <Tbody>
                {isLoading ? (
                  <Tr>
                    <Td colSpan={7}>
                      <Skeleton height="36px" />
                    </Td>
                  </Tr>
                ) : rows.length === 0 ? (
                  <Tr>
                    <Td colSpan={7}>
                      <Text color="gray.500" textAlign="center" py={6}>
                        Belum ada mobil yang tiba dalam 1 bulan terakhir dengan
                        status TIBA atau TREATMENT.
                      </Text>
                    </Td>
                  </Tr>
                ) : (
                  rows.map((item, index) => {
                    const suratJalan = item.suratJalan;
                    const status = suratJalan.statusSuratJalan?.status;
                    const priorityCount = getPriorityCount(suratJalan);
                    return (
                      <Tr key={suratJalan.id}>
                        <Td>{index + 1}</Td>
                        <Td>{renderVehicle(item)}</Td>
                        <Td>{suratJalan.supir?.nama || "-"}</Td>
                        <Td>{renderPriorityBadge(priorityCount)}</Td>
                        <Td>{suratJalan.mitra?.nama || "-"}</Td>
                        <Td>{formatArrivalDate(item)}</Td>
                        <Td>
                          <Badge colorScheme={statusColor(status)}>
                            {status}
                          </Badge>
                        </Td>
                      </Tr>
                    );
                  })
                )}
              </Tbody>
            </Table>
          </Box>
        </Container>
      </Box>
    </LayoutKPBPN>
  );
}

export default AntrianMobil;
