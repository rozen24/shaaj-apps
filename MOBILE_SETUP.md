# Shaaj Mobile App - Installation & Setup Guide

## 📋 Prerequisites

- Node.js 18+ and npm/yarn
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (Mac) or Android Emulator
- Physical device for testing (recommended for location features)
- Backend server running on `localhost:4000` or configured API URL

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd apps
npm install
```

This installs Expo SDK 58.1.4 and its compatible React Native and Expo modules.

### 2. Configure Environment

The app auto-detects your development server. For custom configuration, create `.env`:

```env
EXPO_PUBLIC_API_URL=http://YOUR_IP:4000
EXPO_PUBLIC_API_PORT=4000
```

**Android Emulator**: The app automatically rewrites `localhost` to `10.0.2.2`

**Physical Device**: Use your computer's local IP address (e.g., `http://192.168.1.100:4000`)

For Expo Web on port `19000`, the API permits `http://localhost:19000` and `http://127.0.0.1:19000` as development origins when `API_ALLOWED_ORIGINS` is configured. Restart the API after changing its environment or source.

### 3. Start the Development Server

```bash
npm run start
```

This opens the Expo DevTools. Choose your platform:
- Press `i` for iOS Simulator
- Press `a` for Android Emulator
- Scan QR code with Expo Go app on your phone

## 📱 Testing on Physical Devices

### iOS (iPhone/iPad)

1. Install **Expo Go** from App Store
2. Open Camera app and scan QR code from terminal
3. App will open in Expo Go

**Location Permissions**: Grant permission when prompted for location sharing

### Android

1. Install **Expo Go** from Play Store
2. Open Expo Go app and scan QR code from terminal
3. App will load

**Location Permissions**: Grant permission when prompted for location sharing

## 🔧 Feature Testing Checklist

### Admin Features

#### Dashboard
- [ ] KPIs display with trend indicators
- [ ] Quick action buttons navigate correctly
- [ ] Recent orders and products load
- [ ] Pull-to-refresh updates data
- [ ] Profile menu works

#### Categories
- [ ] Category list displays with images
- [ ] Create category with image upload works
- [ ] Edit category updates successfully
- [ ] Delete category removes from list
- [ ] Product count shows correctly
- [ ] Image picker opens and allows selection
- [ ] Image preview shows before upload

#### Clients
- [ ] Client list displays all clients
- [ ] Create client form validates required fields
- [ ] Assigned employee dropdown populates
- [ ] Edit client updates successfully
- [ ] Delete client removes from list
- [ ] Pull-to-refresh works

#### Products
- [ ] Product list shows with images
- [ ] Create product with all fields works
- [ ] Image upload successful
- [ ] Edit product updates correctly
- [ ] Delete product removes from catalog
- [ ] Sizes and highlights save as arrays

#### Employees
- [ ] Employee list displays with status
- [ ] Create employee form works
- [ ] Edit employee updates successfully
- [ ] Status changes apply
- [ ] Password reset works
- [ ] Location history displays

#### Orders
- [ ] Order list shows all orders
- [ ] Order details display correctly
- [ ] Status update changes order state
- [ ] Customer information shows
- [ ] Order items list correctly

### Employee Features

#### Dashboard
- [ ] Location sharing button appears
- [ ] GPS permission request shows
- [ ] Location capture works
- [ ] Place name displays after geocoding
- [ ] "Location sent: [Place Name]" message shows
- [ ] Orders list displays
- [ ] Order status update works
- [ ] Quick actions navigate correctly

#### My Clients
- [ ] Client list shows assigned clients only
- [ ] Filter tabs work (All, Today, Completed, Incomplete)
- [ ] Client cards show correct information
- [ ] Status icons display correctly
- [ ] Next visit info shows when scheduled
- [ ] Add client button opens form
- [ ] Pull-to-refresh works

#### Client Detail
- [ ] Client information displays
- [ ] Visit history shows chronologically
- [ ] Schedule visit button opens modal
- [ ] Visit form validates fields
- [ ] Visit status badges color-coded
- [ ] Mark complete/incomplete buttons work
- [ ] Next visit info displays
- [ ] Edit client button works
- [ ] Delete client confirmation shows

#### Add Client
- [ ] Form fields validate required inputs
- [ ] Client auto-assigns to current employee
- [ ] Save creates client successfully
- [ ] Validation errors display inline
- [ ] Cancel returns to list

## 🐛 Troubleshooting

### Common Issues

#### "Network request failed"
- **Cause**: Backend server not running or wrong API URL
- **Fix**: Start backend server (`cd backend && npm run dev`)
- **Android Fix**: Use `10.0.2.2` instead of `localhost`

