/**
 * Formata uma data civil ISO (`YYYY-MM-DD`, ou prefixo ISO antes de `T`/espaço)
 * diretamente para `DD/MM/YYYY`, sem criar `Date` nem aplicar conversão de fuso horário.
 *
 * Evita o deslocamento de -1 dia observado em fusos negativos (ex.: America/Sao_Paulo -03:00)
 * quando `new Date('1990-01-01')` é interpretado como meia-noite UTC.
 */
export function formatCivilDatePtBr(dateStr?: string | null, fallback = 'Não informada'): string {
  if (!dateStr) return fallback;

  const trimmed = dateStr.trim();
  if (!trimmed) return fallback;

  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
  if (!match) return dateStr;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1) return dateStr;

  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1];

  if (day > daysInMonth) return dateStr;

  return `${match[3]}/${match[2]}/${match[1]}`;
}
