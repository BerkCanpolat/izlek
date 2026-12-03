import 'react-native-gesture-handler';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { BackupPickerListener } from '../src/backup-picker';
import { DesignProvider } from '../src/ui';
import { ProjectNoticeProvider } from '../src/project-notice';
import { DataProvider } from '../src/state';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return __DEV__ ? <DevelopmentLayout /> : <Layout />;
}

function DevelopmentLayout() {
  const [ready, error] = useFonts({
    Plex: require('../assets/fonts/IBMPlexSans-Regular.ttf'),
    PlexMedium: require('../assets/fonts/IBMPlexSans-Medium.ttf'),
    PlexSemi: require('../assets/fonts/IBMPlexSans-SemiBold.ttf'),
    PlexBold: require('../assets/fonts/IBMPlexSans-Bold.ttf'),
    PlexMono: require('../assets/fonts/IBMPlexMono-Regular.ttf'),
  });
  useEffect(() => {
    void import('expo-dev-client').then(dev => dev.setToolsButtonVisible(false)).catch(() => undefined);
  }, []);
  if (!ready && !error) return null;
  return <Layout />;
}

function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0E0E0E' }}>
      <StatusBar style="light" />
      <DesignProvider>
        <DataProvider>
          <ProjectNoticeProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0E0E0E' }, animation: 'fade' }} />
            <BackupPickerListener />
          </ProjectNoticeProvider>
        </DataProvider>
      </DesignProvider>
    </GestureHandlerRootView>
  );
}
