import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Badge,
  Box,
  Button,
  Center,
  Checkbox,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Image,
  Progress,
  Radio,
  RadioGroup,
  Select,
  SimpleGrid,
  Spinner,
  Stack,
  Text,
  VStack,
  useToast,
} from "@chakra-ui/react";
import {
  BsArrowLeft,
  BsCheckCircleFill,
  BsChevronLeft,
  BsChevronRight,
  BsClock,
  BsPlayFill,
  BsSend,
} from "react-icons/bs";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const API_TEST = `${API_BASE}/HRDtes`;

const getApiError = (error) =>
  error.response?.data?.error || error.response?.data?.message || error.message;

const getQuestionOptions = (question) => question.opsis || question.opsi || [];

const getRemainingSeconds = (attempt, durationMinutes) => {
  const startTime = new Date(attempt.waktuMulai).getTime();
  if (!Number.isFinite(startTime)) return durationMinutes * 60;
  return Math.max(
    0,
    Math.ceil((startTime + durationMinutes * 60 * 1000 - Date.now()) / 1000),
  );
};

const formatTime = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
};

function SesiTes() {
  const toast = useToast();
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [startingSessionId, setStartingSessionId] = useState("");
  const [activeSession, setActiveSession] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const submitLockRef = useRef(false);
  const autoSubmitAttemptRef = useRef(null);

  const selectedSession = useMemo(
    () =>
      sessions.find(
        (session) => String(session.id) === String(selectedSessionId),
      ),
    [sessions, selectedSessionId],
  );
  const currentQuestion = questions[currentQuestionIndex];
  const currentQuestionId = currentQuestion ? String(currentQuestion.id) : "";
  const currentAnswers = currentQuestionId
    ? answers[currentQuestionId] || []
    : [];
  const answeredCount = questions.filter(
    (question) => (answers[String(question.id)] || []).length > 0,
  ).length;
  const unansweredCount = questions.length - answeredCount;

  const notifyError = useCallback(
    (error) => {
      toast({
        title: "Gagal",
        description: getApiError(error),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    },
    [toast],
  );

  useEffect(() => {
    let isMounted = true;
    const fetchSessions = async () => {
      setIsLoadingSessions(true);
      try {
        const { data } = await axios.get(`${API_TEST}/get/sesi`);
        if (!isMounted) return;
        const result = data.result || [];
        setSessions(result);
        setSelectedSessionId(result[0] ? String(result[0].id) : "");
      } catch (error) {
        if (isMounted) notifyError(error);
      } finally {
        if (isMounted) setIsLoadingSessions(false);
      }
    };

    fetchSessions();
    return () => {
      isMounted = false;
    };
  }, [notifyError]);

  useEffect(() => {
    if (!attempt || !activeSession || testResult || isSubmitting)
      return undefined;
    const updateTimer = () => {
      setRemainingSeconds(getRemainingSeconds(attempt, activeSession.durasi));
    };
    updateTimer();
    const timerId = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timerId);
  }, [attempt, activeSession, testResult, isSubmitting]);

  const submitAttempt = useCallback(async () => {
    if (!attempt || submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    const jawaban = questions.map((question) => ({
      pertanyaanId: question.id,
      opsiIds: (answers[String(question.id)] || []).map(Number),
    }));

    try {
      const { data } = await axios.post(
        `${API_TEST}/percobaan/${attempt.id}/selesai`,
        { jawaban },
      );
      setTestResult(data);
    } catch (error) {
      notifyError(error);
      submitLockRef.current = false;
    } finally {
      setIsSubmitting(false);
    }
  }, [answers, attempt, notifyError, questions]);

  useEffect(() => {
    if (
      remainingSeconds !== 0 ||
      !attempt ||
      autoSubmitAttemptRef.current === String(attempt.id)
    ) {
      return;
    }
    autoSubmitAttemptRef.current = String(attempt.id);
    submitAttempt();
  }, [attempt, remainingSeconds, submitAttempt]);

  const startTest = async () => {
    if (!selectedSessionId) return;
    setStartingSessionId(selectedSessionId);
    try {
      const { data } = await axios.post(
        `${API_TEST}/sesi/${selectedSessionId}/mulai`,
      );
      const testQuestions = data.pertanyaan || [];
      if (!testQuestions.length) {
        toast({
          title: "Soal belum tersedia",
          description: "Sesi tes ini belum memiliki pertanyaan.",
          status: "warning",
          duration: 4500,
          isClosable: true,
        });
        return;
      }

      const session = data.sesiTes || selectedSession;
      setActiveSession(session);
      setAttempt(data.result);
      setQuestions(testQuestions);
      setAnswers({});
      setCurrentQuestionIndex(0);
      setTestResult(null);
      setRemainingSeconds(getRemainingSeconds(data.result, session.durasi));
      submitLockRef.current = false;
      autoSubmitAttemptRef.current = null;
    } catch (error) {
      notifyError(error);
    } finally {
      setStartingSessionId("");
    }
  };

  const updateAnswer = (question, optionId, isMultiple) => {
    const questionId = String(question.id);
    const value = String(optionId);
    setAnswers((current) => {
      const selected = current[questionId] || [];
      if (!isMultiple) return { ...current, [questionId]: [value] };
      return {
        ...current,
        [questionId]: selected.includes(value)
          ? selected.filter((item) => item !== value)
          : [...selected, value],
      };
    });
  };

  const finishTest = () => {
    if (
      unansweredCount > 0 &&
      !window.confirm(
        `Masih ada ${unansweredCount} soal yang belum dijawab. Tetap kirim jawaban?`,
      )
    ) {
      return;
    }
    submitAttempt();
  };

  const resetTest = () => {
    setActiveSession(null);
    setAttempt(null);
    setQuestions([]);
    setAnswers({});
    setCurrentQuestionIndex(0);
    setTestResult(null);
    setRemainingSeconds(0);
    submitLockRef.current = false;
    autoSubmitAttemptRef.current = null;
  };

  const timeColor =
    remainingSeconds <= 60
      ? "red"
      : remainingSeconds <= 300
        ? "orange"
        : "green";

  return (
    <LayoutKPBPN>
      <Box bgColor="secondary" minH="90vh" px={{ base: 4, md: 8 }} py={8}>
        <Container variant="primary" maxW="container.lg" p={{ base: 5, md: 8 }}>
          {testResult ? (
            <VStack spacing={6} py={{ base: 6, md: 12 }} textAlign="center">
              <Center
                borderRadius="full"
                bg={testResult.status === "lulus" ? "green.100" : "orange.100"}
                color={
                  testResult.status === "lulus" ? "green.600" : "orange.600"
                }
                boxSize="72px"
              >
                <BsCheckCircleFill size={34} />
              </Center>
              <Box>
                <Heading size="lg" color="kpbpn" mb={2}>
                  Tes Selesai
                </Heading>
                <Text color="gray.600">{activeSession?.nama}</Text>
              </Box>
              <SimpleGrid
                columns={{ base: 1, sm: 2 }}
                spacing={4}
                w="full"
                maxW="md"
              >
                <Box p={5} borderWidth="1px" borderRadius="lg">
                  <Text color="gray.500" fontSize="sm">
                    Nilai
                  </Text>
                  <Heading size="xl" mt={1}>
                    {Number(testResult.nilai ?? 0).toFixed(2)}
                  </Heading>
                </Box>
                <Box p={5} borderWidth="1px" borderRadius="lg">
                  <Text color="gray.500" fontSize="sm">
                    Status
                  </Text>
                  <Badge
                    mt={3}
                    colorScheme={
                      testResult.status === "lulus" ? "green" : "orange"
                    }
                    fontSize="md"
                    px={3}
                    py={1}
                  >
                    {testResult.status === "lulus" ? "Lulus" : "Belum lulus"}
                  </Badge>
                </Box>
              </SimpleGrid>
              {testResult.expired && (
                <Text color="red.500">
                  Waktu tes habis. Jawaban tidak sempat tersimpan.
                </Text>
              )}
              <Button
                leftIcon={<BsArrowLeft />}
                onClick={resetTest}
                colorScheme="blue"
              >
                Kembali ke daftar tes
              </Button>
            </VStack>
          ) : activeSession && attempt ? (
            <VStack align="stretch" spacing={6}>
              <Flex
                justify="space-between"
                align={{ base: "stretch", sm: "center" }}
                direction={{ base: "column", sm: "row" }}
                gap={4}
              >
                <Box>
                  <Text color="gray.500" fontSize="sm">
                    Sesi tes
                  </Text>
                  <Heading size="lg" color="kpbpn">
                    {activeSession.nama}
                  </Heading>
                </Box>
                <Badge
                  alignSelf={{ base: "flex-start", sm: "center" }}
                  colorScheme={timeColor}
                  px={3}
                  py={2}
                  borderRadius="md"
                  fontSize="md"
                >
                  <HStack>
                    <BsClock />
                    <Text>{formatTime(remainingSeconds)}</Text>
                  </HStack>
                </Badge>
              </Flex>

              <Box>
                <Flex justify="space-between" mb={2} fontSize="sm">
                  <Text>
                    Soal {currentQuestionIndex + 1} dari {questions.length}
                  </Text>
                  <Text color="gray.500">
                    {answeredCount} dari {questions.length} dijawab
                  </Text>
                </Flex>
                <Progress
                  value={((currentQuestionIndex + 1) / questions.length) * 100}
                  colorScheme="blue"
                  borderRadius="full"
                />
              </Box>

              <Box borderWidth="1px" borderRadius="xl" p={{ base: 5, md: 8 }}>
                <HStack mb={4} spacing={2}>
                  <Badge colorScheme="blue">
                    {currentQuestion.tipeSoal === "multiple"
                      ? "Pilih beberapa jawaban"
                      : "Pilih satu jawaban"}
                  </Badge>
                  <Badge variant="subtle" colorScheme="gray">
                    {currentQuestion.metodePenilaian === "opsi"
                      ? "Penilaian bobot opsi"
                      : `Bobot pertanyaan ${currentQuestion.bobot}`}
                  </Badge>
                </HStack>
                <Heading size="md" lineHeight="1.6" mb={5}>
                  {currentQuestion.pertanyaan}
                </Heading>
                {currentQuestion.gambar && (
                  <Image
                    src={currentQuestion.gambar}
                    alt="Gambar pendukung soal"
                    maxH="320px"
                    objectFit="contain"
                    borderRadius="md"
                    mb={5}
                  />
                )}

                {currentQuestion.tipeSoal === "multiple" &&
                currentQuestion.metodePenilaian !== "opsi" ? (
                  <VStack align="stretch" spacing={3}>
                    {getQuestionOptions(currentQuestion).map(
                      (option, index) => {
                        const optionId = String(option.id);
                        const isSelected = currentAnswers.includes(optionId);
                        return (
                          <Checkbox
                            key={option.id || index}
                            isChecked={isSelected}
                            onChange={() =>
                              updateAnswer(currentQuestion, option.id, true)
                            }
                            p={4}
                            borderWidth="1px"
                            borderColor={isSelected ? "blue.400" : "gray.200"}
                            borderRadius="lg"
                            colorScheme="blue"
                            spacing={4}
                          >
                            <Text>
                              <Text as="span" fontWeight="bold" mr={2}>
                                {option.label}.
                              </Text>
                              {option.opsiText}
                            </Text>
                          </Checkbox>
                        );
                      },
                    )}
                  </VStack>
                ) : (
                  <RadioGroup
                    value={currentAnswers[0] || ""}
                    onChange={(optionId) =>
                      updateAnswer(currentQuestion, optionId, false)
                    }
                  >
                    <Stack spacing={3}>
                      {getQuestionOptions(currentQuestion).map(
                        (option, index) => (
                          <Radio
                            key={option.id || index}
                            value={String(option.id)}
                            p={4}
                            borderWidth="1px"
                            borderColor={
                              currentAnswers[0] === String(option.id)
                                ? "blue.400"
                                : "gray.200"
                            }
                            borderRadius="lg"
                            colorScheme="blue"
                          >
                            <Text>
                              <Text as="span" fontWeight="bold" mr={2}>
                                {option.label}.
                              </Text>
                              {option.opsiText}
                            </Text>
                          </Radio>
                        ),
                      )}
                    </Stack>
                  </RadioGroup>
                )}
              </Box>

              <Flex justify="space-between" gap={3}>
                <Button
                  variant="outline"
                  leftIcon={<BsChevronLeft />}
                  onClick={() =>
                    setCurrentQuestionIndex((index) => Math.max(0, index - 1))
                  }
                  isDisabled={currentQuestionIndex === 0 || isSubmitting}
                >
                  Sebelumnya
                </Button>
                {currentQuestionIndex < questions.length - 1 ? (
                  <Button
                    rightIcon={<BsChevronRight />}
                    colorScheme="blue"
                    onClick={() =>
                      setCurrentQuestionIndex((index) =>
                        Math.min(questions.length - 1, index + 1),
                      )
                    }
                    isDisabled={isSubmitting}
                  >
                    Berikutnya
                  </Button>
                ) : (
                  <Button
                    leftIcon={<BsSend />}
                    colorScheme="green"
                    onClick={finishTest}
                    isLoading={isSubmitting}
                    loadingText="Mengirim"
                  >
                    {remainingSeconds === 0
                      ? "Kirim jawaban"
                      : "Selesaikan tes"}
                  </Button>
                )}
              </Flex>
            </VStack>
          ) : (
            <VStack align="stretch" spacing={7}>
              <Box>
                <Heading color="kpbpn" size="lg" mb={2}>
                  Sesi Tes
                </Heading>
                <Text color="gray.600">
                  Pilih sesi tes untuk melihat soal dan mengisi jawaban.
                </Text>
              </Box>

              {isLoadingSessions ? (
                <Center py={12}>
                  <Spinner size="lg" color="blue.500" />
                </Center>
              ) : sessions.length === 0 ? (
                <Center py={12}>
                  <Text color="gray.500">
                    Belum ada sesi tes yang tersedia.
                  </Text>
                </Center>
              ) : (
                <>
                  <FormControl>
                    <FormLabel>Pilih sesi tes</FormLabel>
                    <Select
                      value={selectedSessionId}
                      onChange={(event) =>
                        setSelectedSessionId(event.target.value)
                      }
                    >
                      {sessions.map((session) => (
                        <option key={session.id} value={session.id}>
                          {session.nama}
                        </option>
                      ))}
                    </Select>
                  </FormControl>

                  {selectedSession && (
                    <Box
                      borderWidth="1px"
                      borderRadius="xl"
                      p={{ base: 5, md: 7 }}
                      bg="white"
                    >
                      <Heading size="md" mb={2}>
                        {selectedSession.nama}
                      </Heading>
                      <Text color="gray.600" mb={5}>
                        {selectedSession.deskripsi ||
                          "Tidak ada deskripsi sesi."}
                      </Text>
                      <SimpleGrid
                        columns={{ base: 1, sm: 2 }}
                        spacing={4}
                        mb={6}
                      >
                        <Box p={4} bg="gray.50" borderRadius="lg">
                          <Text color="gray.500" fontSize="sm">
                            Durasi
                          </Text>
                          <Text fontWeight="semibold">
                            {selectedSession.durasi} menit
                          </Text>
                        </Box>
                        <Box p={4} bg="gray.50" borderRadius="lg">
                          <Text color="gray.500" fontSize="sm">
                            Nilai minimum
                          </Text>
                          <Text fontWeight="semibold">
                            {Number(selectedSession.nilaiMin)}%
                          </Text>
                        </Box>
                      </SimpleGrid>
                      <Button
                        colorScheme="blue"
                        leftIcon={<BsPlayFill />}
                        onClick={startTest}
                        isLoading={startingSessionId === selectedSessionId}
                        loadingText="Memuat soal"
                      >
                        Mulai tes
                      </Button>
                    </Box>
                  )}
                </>
              )}
            </VStack>
          )}
        </Container>
      </Box>
    </LayoutKPBPN>
  );
}

export default SesiTes;
