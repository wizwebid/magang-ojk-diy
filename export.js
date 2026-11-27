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

  function expandWorkdays(records, startDate, endDate, pesertaName) {
    if (!startDate || !endDate) return records;
    const byDate = {};
    records.forEach((r) => { byDate[r.tanggal] = r; });
    const result = [];
    const cur = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');
    let guard = 0;
    while (cur <= end && guard < 120) {
      guard++;
      const dow = cur.getDay();
      const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      if (byDate[iso]) result.push(byDate[iso]);
      else if (dow !== 0 && dow !== 6) {
        result.push({ tanggal: iso, jam_masuk: null, jam_pulang: null, mode_absensi: '-', status_masuk: '-', profiles: { nama_lengkap: pesertaName } });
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

  // ==================== EXCEL (.xlsx) ====================
  function exportExcel(type, records, profileMap, cfg, meta) {
    if (!window.XLSX) throw new Error('Pustaka Excel belum termuat');
    const isAbsensi = type === 'absensi';
    const isOjkStyle = isAbsensi && meta.absensiStyle === 'ojk';
    let headers = [], rows = [];

    if (isOjkStyle) {
      const list = meta.fillWorkdays && meta.singlePeserta ? expandWorkdays(records, meta.startDate, meta.endDate, meta.pesertaLabel) : records;
      headers = ['No', 'Tanggal', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan'];
      rows = list.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        return [i + 1, dd, MONTHS_ID[Number(mm) - 1] || mm, p.nama_lengkap || meta.pesertaLabel, fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang), ''];
      });
    } else if (isAbsensi) {
      headers = ['No', 'Tanggal', 'Nama', 'Unit', 'Mode', 'Jam Datang', 'Jarak', 'Jam Pulang', 'Status', 'Approval', 'Catatan'];
      rows = records.map((r, i) => {
        const p = r.profiles || profileMap[r.user_id] || {};
        return [i + 1, r.tanggal, p.nama_lengkap || '-', p.unit_kerja || '-', r.mode_absensi || 'WFO', fmtTimeWIB(r.jam_masuk), r.jarak_masuk_meter != null ? `${r.jarak_masuk_meter} m` : '-', fmtTimeWIB(r.jam_pulang), r.status_masuk || '-', r.status_approval || '-', r.lokasi_luar_kantor ? `${r.lokasi_luar_kantor} (${r.catatan || '-'})` : (r.catatan || '-')];
      });
    } else {
      headers = ['No', 'Tanggal', 'Nama Peserta', 'Unit Kerja', 'Judul Kegiatan', 'Uraian Kegiatan', 'Jumlah Foto', 'Status Mentor', 'Catatan Mentor'];
      rows = records.map((r, i) => {
        const p = r.profiles || profileMap[r.user_id] || {};
        return [i + 1, r.tanggal, p.nama_lengkap || '-', r.unit_kerja || '-', r.judul || '-', r.deskripsi || '-', getLogbookPhotos(r).length, r.status_persetujuan || 'Menunggu', r.catatan_mentor || '-'];
      });
    }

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
    const isOjkStyle = isAbsensi && meta.absensiStyle === 'ojk';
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

    if (isOjkStyle) {
      const list = meta.fillWorkdays && meta.singlePeserta ? expandWorkdays(records, meta.startDate, meta.endDate, meta.pesertaLabel) : records;
      head = [['No', 'Tanggal', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan']];
      body = list.map((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        return [i + 1, dd, MONTHS_ID[Number(mm) - 1] || mm, p.nama_lengkap || meta.pesertaLabel, fmtTimeWIB(r.jam_masuk), fmtTimeWIB(r.jam_pulang), ''];
      });
    } else if (isAbsensi) {
      head = [['No', 'Tanggal', 'Nama & Mode', 'Datang / Pulang', 'Foto Datang', 'Foto Pulang', 'Status']];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const p = r.profiles || profileMap[r.user_id] || {};
        if (r.foto_masuk_url && resolveUrl) {
          const info = await urlToImageInfo(await resolveUrl(r.foto_masuk_url));
          if (info) { cellMultiImages[`${i}-4`] = [info]; rowPhotoCounts[i] = 1; }
        }
        if (r.foto_pulang_url && resolveUrl) {
          const info = await urlToImageInfo(await resolveUrl(r.foto_pulang_url));
          if (info) { cellMultiImages[`${i}-5`] = [info]; rowPhotoCounts[i] = 1; }
        }
        body.push([
          i + 1, fmtDateSlash(r.tanggal),
          `${p.nama_lengkap || '-'}\n(${r.mode_absensi || 'WFO'}${r.lokasi_luar_kantor ? ': ' + r.lokasi_luar_kantor : ''})`,
          `Masuk: ${fmtTimeWIB(r.jam_masuk)}\nPulang: ${fmtTimeWIB(r.jam_pulang)}\nJarak: ${r.jarak_masuk_meter ?? '-'} m`,
          '', '', `${r.status_masuk || '-'}\n(${r.status_approval || 'Disetujui'})`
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
      columnStyles: isOjkStyle
        ? { 0: { halign: 'center', cellWidth: 10 }, 1: { halign: 'center', cellWidth: 16 }, 2: { halign: 'center', cellWidth: 25 }, 3: { cellWidth: 62 }, 4: { halign: 'center', cellWidth: 22 }, 5: { halign: 'center', cellWidth: 22 }, 6: { cellWidth: 35 } }
        : isAbsensi
          ? { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 18, halign: 'center' }, 2: { cellWidth: 42 }, 3: { cellWidth: 34 }, 4: { cellWidth: 30 }, 5: { cellWidth: 30 }, 6: { cellWidth: 30, halign: 'center' } }
          : { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 17, halign: 'center' }, 2: { cellWidth: 18, halign: 'center' }, 3: { cellWidth: 81 }, 4: { cellWidth: 50, halign: 'center' }, 5: { cellWidth: 18, halign: 'center' } },
      margin: { left: M, right: M, bottom: 22 },
      didParseCell: (data) => {
        if (data.section === 'body') {
          if (isOjkStyle) {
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
    const isOjkStyle = isAbsensi && meta.absensiStyle === 'ojk';
    const nowStamp = fmtNowTimestamp();

    const { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, ImageRun, WidthType, AlignmentType } = window.docx;
    const logoInfo = await urlToImageInfo(meta.logoUrl || './logo-ojk.png');
    const qrDataUrl = cfg.tampilkan_qr ? generateQrDataUrl(meta.verifyUrl) : null;
    const qrInfo = qrDataUrl ? await urlToImageInfo(qrDataUrl) : null;

    const makeTextCell = (text, bold = false, align = AlignmentType.LEFT, isHead = false) =>
      new TableCell({
        shading: isHead && !isOjkStyle ? { fill: '831B1B' } : undefined,
        children: [new Paragraph({ alignment: align, children: [new TextRun({ text: String(text ?? '-'), bold, size: 17, color: isHead && !isOjkStyle ? 'FFFFFF' : '0F172A', font: 'Arial' })] })]
      });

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

    if (isOjkStyle) {
      const list = meta.fillWorkdays && meta.singlePeserta ? expandWorkdays(records, meta.startDate, meta.endDate, meta.pesertaLabel) : records;
      headers = ['No', 'Tanggal', 'Bulan', 'Nama', 'Jam Datang', 'Jam Pulang', 'Tanda Tangan'];
      list.forEach((r, i) => {
        const [, mm, dd] = (r.tanggal || '2026-01-01').split('-');
        const p = r.profiles || profileMap[r.user_id] || {};
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER), makeTextCell(dd, false, AlignmentType.CENTER),
            makeTextCell(MONTHS_ID[Number(mm) - 1] || mm, false, AlignmentType.CENTER), makeTextCell(p.nama_lengkap || meta.pesertaLabel),
            makeTextCell(fmtTimeWIB(r.jam_masuk), false, AlignmentType.CENTER), makeTextCell(fmtTimeWIB(r.jam_pulang), false, AlignmentType.CENTER),
            makeTextCell('', false, AlignmentType.CENTER)
          ]
        }));
      });
    } else if (isAbsensi) {
      headers = ['No', 'Tanggal', 'Nama & Mode', 'Datang / Pulang', 'Foto Datang', 'Foto Pulang', 'Status'];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const p = r.profiles || profileMap[r.user_id] || {};
        const imgIn = r.foto_masuk_url && resolveUrl ? await urlToImageInfo(await resolveUrl(r.foto_masuk_url)) : null;
        const imgOut = r.foto_pulang_url && resolveUrl ? await urlToImageInfo(await resolveUrl(r.foto_pulang_url)) : null;
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER), makeTextCell(fmtDateSlash(r.tanggal), false, AlignmentType.CENTER),
            makeTextCell(`${p.nama_lengkap || '-'} (${r.mode_absensi || 'WFO'})`),
            makeTextCell(`Masuk: ${fmtTimeWIB(r.jam_masuk)} | Pulang: ${fmtTimeWIB(r.jam_pulang)}`),
            makeMultiImageCell(imgIn ? [imgIn] : [], 80, 58), makeMultiImageCell(imgOut ? [imgOut] : [], 80, 58),
            makeTextCell(`${r.status_masuk || '-'} (${r.status_approval || 'Disetujui'})`)
          ]
        }));
      }
    } else {
      headers = ['No', 'Tanggal', 'Unit', 'Judul & Uraian Kegiatan', 'Foto Kegiatan', 'Status'];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const photos = getLogbookPhotos(r);
        const loaded = [];
        for (const p of photos) {
          if (resolveUrl) { const info = await urlToImageInfo(await resolveUrl(p)); if (info) loaded.push(info); }
        }
        dataRows.push(new TableRow({
          children: [
            makeTextCell(i + 1, false, AlignmentType.CENTER), makeTextCell(fmtDateSlash(r.tanggal), false, AlignmentType.CENTER),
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

  return { generateVerificationCode, exportExcel, exportPdf, exportWord };
})();
