# SmartCrop Guard - QR Code & Launcher Guide

## 🎯 Overview

SmartCrop Guard now includes:
1. **QR Code in Profile** - Generate and share QR codes to access the app
2. **Quick Launch Files** - Multiple ways to start the app with one click

---

## 📱 QR Code Feature

### How to Use:

1. **Open the App** - Start SmartCrop Guard normally
2. **Click Profile Button** - Click the "👤 Profile" button in the top-right corner
3. **Generate QR Code** - Click "📱 Generate QR Code"
4. **Scan or Share** - 
   - Scan with any QR code reader on your phone
   - Download the QR code image to share with others
   - Share the QR image on social media or via messaging apps

### What Does the QR Code Do?

When scanned, the QR code directs users to:
```
http://localhost:3000
```

This opens the SmartCrop Guard application. The QR code is perfect for:
- Sharing access with team members
- Quick mobile access without typing the URL
- Professional presentations
- Documentation and guides

---

## 🚀 Quick Launch Methods

### Method 1: Double-Click Start (Easiest)

**For Windows Desktop Shortcut:**

1. **First Time Setup:**
   - Right-click on `Create-Shortcut.vbs` and select "Run with CScript"
   - Or run: `Create-Shortcut.ps1` in PowerShell

2. **After Setup:**
   - Double-click "SmartCrop Guard" shortcut on your Desktop
   - The app launches automatically with both backend and frontend

### Method 2: CMD Batch File

Double-click: `start-app.cmd`

**Features:**
- Automatically checks for Node.js
- Starts backend server
- Starts frontend development server
- Opens app in your default browser
- Color-coded output for easy reading

### Method 3: BAT Batch File

Double-click: `start-app.bat`

**Features:**
- Similar to .cmd file
- Checks and installs dependencies if needed
- Configures npm modules automatically
- Creates two terminal windows (one for backend, one for frontend)

### Method 4: Manual Terminal

```bash
# From project root
npm install              # First time only
npm start               # Terminal 1 - Backend server
```

```bash
# From frontend folder in another terminal
npm install             # First time only
npm run dev            # Terminal 2 - Frontend dev server
```

Then open: `http://localhost:5173`

---

## 📋 File Descriptions

| File | Purpose |
|------|---------|
| `start-app.cmd` | Windows command script - Quick launcher |
| `start-app.bat` | Windows batch script - Alternative launcher |
| `Create-Shortcut.ps1` | PowerShell script - Creates desktop shortcut |
| `Create-Shortcut.vbs` | VBScript - Creates shortcut (no PowerShell needed) |

---

## 🔧 Server Details

When the app launches, two servers start:

| Service | URL | Port |
|---------|-----|------|
| Frontend (Vite) | http://localhost:5173 | 5173 |
| Backend (Node) | http://localhost:3000 | 3000 |
| QR Code Points To | http://localhost:3000 | 3000 |

**Note:** The QR code points to the backend URL, which serves the static frontend files.

---

## ✅ Troubleshooting

### "Node.js is not installed"
- Download from: https://nodejs.org/
- Restart your computer after installation
- Try again

### "npm not found"
- Make sure Node.js is fully installed
- Add Node.js to your system PATH (Windows does this automatically)
- Open a new terminal/command prompt

### "Port already in use"
- Check if another instance is running:
  ```bash
  tasklist | find "node"
  ```
- Kill the process or use a different port

### QR Code not scanning
- Make sure your phone's camera app can read QR codes
- Try downloading the QR code image and opening it in a QR scanner app
- Ensure you're on the same network (for localhost access)

### Can't create shortcut
- Try the VBS version: `Create-Shortcut.vbs`
- Or use method 2 (CMD) or method 3 (BAT) directly
- Manually create the shortcut pointing to `start-app.cmd`

---

## 🎨 Features Added

### Frontend Updates:
- ✅ New Profile component with modal dialog
- ✅ QR code generation using `qrcode.react` library
- ✅ Download QR code as PNG image
- ✅ Profile button in dashboard header
- ✅ Beautiful animated profile modal with Tailwind CSS

### Dependencies Added:
```json
{
  "qrcode.react": "^1.0.1",
  "html5-qrcode": "^2.3.0"
}
```

Run `npm install` in the frontend folder to get these packages.

---

## 🌐 Network Access

### Local Only (Default):
QR code points to `http://localhost:3000` - only accessible from the same computer

### For Network Access:
To make the app accessible from other computers:

1. Find your computer's IP address:
   ```bash
   ipconfig  # Windows
   ifconfig  # Mac/Linux
   ```

2. Update the QR URL to use your IP instead of localhost
3. Edit [Profile.jsx](frontend/src/components/Profile.jsx) line 10:
   ```javascript
   const qrCodeUrl = `http://YOUR_IP_ADDRESS:3000`
   ```

---

## 📞 Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the main [README.md](README.md)
3. Check [SETUP.md](SETUP.md) for detailed setup instructions

---

**Enjoy using SmartCrop Guard! 🌾🤖**
