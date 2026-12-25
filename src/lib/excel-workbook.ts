export async function readFirstExcelSheetRows(buffer: ArrayBuffer, extension: 'xls' | 'xlsx'): Promise<unknown[][]> {
  if (extension === 'xlsx') assertSafeWorkbookSize(buffer);
  const XLSX = await import('@e965/xlsx');
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellFormula: false,
    cellHTML: false,
    sheetRows: 502,
  });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error('The workbook does not contain a worksheet.');
  return XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheetName], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: false,
  });
}

function assertSafeWorkbookSize(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const minimum = Math.max(0, bytes.length - 65557);
  let endOffset = -1;
  for (let offset = bytes.length - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) throw new Error('The workbook is not a valid .xlsx ZIP archive.');
  const entryCount = view.getUint16(endOffset + 10, true);
  let centralOffset = view.getUint32(endOffset + 16, true);
  if (entryCount > 100 || centralOffset >= bytes.length) throw new Error('The workbook contains too many files or has invalid ZIP metadata.');
  let expandedSize = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(centralOffset, true) !== 0x02014b50) throw new Error('The workbook contains invalid ZIP entries.');
    const flags = view.getUint16(centralOffset + 8, true);
    if (flags & 1) throw new Error('Encrypted workbooks are not supported.');
    expandedSize += view.getUint32(centralOffset + 24, true);
    const nameLength = view.getUint16(centralOffset + 28, true);
    const extraLength = view.getUint16(centralOffset + 30, true);
    const commentLength = view.getUint16(centralOffset + 32, true);
    centralOffset += 46 + nameLength + extraLength + commentLength;
    if (expandedSize > 30 * 1024 * 1024 || centralOffset > bytes.length) {
      throw new Error('The expanded workbook exceeds the 30 MB safety limit.');
    }
  }
}
