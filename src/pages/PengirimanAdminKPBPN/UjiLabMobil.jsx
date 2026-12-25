import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import ExcelJS from "exceljs";
import ReactPaginate from "react-paginate";
import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Container,
  FormControl,
  FormLabel,
  Flex,
  HStack,
  Heading,
  Image,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Select,
  Skeleton,
  SimpleGrid,
  Spacer,
  Stack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
  useDisclosure,
  VStack,
} from "@chakra-ui/react";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";
import "../../Style/pagination.css";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const DEFAULT_PAGE_SIZE = 10;

const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(number);
};

const getAverageHasil = (item) => {
  const values = [item.hasilAtas, item.hasilTengah, item.hasilBawah].map(
    (value) => {
      if (value === null || value === undefined || value === "") return null;
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    },
  );
  if (values.some((value) => value === null)) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
};

const formatDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID");
};

const renderImageCell = (path, label, onPreview) => {
  if (!path) return <Text>-</Text>;

  const imageUrl = `${API_BASE}${path}`;
  return (
    <Box minW="120px">
      <Button
        variant="unstyled"
        aria-label={`Lihat ${label} ukuran besar`}
        title={`Lihat ${label}`}
        onClick={() => onPreview(imageUrl, label)}
        cursor="zoom-in"
        h="auto"
        minW="0"
      >
        <Image
          src={imageUrl}
          alt={label}
          maxW="100px"
          maxH="64px"
          objectFit="contain"
          borderRadius="md"
          loading="lazy"
        />
      </Button>
    </Box>
  );
};

