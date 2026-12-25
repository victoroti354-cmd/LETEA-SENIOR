'use client';

import { useState } from 'react';

function getTableRows(table: HTMLTableElement) {
  return Array.from(table.rows, (row) => {
    const values: string[] = [];
    let column = 0;
    for (const cell of Array.from(row.cells)) {
      while (values[column] !== undefined) column += 1;
      const value = cell.innerText.trim();
      const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      values[column] = safeValue;
      for (let span = 1; span < cell.colSpan; span += 1) values[column + span] = '';
      column += cell.colSpan;
    }
    return values;
  });
}

async function addBlackBorders(data: Uint8Array) {
  const { strToU8, strFromU8, unzipSync, zipSync } = await import('fflate');
  const files = unzipSync(data);
  const styleFile = files['xl/styles.xml'];
  const worksheetFile = files['xl/worksheets/sheet1.xml'];
  if (!styleFile || !worksheetFile) throw new Error('The Excel workbook is missing its worksheet styles.');

  let styles = strFromU8(styleFile);
  const borders = styles.match(/<borders count="(\d+)">([\s\S]*?)<\/borders>/);
  const cellFormats = styles.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  if (!borders || !cellFormats) throw new Error('The Excel workbook does not contain a supported style table.');
  const borderId = Number(borders[1]);
  const styleId = Number(cellFormats[1]);
  const border = '<border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border>';
  const borderBlock = `<borders count="${borderId + 1}">${borders[2]}${border}</borders>`;
  styles = styles.replace(borders[0], borderBlock);
  const formatBlock = `<cellXfs count="${styleId + 1}">${cellFormats[2]}<xf numFmtId="0" fontId="0" fillId="0" borderId="${borderId}" xfId="0" applyBorder="1"/></cellXfs>`;
  styles = styles.replace(cellFormats[0], formatBlock);

  const worksheet = strFromU8(worksheetFile)
    .replace(/<c(?=[\s>])/g, `<c s="${styleId}"`);
  return zipSync({
    ...files,
    'xl/styles.xml': strToU8(styles),
    'xl/worksheets/sheet1.xml': strToU8(worksheet),
  });
}

export default function AcademicExamSummaryActions({
  tableId,
  fileName,
}: {
  tableId: string;
  fileName: string;
}) {
  const [error, setError] = useState('');

  function downloadCsv() {
    const table = document.getElementById(tableId);
    if (!(table instanceof HTMLTableElement)) {
      setError('The exam results table could not be found. Refresh the page and try again.');
      return;
    }

    const rows = getTableRows(table).map((row) =>
      row.map((value) => `"${value.replaceAll('"', '""')}"`).join(','));
    const csv = `\uFEFF${rows.join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFileName = fileName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exam-results-summary';
    link.href = url;
    link.download = `${safeFileName}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setError('');
  }

  async function downloadExcel() {
    const table = document.getElementById(tableId);
    if (!(table instanceof HTMLTableElement)) {
      setError('The exam results table could not be found. Refresh the page and try again.');
      return;
    }

    try {
      const XLSX = await import('@e965/xlsx');
      const worksheet = XLSX.utils.aoa_to_sheet(getTableRows(table));
      const range = worksheet['!ref'] ? XLSX.utils.decode_range(worksheet['!ref']) : null;
      if (!range) throw new Error('The exam results table is empty.');
      for (let row = range.s.r; row <= range.e.r; row += 1) {
        for (let column = range.s.c; column <= range.e.c; column += 1) {
          const address = XLSX.utils.encode_cell({ r: row, c: column });
          if (!worksheet[address]) worksheet[address] = { t: 's', v: '' };
        }
      }

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Merit List');
      const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const borderedWorkbook = await addBlackBorders(new Uint8Array(data));
      const blob = new Blob([borderedWorkbook], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeFileName = fileName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exam-results-summary';
      link.href = url;
      link.download = `${safeFileName}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError('');
    } catch (error) {
      setError(error instanceof Error
        ? `Could not create the bordered Excel file: ${error.message}`
        : 'Could not create the bordered Excel file.');
    }
  }

  return (
    <div className="academic-exam-summary__actions flex flex-wrap justify-end gap-3 print:hidden">
      <button type="button" onClick={() => window.print()} className="rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white">
        Print list
      </button>
      <button type="button" onClick={downloadCsv} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy hover:bg-slate-50">
        Download CSV
      </button>
      <button type="button" onClick={() => void downloadExcel()} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-navy hover:bg-slate-50">
        Download bordered Excel
      </button>
      <p className="w-full text-right text-xs text-slate-500">Excel and Print / Save as PDF retain the black borders; CSV is plain data.</p>
      {error && <p role="alert" className="w-full text-right text-sm text-rose-700">{error}</p>}
    </div>
  );
}
