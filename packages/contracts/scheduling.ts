import { Temporal } from '@js-temporal/polyfill'

export function scheduleInstant(local: string, zone: string, disambiguation: 'reject' | 'earlier' | 'later' = 'reject') {
  const wallTime = Temporal.PlainDateTime.from(local)
  const zoned = wallTime.toZonedDateTime(zone, { disambiguation })
  if (!zoned.toPlainDateTime().equals(wallTime)) throw new RangeError('This local time does not exist')
  return zoned.toInstant().toString()
}
