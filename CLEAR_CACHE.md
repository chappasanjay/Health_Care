# How to Clear Cache and See Updates

If you're not seeing the latest changes, follow these steps:

## Method 1: Hard Refresh (Easiest)
- **Windows/Linux**: Press `Ctrl + Shift + R` or `Ctrl + F5`
- **Mac**: Press `Cmd + Shift + R`

## Method 2: Clear Browser Cache
1. Open Developer Tools (F12)
2. Right-click on the refresh button
3. Select "Empty Cache and Hard Reload"

## Method 3: Clear Service Worker Cache
1. Open Developer Tools (F12)
2. Go to "Application" tab
3. Click "Service Workers" in the left sidebar
4. Click "Unregister" next to the service worker
5. Go to "Storage" → "Clear site data"
6. Refresh the page

## Method 4: Disable Cache (For Development)
1. Open Developer Tools (F12)
2. Go to "Network" tab
3. Check "Disable cache"
4. Keep DevTools open while testing

## What Changed:
- ✅ Removed "Notes" field
- ✅ Changed "Name" to "Medicine Name"
- ✅ Added AM/PM dropdown with clear styling
- ✅ Improved time slot visibility

After clearing cache, you should see:
- Medicine Name field (instead of Name)
- No Notes field
- Time slots with visible AM/PM dropdown (blue border, bold text)