#### "Cannot connect to Expo DevTools"
- **Cause**: Firewall blocking connection
- **Fix**: Allow Node.js through firewall
- **Alternative**: Use tunnel mode (`expo start --tunnel`)

#### "Unable to resolve manifest assets" or "Failed to download remote update"
- **Fix**: Run `npm run start:offline` to skip Expo service requests and serve from the local Metro server.
- Keep the Android device and development computer on the same Wi-Fi network. If the device still cannot reach Metro, use tunnel mode (`npx expo start --tunnel`).

#### Images not uploading
- **Cause**: Missing media library permissions
- **Fix**: Grant permissions when prompted
- **iOS**: Settings → Expo Go → Photos → Allow
- **Android**: Settings → Apps → Expo Go → Permissions → Storage

#### Location not working
- **Cause**: Permission denied or GPS disabled
- **Fix**: Grant location permission
- **iOS**: Settings → Expo Go → Location → While Using
- **Android**: Settings → Apps → Expo Go → Permissions → Location
- **Also**: Enable location consent in employee profile

#### "Place name not found"
- **Cause**: Reverse geocoding API rate limit or network issue
- **Fix**: Wait a moment and try again
- **Note**: OpenStreetMap Nominatim has usage limits

#### Hot reload not working
- **Fix**: Shake device and tap "Reload"
- **Alternative**: Press `r` in terminal

### Platform-Specific Notes

#### iOS
- Simulator requires Xcode installed
- Camera picker won't work in simulator (use photos)
- Location works in simulator with simulated location

#### Android
- Emulator requires Android Studio
- Camera/gallery picker works in emulator
- Location requires play services in emulator

## 📊 Testing with Sample Data

### Admin Login
```
Email: admin@shaaj.com
Password: [Your admin password]
```

### Employee Login
```
Email: [employee email from database]
Password: [employee password]
```

### Test Workflow

1. **Admin adds category**:
   - Dashboard → Categories → Add
   - Enter name, description, pick image
   - Verify appears in list

2. **Admin adds product**:
   - Dashboard → Products → Add
   - Fill all fields, select category, pick image
   - Verify appears in catalog

3. **Admin creates client**:
   - Dashboard → Clients → Add
   - Fill details, assign employee
   - Schedule first visit
   - Verify client created

4. **Employee views client**:
   - Login as employee
   - My Clients → Select client
   - View visit details
   - Mark visit as completed

5. **Employee shares location**:
   - Dashboard → Send Location
   - Grant GPS permission
   - Wait for place name
   - Verify "Location sent: [Place]"

## 🔄 Build for Production

### Development Build

```bash
# iOS
eas build --platform ios --profile development

# Android
eas build --platform android --profile development
```

### Production Build

```bash
# iOS (requires Apple Developer account)
eas build --platform ios --profile production

# Android
eas build --platform android --profile production
```

### Configure EAS

1. Install EAS CLI: `npm install -g eas-cli`
2. Login: `eas login`
3. Configure: `eas build:configure`
4. Update `eas.json` with build profiles

## 📱 App Distribution

### TestFlight (iOS)
1. Build with production profile
2. Upload to App Store Connect
3. Add internal/external testers
4. Distribute via TestFlight

### Google Play (Android)
1. Build with production profile
2. Create app in Play Console
3. Upload APK/AAB
4. Configure internal testing track
5. Invite testers

### Internal Distribution
1. Use development builds
2. Share build URL from EAS
3. Testers install via link
4. Requires device registration (iOS)

## 🔒 Security Notes

- API tokens stored in secure storage via `useAuth` hook
- Passwords never logged or displayed
- Image uploads validated server-side
- Location data encrypted in transit
- All API requests use HTTPS in production

## 📞 Support

If you encounter issues:
1. Check backend server logs
2. View Expo DevTools console
3. Check device permissions
4. Verify API URL configuration
5. Review network connectivity

## ✅ Pre-Launch Checklist

- [ ] All features tested on iOS
- [ ] All features tested on Android
- [ ] Image uploads work
- [ ] Location sharing works with place names
- [ ] Forms validate correctly
- [ ] Error messages are user-friendly
- [ ] Loading states show appropriately
- [ ] Pull-to-refresh works on all lists
- [ ] Navigation flows correctly
- [ ] Backend API accessible
- [ ] Production API URL configured
- [ ] App icons added
- [ ] Splash screen configured
- [ ] Privacy policy included
- [ ] Location usage description set

---

**🎉 You're ready to test the Shaaj mobile app with all admin and employee features!**
