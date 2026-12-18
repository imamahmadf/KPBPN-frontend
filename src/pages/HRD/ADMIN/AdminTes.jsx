import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Badge,
  Box,
  Button,
  Center,
  Checkbox,
  Container,
  Divider,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Radio,
  RadioGroup,
  Select,
  SimpleGrid,
  Spinner,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Textarea,
  Th,
  Thead,
  Tr,
  VStack,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { BsPencil, BsPlus, BsTrash } from "react-icons/bs";
import LayoutKPBPN from "../../../Componets/KPBPN/LayoutKPBPN";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const API_TEST = `${API_BASE}/HRDtes`;

const EMPTY_SESSION = {
  nama: "",
  deskripsi: "",
  durasi: "",
  nilaiMin: "70",
};

const makeEmptyQuestion = () => ({
  pertanyaan: "",
  gambar: "",
  bobot: "1",
  metodePenilaian: "pertanyaan",
  noUrut: "",
  tipeSoal: "single",
  opsi: [
    { label: "A", opsiText: "", bobot: "0", isCorrect: true },
    { label: "B", opsiText: "", bobot: "0", isCorrect: false },
    { label: "C", opsiText: "", bobot: "0", isCorrect: false },
    { label: "D", opsiText: "", bobot: "0", isCorrect: false },
  ],
});

const getApiError = (error) =>
  error.response?.data?.error || error.response?.data?.message || error.message;