function UjiLabMobil() {
  const toast = useToast();
  const [dataUjiLab, setDataUjiLab] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [filterText, setFilterText] = useState("");
  const [sortOrder, setSortOrder] = useState("latest");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [currentPage, setCurrentPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const {
    isOpen: isPhotoPreviewOpen,
    onOpen: onPhotoPreviewOpen,
    onClose: onPhotoPreviewClose,
  } = useDisclosure();

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await axios.get(
        `${API_BASE}/pengiriman/get/uji-lab-mobil`,
      );
      if (!Array.isArray(response.data?.result)) {
        throw new Error("Format data uji lab mobil tidak valid");
      }
      setDataUjiLab(response.data.result);
      setCurrentPage(1);
    } catch (error) {
      const message =
        error.response?.data?.error || error.message || "Terjadi kesalahan";
      setLoadError(message);
      toast({
        title: "Gagal memuat data uji lab mobil",
        description: message,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const groupedData = useMemo(() => {
    const groups = new Map();

    dataUjiLab.forEach((item) => {
      const suratJalan = item.konfirmasiPenerimaan?.suratJalan;
      const suratJalanId = suratJalan?.id;
      const key = suratJalanId
        ? `surat-jalan-${suratJalanId}`
        : item.konfirmasiPenerimaanId
          ? `konfirmasi-${item.konfirmasiPenerimaanId}`
          : `uji-lab-${item.id}`;

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          suratJalanId,
          nomorSuratJalan: suratJalan?.nomor,
          platTransportir: suratJalan?.transportir?.plat,
          namaSupir: suratJalan?.supir?.nama,
          items: [],
        });
      }

      groups.get(key).items.push(item);
    });

    return Array.from(groups.values());
  }, [dataUjiLab]);

  const filteredGroups = useMemo(() => {
    const query = filterText.trim().toLocaleLowerCase("id-ID");
    const groups = groupedData
      .map((group) => {
        const groupMatches = [
          group.nomorSuratJalan,
          group.suratJalanId,
          group.platTransportir,
          group.namaSupir,
        ].some((value) =>
          String(value ?? "")
            .toLocaleLowerCase("id-ID")
            .includes(query),
        );

        const items = query
          ? group.items.filter((item) => {
              if (groupMatches) return true;
              return [
                item.hasilAtas,
                item.hasilTengah,
                item.hasilBawah,
                item.sg,
                item.api,
                item.fotoAtas,
                item.fotoTengah,
                item.fotoBawah,
                item.konfirmasiPenerimaan?.nomor,
              ].some((value) =>
                String(value ?? "")
                  .toLocaleLowerCase("id-ID")
                  .includes(query),
              );
            })
          : group.items;

        return { ...group, items };
      })
      .filter((group) => group.items.length > 0);

    const compareSuratJalan = (a, b) =>
      String(a.nomorSuratJalan || a.suratJalanId || "").localeCompare(
        String(b.nomorSuratJalan || b.suratJalanId || ""),
        "id",
        { numeric: true, sensitivity: "base" },
      );
    const latestTestTime = (group) =>
      Math.max(
        ...group.items.map((item) => {
          const timestamp = new Date(item.createdAt || 0).getTime();
          return Number.isNaN(timestamp) ? 0 : timestamp;
        }),
      );

    return groups.sort((a, b) => {
      if (sortOrder === "oldest") {
        return latestTestTime(a) - latestTestTime(b);
      }
      if (sortOrder === "surat-jalan-asc") return compareSuratJalan(a, b);
      if (sortOrder === "surat-jalan-desc") return compareSuratJalan(b, a);
      return latestTestTime(b) - latestTestTime(a);
    });
  }, [filterText, groupedData, sortOrder]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterText, sortOrder, pageSize]);

  const applyFilter = (event) => {
    event.preventDefault();
    setCurrentPage(1);
    setFilterText(searchInput.trim());
  };

  const resetFilter = () => {
    setSearchInput("");
    setFilterText("");
    setCurrentPage(1);
  };

  const openPhotoPreview = (src, label) => {
    setSelectedPhoto({ src, label });
    onPhotoPreviewOpen();
  };

  const closePhotoPreview = () => {
    onPhotoPreviewClose();
    setSelectedPhoto(null);
  };

  const exportExcel = async () => {
    const exportRows = filteredGroups.flatMap((group) =>
      group.items.map((item) => ({ group, item })),
    );
    if (exportRows.length === 0) {
      toast({
        title: "Tidak ada data",
        description: "Tidak ada data uji lab mobil untuk diekspor",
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
      const worksheet = workbook.addWorksheet("Uji Lab Mobil");
      worksheet.addRow(["DATA UJI LAB MOBIL"]);
      if (filterText) worksheet.addRow([`Pencarian: ${filterText}`]);
      worksheet.addRow([]);

      const headers = [
        "No",
        "Surat Jalan",
        "Transportir (Plat)",
        "Supir",
        "Nomor Konfirmasi",
        "Hasil Atas",
        "Hasil Tengah",
        "Hasil Bawah",
        "Rata-rata Hasil",
        "SG",
        "API",
        "Dibuat",
      ];
      const headerRow = worksheet.addRow(headers);
      worksheet.mergeCells(1, 1, 1, headers.length);
      worksheet.getCell(1, 1).font = {
        bold: true,
        size: 14,
        color: { argb: "1368B9" },
      };
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "1368B9" },
        };
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
      });

      const toExcelNumber = (value) => {
        if (value === null || value === undefined || value === "") return "-";
        const number = Number(value);
        return Number.isFinite(number) ? number : String(value);
      };
      const toExcelDate = (value) => {
        if (!value) return "-";
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "-" : date;
      };
      exportRows.forEach(({ group, item }, index) => {
        const row = worksheet.addRow([
          index + 1,
          group.nomorSuratJalan || "-",
          group.platTransportir || "-",
          group.namaSupir || "-",
          item.konfirmasiPenerimaan?.nomor || "-",
          toExcelNumber(item.hasilAtas),
          toExcelNumber(item.hasilTengah),
          toExcelNumber(item.hasilBawah),
          toExcelNumber(getAverageHasil(item)),
          toExcelNumber(item.sg),
          toExcelNumber(item.api),
          toExcelDate(item.createdAt),
        ]);
        row.eachCell((cell) => {
          cell.border = {
            top: { style: "thin" },
            left: { style: "thin" },
            bottom: { style: "thin" },
            right: { style: "thin" },
          };
          cell.alignment = { vertical: "middle", wrapText: true };
        });
        for (let column = 6; column <= 11; column += 1) {
          row.getCell(column).numFmt = "#,##0.00";
        }
        row.getCell(12).numFmt = "dd mmm yyyy hh:mm";
      });

      worksheet.columns = [
        { width: 8 },
        { width: 22 },
        { width: 18 },
        { width: 24 },
        { width: 22 },
        { width: 16 },
        { width: 16 },
        { width: 16 },
        { width: 18 },
        { width: 12 },
        { width: 12 },
        { width: 22 },
      ];
      worksheet.autoFilter = {
        from: { row: headerRow.number, column: 1 },
        to: { row: worksheet.rowCount, column: headers.length },
      };
      worksheet.views = [{ state: "frozen", ySplit: headerRow.number }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Data_Uji_Lab_Mobil_${
        new Date().toISOString().split("T")[0]
      }.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast({
        title: "Berhasil",
        description: `${exportRows.length} data uji lab mobil diekspor`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (error) {
      console.error("Gagal mengekspor data uji lab mobil:", error);
      toast({
        title: "Gagal mengekspor data",
        description: error.message || "Terjadi kesalahan saat membuat Excel",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const totalPages = Math.ceil(filteredGroups.length / pageSize);
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedGroups = filteredGroups.slice(pageStart, pageStart + pageSize);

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
            gap={3}
            mb={6}
          >
            <VStack align={{ base: "center", sm: "start" }} spacing={1}>
              <Heading
                color="kpbpn"
                size={{ base: "md", md: "lg" }}
                textAlign={{ base: "center", sm: "left" }}
              >
                Data Uji Lab Mobil
              </Heading>
              <Text fontSize="sm" color="gray.500">
                Total: {groupedData.length} surat jalan · {dataUjiLab.length}{" "}
                data uji
              </Text>
            </VStack>
            <Spacer />
            <Button
              variant="primary"
              onClick={exportExcel}
              isLoading={isExporting}
              isDisabled={isLoading || filteredGroups.length === 0}
            >
              Export Excel
            </Button>
          </Flex>

          {loadError && (
            <Alert status="error" mb={4} borderRadius="md">
              <AlertIcon />
              <Text flex="1">{loadError}</Text>
              <Button size="sm" onClick={fetchData} isLoading={isLoading}>
                Coba lagi
              </Button>
            </Alert>
          )}

          <Box as="form" onSubmit={applyFilter} mb={6}>
            <HStack align="end" spacing={3} flexWrap="wrap">
              <FormControl maxW={{ base: "100%", md: "360px" }}>
                <FormLabel fontSize="sm">Cari</FormLabel>
                <Input
                  bgColor="terang"
                  placeholder="Surat jalan, transportir, supir, konfirmasi, atau hasil"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </FormControl>
              <FormControl maxW={{ base: "100%", md: "220px" }}>
                <FormLabel fontSize="sm">Urutkan</FormLabel>
                <Select
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value)}
                  bgColor="terang"
                >
                  <option value="latest">Uji terbaru</option>
                  <option value="oldest">Uji terlama</option>
                  <option value="surat-jalan-asc">Surat jalan A-Z</option>
                  <option value="surat-jalan-desc">Surat jalan Z-A</option>
                </Select>
              </FormControl>
              <FormControl maxW={{ base: "100%", md: "170px" }}>
                <FormLabel fontSize="sm">Data per halaman</FormLabel>
                <Select
                  value={pageSize}
                  onChange={(event) => setPageSize(Number(event.target.value))}
                  bgColor="terang"
                >
                  <option value={10}>10 grup</option>
                  <option value={20}>20 grup</option>
                  <option value={50}>50 grup</option>
                </Select>
              </FormControl>
              <Button type="submit" variant="primary">
                Cari
              </Button>
              {(filterText || searchInput) && (
                <Button type="button" variant="ghost" onClick={resetFilter}>
                  Reset
                </Button>
              )}
            </HStack>
          </Box>

          {isLoading ? (
            <Stack spacing={4}>
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} height="140px" borderRadius="lg" />
              ))}
            </Stack>
          ) : filteredGroups.length === 0 ? (
            <Box
              bg="white"
              borderRadius="md"
              shadow="sm"
              p={8}
              textAlign="center"
            >
              {groupedData.length === 0
                ? "Belum ada data uji lab mobil."
                : "Tidak ada data yang cocok dengan filter."}
            </Box>
          ) : (
            <>
              {paginatedGroups.map((group) => (
                <Box key={group.key} mb={6}>
                  <Flex
                    justify="space-between"
                    align="center"
                    gap={3}
                    mb={2}
                    wrap="wrap"
                  >
                    <Box>
                      <Heading size="sm">
                        Surat Jalan:{" "}
                        {group.nomorSuratJalan ||
                          (group.suratJalanId
                            ? `#${group.suratJalanId}`
                            : "belum terhubung")}
                      </Heading>
                      <Text fontSize="sm" color="gray.600" mt={1}>
                        Transportir: {group.platTransportir || "-"} · Supir:{" "}
                        {group.namaSupir || "-"}
                      </Text>
                    </Box>
                    <Text fontSize="sm" color="gray.600">
                      {group.items.length} data uji lab
                    </Text>
                  </Flex>
                  <Box display={{ base: "block", lg: "none" }}>
                    <Stack spacing={4}>
                      {group.items.map((item) => (
                        <Box
                          key={item.id}
                          p={4}
                          borderRadius="lg"
                          border="1px solid"
                          borderColor="gray.200"
                          bg="white"
                        >
                          <HStack justify="space-between" mb={3}>
                            <VStack align="start" spacing={0}>
                              <Text
                                fontWeight="bold"
                                color="kpbpn"
                                fontSize="sm"
                              >
                                Hasil Uji Lab
                              </Text>
                            </VStack>
                            <Badge colorScheme="blue">
                              Konfirmasi{" "}
                              {item.konfirmasiPenerimaan?.nomor || "-"}
                            </Badge>
                          </HStack>
                          <SimpleGrid columns={{ base: 2, sm: 3 }} spacing={3}>
                            {[
                              ["Hasil Atas", formatNumber(item.hasilAtas)],
                              ["Hasil Tengah", formatNumber(item.hasilTengah)],
                              ["Hasil Bawah", formatNumber(item.hasilBawah)],
                              [
                                "Rata-rata Hasil",
                                formatNumber(getAverageHasil(item)),
                              ],
                              ["SG", formatNumber(item.sg)],
                              ["API", formatNumber(item.api)],
                              ["Dibuat", formatDateTime(item.createdAt)],
                              ["Diperbarui", formatDateTime(item.updatedAt)],
                            ].map(([label, value]) => (
                              <Box key={label}>
                                <Text fontSize="xs" color="gray.500">
                                  {label}
                                </Text>
                                <Text fontSize="sm" fontWeight="medium">
                                  {value}
                                </Text>
                              </Box>
                            ))}
                          </SimpleGrid>
                          <SimpleGrid
                            columns={{ base: 1, sm: 3 }}
                            spacing={3}
                            mt={4}
                          >
                            {[
                              ["Foto Atas", item.fotoAtas],
                              ["Foto Tengah", item.fotoTengah],
                              ["Foto Bawah", item.fotoBawah],
                            ].map(([label, path]) => (
                              <Box key={label}>
                                <Text fontSize="xs" color="gray.500" mb={1}>
                                  {label}
                                </Text>
                                {renderImageCell(path, label, openPhotoPreview)}
                              </Box>
                            ))}
                          </SimpleGrid>
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                  <Box
                    display={{ base: "none", lg: "block" }}
                    overflowX="auto"
                    bg="white"
                    borderRadius="md"
                    shadow="sm"
                  >
                    <Table size="sm" variant="striped">
                      <Thead>
                        <Tr>
                          <Th isNumeric>Hasil Atas</Th>
                          <Th isNumeric>Hasil Tengah</Th>
                          <Th isNumeric>Hasil Bawah</Th>
                          <Th isNumeric>Rata-rata Hasil</Th>
                          <Th isNumeric>SG</Th>
                          <Th isNumeric>API</Th>
                          <Th>Foto Atas</Th>
                          <Th>Foto Tengah</Th>
                          <Th>Foto Bawah</Th>
                          <Th>Nomor Konfirmasi</Th>
                          <Th>Dibuat</Th>
                          <Th>Diperbarui</Th>
                        </Tr>
                      </Thead>
                      <Tbody>
                        {group.items.map((item) => (
                          <Tr key={item.id}>
                            <Td isNumeric>{formatNumber(item.hasilAtas)}</Td>
                            <Td isNumeric>{formatNumber(item.hasilTengah)}</Td>
                            <Td isNumeric>{formatNumber(item.hasilBawah)}</Td>
                            <Td isNumeric>
                              {formatNumber(getAverageHasil(item))}
                            </Td>
                            <Td isNumeric>{formatNumber(item.sg)}</Td>
                            <Td isNumeric>{formatNumber(item.api)}</Td>
                            <Td>
                              {renderImageCell(
                                item.fotoAtas,
                                "Foto hasil atas",
                                openPhotoPreview,
                              )}
                            </Td>
                            <Td>
                              {renderImageCell(
                                item.fotoTengah,
                                "Foto hasil tengah",
                                openPhotoPreview,
                              )}
                            </Td>
                            <Td>
                              {renderImageCell(
                                item.fotoBawah,
                                "Foto hasil bawah",
                                openPhotoPreview,
                              )}
                            </Td>
                            <Td>{item.konfirmasiPenerimaan?.nomor || "-"}</Td>
                            <Td>{formatDateTime(item.createdAt)}</Td>
                            <Td>{formatDateTime(item.updatedAt)}</Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </Box>
                </Box>
              ))}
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
                <Text fontSize="sm" color="gray.600">
                  Menampilkan {pageStart + 1}–
                  {Math.min(pageStart + pageSize, filteredGroups.length)} dari{" "}
                  {filteredGroups.length} surat jalan
                </Text>
                <ReactPaginate
                  previousLabel="←"
                  nextLabel="→"
                  pageCount={Math.max(totalPages, 1)}
                  onPageChange={({ selected: nextPage }) =>
                    setCurrentPage(nextPage + 1)
                  }
                  forcePage={currentPage - 1}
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
              </Flex>
            </>
          )}
        </Container>
      </Box>
      <Modal
        isOpen={isPhotoPreviewOpen}
        onClose={closePhotoPreview}
        size="4xl"
        isCentered
      >
        <ModalOverlay />
        <ModalContent mx={4}>
          <ModalHeader>{selectedPhoto?.label || "Pratinjau Foto"}</ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={6}>
            {selectedPhoto && (
              <Image
                src={selectedPhoto.src}
                alt={selectedPhoto.label}
                maxH="75vh"
                w="100%"
                objectFit="contain"
              />
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </LayoutKPBPN>
  );
}

export default UjiLabMobil;
