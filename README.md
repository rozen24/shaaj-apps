# Shaaj Mobile App

A comprehensive Expo/React Native mobile application for the Shaaj e-commerce platform with full feature parity for Admin and Employee portals.

## 📱 Features

### Admin Portal
- **Dashboard** with real-time KPI metrics and trend indicators
- **Product Management** - Create, edit, delete products with image uploads
- **Category Management** - Organize products into categories with images
- **Client Management** - Manage all clients, assign employees, schedule visits
- **Employee Management** - Create, edit employees, view locations, reset passwords
- **Order Management** - View all orders, update statuses, process fulfillments

### Employee Portal
- **Location Sharing** with reverse geocoding (displays place names)
- **Client Management** - View assigned clients, filter by visit status
- **Visit Scheduling** - Schedule visits with date/time slots
- **Visit Completion** - Mark visits as completed or incomplete
- **Order Tracking** - View assigned orders and update statuses
- **Profile Management** - Update profile and change password

## 📚 Documentation

- **[MOBILE_FEATURES.md](./MOBILE_FEATURES.md)** - Complete feature list with technical details
- **[MOBILE_SETUP.md](./MOBILE_SETUP.md)** - Installation, testing, and deployment guide

## Getting Started

```bash
npm install
npm run start
```

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run start

# Press 'i' for iOS, 'a' for Android, or scan QR code with Expo Go
```

## 🛠 Tech Stack

- **Framework**: Expo SDK 58.1.4
- **Language**: TypeScript
- **Routing**: Expo Router (file-based)
- **State**: React Context API
- **Location**: expo-location with OpenStreetMap Nominatim
- **Images**: expo-image-picker with FormData uploads
- **UI**: React Native components with custom design system

### API configuration

- Set `EXPO_PUBLIC_API_URL` in an `.env` file (e.g., `EXPO_PUBLIC_API_URL=http://192.168.1.10:4000`) when targeting a remote backend.
- Optional: override the port via `EXPO_PUBLIC_API_PORT` (defaults to `4000`).
- When no env vars are supplied the app will try to infer the host shown in the Metro bundler URL and gracefully fall back to `10.0.2.2` (Android emulator) or `127.0.0.1`.
