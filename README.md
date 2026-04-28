# Smart Medicine Reminder - Web App

A complete offline-first web application for managing medicine reminders with notifications and voice alerts.

## Features

- ✅ Add medicines with name, dosage, notes, date range, and multiple daily time slots
- ✅ Today view showing all scheduled doses with status (Pending/Taken/Snoozed/Skipped/Missed)
- ✅ Weekly adherence tracking with percentage per day
- ✅ Browser notifications when it's time to take medicine
- ✅ Text-to-Speech voice alerts (optional per medicine)
- ✅ Auto-mark as Missed after 45 minutes if no action taken
- ✅ Offline-first: works without internet using IndexedDB
- ✅ PWA-ready with service worker caching

## How to Run

### Option 1: Using Python (Recommended)
```bash
# Python 3
python -m http.server 8000

# Then open: http://localhost:8000
```

### Option 2: Using Node.js
```bash
# Install http-server globally
npm install -g http-server

# Run
http-server -p 8000

# Then open: http://localhost:8000
```

### Option 3: Using VS Code
1. Install "Live Server" extension
2. Right-click on `index.html`
3. Select "Open with Live Server"

**Important:** You must use a local server (not just opening the HTML file directly) because:
- Service workers require HTTPS or localhost
- IndexedDB works better with proper origin

## First Time Setup

1. Open the app in your browser
2. Click "Enable Notifications" button and allow notifications
3. Add your first medicine:
   - Enter name (e.g., "Amoxicillin")
   - Enter dosage (e.g., "500mg")
   - Set start date (today or future)
   - Enter times (e.g., "09:00,21:00")
   - Check "Voice alert" if you want TTS
   - Click "Save"

## Demo Script

1. **Add Medicine**: Add a medicine with a time 1-2 minutes from now for quick testing
2. **Wait for Reminder**: Keep the tab open, notification will appear at scheduled time
3. **Test Actions**: Click "Taken", "Snooze", or "Skip" buttons
4. **Test Auto-Miss**: For testing, you can modify the 45-minute delay in `app.js` (line with `45 * 60 * 1000`) to 2 minutes
5. **View Weekly**: Check the Weekly Adherence section to see your progress

## File Structure

```
├── index.html          # Main HTML structure
├── styles.css          # All styling
├── app.js              # Main application logic
├── db.js               # IndexedDB helper functions
├── sw.js               # Service worker for offline caching
├── manifest.webmanifest # PWA manifest
└── README.md           # This file
```

## Browser Compatibility

- ✅ Chrome/Edge (recommended)
- ✅ Firefox
- ✅ Safari (iOS 14.5+)
- ⚠️ Notifications require user permission
- ⚠️ Service Worker requires HTTPS or localhost

## Limitations

- **Background Execution**: Reminders only work when the browser tab is open. Web browsers cannot run timers in the background like native apps.
- **No Push Notifications**: Without a server, we can't send push notifications when the browser is closed.
- **Best for Demo**: Keep the tab open during demonstrations for reliable reminder triggers.

## Testing Auto-Miss Feature

To test the 45-minute auto-miss feature quickly, modify `app.js`:

Find this line:
```javascript
setTimeout(() => autoMiss(doseId), 45 * 60 * 1000);
```

Change to (for 2-minute testing):
```javascript
setTimeout(() => autoMiss(doseId), 2 * 60 * 1000);
```

## Data Storage

All data is stored locally in IndexedDB:
- Database name: `smart_meds`
- Stores: `meds` and `doses`
- No data is sent to any server
- Data persists even after closing the browser

## Troubleshooting

- **Notifications not working**: Make sure you clicked "Enable Notifications" and granted permission
- **Service worker not registering**: Make sure you're using a local server (not file://)
- **Reminders not triggering**: Keep the browser tab open and active
- **Data not persisting**: Check browser console for IndexedDB errors

## Next Steps (Optional Enhancements)

- Add edit/delete medicine functionality
- Add pill stock tracking with low count alerts
- Add caregiver summary/daily digest
- Add multilingual support
- Add data export/import
- Add reminder sound customization

