import "react-native-get-random-values";
import "react-native-url-polyfill/auto";
import "@walletconnect/react-native-compat";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native";
import { useEffect } from "react";
import { restoreWallet } from "../services/wallet";

export default function RootLayout() {
  // Re-attach a previously approved MetaMask session so the user isn't asked to reconnect.
  useEffect(() => {
    void restoreWallet();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" backgroundColor="#0D1117" />
      <Stack
        screenOptions={{
          headerStyle:      { backgroundColor: "#0D1117" },
          headerTintColor:  "#C9E05A",
          headerTitleStyle: {
            fontWeight: "700",
            fontSize:   18,
            color:      "#FFFFFF",
          },
          headerBackTitle:  "Back",
          contentStyle:     { backgroundColor: "#0D1117" },
          animation:        "slide_from_right",
        }}
      >
        <Stack.Screen
          name="index"
          options={{ title: "AgroChain", headerShown: false }}
        />
        <Stack.Screen
          name="crops"
          options={{ title: "Crop Batches", headerShown: true }}
        />
        <Stack.Screen
          name="crop/[id]"
          options={{ title: "Crop Details", headerShown: true }}
        />
        <Stack.Screen
          name="scanner"
          options={{
            title:        "Scan QR Code",
            headerShown:  true,
            presentation: "modal",
          }}
        />
        <Stack.Screen
          name="test-qr"
          options={{ title: "Test a Crop QR", headerShown: true }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
