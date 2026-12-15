// Expo config. Secrets and per-environment ids come from .env (see .env.example).
const GOOGLE_IOS_URL_SCHEME = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME

module.exports = {
  expo: {
    name: 'PawMap',
    slug: 'pawmap',
    scheme: 'pawmap',
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    backgroundColor: '#fff8ef',
    ios: {
      bundleIdentifier: 'app.pawmap.mobile',
      supportsTablet: true,
      usesAppleSignIn: true,
      config: { usesNonExemptEncryption: false },
      infoPlist: {
        NSLocationWhenInUseUsageDescription:
          'PawMap uses your location to open the map where you are and to place your report. Exact spots are only shown to verified rescuers.',
        NSCameraUsageDescription: 'Take a photo of the animal for your report. Location data is removed from every photo before it is sent.',
        NSPhotoLibraryUsageDescription: 'Choose a photo of the animal for your report. Location data is removed before it is sent.',
      },
    },
    android: {
      package: 'app.pawmap.mobile',
      adaptiveIcon: {
        backgroundColor: '#fff8ef',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA', 'POST_NOTIFICATIONS'],
      intentFilters: [
        {
          // Receipt links shared from the web (https://pawmap.app/r/…) open in the app once the domain is verified.
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: 'pawmap.app', pathPrefix: '/r/' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    web: { favicon: './assets/favicon.png' },
    plugins: [
      'expo-router',
      'expo-status-bar',
      [
        'expo-font',
        {
          fonts: ['./assets/fonts/Caveat.ttf'],
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 200,
          backgroundColor: '#fff8ef',
          dark: { image: './assets/splash-icon.png', backgroundColor: '#011c21' },
        },
      ],
      GOOGLE_IOS_URL_SCHEME
        ? ['@react-native-google-signin/google-signin', { iosUrlScheme: GOOGLE_IOS_URL_SCHEME }]
        : '@react-native-google-signin/google-signin',
      'expo-apple-authentication',
      'expo-secure-store',
      'expo-image',
      '@maplibre/maplibre-react-native',
      'expo-web-browser',
      'expo-sharing',
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            'PawMap uses your location to open the map where you are and to place your report. Exact spots are only shown to verified rescuers.',
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission: 'Choose a photo of the animal for your report. Location data is removed before it is sent.',
          cameraPermission: 'Take a photo of the animal for your report. Location data is removed from every photo before it is sent.',
        },
      ],
      ['expo-notifications', { color: '#FF83D1', icon: './assets/android-icon-monochrome.png' }],
      'expo-build-properties',
    ],
    experiments: { typedRoutes: false },
    extra: {
      // Set by `eas init` (needed for push notifications).
      eas: { projectId: process.env.EAS_PROJECT_ID },
    },
  },
}