function AdminTes() {
  const toast = useToast();
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [questions, setQuestions] = useState([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  const [isDeletingSession, setIsDeletingSession] = useState(false);
  const [isDeletingQuestionId, setIsDeletingQuestionId] = useState(null);
  const [editingSession, setEditingSession] = useState(null);
  const [sessionForm, setSessionForm] = useState(EMPTY_SESSION);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState(makeEmptyQuestion);
  const {
    isOpen: isSessionModalOpen,
    onOpen: openSessionModal,
    onClose: closeSessionModal,
  } = useDisclosure();
  const {
    isOpen: isQuestionModalOpen,
    onOpen: openQuestionModal,
    onClose: closeQuestionModal,
  } = useDisclosure();

  const selectedSession = useMemo(
    () => sessions.find((session) => String(session.id) === String(selectedSessionId)),
    [sessions, selectedSessionId],
  );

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

  const fetchSessions = useCallback(async () => {
    setIsLoadingSessions(true);
    try {
      const { data } = await axios.get(`${API_TEST}/get/sesi`);
      const result = data.result || [];
      setSessions(result);
      setSelectedSessionId((current) => {
        if (result.some((session) => String(session.id) === String(current))) {
          return current;
        }
        return result[0] ? String(result[0].id) : "";
      });
    } catch (error) {
      notifyError(error);
    } finally {
      setIsLoadingSessions(false);
    }
  }, [notifyError]);

  const fetchQuestions = useCallback(async () => {
    if (!selectedSessionId) {
      setQuestions([]);
      return;
    }
    setIsLoadingQuestions(true);
    try {
      const { data } = await axios.get(
        `${API_TEST}/get/pertanyaan/${selectedSessionId}`,
      );
      setQuestions(data.result || []);
    } catch (error) {
      notifyError(error);
      setQuestions([]);
    } finally {
      setIsLoadingQuestions(false);
    }
  }, [notifyError, selectedSessionId]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const showSuccess = (description) => {
    toast({
      title: "Berhasil",
      description,
      status: "success",
      duration: 3500,
      isClosable: true,
    });
  };

  const openCreateSession = () => {
    setEditingSession(null);
    setSessionForm(EMPTY_SESSION);
    openSessionModal();
  };

  const openEditSession = (session) => {
    setEditingSession(session);
    setSessionForm({
      nama: session.nama || "",
      deskripsi: session.deskripsi || "",
      durasi: String(session.durasi ?? ""),
      nilaiMin: String(session.nilaiMin ?? "70"),
    });
    openSessionModal();
  };

  const saveSession = async (event) => {
    event.preventDefault();
    const payload = {
      nama: sessionForm.nama.trim(),
      deskripsi: sessionForm.deskripsi.trim(),
      durasi: Number(sessionForm.durasi),
      nilaiMin: Number(sessionForm.nilaiMin),
    };
    if (
      !payload.nama ||
      !Number.isInteger(payload.durasi) ||
      payload.durasi <= 0 ||
      !Number.isFinite(payload.nilaiMin) ||
      payload.nilaiMin < 0 ||
      payload.nilaiMin > 100
    ) {
      toast({
        title: "Periksa kembali formulir",
        description: "Nama, durasi, dan nilai minimum belum valid.",
        status: "warning",
        duration: 4000,
        isClosable: true,
      });
      return;
    }
    setIsSavingSession(true);
    try {
      if (editingSession) {
        await axios.put(`${API_TEST}/sesi/${editingSession.id}`, payload);
        showSuccess("Sesi tes berhasil diperbarui.");
      } else {
        const { data } = await axios.post(`${API_TEST}/sesi`, payload);
        if (data.result?.id) setSelectedSessionId(String(data.result.id));
        showSuccess("Sesi tes berhasil ditambahkan.");
      }
      closeSessionModal();
      await fetchSessions();
    } catch (error) {
      notifyError(error);
    } finally {
      setIsSavingSession(false);
    }
  };

  const deleteSession = async (session) => {
    if (
      !window.confirm(
        `Hapus sesi tes "${session.nama}" beserta pertanyaan dan percobaannya?`,
      )
    ) {
      return;
    }
    setIsDeletingSession(true);
    try {
      await axios.delete(`${API_TEST}/sesi/${session.id}`);
      if (String(selectedSessionId) === String(session.id)) {
        setSelectedSessionId("");
      }
      showSuccess("Sesi tes berhasil dihapus.");
      await fetchSessions();
    } catch (error) {
      notifyError(error);
    } finally {
      setIsDeletingSession(false);
    }
  };

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQuestionForm(makeEmptyQuestion());
    openQuestionModal();
  };

  const openEditQuestion = (question) => {
    setEditingQuestion(question);
    setQuestionForm({
      pertanyaan: question.pertanyaan || "",
      gambar: question.gambar || "",
      bobot: String(question.bobot ?? 1),
      metodePenilaian: question.metodePenilaian || "pertanyaan",
      noUrut: question.noUrut == null ? "" : String(question.noUrut),
      tipeSoal: question.tipeSoal || "single",
      opsi: (question.opsis || question.opsi || []).map((option, index) => ({
        id: option.id,
        label: option.label || String.fromCharCode(65 + index),
        opsiText: option.opsiText || "",
        bobot: option.bobot == null ? "" : String(option.bobot),
        isCorrect: Boolean(option.isCorrect),
      })),
    });
    openQuestionModal();
  };

  const updateOption = (index, updates) => {
    setQuestionForm((current) => ({
      ...current,
      opsi: current.opsi.map((option, optionIndex) =>
        optionIndex === index ? { ...option, ...updates } : option,
      ),
    }));
  };

  const addOption = () => {
    setQuestionForm((current) => ({
      ...current,
      opsi: [
        ...current.opsi,
        {
          label: String.fromCharCode(65 + current.opsi.length),
          opsiText: "",
          bobot: "0",
          isCorrect: false,
        },
      ],
    }));
  };

  const removeOption = (index) => {
    setQuestionForm((current) => ({
      ...current,
      opsi: current.opsi
        .filter((_, optionIndex) => optionIndex !== index)
        .map((option, optionIndex) => ({
          ...option,
          label: String.fromCharCode(65 + optionIndex),
        })),
    }));
  };

  const setQuestionType = (tipeSoal) => {
    setQuestionForm((current) => ({
      ...current,
      tipeSoal,
      ...(tipeSoal === "multiple"
        ? { metodePenilaian: "pertanyaan" }
        : {}),
      opsi:
        tipeSoal === "single"
          ? current.opsi.map((option, index) => ({
              ...option,
              isCorrect: index === current.opsi.findIndex((item) => item.isCorrect),
            }))
          : current.opsi,
    }));
  };

  const setScoringMethod = (metodePenilaian) => {
    setQuestionForm((current) => ({
      ...current,
      metodePenilaian,
      ...(metodePenilaian === "opsi" ? { tipeSoal: "single" } : {}),
    }));
  };

  const saveQuestion = async (event) => {
    event.preventDefault();
    const correctCount = questionForm.opsi.filter(
      (option) => option.isCorrect,
    ).length;
    if (
      !questionForm.pertanyaan.trim() ||
      !Number.isInteger(Number(questionForm.bobot)) ||
      Number(questionForm.bobot) <= 0 ||
      questionForm.opsi.length < 2 ||
      questionForm.opsi.some((option) => !option.opsiText.trim()) ||
      (questionForm.metodePenilaian === "opsi" &&
        (questionForm.tipeSoal !== "single" ||
          questionForm.opsi.some(
            (option) =>
              option.bobot === "" ||
              !Number.isInteger(Number(option.bobot)) ||
              Number(option.bobot) < 0,
          ) ||
          !questionForm.opsi.some((option) => Number(option.bobot) > 0))) ||
      correctCount === 0 ||
      (questionForm.tipeSoal === "single" && correctCount !== 1)
    ) {
      toast({
        title: "Periksa kembali formulir",
        description:
          "Isi pertanyaan, bobot positif, opsi valid, dan tandai jawaban benar. Mode bobot opsi memerlukan nilai opsi minimal 0 dan satu nilai lebih dari 0.",
        status: "warning",
        duration: 4500,
        isClosable: true,
      });
      return;
    }
    const payload = {
      pertanyaan: questionForm.pertanyaan.trim(),
      gambar: questionForm.gambar.trim() || null,
      bobot: Number(questionForm.bobot),
      metodePenilaian: questionForm.metodePenilaian,
      noUrut: questionForm.noUrut === "" ? null : Number(questionForm.noUrut),
      tipeSoal: questionForm.tipeSoal,
      opsi: questionForm.opsi.map((option, index) => ({
        label: String.fromCharCode(65 + index),
        opsiText: option.opsiText.trim(),
        bobot:
          option.bobot === "" || option.bobot == null
            ? null
            : Number(option.bobot),
        isCorrect: option.isCorrect,
      })),
    };
    if (
      payload.noUrut !== null &&
      (!Number.isInteger(payload.noUrut) || payload.noUrut < 0)
    ) {
      toast({
        title: "Nomor urut tidak valid",
        status: "warning",
        duration: 3500,
      });
      return;
    }

    setIsSavingQuestion(true);
    try {
      if (editingQuestion) {
        await axios.put(
          `${API_TEST}/pertanyaan/${editingQuestion.id}`,
          payload,
        );
        showSuccess("Pertanyaan dan opsi berhasil diperbarui.");
      } else {
        await axios.post(
          `${API_TEST}/sesi/${selectedSessionId}/pertanyaan`,
          payload,
        );
        showSuccess("Pertanyaan berhasil ditambahkan.");
      }
      closeQuestionModal();
      await fetchQuestions();
    } catch (error) {
      notifyError(error);
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const deleteQuestion = async (question) => {
    if (!window.confirm("Hapus pertanyaan ini beserta semua opsinya?")) return;
    setIsDeletingQuestionId(question.id);
    try {
      await axios.delete(`${API_TEST}/pertanyaan/${question.id}`);
      showSuccess("Pertanyaan berhasil dihapus.");
      await fetchQuestions();
    } catch (error) {
      notifyError(error);
    } finally {
      setIsDeletingQuestionId(null);
    }
  };

  return (
    <LayoutKPBPN>
      <Box bgColor="secondary" minH="90vh" px={{ base: 4, md: 8 }} py={8}>
        <Container variant="primary" maxW="container.xl" p={{ base: 4, md: 8 }}>
          <Flex
            justify="space-between"
            align={{ base: "stretch", md: "center" }}
            direction={{ base: "column", md: "row" }}
            gap={4}
            mb={8}
          >
            <Box>
              <Heading color="kpbpn" size="lg">
                Kelola Tes
              </Heading>
              <Text color="gray.600" mt={1}>
                Atur sesi tes, pertanyaan, dan pilihan jawaban.
              </Text>
            </Box>
            <Button
              leftIcon={<BsPlus />}
              variant="primary"
              onClick={openCreateSession}
            >
              Tambah Sesi Tes
            </Button>
          </Flex>

          <Box borderWidth="1px" borderRadius="lg" overflow="hidden" mb={8}>
            <Box px={5} py={4} bg="gray.50">
              <Heading size="md" color="gray.700">
                Sesi Tes
              </Heading>
            </Box>
            {isLoadingSessions ? (
              <Center py={10}>
                <Spinner size="lg" color="kpbpn" />
              </Center>
            ) : (
              <Box overflowX="auto">
                <Table size="sm">
                  <Thead>
                    <Tr>
                      <Th>Nama Sesi</Th>
                      <Th>Durasi</Th>
                      <Th>Nilai Minimum</Th>
                      <Th>Aksi</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {sessions.length === 0 ? (
                      <Tr>
                        <Td colSpan={4} textAlign="center" py={8}>
                          Belum ada sesi tes. Tambahkan sesi untuk mulai
                          menyusun pertanyaan.
                        </Td>
                      </Tr>
                    ) : (
                      sessions.map((session) => {
                        const isSelected =
                          String(session.id) === String(selectedSessionId);
                        return (
                          <Tr
                            key={session.id}
                            bg={isSelected ? "blue.50" : undefined}
                          >
                            <Td>
                              <Button
                                variant="link"
                                color="kpbpn"
                                onClick={() =>
                                  setSelectedSessionId(String(session.id))
                                }
                              >
                                {session.nama}
                              </Button>
                              {session.deskripsi && (
                                <Text fontSize="xs" color="gray.600" mt={1}>
                                  {session.deskripsi}
                                </Text>
                              )}
                            </Td>
                            <Td>{session.durasi} menit</Td>
                            <Td>{session.nilaiMin}</Td>
                            <Td>
                              <HStack>
                                <IconButton
                                  aria-label="Edit sesi tes"
                                  icon={<BsPencil />}
                                  size="sm"
                                  variant="ghost"
                                  colorScheme="blue"
                                  onClick={() => openEditSession(session)}
                                />
                                <IconButton
                                  aria-label="Hapus sesi tes"
                                  icon={<BsTrash />}
                                  size="sm"
                                  variant="ghost"
                                  colorScheme="red"
                                  isLoading={isDeletingSession}
                                  onClick={() => deleteSession(session)}
                                />
                              </HStack>
                            </Td>
                          </Tr>
                        );
                      })
                    )}
                  </Tbody>
                </Table>
              </Box>
            )}
          </Box>

          {selectedSession && (
            <Box borderWidth="1px" borderRadius="lg" overflow="hidden">
              <Flex
                px={5}
                py={4}
                bg="gray.50"
                justify="space-between"
                align={{ base: "stretch", md: "center" }}
                direction={{ base: "column", md: "row" }}
                gap={3}
              >
                <Box>
                  <Heading size="md" color="gray.700">
                    Pertanyaan
                  </Heading>
                  <Text fontSize="sm" color="gray.600" mt={1}>
                    Sesi: {selectedSession.nama}
                  </Text>
                </Box>
                <Button
                  leftIcon={<BsPlus />}
                  variant="primary"
                  onClick={openCreateQuestion}
                >
                  Tambah Pertanyaan
                </Button>
              </Flex>
              {isLoadingQuestions ? (
                <Center py={10}>
                  <Spinner size="lg" color="kpbpn" />
                </Center>
              ) : (
                <Stack spacing={0} divider={<Divider />}>
                  {questions.length === 0 ? (
                    <Text textAlign="center" color="gray.600" py={8}>
                      Belum ada pertanyaan pada sesi ini.
                    </Text>
                  ) : (
                    questions.map((question, index) => {
                      const options = question.opsis || question.opsi || [];
                      return (
                        <Box key={question.id} p={5}>
                          <Flex
                            justify="space-between"
                            align="flex-start"
                            gap={4}
                          >
                            <Box flex="1">
                              <HStack mb={2} flexWrap="wrap">
                                <Badge colorScheme="blue">
                                  Soal {question.noUrut || index + 1}
                                </Badge>
                                <Badge colorScheme="purple">
                                  {question.tipeSoal === "multiple"
                                    ? "Pilih beberapa"
                                    : "Pilih satu"}
                                </Badge>
                                <Badge colorScheme="gray">
                                  {question.metodePenilaian === "opsi"
                                    ? `Bobot opsi maks ${Math.max(
                                        0,
                                        ...options.map(
                                          (option) =>
                                            Number(option.bobot) || 0,
                                        ),
                                      )}`
                                    : `Bobot pertanyaan ${question.bobot}`}
                                </Badge>
                              </HStack>
                              <Text fontWeight="semibold" whiteSpace="pre-wrap">
                                {question.pertanyaan}
                              </Text>
                              {question.gambar && (
                                <Text fontSize="sm" color="blue.600" mt={1}>
                                  Gambar: {question.gambar}
                                </Text>
                              )}
                              <VStack align="stretch" mt={3} spacing={1}>
                                {options.map((option, optionIndex) => (
                                  <Text
                                    key={option.id || `${question.id}-${optionIndex}`}
                                    fontSize="sm"
                                  >
                                    <Text as="span" fontWeight="bold">
                                      {option.label || String.fromCharCode(65 + optionIndex)}.
                                    </Text>{" "}
                                    {option.opsiText}
                                    {question.metodePenilaian === "opsi" && (
                                      <Badge ml={2} colorScheme="purple">
                                        Bobot {option.bobot}
                                      </Badge>
                                    )}
                                    {option.isCorrect && (
                                      <Badge ml={2} colorScheme="green">
                                        Benar
                                      </Badge>
                                    )}
                                  </Text>
                                ))}
                              </VStack>
                            </Box>
                            <HStack>
                              <IconButton
                                aria-label="Edit pertanyaan dan opsi"
                                icon={<BsPencil />}
                                size="sm"
                                variant="ghost"
                                colorScheme="blue"
                                onClick={() => openEditQuestion(question)}
                              />
                              <IconButton
                                aria-label="Hapus pertanyaan"
                                icon={<BsTrash />}
                                size="sm"
                                variant="ghost"
                                colorScheme="red"
                                isLoading={isDeletingQuestionId === question.id}
                                onClick={() => deleteQuestion(question)}
                              />
                            </HStack>
                          </Flex>
                        </Box>
                      );
                    })
                  )}
                </Stack>
              )}
            </Box>
          )}
        </Container>
      </Box>

      <Modal
        isOpen={isSessionModalOpen}
        onClose={closeSessionModal}
        size="lg"
        scrollBehavior="inside"
      >
        <ModalOverlay />
        <ModalContent>
          <form onSubmit={saveSession}>
            <ModalHeader>
              {editingSession ? "Edit Sesi Tes" : "Tambah Sesi Tes"}
            </ModalHeader>
            <ModalCloseButton />
            <ModalBody>
              <VStack spacing={4}>
                <FormControl isRequired>
                  <FormLabel>Nama sesi</FormLabel>
                  <Input
                    value={sessionForm.nama}
                    onChange={(event) =>
                      setSessionForm((current) => ({
                        ...current,
                        nama: event.target.value,
                      }))
                    }
                    placeholder="Contoh: Tes Kompetensi"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel>Deskripsi</FormLabel>
                  <Textarea
                    value={sessionForm.deskripsi}
                    onChange={(event) =>
                      setSessionForm((current) => ({
                        ...current,
                        deskripsi: event.target.value,
                      }))
                    }
                    rows={3}
                  />
                </FormControl>
                <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={4} w="full">
                  <FormControl isRequired>
                    <FormLabel>Durasi (menit)</FormLabel>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={sessionForm.durasi}
                      onChange={(event) =>
                        setSessionForm((current) => ({
                          ...current,
                          durasi: event.target.value,
                        }))
                      }
                    />
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Nilai minimum (0–100)</FormLabel>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={sessionForm.nilaiMin}
                      onChange={(event) =>
                        setSessionForm((current) => ({
                          ...current,
                          nilaiMin: event.target.value,
                        }))
                      }
                    />
                  </FormControl>
                </SimpleGrid>
              </VStack>
            </ModalBody>
            <ModalFooter>
              <Button variant="ghost" mr={3} onClick={closeSessionModal}>
                Batal
              </Button>
              <Button
                variant="primary"
                type="submit"
                isLoading={isSavingSession}
              >
                Simpan
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isQuestionModalOpen}
        onClose={closeQuestionModal}
        size="3xl"
        scrollBehavior="inside"
      >
        <ModalOverlay />
        <ModalContent>
          <form onSubmit={saveQuestion}>
            <ModalHeader>
              {editingQuestion ? "Edit Pertanyaan" : "Tambah Pertanyaan"}
            </ModalHeader>
            <ModalCloseButton />
            <ModalBody>
              <VStack spacing={4} align="stretch">
                <FormControl isRequired>
                  <FormLabel>Pertanyaan</FormLabel>
                  <Textarea
                    value={questionForm.pertanyaan}
                    onChange={(event) =>
                      setQuestionForm((current) => ({
                        ...current,
                        pertanyaan: event.target.value,
                      }))
                    }
                    rows={3}
                  />
                </FormControl>
                <SimpleGrid columns={{ base: 1, sm: 4 }} spacing={4}>
                  <FormControl isRequired>
                    <FormLabel>Tipe soal</FormLabel>
                    <Select
                      value={questionForm.tipeSoal}
                      onChange={(event) => setQuestionType(event.target.value)}
                    >
                      <option value="single">Pilih satu jawaban</option>
                      <option value="multiple">Pilih beberapa jawaban</option>
                    </Select>
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Metode penilaian</FormLabel>
                    <Select
                      value={questionForm.metodePenilaian}
                      onChange={(event) => setScoringMethod(event.target.value)}
                    >
                      <option value="pertanyaan">Bobot pertanyaan</option>
                      <option value="opsi">Bobot opsi</option>
                    </Select>
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Bobot</FormLabel>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={questionForm.bobot}
                      onChange={(event) =>
                        setQuestionForm((current) => ({
                          ...current,
                          bobot: event.target.value,
                        }))
                      }
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Nomor urut</FormLabel>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={questionForm.noUrut}
                      onChange={(event) =>
                        setQuestionForm((current) => ({
                          ...current,
                          noUrut: event.target.value,
                        }))
                      }
                    />
                  </FormControl>
                </SimpleGrid>
                <FormControl>
                  <FormLabel>URL gambar (opsional)</FormLabel>
                  <Input
                    value={questionForm.gambar}
                    onChange={(event) =>
                      setQuestionForm((current) => ({
                        ...current,
                        gambar: event.target.value,
                      }))
                    }
                    placeholder="https://..."
                  />
                </FormControl>
                <Divider />
                <Flex justify="space-between" align="center" gap={3}>
                  <Box>
                    <Heading size="sm">Opsi Jawaban</Heading>
                    <Text fontSize="sm" color="gray.600">
                      Tandai opsi yang benar.
                      {questionForm.metodePenilaian === "opsi" &&
                        " Bobot opsi menentukan skor pilihan; skor maksimum memakai bobot opsi tertinggi."}
                    </Text>
                  </Box>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<BsPlus />}
                    onClick={addOption}
                  >
                    Tambah Opsi
                  </Button>
                </Flex>
                <Stack spacing={3}>
                  {questionForm.opsi.map((option, index) => (
                    <Flex
                      key={option.id || index}
                      gap={3}
                      align="center"
                      p={3}
                      borderWidth="1px"
                      borderRadius="md"
                    >
                      <Text minW="24px" fontWeight="bold">
                        {String.fromCharCode(65 + index)}.
                      </Text>
                      <Input
                        value={option.opsiText}
                        onChange={(event) =>
                          updateOption(index, { opsiText: event.target.value })
                        }
                        placeholder={`Teks opsi ${String.fromCharCode(65 + index)}`}
                        aria-label={`Teks opsi ${index + 1}`}
                      />
                      {questionForm.metodePenilaian === "opsi" && (
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={option.bobot}
                          onChange={(event) =>
                            updateOption(index, { bobot: event.target.value })
                          }
                          placeholder="Bobot"
                          aria-label={`Bobot opsi ${index + 1}`}
                        />
                      )}
                      {questionForm.tipeSoal === "single" ? (
                        <RadioGroup
                          value={option.isCorrect ? String(index) : ""}
                          onChange={(value) => {
                            const correctIndex = Number(value);
                            setQuestionForm((current) => ({
                              ...current,
                              opsi: current.opsi.map((item, itemIndex) => ({
                                ...item,
                                isCorrect: itemIndex === correctIndex,
                              })),
                            }));
                          }}
                        >
                          <Radio value={String(index)} aria-label="Jawaban benar" />
                        </RadioGroup>
                      ) : (
                        <Checkbox
                          isChecked={option.isCorrect}
                          onChange={(event) =>
                            updateOption(index, {
                              isCorrect: event.target.checked,
                            })
                          }
                          aria-label="Jawaban benar"
                        />
                      )}
                      <IconButton
                        aria-label={`Hapus opsi ${index + 1}`}
                        icon={<BsTrash />}
                        size="sm"
                        variant="ghost"
                        colorScheme="red"
                        isDisabled={questionForm.opsi.length <= 2}
                        onClick={() => removeOption(index)}
                      />
                    </Flex>
                  ))}
                </Stack>
              </VStack>
            </ModalBody>
            <ModalFooter>
              <Button variant="ghost" mr={3} onClick={closeQuestionModal}>
                Batal
              </Button>
              <Button
                variant="primary"
                type="submit"
                isLoading={isSavingQuestion}
              >
                Simpan Pertanyaan
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </LayoutKPBPN>
  );
}

export default AdminTes;