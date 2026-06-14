# 📱 SmartCrop Guard - Phone Access Guide

## Your Network Details

- **Machine IP Address:** `192.168.100.8`
- **App URL:** `http://192.168.100.8:3000`
- **Network:** Make sure your phone is on the same WiFi network

## ✅ How to Access from Phone

### Method 1: Using QR Code (Easiest!)

1. **Start the app using:** `start-app-network.cmd` or `start-app-network.ps1`
   - This opens the app on `192.168.100.8:3000` instead of localhost
   
2. **Go to Settings** (⚙️ icon, top-right)
   
3. **Click "📱 Generate QR Code"**
   
4. **Scan with your phone camera** - it will automatically open the app!

### Method 2: Direct URL

1. **Make sure your phone is on the same WiFi as your computer**

2. **Open browser on phone and go to:** `http://192.168.100.8:3000`

3. **That's it!** The app will load on your phone

## 🚨 Common Issues & Fixes

### Issue: "Connection refused" or "Unable to reach server"

**Cause:** Your phone is not on the same WiFi network

**Fix:** 
- Check phone WiFi settings
- Make sure you're connected to the same network as the computer
- Look for your WiFi name in phone settings and connect

### Issue: "Cannot resolve 192.168.100.8"

**Cause:** The IP address may have changed

**Fix:** 
- Run this in Command Prompt/PowerShell to find your current IP:
  ```
  ipconfig | findstr IPv4
  ```
- Update the URL with the new IP address

### Issue: Server is not running

**Cause:** You started with `start-app.cmd` instead of `start-app-network.cmd`

**Fix:**
- Use `start-app-network.cmd` for phone access
- Or manually navigate to `http://192.168.100.8:3000` in your browser

## 🔧 How to Find Your IP Address

### Windows:

**Command Prompt:**
```
ipconfig | findstr IPv4
```

**PowerShell:**
```
Get-NetIPAddress -AddressFamily IPv4 | Where-Object InterfaceAlias -like "*Wi*"
```

### Updated URL:
- Replace `192.168.100.8` with your actual IP in the launcher scripts if needed

## 📝 Important Notes

- ✅ Your phone and computer **must be on the same WiFi network**
- ✅ The IP address `192.168.100.8` is specific to your network
- ✅ You can only access the app from phones on your network (more secure!)
- ✅ The QR code changes if you run the app from different devices

## 🎯 Step-by-Step Tutorial

### Desktop Setup:
```
1. Double-click: start-app-network.cmd
2. Wait for both terminals to open
3. Browser opens automatically (you may see localhost, that's OK)
4. You can navigate to 192.168.100.8:3000 manually
```

### Phone Access:
```
1. Open Settings (⚙️ button, top-right)
2. Click "📱 Generate QR Code"
3. Point phone camera at QR code
4. App opens automatically!
```

## 📞 Support

If you still have issues:

1. **Check IP:** Run `ipconfig | findstr IPv4` in Command Prompt
2. **Check WiFi:** Both devices must be on same network
3. **Restart:** Close terminals and try again
4. **Port Check:** Make sure port 3000 is not blocked
5. **Firewall:** Check if Windows Firewall is blocking Node.js

---

**Enjoy using SmartCrop Guard on your phone! 🌾✨**
