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
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kolay Tapu//Gorevler//TR', 'CALSCALE:GREGORIAN',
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

export function openTaskCalendar(task: Task) {
  const url = URL.createObjectURL(new Blob([taskIcs(task)], { type: 'text/calendar;charset=utf-8' }))
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) {
    const standalone = matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    if (standalone) {
      const tab = window.open(url, '_blank')
      if (tab) tab.opener = null
      else window.location.href = url
    } else window.location.href = url
  } else {
    const link = document.createElement('a')
    link.href = url
    link.download = 'KolayTapu_Gorev.ics'
    document.body.append(link)
    link.click()
    link.remove()
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function googleTaskUrl(task: Task) {
  const params = new URLSearchParams({
    action: 'TEMPLATE', text: task.baslik, details: description(task), dates: eventDates(task).join('/'), ctz: zone,
  })
  return 'https://calendar.google.com/calendar/render?' + params
}
