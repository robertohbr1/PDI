export interface IcsEventInput {
  uid: string;
  title: string;
  description: string;
  startIso: string;
  durationMinutes: number;
  organizerName: string;
  attendeeName: string;
}

function formatIcsUtcTimestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
}

/**
 * Gera um arquivo iCalendar (.ics) RFC 5545 para importar sessões 1:1 ou de mentoria
 * no Google Calendar, Outlook ou Apple Calendar.
 */
export function generateIcsCalendarEvent(input: IcsEventInput): string {
  const parsedStart = new Date(input.startIso);
  const startDate = Number.isNaN(parsedStart.getTime()) ? new Date() : parsedStart;
  const endDate = new Date(startDate.getTime() + Math.max(15, input.durationMinutes) * 60_000);
  const nowStamp = formatIcsUtcTimestamp(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PDI Hub//Desenvolvimento Individual//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}@pdihub.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatIcsUtcTimestamp(startDate)}`,
    `DTEND:${formatIcsUtcTimestamp(endDate)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(`${input.description}\nOrganizador: ${input.organizerName}\nParticipante: ${input.attendeeName}`)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}
