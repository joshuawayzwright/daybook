# Daybook

Notes, tasks, calendar and clock in one free app. It works offline, installs on your phone or computer, and keeps everything on your device: no account, no server, no tracking.

**[Open the app](https://joshuawayzwright.github.io/daybook/)**

| Calendar | Tasks |
|---|---|
| ![Month view with a repeating weekday event](docs/calendar.png) | ![Task list with subtasks and due dates](docs/tasks.png) |

| Notes (phone, dark mode) | Clock (phone, dark mode) |
|---|---|
| ![Pinned colour note with a label](docs/notes-mobile.png) | ![Alarm list with a snoozed alarm](docs/clock-mobile.png) |

## What it does

### Notes
- Text notes and checklists, and you can switch a note between the two
- Nine colours, labels, pinning, archive, and a Trash that empties itself after 7 days
- Search across titles, text, checklist items and labels
- Grid or list layout
- Reminders on a note
- Undo after archiving or deleting

### Tasks
- Several lists. Create, rename or delete them
- Due dates, details, stars and subtasks
- Sort by your own order (move up and down), by date, or starred first
- A completed section, with "Delete all completed"
- A badge on the Tasks tab for tasks due today or overdue

### Calendar
- Month, week and schedule (next 60 days) views
- Timed or all-day events, with colours, location and notes
- Repeats: daily, weekdays, weekly, monthly or yearly, with an optional end date. Monthly on the 31st skips shorter months, and 29 February repeats only in leap years
- Delete a single repeat or the whole series
- Tasks with due dates appear on the calendar
- Export to `.ics` to open in any other calendar app
- Keyboard: arrow keys move between days, and Enter adds an event

### Clock
- **Alarms:** ring once or on chosen weekdays, with labels, snooze for 10 minutes, and "rings in" countdowns
- **World clock:** add any city and see its time and how far ahead or behind it is
- **Timer:** quick presets and +1 minute. It survives a reload
- **Stopwatch:** laps, with the fastest and slowest laps marked

### Everywhere
- Installable (PWA) and works offline
- Light and dark mode, 12 or 24-hour time, and a choice of Monday or Sunday as the first day of the week
- **Backups:** export everything to a `.json` file and import it again, on this device or another
- Open tabs stay in sync with each other

## Limits

- **Alarms, timers and reminders ring only while Daybook is open.** Browsers don't let a web app wake a sleeping phone. Keep the tab or installed app open, or use your phone's built-in alarm for anything you can't miss. If an alarm time passes while Daybook is closed, you'll see a "missed alarm" message next time you open it.
- **Your data lives in this browser on this device.** It doesn't sync between devices. Use Export backup and Import backup to move it. Clearing your browser's site data deletes it.
- Public holidays aren't built in.

## Privacy

Everything runs and is stored in your browser. Daybook has no server, accounts, cookies, analytics or tracking, and it never sends your data anywhere. A strict Content Security Policy blocks the page from loading anything from other sites. Notifications, if you allow them, are shown by your own browser.

## Run it yourself

No build step and no dependencies.

```bash
git clone https://github.com/joshuawayzwright/daybook.git
cd daybook
python3 -m http.server 8080   # then open http://localhost:8080
```

It needs to be served over `http://localhost` or `https://`, because JavaScript modules and the service worker don't work from `file://`.

## Tests

```bash
npm test      # or: node --test "tests/*.test.js"
```

The unit tests cover the logic in `js/core.js`: dates, repeating events, `.ics` export, task sorting and moving, note filtering, Trash, alarm scheduling, durations, time zones and backup import validation. CI runs them in three time zones.

## Files

| File | What it does |
|---|---|
| `index.html` | The page shell |
| `js/core.js` | All logic as pure functions (tested) |
| `js/store.js` | Saving to this browser, and syncing open tabs |
| `js/dom.js` | Safe DOM helpers, icons, dialogs and toasts |
| `js/views/*.js` | Notes, Tasks, Calendar and Clock screens |
| `js/app.js` | Navigation, settings, backups, and the loop that rings alarms and timers |
| `sw.js`, `manifest.webmanifest` | Offline support and installing |
| `style.css` | Styles, light and dark mode, phone and desktop layouts |

## Licence

[MIT](LICENSE). Made by [Joshua Wright](https://github.com/joshuawayzwright) for [The Solo Service Provider](https://thesoloserviceprovider.com.au/).

Daybook is an independent app. It isn't affiliated with or endorsed by Google or any other company.
