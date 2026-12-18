import { useEffect, useState } from "react";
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
  Image,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
  useToast,
} from "@chakra-ui/react";
import { Link, useParams } from "react-router-dom";
import { BsArrowLeft } from "react-icons/bs";
import LayoutKPBPN from "../../../Componets/KPBPN/LayoutKPBPN";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const API_TEST = `${API_BASE}/HRDtes`;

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
  if (!attempt?.waktuSelesai) {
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

function DetailHasilTes() {
  const { percobaanId } = useParams();
  const toast = useToast();
  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchAttempt = async () => {
      setIsLoading(true);
      setAttempt(null);
      setQuestions([]);
      try {
        const { data } = await axios.get(
          `${API_TEST}/percobaan/${percobaanId}`,
        );
        if (!isMounted) return;
        setAttempt(data.result);
        setQuestions(data.pertanyaan || []);
      } catch (error) {
        if (isMounted) {
          toast({
            title: "Gagal memuat detail hasil tes",
            description: getApiError(error),
            status: "error",
            duration: 5000,
            isClosable: true,
          });
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchAttempt();
    return () => {
      isMounted = false;
    };
  }, [percobaanId, toast]);

  const status = getStatus(attempt);

  return (
    <LayoutKPBPN>
      <Box bgColor="secondary" minH="90vh" px={{ base: 4, md: 8 }} py={8}>
        <Container variant="primary" maxW="container.xl" p={{ base: 5, md: 8 }}>
          <VStack align="stretch" spacing={7}>
            <Button
              as={Link}
              to="/hrd/hasil-tes"
              leftIcon={<BsArrowLeft />}
              variant="ghost"
              alignSelf="flex-start"
            >
              Kembali ke hasil tes
            </Button>

            {isLoading ? (
              <Center py={16}>
                <Spinner size="lg" color="blue.500" />
              </Center>
            ) : !attempt ? (
              <Center py={16}>
                <Text color="gray.500">Detail percobaan tes tidak ditemukan.</Text>
              </Center>
            ) : (
              <>
                <Flex
                  justify="space-between"
                  align={{ base: "stretch", md: "center" }}
                  direction={{ base: "column", md: "row" }}
                  gap={4}
                >
                  <Box>
                    <Heading size="lg" color="kpbpn" mb={2}>
                      {attempt.sesiTes?.nama || "Detail Hasil Tes"}
                    </Heading>
                    <Text color="gray.600">
                      Dimulai {formatDateTime(attempt.waktuMulai)}
                    </Text>
                  </Box>
                  <Badge
                    alignSelf={{ base: "flex-start", md: "center" }}
                    colorScheme={status.colorScheme}
                    px={3}
                    py={2}
                    fontSize="md"
                  >
                    {status.label}
                  </Badge>
                </Flex>

                <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Nilai
                    </Text>
                    <Heading size="lg" mt={2}>
                      {attempt.nilai == null
                        ? "-"
                        : Number(attempt.nilai).toFixed(2)}
                    </Heading>
                  </Box>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Waktu selesai
                    </Text>
                    <Text fontWeight="semibold" mt={2}>
                      {formatDateTime(attempt.waktuSelesai)}
                    </Text>
                  </Box>
                  <Box borderWidth="1px" borderRadius="lg" p={5}>
                    <Text color="gray.500" fontSize="sm">
                      Jumlah soal
                    </Text>
                    <Heading size="lg" mt={2}>
                      {questions.length}
                    </Heading>
                  </Box>
                </SimpleGrid>

                {!attempt.waktuSelesai && (
                  <Text color="gray.600">
                    Percobaan belum selesai. Kunci jawaban belum ditampilkan.
                  </Text>
                )}

                {questions.length === 0 ? (
                  <Center py={10}>
                    <Text color="gray.500">
                      Tidak ada soal yang tersimpan untuk percobaan ini.
                    </Text>
                  </Center>
                ) : (
                  <VStack align="stretch" spacing={5}>
                    {questions.map((question, index) => {
                      const options = question.opsis || question.opsi || [];
                      const isComplete = Boolean(attempt.waktuSelesai);
                      const isCorrect = question.jawaban?.isCorrect === true;
                      return (
                        <Box
                          key={question.id}
                          borderWidth="1px"
                          borderRadius="xl"
                          p={{ base: 5, md: 7 }}
                          bg="white"
                        >
                          <Flex
                            justify="space-between"
                            align="flex-start"
                            gap={4}
                            mb={4}
                          >
                            <Box>
                              <Text color="gray.500" fontSize="sm" mb={1}>
                                Soal {index + 1}
                              </Text>
                              <Heading size="md" lineHeight="1.6">
                                {question.pertanyaan}
                              </Heading>
                            </Box>
                            {isComplete && (
                              <Badge
                                flexShrink={0}
                                colorScheme={isCorrect ? "green" : "red"}
                                px={3}
                                py={1}
                              >
                                {isCorrect ? "Benar" : "Salah"}
                              </Badge>
                            )}
                          </Flex>

                          <HStack mb={4} spacing={2} flexWrap="wrap">
                            <Badge colorScheme="blue">
                              {question.tipeSoal === "multiple"
                                ? "Pilih beberapa"
                                : "Pilih satu"}
                            </Badge>
                            <Badge variant="subtle" colorScheme="gray">
                              {question.metodePenilaian === "opsi"
                                ? `Bobot opsi maks ${Math.max(
                                    0,
                                    ...options.map(
                                      (option) => Number(option.bobot) || 0,
                                    ),
                                  )}`
                                : `Bobot pertanyaan ${question.bobot}`}
                            </Badge>
                            {isComplete && (
                              <Badge variant="subtle" colorScheme="purple">
                                Nilai soal {Number(question.jawaban?.skor || 0)}
                              </Badge>
                            )}
                          </HStack>

                          {question.gambar && (
                            <Image
                              src={question.gambar}
                              alt={`Gambar soal ${index + 1}`}
                              maxH="320px"
                              objectFit="contain"
                              borderRadius="md"
                              mb={5}
                            />
                          )}

                          <VStack align="stretch" spacing={3}>
                            {options.map((option) => {
                              const isSelected = Boolean(option.isSelected);
                              const isCorrectOption = option.isCorrect === true;
                              const showCorrectAnswer =
                                isComplete && isCorrectOption;
                              const borderColor = showCorrectAnswer
                                ? "green.400"
                                : isSelected
                                  ? "blue.400"
                                  : "gray.200";
                              const background = showCorrectAnswer
                                ? "green.50"
                                : isSelected
                                  ? "blue.50"
                                  : "white";
                              return (
                                <Flex
                                  key={option.id}
                                  justify="space-between"
                                  align="center"
                                  gap={3}
                                  p={4}
                                  borderWidth="1px"
                                  borderColor={borderColor}
                                  borderRadius="lg"
                                  bg={background}
                                >
                                  <Text>
                                    <Text as="span" fontWeight="bold" mr={2}>
                                      {option.label}.
                                    </Text>
                                    {option.opsiText}
                                    {question.metodePenilaian === "opsi" && (
                                      <Badge ml={2} colorScheme="purple">
                                        Bobot {option.bobot}
                                      </Badge>
                                    )}
                                  </Text>
                                  <HStack flexShrink={0} spacing={2}>
                                    {isSelected && (
                                      <Badge colorScheme="blue">
                                        Jawaban peserta
                                      </Badge>
                                    )}
                                    {showCorrectAnswer && (
                                      <Badge colorScheme="green">
                                        Kunci jawaban
                                      </Badge>
                                    )}
                                  </HStack>
                                </Flex>
                              );
                            })}
                          </VStack>
                        </Box>
                      );
                    })}
                  </VStack>
                )}
              </>
            )}
          </VStack>
        </Container>
      </Box>
    </LayoutKPBPN>
  );
}

export default DetailHasilTes;
