import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Badge,
  Box,
  Button,
  Center,
  Container,
  Flex,
  Heading,
  HStack,
  Select,
  SimpleGrid,
  Spinner,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  VStack,
  useToast,
} from "@chakra-ui/react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import LayoutKPBPN from "../../../Componets/KPBPN/LayoutKPBPN";
import { selectRoleIds } from "../../../Redux/Reducers/auth";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const API_TEST = `${API_BASE}/HRDtes`;
const MANAGER_ROLE_IDS = [1, 2, 8];

const getApiError = (error) =>
  error.response?.data?.error || error.response?.data?.message || error.message;

const formatDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getStatus = (attempt) => {
  if (!attempt.waktuSelesai) {
    return { label: "Belum selesai", colorScheme: "gray" };
  }
  if (attempt.status === "lulus") {
    return { label: "Lulus", colorScheme: "green" };
  }
  if (attempt.status === "tidak lulus") {
    return { label: "Tidak lulus", colorScheme: "red" };
  }
  return { label: "Belum dinilai", colorScheme: "orange" };
};

function HasilTes() {
  const toast = useToast();
  const roleIds = useSelector(selectRoleIds);
  const isManager = roleIds.some((roleId) =>
    MANAGER_ROLE_IDS.includes(Number(roleId)),
  );
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [attempts, setAttempts] = useState([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [isLoadingResults, setIsLoadingResults] = useState(true);

  const completedAttempts = useMemo(
    () => attempts.filter((attempt) => attempt.waktuSelesai),
    [attempts],
  );
  const passedAttempts = useMemo(
    () => completedAttempts.filter((attempt) => attempt.status === "lulus"),
    [completedAttempts],
  );
  const averageScore = useMemo(() => {
    const scores = completedAttempts
      .map((attempt) => Number(attempt.nilai))
      .filter(Number.isFinite);
    if (!scores.length) return null;
    return scores.reduce((total, score) => total + score, 0) / scores.length;
  }, [completedAttempts]);

  useEffect(() => {
    if (!isManager) return undefined;
    let isMounted = true;
    const fetchSessions = async () => {
      setIsLoadingSessions(true);
      try {
        const { data } = await axios.get(`${API_TEST}/get/sesi`);
        if (!isMounted) return;
        const result = data.result || [];
        setSessions(result);
        setSelectedSessionId((current) => {
          if (result.some((session) => String(session.id) === current)) {
            return current;
          }
          return result[0] ? String(result[0].id) : "";
        });
      } catch (error) {
        if (isMounted) {
          toast({
            title: "Gagal memuat sesi tes",
            description: getApiError(error),
            status: "error",
            duration: 5000,
            isClosable: true,
          });
        }
      } finally {
        if (isMounted) setIsLoadingSessions(false);
      }
    };
    fetchSessions();
    return () => {
      isMounted = false;
    };
  }, [isManager, toast]);

  useEffect(() => {
    let isMounted = true;
    const fetchResults = async () => {
      if (isManager && !selectedSessionId) {
        setAttempts([]);
        setIsLoadingResults(false);
        return;
      }
      setIsLoadingResults(true);
      try {
        const url = isManager
          ? `${API_TEST}/sesi/${selectedSessionId}/hasil`
          : `${API_TEST}/percobaan/riwayat`;
        const { data } = await axios.get(url);
        if (isMounted) setAttempts(data.result || []);
      } catch (error) {
        if (isMounted) {
          setAttempts([]);
          toast({
            title: "Gagal memuat hasil tes",
            description: getApiError(error),
            status: "error",
            duration: 5000,
            isClosable: true,
          });
        }
      } finally {
        if (isMounted) setIsLoadingResults(false);
      }
    };
    fetchResults();
    return () => {
      isMounted = false;
    };
  }, [isManager, selectedSessionId, toast]);

  return (
    <LayoutKPBPN>
      <Box bgColor="secondary" minH="90vh" px={{ base: 4, md: 8 }} py={8}>
        <Container variant="primary" maxW="container.xl" p={{ base: 5, md: 8 }}>
          <VStack align="stretch" spacing={7}>
            <Flex
              justify="space-between"
              align={{ base: "stretch", md: "center" }}
              direction={{ base: "column", md: "row" }}
              gap={4}
            >
              <Box>
                <Heading color="kpbpn" size="lg" mb={2}>
                  Hasil Tes
                </Heading>
                <Text color="gray.600">
                  {isManager
                    ? "Lihat hasil peserta berdasarkan sesi tes."
                    : "Lihat riwayat dan hasil tes yang telah Anda kerjakan."}
                </Text>
              </Box>
              {isManager && (
                <Select
                  maxW={{ base: "full", md: "sm" }}
                  value={selectedSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  isDisabled={isLoadingSessions || sessions.length === 0}
                  aria-label="Pilih sesi tes"
                >
                  {sessions.length === 0 ? (
                    <option value="">Belum ada sesi tes</option>
                  ) : (
                    sessions.map((session) => (
                      <option key={session.id} value={session.id}>
                        {session.nama}
                      </option>
                    ))
                  )}
                </Select>
              )}
            </Flex>

            {isLoadingSessions && isManager ? (
              <Center py={12}>
                <Spinner size="lg" color="blue.500" />
              </Center>
            ) : (
              <>
                <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Tes selesai
                    </Text>
                    <Heading size="lg" mt={2}>
                      {completedAttempts.length}
                    </Heading>
                  </Box>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Lulus
                    </Text>
                    <Heading size="lg" mt={2} color="green.600">
                      {passedAttempts.length}
                    </Heading>
                  </Box>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Rata-rata nilai
                    </Text>
                    <Heading size="lg" mt={2}>
                      {averageScore === null ? "-" : averageScore.toFixed(2)}
                    </Heading>
                  </Box>
                </SimpleGrid>

                <Box borderWidth="1px" borderRadius="xl" overflowX="auto">
                  {isLoadingResults ? (
                    <Center py={12}>
                      <Spinner size="lg" color="blue.500" />
                    </Center>
                  ) : attempts.length === 0 ? (
                    <Center py={12} px={4}>
                      <Text color="gray.500" textAlign="center">
                        {isManager
                          ? "Belum ada percobaan tes pada sesi ini."
                          : "Anda belum memiliki riwayat tes."}
                      </Text>
                    </Center>
                  ) : (
                    <Table variant="simple" minW="720px">
                      <Thead>
                        <Tr>
                          {isManager && <Th>Peserta</Th>}
                          {!isManager && <Th>Sesi tes</Th>}
                          <Th>Waktu mulai</Th>
                          <Th>Waktu selesai</Th>
                          <Th isNumeric>Nilai</Th>
                          <Th>Status</Th>
                          <Th>Detail</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {attempts.map((attempt) => {
                          const status = getStatus(attempt);
                          const sessionName =
                            attempt.sesiTes?.nama ||
                            sessions.find(
                              (session) =>
                                String(session.id) === String(attempt.sesiTesId),
                            )?.nama ||
                            "-";
                          return (
                            <Tr key={attempt.id}>
                              {isManager && (
                                <Td>Peserta #{attempt.userKPBPNId}</Td>
                              )}
                              {!isManager && <Td>{sessionName}</Td>}
                              <Td>{formatDateTime(attempt.waktuMulai)}</Td>
                              <Td>{formatDateTime(attempt.waktuSelesai)}</Td>
                              <Td isNumeric>
                                {attempt.nilai == null
                                  ? "-"
                                  : Number(attempt.nilai).toFixed(2)}
                              </Td>
                              <Td>
                                <Badge colorScheme={status.colorScheme}>
                                  {status.label}
                                </Badge>
                              </Td>
                              <Td>
                                {attempt.waktuSelesai ? (
                                  <Button
                                    as={Link}
                                    to={`/hrd/hasil-tes/${attempt.id}`}
                                    size="sm"
                                    colorScheme="blue"
                                    variant="outline"
                                  >
                                    Lihat detail
                                  </Button>
                                ) : (
                                  <Text color="gray.400">-</Text>
                                )}
                              </Td>
                            </Tr>
                          );
                        })}
                      </Tbody>
                    </Table>
                  )}
                </Box>
                {isManager && attempts.length > 0 && (
                  <HStack justify="flex-end">
                    <Text fontSize="sm" color="gray.500">
                      {attempts.length} percobaan ditampilkan
                    </Text>
                  </HStack>
                )}
              </>
            )}
          </VStack>
        </Container>
      </Box>
    </LayoutKPBPN>
  );
}

export default HasilTes;