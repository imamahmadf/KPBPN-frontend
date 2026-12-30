import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useHistory } from "react-router-dom";
import { useSelector } from "react-redux";
import ReactPaginate from "react-paginate";
import ExcelJS from "exceljs";
import {
  Badge,
  Box,
  Button,
  Container,
  Flex,
  Heading,
  HStack,
  Input,
  Select,
  SimpleGrid,
  Spinner,
  Center,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  useToast,
} from "@chakra-ui/react";
import { BsFileEarmarkExcel } from "react-icons/bs";
import LayoutKPBPN from "../../Componets/KPBPN/LayoutKPBPN";
import { selectRoleIds } from "../../Redux/Reducers/auth";
import "../../Style/pagination.css";
import {
  formatRupiah,
  formatTanggal,
  statusColor,
  ambilDokumenPengajuan,
  unduhDokumenPengajuan,
  unduhBlobDokumen,
  bacaErrorUnduhan,
} from "../../lib/pengajuanBarjas";
import ModalPratinjauPengajuan from "./ModalPratinjauPengajuan";

const API_BASE = import.meta.env.VITE_REACT_APP_API_BASE_URL;
const ROLE_BUAT_PENGAJUAN = [1, 2];

function DaftarPengajuan() {
  const toast = useToast();
  const history = useHistory();
  const roleIds = (useSelector(selectRoleIds) || []).map(Number);
  const bolehBuatPengajuan = roleIds.some((id) =>
    ROLE_BUAT_PENGAJUAN.includes(id),
  );
  const [rows, setRows] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [totalRows, setTotalRows] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [jenis, setJenis] = useState("");
  const [statusId, setStatusId] = useState("");
  const [loadingCetak, setLoadingCetak] = useState({});
  const [isExporting, setIsExporting] = useState(false);
  const [previewPdf, setPreviewPdf] = useState(null);

  useEffect(() => {
    axios
      .get(`${API_BASE}/pengajuan-barjas/seed`)
      .then((res) => setStatusOptions(res.data.status || []))
      .catch(() => setStatusOptions([]));
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const res = await axios.get(`${API_BASE}/pengajuan-barjas/get`, {
          params: {
            page,
            limit: 20,
            search: search || undefined,
            level: level || undefined,
            jenis: jenis || undefined,
            statusId: statusId || undefined,
          },
        });
        setRows(res.data.result || []);
        setPages(res.data.totalPage || 0);
        setTotalRows(res.data.totalRows || 0);
      } catch (err) {
        toast({
          title: "Gagal memuat pengajuan",
          description: err.response?.data?.error || err.message,
          status: "error",
          duration: 4000,
          isClosable: true,
        });
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [page, search, level, jenis, statusId, toast]);

  const applyFilter = () => {
    setPage(0);
    setSearch(searchInput.trim());
  };

  const resetFilter = () => {
    setSearchInput("");
    setSearch("");
    setLevel("");
    setJenis("");
    setStatusId("");
    setPage(0);
  };

  const downloadExcel = async () => {
    setIsExporting(true);
    try {
      const params = {
        page: 0,
        limit: 100,
        search: search || undefined,
        level: level || undefined,
        jenis: jenis || undefined,
        statusId: statusId || undefined,
      };
      const firstPage = await axios.get(`${API_BASE}/pengajuan-barjas/get`, {
        params,
      });
      const daftarPengajuan = firstPage.data.result || [];
      const totalPage = firstPage.data.totalPage || 0;

      for (let currentPage = 1; currentPage < totalPage; currentPage += 1) {
        const res = await axios.get(`${API_BASE}/pengajuan-barjas/get`, {
          params: { ...params, page: currentPage },
        });
        daftarPengajuan.push(...(res.data.result || []));
      }

      if (daftarPengajuan.length === 0) {
        toast({
          title: "Tidak ada data",
          description: "Tidak ada pengajuan untuk diekspor",
          status: "info",
          duration: 4000,
          isClosable: true,
        });
        return;
      }

      const detailPengajuan = [];
      for (let index = 0; index < daftarPengajuan.length; index += 8) {
        const batch = daftarPengajuan.slice(index, index + 8);
        const detailBatch = await Promise.all(
          batch.map((pengajuan) =>
            axios.get(
              `${API_BASE}/pengajuan-barjas/detail/${pengajuan.id}`,
            ),
          ),
        );
        detailPengajuan.push(
          ...detailBatch.map((res) => res.data.result),
        );
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Pengajuan & Item");
      const headerStyle = {
        font: { bold: true, color: { argb: "FFFFFF" } },
        fill: {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "4472C4" },
        },
        alignment: { horizontal: "center", vertical: "middle" },
      };
      const setHeader = (worksheet, headers) => {
        const row = worksheet.addRow(headers);
        row.eachCell((cell) => {
          cell.style = headerStyle;
        });
        worksheet.views = [{ state: "frozen", ySplit: 1 }];
      };
      const autoSizeColumns = (worksheet) => {
        worksheet.columns.forEach((column) => {
          let maxLength = 12;
          column.eachCell({ includeEmpty: true }, (cell) => {
            const length = cell.value ? String(cell.value).length : 0;
            if (length > maxLength) maxLength = length;
          });
          column.width = Math.min(maxLength + 2, 40);
        });
      };
      const excelNumber = (value) =>
        value === null || value === undefined || value === ""
          ? null
          : Number(value);
      const excelDateTime = (value) => {
        if (!value) return "";
        const date = new Date(value);
        return Number.isNaN(date.getTime())
          ? String(value)
          : date.toLocaleString("id-ID");
      };

      setHeader(worksheet, [
        "ID Pengajuan",
        "Nomor",
        "Tanggal",
        "Jenis",
        "Keperluan",
        "Catatan",
        "Tanggal Dibutuhkan",
        "Lokasi",
        "Level",
        "Status",
        "Pemohon",
        "Mengetahui",
        "Menyetujui",
        "Waktu Mengetahui",
        "Waktu Menyetujui",
        "Alasan Penolakan",
        "Jumlah Item",
        "Total Estimasi Pengajuan",
        "Total Aktual Pengajuan",
        "Nama Item",
        "Spesifikasi",
        "Jumlah",
        "Satuan",
        "Keterangan Item",
        "Estimasi Harga Item",
        "Total Estimasi Item",
        "Harga Aktual Item",
        "Total Aktual Item",
        "Status Pembelian",
        "ID Barang/Jasa",
        "Foto",
      ]);

      detailPengajuan.forEach((pengajuan) => {
        const items = pengajuan.itemPengajuanBarjasKpbpns || [];
        const totalEstimasi = items.some(
          (item) => item.estimasiHarga != null && item.estimasiHarga !== "",
        )
          ? items.reduce(
              (sum, item) =>
                sum +
                Number(item.jumlah || 0) * Number(item.estimasiHarga || 0),
              0,
            )
          : null;
        const totalAktual = items.reduce(
          (sum, item) =>
            sum + Number(item.jumlah || 0) * Number(item.hargaAktual || 0),
          0,
        );

        const dataPengajuan = [
          pengajuan.id,
          pengajuan.nomor || "",
          formatTanggal(pengajuan.tanggal),
          pengajuan.jenis || "",
          pengajuan.keperluan || "",
          pengajuan.catatan || "",
          formatTanggal(pengajuan.tanggalDibutuhkan),
          pengajuan.lokasi || "",
          pengajuan.level || "",
          pengajuan.statusPengajuanKpbpn?.nama || "",
          pengajuan.userKPBPN?.nama || "",
          pengajuan.mengetahui?.nama || "",
          pengajuan.menyetujui?.nama || "",
          excelDateTime(pengajuan.waktuSetujuMengetahui),
          excelDateTime(pengajuan.waktuSetujuMenyetujui),
          pengajuan.alasanPenolakan || "",
          items.length,
          totalEstimasi,
          totalAktual,
        ];
        const tambahBarisItem = (item) => {
          worksheet.addRow([
            ...dataPengajuan,
            item?.nama || "",
            item?.spesifikasi || "",
            excelNumber(item?.jumlah),
            item?.satuan || "",
            item?.keterangan || "",
            excelNumber(item?.estimasiHarga),
            item?.estimasiHarga == null || item.estimasiHarga === ""
              ? null
              : Number(item.jumlah || 0) * Number(item.estimasiHarga),
            excelNumber(item?.hargaAktual),
            item?.hargaAktual == null || item.hargaAktual === ""
              ? null
              : Number(item.jumlah || 0) * Number(item.hargaAktual),
            item?.statusBeli || "",
            item?.barangJasaKpbpnId ?? "",
            item?.foto || "",
          ]);
        };

        if (items.length) {
          items.forEach(tambahBarisItem);
        } else {
          tambahBarisItem(null);
        }
      });

      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: worksheet.rowCount, column: worksheet.columnCount },
      };
      autoSizeColumns(worksheet);

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Pengajuan_Barang_Jasa_${new Date()
        .toISOString()
        .split("T")[0]}.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);

      toast({
        title: "Berhasil",
        description: "File Excel pengajuan dan item berhasil diunduh",
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: "Gagal mengekspor",
        description: err.response?.data?.error || err.message,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const tutupPreview = () => {
    setPreviewPdf((prev) => {
      if (prev?.url) window.URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const lihatPdf = async (event, item) => {
    event.stopPropagation();
    const key = `${item.id}_preview`;
    setLoadingCetak((prev) => ({ ...prev, [key]: true }));
    try {
      const { blob, fileName } = await ambilDokumenPengajuan(
        item.id,
        "pdf",
        item.nomor,
      );
      const url = window.URL.createObjectURL(blob);
      setPreviewPdf((prev) => {
        if (prev?.url) window.URL.revokeObjectURL(prev.url);
        return { url, blob, fileName, item };
      });
    } catch (err) {
      toast({
        title: "Gagal membuka PDF",
        description: await bacaErrorUnduhan(err),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setLoadingCetak((prev) => ({ ...prev, [key]: false }));
    }
  };

  const cetak = async (event, item, format) => {
    event?.stopPropagation();
    const key = `${item.id}_${format}`;
    setLoadingCetak((prev) => ({ ...prev, [key]: true }));
    try {
      await unduhDokumenPengajuan(item.id, format, item.nomor);
      toast({
        title: "Berhasil",
        description: `Dokumen pengajuan ${format === "docx" ? "Word" : "PDF"} berhasil diunduh`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: "Gagal mengunduh",
        description: await bacaErrorUnduhan(err),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setLoadingCetak((prev) => ({ ...prev, [key]: false }));
    }
  };

  return (
    <LayoutKPBPN>
      <Box py={{ base: 4, md: 8 }}>
        <Container maxW="3000px">
          <Flex
            justify="space-between"
            align={{ base: "stretch", md: "center" }}
            direction={{ base: "column", md: "row" }}
            gap={3}
            mb={6}
          >
            <Box>
              <Heading size="lg">Pengajuan Barang & Jasa</Heading>
              <Text color="gray.500" mt={1}>
                Ajukan kebutuhan barang atau jasa, lalu isi harga aktual setelah
                pembelian.
              </Text>
            </Box>
            <HStack
              alignSelf={{ base: "stretch", md: "center" }}
              direction={{ base: "column", sm: "row" }}
            >
              <Button
                leftIcon={<BsFileEarmarkExcel />}
                variant="outline"
                colorScheme="green"
                onClick={downloadExcel}
                isLoading={isExporting}
                loadingText="Mengekspor..."
                isDisabled={totalRows === 0}
              >
                Download Excel
              </Button>
              {bolehBuatPengajuan && (
                <Button
                  as={Link}
                  to="/pengajuan/tambah"
                  colorScheme="orange"
                  alignSelf={{ base: "stretch", md: "center" }}
                >
                  Buat Pengajuan
                </Button>
              )}
            </HStack>
          </Flex>

          <Box
            bg="white"
            borderWidth="1px"
            borderRadius="md"
            p={{ base: 3, md: 4 }}
            mb={4}
          >
            <SimpleGrid columns={{ base: 1, md: 4 }} spacing={3}>
              <Input
                placeholder="Cari nomor, keperluan, atau lokasi"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyFilter();
                }}
              />
              <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
                <option value="">Semua jenis</option>
                <option value="barang">Barang</option>
                <option value="jasa">Jasa</option>
              </Select>
              <Select value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Semua level</option>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
              </Select>
              <Select
                value={statusId}
                onChange={(e) => setStatusId(e.target.value)}
              >
                <option value="">Semua status</option>
                {statusOptions.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.nama}
                  </option>
                ))}
              </Select>
            </SimpleGrid>
            <HStack mt={3} justify="flex-end">
              <Button variant="outline" onClick={resetFilter}>
                Reset
              </Button>
              <Button colorScheme="orange" onClick={applyFilter}>
                Cari
              </Button>
            </HStack>
          </Box>

          <Box bg="white" borderWidth="1px" borderRadius="md" overflowX="auto">
            {isLoading ? (
              <Center py={16}>
                <Spinner />
              </Center>
            ) : rows.length === 0 ? (
              <Text textAlign="center" color="gray.500" py={12}>
                Belum ada pengajuan barang atau jasa.
              </Text>
            ) : (
              <Table size="sm">
                <Thead>
                  <Tr>
                    <Th>Nomor</Th>
                    <Th>Tanggal</Th>
                    <Th>Jenis</Th>
                    <Th>Keperluan</Th>
                    <Th>Level</Th>
                    <Th>Status</Th>
                    <Th>Pemohon</Th>
                    <Th>Mengetahui</Th>
                    <Th>Menyetujui</Th>
                    <Th isNumeric>Item</Th>
                    <Th isNumeric>Estimasi</Th>
                    <Th isNumeric>Aktual</Th>
                    <Th>Dokumen</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {rows.map((item) => (
                    <Tr
                      key={item.id}
                      cursor="pointer"
                      _hover={{ bg: "orange.50" }}
                      onClick={() =>
                        history.push(`/pengajuan/detail/${item.id}`)
                      }
                    >
                      <Td fontWeight="semibold">{item.nomor}</Td>
                      <Td>{formatTanggal(item.tanggal)}</Td>
                      <Td textTransform="capitalize">{item.jenis}</Td>
                      <Td maxW="280px" whiteSpace="normal">
                        {item.keperluan || "-"}
                      </Td>
                      <Td>
                        <Badge
                          colorScheme={item.level === "urgent" ? "red" : "gray"}
                        >
                          {item.level === "urgent" ? "Urgent" : "Normal"}
                        </Badge>
                      </Td>
                      <Td>
                        <Badge
                          colorScheme={statusColor(
                            item.statusPengajuanKpbpn?.nama,
                          )}
                        >
                          {item.statusPengajuanKpbpn?.nama || "-"}
                        </Badge>
                      </Td>
                      <Td>{item.userKPBPN?.nama || "-"}</Td>
                      <Td>{item.mengetahui?.nama || "-"}</Td>
                      <Td>{item.menyetujui?.nama || "-"}</Td>
                      <Td isNumeric>{item.jumlahItem || 0}</Td>
                      <Td isNumeric>{formatRupiah(item.totalEstimasi)}</Td>
                      <Td isNumeric>{formatRupiah(item.totalAktual)}</Td>
                      <Td onClick={(event) => event.stopPropagation()}>
                        <HStack spacing={2}>
                          <Button
                            size="xs"
                            variant="outline"
                            colorScheme="orange"
                            isLoading={loadingCetak[`${item.id}_preview`]}
                            onClick={(event) => lihatPdf(event, item)}
                          >
                            Lihat
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            isLoading={loadingCetak[`${item.id}_pdf`]}
                            onClick={(event) => cetak(event, item, "pdf")}
                          >
                            PDF
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            isLoading={loadingCetak[`${item.id}_docx`]}
                            onClick={(event) => cetak(event, item, "docx")}
                          >
                            Word
                          </Button>
                        </HStack>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            )}
          </Box>

          <Flex
            justify="space-between"
            align="center"
            mt={4}
            wrap="wrap"
            gap={3}
          >
            <Text fontSize="sm" color="gray.500">
              {totalRows} pengajuan
            </Text>
            {pages > 1 && (
              <ReactPaginate
                previousLabel="←"
                nextLabel="→"
                pageCount={pages}
                onPageChange={({ selected }) => setPage(selected)}
                forcePage={page}
                activeClassName="item active"
                breakClassName="item break-me"
                breakLabel="..."
                containerClassName="pagination"
                disabledClassName="disabled-page"
                marginPagesDisplayed={1}
                nextClassName="item next"
                pageClassName="item pagination-page"
                pageRangeDisplayed={3}
                previousClassName="item previous"
              />
            )}
          </Flex>
        </Container>
      </Box>

      <ModalPratinjauPengajuan
        preview={previewPdf}
        onClose={tutupPreview}
        onUnduhPdf={() => {
          if (!previewPdf) return;
          unduhBlobDokumen(previewPdf.blob, previewPdf.fileName);
        }}
        onUnduhWord={() => {
          if (!previewPdf?.item) return;
          cetak(null, previewPdf.item, "docx");
        }}
        isLoadingWord={
          previewPdf?.item
            ? Boolean(loadingCetak[`${previewPdf.item.id}_docx`])
            : false
        }
      />
    </LayoutKPBPN>
  );
}

export default DaftarPengajuan;
