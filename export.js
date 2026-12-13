// Mesin Ekspor Resmi OJK DIY v4.1
// Kop Resmi OJK (Double Line Maroon + Logo OJK), Margin Wide Compact (9mm),
// Foto Masuk Langsung ke Dalam Kotak Tabel (1-4 foto grid proporsional ANTI-GEPENG),
// 2 Versi Absensi (Resmi OJK & Foto Selfie), Penandatangan Fleksibel, & QR Verifikasi.

window.OjkExport = (function () {
  const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  function fmtTimeWIB(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
    }).replace('.', ':');
  }

  function fmtDateSlash(isoDate) {
    if (!isoDate) return '-';
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
  }

  function fmtNowTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function fmtTodaySlash() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function generateVerificationCode(prefix) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const rand = Math.random().toString(16).slice(2, 8).toUpperCase();
    return `${prefix}-${stamp}-${rand}`;
  }

  function fitBox(natW, natH, maxW, maxH) {
    if (!natW || !natH) return { w: maxW, h: maxH };
    const ratio = Math.min(maxW / natW, maxH / natH);
    return { w: Math.max(1, natW * ratio), h: Math.max(1, natH * ratio) };
  }

  function generateQrDataUrl(text) {
    if (!window.qrcode) return null;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const count = qr.getModuleCount();
      const size = 180;
      const cell = size / count;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000000';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(Math.floor(c * cell), Math.floor(r * cell), Math.ceil(cell), Math.ceil(cell));
        }
      }
      return canvas.toDataURL('image/png');
    } catch { return null; }
  }

  async function urlToImageInfo(url) {
    if (!url) return null;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const dims = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300 });
        img.onerror = () => resolve({ w: 400, h: 300 });
        img.src = dataUrl;
      });
      const arrayBuffer = await blob.arrayBuffer();
      const format = (blob.type || '').includes('png') ? 'PNG' : 'JPEG';
      return { dataUrl, uint8: new Uint8Array(arrayBuffer), w: dims.w, h: dims.h, format };
    } catch { return null; }
  }

  function getLogbookPhotos(r) {
    const arr = Array.isArray(r.foto_bukti_urls) ? r.foto_bukti_urls.filter(Boolean) : [];
    if (!arr.length && r.foto_bukti_url) arr.push(r.foto_bukti_url);
    return arr.slice(0, 4);
  }

  function isWeekendIso(isoDate) {
    if (!isoDate) return false;
    const d = new Date(isoDate + 'T00:00:00');
    const day = d.getDay();
    return day === 0 || day === 6;
  }

  function getDayNameID(isoDate) {
    if (!isoDate) return '-';
    const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const d = new Date(isoDate + 'T00:00:00');
    return DAYS[d.getDay()] || '-';
  }

  function isIzinRecord(r) {
    if (!r) return false;
    const m = (r.mode_absensi || '').toLowerCase();
    const s = (r.status_masuk || '').toLowerCase();
    return m.includes('izin') || m.includes('sakit') || s.includes('izin') || s.includes('sakit');
  }

  function expandAllDates(records, startDate, endDate, pesertaName, dayScope = 'all') {
    if (!startDate || !endDate) return records;
    const byDate = {};
    records.forEach((r) => {
      if (!byDate[r.tanggal]) byDate[r.tanggal] = [];
      byDate[r.tanggal].push(r);
    });
    const result = [];
    const cur = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');
    let guard = 0;
    while (cur <= end && guard < 185) {
      guard++;
      const dow = cur.getDay();
      const isWk = dow === 0 || dow === 6;
      const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;

      let pass = true;
      if (dayScope === 'workdays' && isWk) pass = false;
      if (dayScope === 'weekend' && !isWk) pass = false;

      if (pass) {
        if (byDate[iso] && byDate[iso].length) {
          byDate[iso].forEach((rec) => result.push(rec));
        } else {
          result.push({
            tanggal: iso,
            jam_masuk: null,
            jam_pulang: null,
            mode_absensi: isWk ? 'Akhir Pekan' : '-',
            status_masuk: isWk ? 'Libur Akhir Pekan' : 'Tanpa Data',
            status_approval: '-',
            profiles: { nama_lengkap: pesertaName },
            is_empty_date: true
          });
        }
      }
      cur.setDate(cur.getDate() + 1);
    }
    return result;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 250);
  }

  // ==================== EXCEL (.xlsx) — EXCELJS DENGAN WARNA MERAH AKHIR PEKAN & KUNING IZIN ====================
  async function exportExcel(type, records, profileMap, cfg, meta) {
    const isAbsensi = type === 'absensi';
    const isOjkClean = isAbsensi && meta.absensiStyle === 'ojk_clean';
    const isOjkStyle = isAbsensi && (meta.absensiStyle === 'ojk' || isOjkClean);
    let headers = [], rows = [];

    const effectiveRecords = (isAbsensi && meta.fillWorkdays && meta.startDate && meta.endDate)
      ? expandAllDates(records, meta.startDate, meta.endDate, meta.pesertaLabel, meta.dayScope)
      : records;

    if (isOjkClean) {
      headers = ['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan'];
      rows = effectiveRecords.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        return [
          i + 1, dd, getDayNameID(r.tanggal), MONTHS_ID[Number(mm) - 1] || mm,
          p.nama_lengkap || meta.pesertaLabel,
          fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang), ''
        ];
      });
    } else if (isOjkStyle) {
      headers = ['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Status / Keterangan', 'Tanda Tangan'];
      rows = effectiveRecords.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let note = r.status_masuk || '';
        if (isWk && !r.jam_masuk) note = 'Akhir Pekan (Sabtu/Minggu)';
        else if (isIz) note = `${r.mode_absensi || 'Izin'}${r.catatan ? ': ' + r.catatan : ''}`;

        return [
          i + 1, dd, getDayNameID(r.tanggal), MONTHS_ID[Number(mm) - 1] || mm,
          p.nama_lengkap || meta.pesertaLabel,
          fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang),
          note, ''
        ];
      });
    } else if (isAbsensi) {
      headers = ['No', 'Tanggal', 'Hari', 'Nama', 'Unit', 'Mode', 'Jam Datang', 'Jarak', 'Jam Pulang', 'Status', 'Approval', 'Catatan'];
      rows = effectiveRecords.map((r, i) => {
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let statusText = r.status_masuk || '-';
        if (isWk && !r.jam_masuk) statusText = 'Akhir Pekan';
        else if (isIz) statusText = r.mode_absensi || 'Izin';

        return [
          i + 1, r.tanggal, getDayNameID(r.tanggal), p.nama_lengkap || '-', p.unit_kerja || '-',
          r.mode_absensi || '-', fmtTimeWIB(r.jam_masuk),
          r.jarak_masuk_meter != null ? `${r.jarak_masuk_meter} m` : '-',
          fmtTimeWIB(r.jam_pulang), statusText, r.status_approval || '-',
          r.lokasi_luar_kantor ? `${r.lokasi_luar_kantor} (${r.catatan || '-'})` : (r.catatan || '-')
        ];
      });
    } else {
      headers = ['No', 'Tanggal', 'Hari', 'Nama Peserta', 'Unit Kerja', 'Judul Kegiatan', 'Uraian Kegiatan', 'Jumlah Foto', 'Status Mentor', 'Catatan Mentor'];
      rows = records.map((r, i) => {
        const p = r.profiles || profileMap[r.user_id] || {};
        return [i + 1, r.tanggal, getDayNameID(r.tanggal), p.nama_lengkap || '-', r.unit_kerja || '-', r.judul || '-', r.deskripsi || '-', getLogbookPhotos(r).length, r.status_persetujuan || 'Menunggu', r.catatan_mentor || '-'];
      });
    }

    // Gunakan ExcelJS agar warna merah (Sabtu/Minggu) & kuning (Izin) ter-render penuh di Microsoft Excel
    if (window.ExcelJS) {
      const wb = new window.ExcelJS.Workbook();
      const ws = wb.addWorksheet(isAbsensi ? 'Daftar Kehadiran' : 'Laporan Kerja');
      ws.addRow(['OTORITAS JASA KEUANGAN — ' + cfg.kop_unit_kerja.toUpperCase()]).font = { bold: true, size: 12, color: { argb: 'FF831B1B' } };
      ws.addRow([isAbsensi ? cfg.kop_judul_absensi : cfg.kop_judul_logbook]).font = { bold: true, size: 11 };
      ws.addRow([`Periode ${fmtDateSlash(meta.startDate)} s.d. ${fmtDateSlash(meta.endDate)} · Peserta: ${meta.pesertaLabel}`]).font = { size: 10, color: { argb: 'FF475569' } };
      ws.addRow([`SATUAN KERJA : ${cfg.kop_satuan_kerja}`]);
      ws.addRow([`UNIT KERJA   : ${cfg.kop_unit_kerja}`]);
      ws.addRow([`GEDUNG       : ${cfg.kop_gedung}`]);
      ws.addRow([]);

      const headerRow = ws.addRow(headers);
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 10, color: { argb: isOjkStyle ? 'FF0F172A' : 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isOjkStyle ? 'FFF1F5F9' : 'FF831B1B' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
      });
      headerRow.height = 22;

      rows.forEach((rowVals, idx) => {
        const excelRow = ws.addRow(rowVals);
        const rec = isAbsensi ? effectiveRecords[idx] : null;
        const isWk = rec ? isWeekendIso(rec.tanggal) : false;
        const isIz = rec ? isIzinRecord(rec) : false;

        excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.font = { size: 10, color: { argb: isWk ? 'FF991B1B' : (isIz ? 'FF92400E' : 'FF0F172A') }, bold: isWk || isIz };
          if (isWk) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          } else if (isIz) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          }
          cell.alignment = { vertical: 'middle', horizontal: (colNumber === 1 || colNumber === 2 || colNumber === 3) ? 'center' : 'left', wrapText: true };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
          };
        });
      });

      ws.addRow([]);
      ws.addRow(['', '', '', '', '', cfg.ttd_label || 'Mengetahui,']);
      ws.addRow(['', '', '', '', '', cfg.ttd_jabatan || 'Manajer']);
      ws.addRow([]);
      ws.addRow(['', '', '', '', '', cfg.ttd_nama || '-']).font = { bold: true };
      ws.addRow(['', '', '', '', '', `${cfg.ttd_kota || 'Yogyakarta'}, ${fmtTodaySlash()}`]);
      ws.addRow([`Kode Verifikasi: ${meta.verifCode}`]).font = { size: 9, color: { argb: 'FF64748B' } };

      ws.columns = headers.map((h, i) => ({ width: i === 0 ? 6 : Math.max(h.length + 5, 16) }));
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      triggerDownload(blob, `${meta.filePrefix}.xlsx`);
      return;
    }

    if (!window.XLSX) throw new Error('Pustaka Excel belum termuat');
    const aoa = [
      ['OTORITAS JASA KEUANGAN — ' + cfg.kop_unit_kerja.toUpperCase()],
      [isAbsensi ? cfg.kop_judul_absensi : cfg.kop_judul_logbook],
      [`Periode ${fmtDateSlash(meta.startDate)} s.d. ${fmtDateSlash(meta.endDate)} · Peserta: ${meta.pesertaLabel}`],
      [`SATUAN KERJA : ${cfg.kop_satuan_kerja}`],
      [`UNIT KERJA   : ${cfg.kop_unit_kerja}`],
      [`GEDUNG       : ${cfg.kop_gedung}`],
      [], headers, ...rows, [],
      ['', '', '', '', '', cfg.ttd_label],
      ['', '', '', '', '', cfg.ttd_jabatan],
      [],
      ['', '', '', '', '', cfg.ttd_nama],
      ['', '', '', '', '', `${cfg.ttd_kota}, ${fmtTodaySlash()}`],
      [`Kode Verifikasi: ${meta.verifCode}`]
    ];

    const ws = window.XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 5, 15) }));
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, isAbsensi ? 'Daftar Kehadiran' : 'Laporan Kerja');
    window.XLSX.writeFile(wb, `${meta.filePrefix}.xlsx`);
  }

  // ==================== PDF (.pdf) — KOP OJK RESMI, MARGIN WIDE 9mm, FOTO DI DALAM KOTAK ====================
  async function exportPdf(type, records, profileMap, cfg, meta, resolveUrl) {
    if (!window.jspdf?.jsPDF) throw new Error('Pustaka PDF belum termuat');
    const { jsPDF } = window.jspdf;
    const isAbsensi = type === 'absensi';
    const isOjkClean = isAbsensi && meta.absensiStyle === 'ojk_clean';
    const isOjkStyle = isAbsensi && (meta.absensiStyle === 'ojk' || isOjkClean);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const M = 9; // Margin lebar & rapi (192mm usable width!)
    const nowStamp = fmtNowTimestamp();

    const logoInfo = await urlToImageInfo(meta.logoUrl || './logo-ojk.png');
    const qrDataUrl = cfg.tampilkan_qr ? generateQrDataUrl(meta.verifyUrl) : null;

    // 1. KOP SURAT RESMI OJK (Hanya Logo OJK tanpa teks ganda + Double Line Maroon)
    if (logoInfo?.dataUrl) {
      const box = fitBox(logoInfo.w, logoInfo.h, 38, 13.5);
      try { doc.addImage(logoInfo.dataUrl, logoInfo.format, M, 7.5, box.w, box.h); } catch {}
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated by ${cfg.nama_sistem}\n${nowStamp}`, pageW - M, 11.5, { align: 'right' });

    // Garis ganda Kop Resmi OJK
    doc.setDrawColor(131, 27, 27);
    doc.setLineWidth(0.75);
    doc.line(M, 22, pageW - M, 22);
    doc.setLineWidth(0.2);
    doc.line(M, 22.9, pageW - M, 22.9);

    // Judul Dokumen
    const docTitle = isAbsensi
      ? (meta.dayScope === 'weekend' ? `${cfg.kop_judul_absensi} (LEMBUR / AKHIR PEKAN)` : cfg.kop_judul_absensi)
      : cfg.kop_judul_logbook;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(docTitle, pageW / 2, 28.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(75, 85, 99);
    doc.text(`Periode ${fmtDateSlash(meta.startDate)} s.d. ${fmtDateSlash(meta.endDate)} · Peserta: ${meta.pesertaLabel}`, pageW / 2, 32.5, { align: 'center' });

    // Metadata Compact 2 Kolom
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    const yMeta = 37;
    doc.setFont('helvetica', 'bold'); doc.text('SATUAN KERJA', M, yMeta);
    doc.setFont('helvetica', 'normal'); doc.text(`: ${cfg.kop_satuan_kerja}`, M + 24, yMeta);
    doc.setFont('helvetica', 'bold'); doc.text('UNIT KERJA', M, yMeta + 4);
    doc.setFont('helvetica', 'normal'); doc.text(`: ${cfg.kop_unit_kerja}`, M + 24, yMeta + 4);
    doc.setFont('helvetica', 'bold'); doc.text('GEDUNG', pageW / 2 + 4, yMeta);
    doc.setFont('helvetica', 'normal'); doc.text(`: ${cfg.kop_gedung}`, pageW / 2 + 22, yMeta);
    doc.setFont('helvetica', 'bold'); doc.text('PESERTA', pageW / 2 + 4, yMeta + 4);
    doc.setFont('helvetica', 'normal'); doc.text(`: ${meta.pesertaLabel}`, pageW / 2 + 22, yMeta + 4);

    // 2. SIAPKAN DATA & FOTO DALAM KOTAK TABEL
    const cellMultiImages = {};
    const rowPhotoCounts = {};
    let head = [], body = [];

    const effectiveRecords = (isAbsensi && meta.fillWorkdays && meta.startDate && meta.endDate)
      ? expandAllDates(records, meta.startDate, meta.endDate, meta.pesertaLabel, meta.dayScope)
      : records;
    if (isOjkClean) {
      head = [['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan']];
      body = effectiveRecords.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        return [
          i + 1, dd, getDayNameID(r.tanggal), MONTHS_ID[Number(mm) - 1] || mm,
          p.nama_lengkap || meta.pesertaLabel,
          fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang), ''
        ];
      });
    } else if (isOjkStyle) {
      head = [['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Status / Catatan', 'Tanda Tangan']];
      body = effectiveRecords.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let note = r.status_masuk || '';
        if (isWk && !r.jam_masuk) note = 'Akhir Pekan';
        else if (isIz) note = `${r.mode_absensi || 'Izin'}${r.catatan ? ': ' + r.catatan : ''}`;

        return [
          i + 1, dd, getDayNameID(r.tanggal), MONTHS_ID[Number(mm) - 1] || mm,
          p.nama_lengkap || meta.pesertaLabel,
          fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang),
          note, ''
        ];
      });
    } else if (isAbsensi) {
      head = [['No', 'Tanggal', 'Hari', 'Nama & Mode', 'Datang / Pulang', 'Foto Datang', 'Foto Pulang', 'Status']];
      for (let i = 0; i < effectiveRecords.length; i++) {
        const r = effectiveRecords[i];
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        if (r.foto_masuk_url && resolveUrl) {
          const info = await urlToImageInfo(await resolveUrl(r.foto_masuk_url));
          if (info) { cellMultiImages[`${i}-5`] = [info]; rowPhotoCounts[i] = 1; }
        }
        if (r.foto_pulang_url && resolveUrl) {
          const info = await urlToImageInfo(await resolveUrl(r.foto_pulang_url));
          if (info) { cellMultiImages[`${i}-6`] = [info]; rowPhotoCounts[i] = 1; }
        }
        let statusDisplay = `${r.status_masuk || '-'}\n(${r.status_approval || 'Disetujui'})`;
        if (isWk && !r.jam_masuk) statusDisplay = 'AKHIR PEKAN';
        else if (isIz) statusDisplay = `${r.mode_absensi || 'IZIN'}\n(${r.status_approval || 'Disetujui'})`;

        body.push([
          i + 1, fmtDateSlash(r.tanggal), getDayNameID(r.tanggal),
          `${p.nama_lengkap || '-'}\n(${r.mode_absensi || 'WFO'}${r.lokasi_luar_kantor ? ': ' + r.lokasi_luar_kantor : ''})`,
          `Masuk: ${fmtTimeWIB(r.jam_masuk)}\nPulang: ${fmtTimeWIB(r.jam_pulang)}\nJarak: ${r.jarak_masuk_meter ?? '-'} m`,
          '', '', statusDisplay
        ]);
      }
    } else {
      // LOGBOOK: FOTO LANGSUNG DI DALAM KOTAK TABEL (1-4 foto grid proporsional anti-gepeng!)
      head = [['No', 'Tanggal', 'Unit', 'Judul & Uraian Kegiatan', 'Foto Kegiatan', 'Status']];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const photoPaths = getLogbookPhotos(r);
        const loaded = [];
        for (const path of photoPaths) {
          if (resolveUrl) {
            const info = await urlToImageInfo(await resolveUrl(path));
            if (info) loaded.push(info);
          }
        }
        if (loaded.length) {
          cellMultiImages[`${i}-4`] = loaded;
          rowPhotoCounts[i] = loaded.length;
        }
        body.push([
          i + 1,
          fmtDateSlash(r.tanggal),
          r.unit_kerja || '-',
          `${r.judul || '-'}\n${r.deskripsi || ''}`,
          loaded.length ? '' : '-',
          r.status_persetujuan || 'Menunggu'
        ]);
      }
    }

    doc.autoTable({
      startY: yMeta + 7,
      head,
      body,
      theme: 'grid',
      styles: {
        font: 'helvetica', fontSize: 7.4, textColor: [15, 23, 42],
        lineColor: [148, 163, 184], lineWidth: 0.22, cellPadding: 1.8, valign: 'middle'
      },
      headStyles: {
        fillColor: isOjkStyle ? [255, 255, 255] : [131, 27, 27],
        textColor: isOjkStyle ? [0, 0, 0] : [255, 255, 255],
        fontStyle: 'bold', halign: 'center', lineColor: isOjkStyle ? [0, 0, 0] : [131, 27, 27], lineWidth: 0.3
      },
      columnStyles: isOjkClean
        ? { 0: { halign: 'center', cellWidth: 8 }, 1: { halign: 'center', cellWidth: 15 }, 2: { halign: 'center', cellWidth: 18 }, 3: { halign: 'center', cellWidth: 22 }, 4: { cellWidth: 59 }, 5: { halign: 'center', cellWidth: 20 }, 6: { halign: 'center', cellWidth: 20 }, 7: { cellWidth: 30 } }
        : isOjkStyle
        ? { 0: { halign: 'center', cellWidth: 8 }, 1: { halign: 'center', cellWidth: 14 }, 2: { halign: 'center', cellWidth: 16 }, 3: { halign: 'center', cellWidth: 20 }, 4: { cellWidth: 44 }, 5: { halign: 'center', cellWidth: 18 }, 6: { halign: 'center', cellWidth: 18 }, 7: { cellWidth: 30 }, 8: { cellWidth: 24 } }
        : isAbsensi
          ? { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 17, halign: 'center' }, 2: { cellWidth: 15, halign: 'center' }, 3: { cellWidth: 38 }, 4: { cellWidth: 32 }, 5: { cellWidth: 28 }, 6: { cellWidth: 28 }, 7: { cellWidth: 26, halign: 'center' } }
          : { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 17, halign: 'center' }, 2: { cellWidth: 18, halign: 'center' }, 3: { cellWidth: 81 }, 4: { cellWidth: 50, halign: 'center' }, 5: { cellWidth: 18, halign: 'center' } },
      margin: { left: M, right: M, bottom: 22 },
      didParseCell: (data) => {
        if (data.section === 'body') {
          // Highlight Baris Berdasarkan Status / Hari
          const rowRec = (isAbsensi ? effectiveRecords[data.row.index] : null);
          if (rowRec) {
            const isWk = isWeekendIso(rowRec.tanggal);
            const isIz = isIzinRecord(rowRec);
            if (isWk) {
              data.cell.styles.fillColor = [254, 226, 226]; // #FEE2E2 Merah lembut
              data.cell.styles.textColor = [153, 27, 27];   // #991B1B Teks merah gelap
              data.cell.styles.fontStyle = 'bold';
            } else if (isIz) {
              data.cell.styles.fillColor = [254, 243, 199]; // #FEF3C7 Kuning lembut
              data.cell.styles.textColor = [146, 64, 14];   // #92400E Teks kuning kecokelatan
            }
          }

          if (isOjkClean) {
      head = [['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan']];
      body = effectiveRecords.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        return [
          i + 1, dd, getDayNameID(r.tanggal), MONTHS_ID[Number(mm) - 1] || mm,
          p.nama_lengkap || meta.pesertaLabel,
          fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang), ''
        ];
      });
    } else if (isOjkStyle) {
            data.cell.styles.lineColor = [0, 0, 0];
            data.cell.styles.minCellHeight = 6.6;
          } else {
            const cnt = rowPhotoCounts[data.row.index] || 0;
            if (cnt >= 3) data.cell.styles.minCellHeight = 36;
            else if (cnt >= 1) data.cell.styles.minCellHeight = 20;
            else data.cell.styles.minCellHeight = 7.5;
          }
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body') {
          const imgs = cellMultiImages[`${data.row.index}-${data.column.index}`];
          if (!imgs || !imgs.length) return;
          const pad = 1.4;
          const innerW = data.cell.width - pad * 2;
          const innerH = data.cell.height - pad * 2;

          if (imgs.length === 1) {
            const box = fitBox(imgs[0].w, imgs[0].h, innerW, innerH);
            const ox = data.cell.x + (data.cell.width - box.w) / 2;
            const oy = data.cell.y + (data.cell.height - box.h) / 2;
            try { doc.addImage(imgs[0].dataUrl, imgs[0].format, ox, oy, box.w, box.h); } catch {}
          } else {
            const cols = 2;
            const rowsCnt = imgs.length > 2 ? 2 : 1;
            const gap = 1.2;
            const slotW = (innerW - gap) / cols;
            const slotH = (innerH - (rowsCnt - 1) * gap) / rowsCnt;
            imgs.forEach((img, idx) => {
              const r = Math.floor(idx / 2), c = idx % 2;
              const sx = data.cell.x + pad + c * (slotW + gap);
              const sy = data.cell.y + pad + r * (slotH + gap);
              const box = fitBox(img.w, img.h, slotW, slotH);
              const ox = sx + (slotW - box.w) / 2;
              const oy = sy + (slotH - box.h) / 2;
              try { doc.addImage(img.dataUrl, img.format, ox, oy, box.w, box.h); } catch {}
            });
          }
        }
      }
    });

    // Blok Penandatangan Compact
    let sigY = (doc.lastAutoTable?.finalY || 60) + 10;
    if (sigY > pageH - 52) { doc.addPage(); sigY = 20; }
    const sigCenterX = pageW - 38;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(15, 23, 42);
    doc.text(cfg.ttd_label || 'Mengetahui,', sigCenterX, sigY, { align: 'center' });
    doc.setFontSize(8);
    doc.text(cfg.ttd_jabatan || 'Manajer', sigCenterX, sigY + 4, { align: 'center' });
    doc.setDrawColor(15, 23, 42); doc.setLineWidth(0.35);
    doc.line(sigCenterX - 26, sigY + 21, sigCenterX + 26, sigY + 21);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.8);
    doc.text(cfg.ttd_nama || '-', sigCenterX, sigY + 25.5, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(80, 80, 80);
    doc.text(`${cfg.ttd_kota || 'Yogyakarta'}, ${fmtTodaySlash()}`, sigCenterX, sigY + 29.5, { align: 'center' });

    // Footer Verifikasi & QR Code
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(210, 210, 210); doc.setLineWidth(0.2);
      doc.line(M, pageH - 19, pageW - M, pageH - 19);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(40, 40, 40);
      doc.text(`Kode Verifikasi: ${meta.verifCode}`, M, pageH - 12);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 100, 100);
      doc.text(`Dibuat oleh: ${cfg.nama_sistem} · ${nowStamp} · Hal ${p}/${totalPages}`, M, pageH - 8.5);
      if (qrDataUrl) {
        try {
          doc.addImage(qrDataUrl, 'PNG', pageW - M - 13, pageH - 17.5, 12.5, 12.5);
          doc.setFontSize(6);
          doc.text('Verifikasi', pageW - M - 6.75, pageH - 3.5, { align: 'center' });
        } catch {}
      }
    }

    doc.save(`${meta.filePrefix}.pdf`);
  }

  // ==================== WORD (.docx) — FOTO LANGSUNG DI DALAM KOTAK TABEL + ANTI-GEPENG ====================
  async function exportWord(type, records, profileMap, cfg, meta, resolveUrl) {
    if (!window.docx?.Document) throw new Error('Pustaka Word (.docx) belum termuat');
    const isAbsensi = type === 'absensi';
    const isOjkClean = isAbsensi && meta.absensiStyle === 'ojk_clean';
    const isOjkStyle = isAbsensi && (meta.absensiStyle === 'ojk' || isOjkClean);
    const nowStamp = fmtNowTimestamp();

    const { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, ImageRun, WidthType, AlignmentType } = window.docx;
    const logoInfo = await urlToImageInfo(meta.logoUrl || './logo-ojk.png');
    const qrDataUrl = cfg.tampilkan_qr ? generateQrDataUrl(meta.verifyUrl) : null;
    const qrInfo = qrDataUrl ? await urlToImageInfo(qrDataUrl) : null;

    const makeTextCell = (text, bold = false, align = AlignmentType.LEFT, isHead = false, fillHex = null, textHex = null) => {
      let shadingObj = undefined;
      if (isHead && !isOjkStyle) shadingObj = { fill: '831B1B' };
      else if (fillHex) shadingObj = { fill: fillHex };
      const colorVal = (isHead && !isOjkStyle) ? 'FFFFFF' : (textHex || '0F172A');
      return new TableCell({
        shading: shadingObj,
        children: [new Paragraph({ alignment: align, children: [new TextRun({ text: String(text ?? '-'), bold, size: 17, color: colorVal, font: 'Arial' })] })]
      });
    };

    const makeMultiImageCell = (infos, maxW = 86, maxH = 62) => {
      if (!infos || !infos.length) return makeTextCell('-', false, AlignmentType.CENTER);
      const runs = [];
      const perW = infos.length > 1 ? Math.floor(maxW / 2) - 2 : maxW;
      const perH = infos.length > 2 ? Math.floor(maxH / 2) - 2 : maxH;
      infos.forEach((info, idx) => {
        const box = fitBox(info.w, info.h, perW, perH);
        runs.push(new ImageRun({ data: info.uint8, transformation: { width: Math.round(box.w), height: Math.round(box.h) } }));
        if (idx % 2 === 0 && idx < infos.length - 1) runs.push(new TextRun({ text: ' ' }));
      });
      return new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: runs })] });
    };

    let headers = [];
    const dataRows = [];

    const effectiveRecords = (isAbsensi && meta.fillWorkdays && meta.startDate && meta.endDate)
      ? expandAllDates(records, meta.startDate, meta.endDate, meta.pesertaLabel, meta.dayScope)
      : records;
    if (isOjkClean) {
      headers = ['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan'];
      effectiveRecords.forEach((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let fill = null, txtCol = null;
        if (isWk) { fill = 'FEE2E2'; txtCol = '991B1B'; }
        else if (isIz) { fill = 'FEF3C7'; txtCol = '92400E'; }
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(dd, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(getDayNameID(r.tanggal), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(MONTHS_ID[Number(mm) - 1] || mm, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(p.nama_lengkap || meta.pesertaLabel, false, AlignmentType.LEFT, false, fill, txtCol),
            makeTextCell(fmtTimeWIB(r.jam_masuk), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(fmtTimeWIB(r.jam_pulang), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell('', false, AlignmentType.CENTER, false, fill, txtCol)
          ]
        }));
      });
    } else if (isOjkStyle) {
      headers = ['No', 'Tanggal', 'Hari', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Status / Keterangan', 'Tanda Tangan'];
      effectiveRecords.forEach((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let fill = null, txtCol = null;
        let note = r.status_masuk || '';
        if (isWk) {
          fill = 'FEE2E2'; txtCol = '991B1B';
          if (!r.jam_masuk) note = 'Akhir Pekan';
        } else if (isIz) {
          fill = 'FEF3C7'; txtCol = '92400E';
          note = `${r.mode_absensi || 'Izin'}${r.catatan ? ': ' + r.catatan : ''}`;
        }

        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(dd, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(getDayNameID(r.tanggal), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(MONTHS_ID[Number(mm) - 1] || mm, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(p.nama_lengkap || meta.pesertaLabel, false, AlignmentType.LEFT, false, fill, txtCol),
            makeTextCell(fmtTimeWIB(r.jam_masuk), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(fmtTimeWIB(r.jam_pulang), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(note, false, AlignmentType.LEFT, false, fill, txtCol),
            makeTextCell('', false, AlignmentType.CENTER, false, fill, txtCol)
          ]
        }));
      });
    } else if (isAbsensi) {
      headers = ['No', 'Tanggal', 'Hari', 'Nama & Mode', 'Datang / Pulang', 'Foto Datang', 'Foto Pulang', 'Status'];
      for (let i = 0; i < effectiveRecords.length; i++) {
        const r = effectiveRecords[i];
        const p = r.profiles || profileMap[r.user_id] || {};
        const isWk = isWeekendIso(r.tanggal);
        const isIz = isIzinRecord(r);
        let fill = null, txtCol = null;
        let statusDisplay = `${r.status_masuk || '-'}\n(${r.status_approval || 'Disetujui'})`;
        if (isWk) {
          fill = 'FEE2E2'; txtCol = '991B1B';
          if (!r.jam_masuk) statusDisplay = 'AKHIR PEKAN';
        } else if (isIz) {
          fill = 'FEF3C7'; txtCol = '92400E';
          statusDisplay = `${r.mode_absensi || 'IZIN'}\n(${r.status_approval || 'Disetujui'})`;
        }

        const imgIn = r.foto_masuk_url && resolveUrl ? await urlToImageInfo(await resolveUrl(r.foto_masuk_url)) : null;
        const imgOut = r.foto_pulang_url && resolveUrl ? await urlToImageInfo(await resolveUrl(r.foto_pulang_url)) : null;
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(fmtDateSlash(r.tanggal), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(getDayNameID(r.tanggal), false, AlignmentType.CENTER, false, fill, txtCol),
            makeTextCell(`${p.nama_lengkap || '-'} (${r.mode_absensi || 'WFO'})`, false, AlignmentType.LEFT, false, fill, txtCol),
            makeTextCell(`Masuk: ${fmtTimeWIB(r.jam_masuk)} | Pulang: ${fmtTimeWIB(r.jam_pulang)}`, false, AlignmentType.LEFT, false, fill, txtCol),
            makeMultiImageCell(imgIn ? [imgIn] : [], 80, 58),
            makeMultiImageCell(imgOut ? [imgOut] : [], 80, 58),
            makeTextCell(statusDisplay, false, AlignmentType.CENTER, false, fill, txtCol)
          ]
        }));
      }
    } else {
      headers = ['No', 'Tanggal', 'Hari', 'Unit', 'Judul & Uraian Kegiatan', 'Foto Kegiatan', 'Status'];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const photos = getLogbookPhotos(r);
        const loaded = [];
        for (const p of photos) {
          if (resolveUrl) { const info = await urlToImageInfo(await resolveUrl(p)); if (info) loaded.push(info); }
        }
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER),
            makeTextCell(fmtDateSlash(r.tanggal), false, AlignmentType.CENTER),
            makeTextCell(getDayNameID(r.tanggal), false, AlignmentType.CENTER),
            makeTextCell(r.unit_kerja || '-', false, AlignmentType.CENTER),
            makeTextCell(`${r.judul || '-'} — ${r.deskripsi || ''}`),
            makeMultiImageCell(loaded, 130, 88),
            makeTextCell(r.status_persetujuan || 'Menunggu', false, AlignmentType.CENTER)
          ]
        }));
      }
    }

    const children = [];
    if (logoInfo?.uint8) {
      const box = fitBox(logoInfo.w, logoInfo.h, 120, 42);
      children.push(new Paragraph({ children: [new ImageRun({ data: logoInfo.uint8, transformation: { width: Math.round(box.w), height: Math.round(box.h) } })] }));
    }
    children.push(
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 40 }, children: [new TextRun({ text: isAbsensi ? cfg.kop_judul_absensi : cfg.kop_judul_logbook, bold: true, size: 24, color: '831B1B', font: 'Arial' })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 140 }, children: [new TextRun({ text: `Periode ${fmtDateSlash(meta.startDate)} s.d. ${fmtDateSlash(meta.endDate)} · Peserta: ${meta.pesertaLabel}`, size: 17, color: '555555', font: 'Arial' })] }),
      new Paragraph({ children: [new TextRun({ text: `SATUAN KERJA : ${cfg.kop_satuan_kerja}   |   UNIT KERJA : ${cfg.kop_unit_kerja}`, bold: true, size: 17, font: 'Arial' })] }),
      new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: `GEDUNG       : ${cfg.kop_gedung}`, bold: true, size: 17, font: 'Arial' })] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: headers.map((h) => makeTextCell(h, true, AlignmentType.CENTER, true)) }), ...dataRows]
      }),
      new Paragraph({ spacing: { before: 280 }, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: cfg.ttd_label || 'Mengetahui,', size: 19, font: 'Arial' })] }),
      new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: cfg.ttd_jabatan || 'Manajer', size: 17, font: 'Arial' })] }),
      new Paragraph({ spacing: { before: 560 }, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: cfg.ttd_nama || '-', bold: true, size: 19, font: 'Arial' })] }),
      new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${cfg.ttd_kota || 'Yogyakarta'}, ${fmtTodaySlash()}`, size: 16, color: '555555', font: 'Arial' })] }),
      new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: `Kode Verifikasi: ${meta.verifCode} | Dibuat oleh: ${cfg.nama_sistem} · ${nowStamp}`, size: 15, color: '666666', font: 'Arial' })] })
    );

    if (qrInfo?.uint8) {
      children.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new ImageRun({ data: qrInfo.uint8, transformation: { width: 58, height: 58 } })] }));
    }

    const doc = new Document({
      sections: [{ properties: { page: { margin: { top: 540, bottom: 540, left: 540, right: 540 } } }, children }]
    });
    const blob = await Packer.toBlob(doc);
    triggerDownload(blob, `${meta.filePrefix}.docx`);
  }

  return { generateVerificationCode, exportExcel, exportPdf, exportWord, expandAllDates, isWeekendIso, isIzinRecord, getDayNameID };
})();

