import type { Task } from '../types'
import { shiftDay } from './format'

const zone = 'Europe/Istanbul'
const compactDay = (date: string) => date.replaceAll('-', '')
const description = (task: Task) => [task.notlar, task.musteri?.ad_soyad].filter(Boolean).join('\n')

function eventDates(task: Task) {
  if (!task.saat) return [compactDay(task.tarih), compactDay(shiftDay(task.tarih, 1))]
  const start = task.tarih + 'T' + task.saat.slice(0, 8)
  const end = new Date(Date.parse(start + 'Z') + 30 * 60_000).toISOString().slice(0, 19)
  return [start, end].map(value => value.replace(/[-:]/g, '').padEnd(15, '0'))
}

function escapeText(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&')
}

function foldLine(line: string) {
  const encoder = new TextEncoder()
  let bytes = 0
  let folded = ''
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      folded += '\r\n '
      bytes = 1
    }
    folded += character
    bytes += size
  }
  return folded
}

export function taskIcs(task: Task, now = new Date()) {
  const [start, end] = eventDates(task)
  const parameter = task.saat ? ';TZID=' + zone : ';VALUE=DATE'
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kolay Tapu//Gorevler//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', 'TZID:' + zone, 'BEGIN:STANDARD', 'DTSTART:20160907T000000',
    'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0300', 'TZNAME:TRT', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', 'UID:' + task.id + '@kolaytapu',
    'DTSTAMP:' + now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'),
    'SUMMARY:' + escapeText(task.baslik), 'DESCRIPTION:' + escapeText(description(task)),
    'DTSTART' + parameter + ':' + start, 'DTEND' + parameter + ':' + end,
    ...(task.hatirlatma_aktif ? ['BEGIN:VALARM', 'ACTION:DISPLAY',
      'TRIGGER:' + (task.hatirlat_dk ? '-PT' + task.hatirlat_dk + 'M' : 'PT0M'),
      'DESCRIPTION:' + escapeText(task.baslik), 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldLine).join('\r\n')
}

export function googleTaskUrl(task: Task) {
  const params = new URLSearchParams({
    action: 'TEMPLATE', text: task.baslik, details: description(task), dates: eventDates(task).join('/'), ctz: zone,
  })
  return 'https://calendar.google.com/calendar/render?' + params
}

export function taskCalendarLink(signedUrl: string, device: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>) {
  const ios = /iPhone|iPad|iPod/i.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1)
  return { href: ios ? 'x-safari-' + signedUrl : signedUrl, ios }
}
