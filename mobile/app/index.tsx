/**
 * Screen 1 – Home
 * AgroChain landing page: logo, tagline, navigation buttons,
 * Sepolia network status, and wallet connection status.
 */

import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Dimensions,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import {
  connectWallet,
  disconnectWallet,
  shortenAddress,
  isSepoliaNetwork,
  switchToSepolia,
  WalletState,
} from "../services/wallet";
import { CONTRACT_ADDRESS_PUBLIC, getSepoliaExplorerUrl } from "../services/contract";

const { width } = Dimensions.get("window");

// ─── Colours & theme ─────────────────────────────────────────────────────────
const C = {
  bg:       "#0D1117",
  surface:  "#161B22",
  border:   "#30363D",
  accent:   "#C9E05A",
  accentDim:"#8DA33F",
  green:    "#3FB950",
  amber:    "#F0B429",
  red:      "#F85149",
  blue:     "#58A6FF",
  muted:    "#8B949E",
  text:     "#E6EDF3",
  textDim:  "#7D8590",
};

export default function HomeScreen() {
  const router = useRouter();
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const [walletState, setWalletState] = useState<WalletState>({ status: "disconnected" });

  // ── Entry animation ────────────────────────────────────────────────────────
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, tension: 60, friction: 8, useNativeDriver: true }),
    ]).start();

    // Pulse animation for the live dot
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.4, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,   duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // ── Wallet actions ─────────────────────────────────────────────────────────
  const handleConnect = async () => {
    try {
      await connectWallet(setWalletState);
    } catch (e: any) {
      setWalletState({ status: "error", error: e?.message || "Failed to connect" });
    }
  };

  const handleDisconnect = async () => {
    await disconnectWallet(setWalletState);
  };

  const handleSwitchNetwork = async () => {
    await switchToSepolia(setWalletState);
  };

  // ── Status helpers ─────────────────────────────────────────────────────────
  const networkOk    = isSepoliaNetwork(walletState.chainId);
  const isConnected  = walletState.status === "connected";
  const isConnecting = walletState.status === "connecting";

  const walletLabel = (() => {
    switch (walletState.status) {
      case "connecting":    return "Connecting…";
      case "connected":     return shortenAddress(walletState.address ?? "");
      case "wrong_network": return "Wrong Network";
      case "error":         return "Error";
      default:              return "Connect Wallet";
    }
  })();

  const walletColor = (() => {
    switch (walletState.status) {
      case "connected":     return networkOk ? C.green : C.amber;
      case "connecting":    return C.blue;
      case "wrong_network": return C.amber;
      case "error":         return C.red;
      default:              return C.muted;
    }
  })();

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      {/* ── Background gradient ─────────────────────────────────────────── */}
      <LinearGradient
        colors={["#0D1117", "#0F1923", "#0D1117"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      <Animated.View style={[styles.container, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        {/* ── Logo & Hero ─────────────────────────────────────────────────── */}
        <View style={styles.heroSection}>
          <LinearGradient
            colors={["#C9E05A22", "#C9E05A11", "transparent"]}
            style={styles.logoGlow}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
          />
          <View style={styles.logoContainer}>
            <Text style={styles.logoEmoji}>🌾</Text>
            <LinearGradient
              colors={[C.accent, "#9BC23D"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoTextContainer}
            >
              <Text style={styles.logoText}>AgroChain</Text>
            </LinearGradient>
          </View>
          <Text style={styles.tagline}>Farm to Market Crop Traceability</Text>
          <Text style={styles.subtitle}>
            Immutable crop journey records secured on the Ethereum Sepolia blockchain.
          </Text>
        </View>

        {/* ── Status Row ──────────────────────────────────────────────────── */}
        <View style={styles.statusRow}>
          {/* Network status */}
          <View style={styles.statusCard}>
            <Animated.View style={[styles.statusDot, { backgroundColor: C.green, transform: [{ scale: pulseAnim }] }]} />
            <Text style={styles.statusLabel}>Sepolia Testnet</Text>
            <Text style={styles.statusValue}>Active</Text>
          </View>

          {/* Contract status */}
          <View style={styles.statusCard}>
            <Ionicons name="document-text" size={14} color={C.accent} />
            <Text style={styles.statusLabel}>Contract</Text>
            <TouchableOpacity
              onPress={() =>
                CONTRACT_ADDRESS_PUBLIC
                  ? Linking.openURL(getSepoliaExplorerUrl("address", CONTRACT_ADDRESS_PUBLIC))
                  : null
              }
            >
              <Text style={[styles.statusValue, { color: C.blue }]}>
                {CONTRACT_ADDRESS_PUBLIC ? "Deployed ↗" : "Not set"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Wallet card ─────────────────────────────────────────────────── */}
        <View style={styles.walletCard}>
          <LinearGradient
            colors={["#161B22", "#1C2128"]}
            style={[StyleSheet.absoluteFill, { borderRadius: 16 }]}
          />
          <View style={styles.walletHeader}>
            <Ionicons name="wallet" size={22} color={walletColor} />
            <Text style={[styles.walletStatusText, { color: walletColor }]}>
              {walletLabel}
            </Text>
            {isConnected && <View style={[styles.liveChip, { borderColor: networkOk ? C.green : C.amber }]}>
              <Text style={[styles.liveChipText, { color: networkOk ? C.green : C.amber }]}>
                {networkOk ? "Sepolia ✓" : "Wrong Network"}
              </Text>
            </View>}
          </View>

          {isConnected && walletState.address && (
            <View style={{ gap: 4 }}>
              <Text style={styles.addressText}>{walletState.address}</Text>
              <TouchableOpacity
                style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}
                onPress={() => Linking.openURL("https://cloud.google.com/application/web3/faucet/ethereum/sepolia")}
              >
                <Ionicons name="water-outline" size={14} color={C.accent} />
                <Text style={{ color: C.accent, fontSize: 12, fontWeight: "600" }}>Need gas? Get free Sepolia ETH ↗</Text>
              </TouchableOpacity>
            </View>
          )}

          {walletState.error && (
            <Text style={styles.errorText}>{walletState.error}</Text>
          )}

          <View style={styles.walletActions}>
            {!isConnected && walletState.status !== "wrong_network" && (
              <TouchableOpacity
                style={[styles.btn, styles.btnAccent]}
                onPress={handleConnect}
                disabled={isConnecting}
              >
                <Ionicons name="link" size={16} color="#000" />
                <Text style={styles.btnAccentText}>
                  {isConnecting ? "Connecting…" : "Connect MetaMask"}
                </Text>
              </TouchableOpacity>
            )}

            {walletState.status === "wrong_network" && (
              <TouchableOpacity style={[styles.btn, styles.btnAmber]} onPress={handleSwitchNetwork}>
                <Ionicons name="swap-horizontal" size={16} color="#000" />
                <Text style={styles.btnAccentText}>Switch to Sepolia</Text>
              </TouchableOpacity>
            )}

            {isConnected && (
              <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={handleDisconnect}>
                <Ionicons name="power" size={16} color={C.red} />
                <Text style={[styles.btnGhostText, { color: C.red }]}>Disconnect</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ── Main Navigation ──────────────────────────────────────────────── */}
        <View style={styles.navSection}>
          <Text style={styles.sectionTitle}>Explore</Text>

          <TouchableOpacity style={styles.navCard} onPress={() => router.push("/crops")} activeOpacity={0.8}>
            <LinearGradient colors={["#1A2B1A", "#162416"]} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} pointerEvents="none" />
            <View style={styles.navCardIcon}>
              <Text style={styles.navCardEmoji}>🌱</Text>
            </View>
            <View style={styles.navCardContent}>
              <Text style={styles.navCardTitle}>View Crop Batches</Text>
              <Text style={styles.navCardDesc}>Browse AG001 Tomatoes, AG002 Rice, AG003 Mangoes with their on-chain journeys.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.accent} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.navCard, styles.navCardDim]}
            onPress={() => router.push("/scanner")}
            activeOpacity={0.8}
          >
            <LinearGradient colors={["#1A1F2B", "#16192A"]} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} pointerEvents="none" />
            <View style={styles.navCardIcon}>
              <Text style={styles.navCardEmoji}>📷</Text>
            </View>
            <View style={styles.navCardContent}>
              <Text style={styles.navCardTitle}>Scan Crop QR</Text>
              <Text style={styles.navCardDesc}>Scan a printed QR code to verify crop origin and journey on-chain.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.blue} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.navCard]}
            onPress={() => router.push("/test-qr")}
            activeOpacity={0.8}
          >
            <LinearGradient colors={["#1F1A2B", "#1A162A"]} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} pointerEvents="none" />
            <View style={styles.navCardIcon}>
              <Text style={styles.navCardEmoji}>🧪</Text>
            </View>
            <View style={styles.navCardContent}>
              <Text style={styles.navCardTitle}>Test a Crop QR</Text>
              <Text style={styles.navCardDesc}>Demo mode – simulate a scan without the camera using real on-chain data.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#9B70E0" />
          </TouchableOpacity>
        </View>

        {/* ── Info banner ──────────────────────────────────────────────────── */}
        <View style={styles.infoBanner}>
          <Ionicons name="information-circle" size={18} color={C.muted} />
          <Text style={styles.infoText}>
            QR codes identify crop batches. The smart contract on Sepolia holds the authoritative, tamper-evident records.
          </Text>
        </View>

        {/* ── Footer ───────────────────────────────────────────────────────── */}
        <Text style={styles.footer}>
          AgroChain v1.0 · Ethereum Sepolia · No real funds used
        </Text>
      </Animated.View>
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scroll:        { flex: 1, backgroundColor: C.bg },
  scrollContent: { flexGrow: 1 },
  container:     { flex: 1, paddingHorizontal: 20, paddingBottom: 40 },

  // Hero
  heroSection:        { alignItems: "center", paddingTop: 60, paddingBottom: 20, position: "relative" },
  logoGlow:           { position: "absolute", top: 30, width: 200, height: 200, borderRadius: 100 },
  logoContainer:      { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  logoEmoji:          { fontSize: 36 },
  logoTextContainer:  { borderRadius: 8, paddingHorizontal: 4, paddingVertical: 2 },
  logoText:           { fontSize: 38, fontWeight: "900", color: "#0D1117", letterSpacing: -1 },
  tagline:            { fontSize: 16, color: C.text, fontWeight: "600", marginBottom: 8, textAlign: "center" },
  subtitle:           { fontSize: 13, color: C.muted, textAlign: "center", lineHeight: 20, paddingHorizontal: 20 },

  // Status row
  statusRow:          { flexDirection: "row", gap: 12, marginTop: 20, marginBottom: 4 },
  statusCard:         { flex: 1, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 12, alignItems: "center", gap: 4 },
  statusDot:          { width: 8, height: 8, borderRadius: 4 },
  statusLabel:        { fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  statusValue:        { fontSize: 13, color: C.text, fontWeight: "600" },

  // Wallet card
  walletCard:         { marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16, overflow: "hidden" },
  walletHeader:       { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  walletStatusText:   { fontSize: 16, fontWeight: "700", flex: 1 },
  liveChip:           { borderWidth: 1, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  liveChipText:       { fontSize: 11, fontWeight: "600" },
  addressText:        { fontSize: 11, color: C.muted, fontFamily: "monospace", marginBottom: 8 },
  errorText:          { fontSize: 12, color: C.red, marginBottom: 8 },
  walletActions:      { flexDirection: "row", gap: 8, flexWrap: "wrap" },

  // Buttons
  btn:                { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
  btnAccent:          { backgroundColor: C.accent },
  btnAccentText:      { color: "#000", fontWeight: "700", fontSize: 14 },
  btnAmber:           { backgroundColor: C.amber },
  btnGhost:           { borderWidth: 1, borderColor: C.red + "66" },
  btnGhostText:       { fontWeight: "600", fontSize: 14 },

  // Navigation
  navSection:         { marginTop: 24 },
  sectionTitle:       { fontSize: 13, color: C.muted, textTransform: "uppercase", letterSpacing: 1, fontWeight: "700", marginBottom: 12 },
  navCard:            { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 10, overflow: "hidden" },
  navCardDim:         {},
  navCardIcon:        { width: 44, height: 44, borderRadius: 12, backgroundColor: "#FFFFFF11", alignItems: "center", justifyContent: "center" },
  navCardEmoji:       { fontSize: 24 },
  navCardContent:     { flex: 1 },
  navCardTitle:       { fontSize: 16, color: C.text, fontWeight: "700", marginBottom: 3 },
  navCardDesc:        { fontSize: 12, color: C.muted, lineHeight: 17 },

  // Info
  infoBanner:         { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.border, padding: 14, marginTop: 16 },
  infoText:           { fontSize: 12, color: C.muted, lineHeight: 18, flex: 1 },

  // Footer
  footer:             { textAlign: "center", fontSize: 11, color: C.textDim, marginTop: 24 },
});
