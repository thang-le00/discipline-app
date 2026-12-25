// reminders.js — turns the tasks with "Remind me" into a calendar file (.ics).
//
// You add the file to your calendar once (on the iPhone: tap it → "Add all"), and the
// calendar then sends the notifications. The calendar can't see what you ticked in the
// app, so the reminders come either way; that's why they say "not done yet?".
//
//  - a task with a deadline: an event at the deadline, with alerts 2 h and 30 min before
//  - a task without one: an event at the time you chose, with an alert right then
//  - daily tasks repeat every day; weekly ones on the last day of the week (Sunday),
//    every-2-weeks ones on the last day of their 2 weeks
// Every event has a fixed id (from the task), so adding the file again updates the events,
// and tasks you deleted or turned the reminder off for are cancelled.

import { todayKey, addDays, weekStart, periodEnd, PERIOD_DAYS } from './store.js';

export const DEADLINE_ALERTS = [120, 30]; // minutes before the deadline

const ymd = day => day.replaceAll('-', '');
const hm = time => time.replace(':', '') + '00';
const text = s => s.replace(/[\\,;]/g, c => '\\' + c).replace(/\n/g, '\\n'); // calendar files need these escaped
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

export const remindsOf = t => !t.archivedDay && t.remind && (t.deadline || t.remindAt);
export const reminderTasks = s => s.tasks.filter(remindsOf);

// The first day it goes off and how it repeats.
function rhythm(t, today) {
  if (t.freq === 'daily') return { start: today, rule: 'FREQ=DAILY' };
  if (t.freq === 'biweekly') return { start: periodEnd(t, today), rule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=SU' };
  return { start: addDays(weekStart(today), (PERIOD_DAYS.weekly || 7) - 1), rule: 'FREQ=WEEKLY;BYDAY=SU' };
}

function event(t, s, today, now) {
  const cat = s.categories.find(c => c.id === t.categoryId);
  const time = t.deadline || t.remindAt;
  const { start, rule } = rhythm(t, today);
  const often = t.freq === 'daily' ? '' : t.freq === 'weekly' ? ` (${t.target}× this week)` : ' (this 2 weeks)';
  const lines = [
    'BEGIN:VEVENT',
    `UID:${t.id}@discipline-app`,
    `DTSTAMP:${now}`,
    `SEQUENCE:${Math.floor(Date.now() / 1000)}`,
    `DTSTART:${ymd(start)}T${hm(time)}`, // no time zone = your phone's local time
    'DURATION:PT15M',
    `RRULE:${rule}`,
    `SUMMARY:${text(`${cat?.emoji || '✅'} ${t.title}${t.deadline ? ` · by ${t.deadline}` : ''}${often}`)}`,
    `DESCRIPTION:${text('Not done yet? Do it and tick it in Discipline.')}`,
  ];
  const alerts = t.deadline ? DEADLINE_ALERTS : [0];
  for (const min of alerts) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY',
      `DESCRIPTION:${text(min ? `${t.title}: ${min >= 60 ? `${min / 60} h` : `${min} min`} left` : `${t.title}: not done yet?`)}`,
      `TRIGGER:${min ? `-PT${min}M` : 'PT0M'}`, 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines;
}

// Tasks that had a reminder before but are deleted now / switched off: cancel their events.
function cancelled(t, now) {
  return ['BEGIN:VEVENT', `UID:${t.id}@discipline-app`, `DTSTAMP:${now}`, `SEQUENCE:${Math.floor(Date.now() / 1000)}`,
    `DTSTART:${ymd(t.archivedDay || todayKey())}T120000`, 'DURATION:PT15M', 'STATUS:CANCELLED',
    `SUMMARY:${text(t.title)}`, 'END:VEVENT'];
}

export function buildICS(s) {
  const today = todayKey(), now = stamp();
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Discipline//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const t of s.tasks) {
    if (remindsOf(t)) lines.push(...event(t, s, today, now));
    else if (t.remindedBefore) lines.push(...cancelled(t, now));
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
