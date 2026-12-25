/**
 * XML 1.0 안전 이스케이프 및 금지 제어문자 제거
 */
export function escapeXml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value)
    // Remove illegal XML 1.0 control characters except TAB(0x09), LF(0x0A), CR(0x0D)
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').trim() || 'plc_document';
}
