/**
 * Screen 2 – Crop Batches
 * Lists all registered batches with on-chain data + mock display extras.
 * Register Crop form available for wallet-approved writes with real-time MetaMask prompts.
 */

import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { CropCard } from "../components/CropCard";
import {
  discoverBatches,
  waitForBatch,
  nextBatchId,
  CropBatch,
  registerBatch as contractRegisterBatch,
  TxState,
  getSepoliaExplorerUrl,
} from "../services/contract";
import { requireSigner } from "../services/wallet";
import { isValidBatchId } from "../services/qr";
import mockCrops from "../data/mockCrops.json";

// ─── Colours ──────────────────────────────────────────────────────────────────
const C = {
  bg:      "#0D1117",
  surface: "#161B22",
  border:  "#30363D",
  accent:  "#C9E05A",
  green:   "#3FB950",
  amber:   "#F0B429",
  red:     "#F85149",
  blue:    "#58A6FF",
  muted:   "#8B949E",
  text:    "#E6EDF3",
  textDim: "#7D8590",
};

interface BatchWithMock {
  onChain:  CropBatch | null;
  mock:     (typeof mockCrops.crops)[number] | null;
  loading:  boolean;
  error:    string | null;
}

const todayIso = () => new Date().toISOString().split("T")[0];

export default function CropsScreen() {
  const router = useRouter();
  // The batch list comes straight from the Sepolia contract; nothing is cached locally.
  const [chainBatches, setChainBatches] = useState<CropBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showRegister, setShowRegister] = useState(false);

  // ── Register form state ────────────────────────────────────────────────────
  const [form, setForm] = useState({
    batchId:      "",
    cropName:     "",
    farmLocation: "",
    farmerName:   "",
    harvestDate:  todayIso(),
  });
  const [txState, setTxState] = useState<TxState>({ status: "idle" });

  // ── Fetch all batches from the chain ───────────────────────────────────────
  const fetchAll = useCallback(async () => {
    setLoadError(null);
    try {
      setChainBatches(await discoverBatches());
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAll();
    setRefreshing(false);
  };

  const openRegister = () => {
    setTxState({ status: "idle" });
    setForm((p) => ({ ...p, batchId: nextBatchId(chainBatches.map((b) => b.batchId)) }));
    setShowRegister(true);
  };

  // ── Register new batch ────────────────────────────────────────────────────
  const handleRegister = async () => {
    const bId = form.batchId.trim().toUpperCase();

    // Validate first so the wallet is only opened for a transaction that can succeed.
    if (!isValidBatchId(bId)) {
      Alert.alert(
        "Invalid Batch ID",
        "Use AG followed by at least 3 digits (e.g. AG008). The QR scanner only accepts this format."
      );
      return;
    }
    if (!form.cropName.trim()) {
      Alert.alert("Required", "Please provide a Crop Name (e.g. Jowar).");
      return;
    }
    const harvestTs = /^\d{4}-\d{2}-\d{2}$/.test(form.harvestDate.trim())
      ? Math.floor(new Date(form.harvestDate.trim()).getTime() / 1000)
      : NaN;
    if (isNaN(harvestTs) || harvestTs <= 0) {
      Alert.alert("Invalid Date", "Please enter a valid harvest date (YYYY-MM-DD).");
      return;
    }

    let signer;
    try {
      ({ signer } = await requireSigner());
    } catch (e: unknown) {
      Alert.alert("Wallet Required", e instanceof Error ? e.message : String(e));
      return;
    }

    await contractRegisterBatch(
      signer,
      bId,
      form.cropName.trim(),
      form.farmLocation.trim() || "Not provided",
      form.farmerName.trim() || "Not provided",
      harvestTs,
      (state) => {
        setTxState(state);
        if (state.status === "confirmed") {
          // Refresh the list once the RPC can actually see the new batch.
          waitForBatch(bId).then(() => fetchAll());
        }
      }
    );
  };

  const data: Array<{ id: string } & BatchWithMock> = chainBatches.map((b) => ({
    id:      b.batchId,
    onChain: b,
    mock:    mockCrops.crops.find((c) => c.batchId === b.batchId) ?? null,
    loading: false,
    error:   null,
  }));

  return (
    <View style={styles.container}>
      <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />

      <FlatList
        data={data}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={C.accent} />
              <Text style={styles.loadingText}>Reading batches from Sepolia…</Text>
            </View>
          ) : loadError ? (
            <View style={styles.errorCard}>
              <Ionicons name="warning" size={20} color={C.amber} />
              <Text style={styles.errorText}>Could not load batches</Text>
              <Text style={styles.errorSub}>{loadError}</Text>
              <Text style={styles.errorSub}>Pull down to retry.</Text>
            </View>
          ) : (
            <View style={styles.loadingCard}>
              <Text style={styles.loadingText}>No batches registered on-chain yet.</Text>
            </View>
          )
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Crop Batches</Text>
            <Text style={styles.headerSub}>Live on-chain records from Ethereum Sepolia</Text>
          </View>
        }
        ListFooterComponent={
          <TouchableOpacity
            style={styles.registerBtn}
            onPress={openRegister}
          >
            <LinearGradient colors={[C.accent + "22", C.accent + "11"]} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} pointerEvents="none" />
            <Ionicons name="add-circle" size={20} color={C.accent} />
            <Text style={styles.registerBtnText}>Register New Crop Batch</Text>
          </TouchableOpacity>
        }
        renderItem={({ item }) => {
          if (item.loading) {
            return (
              <View style={styles.loadingCard}>
                <ActivityIndicator color={C.accent} />
                <Text style={styles.loadingText}>Fetching {item.id} from Sepolia…</Text>
              </View>
            );
          }
          if (item.error && !item.onChain) {
            return (
              <View style={styles.errorCard}>
                <Ionicons name="warning" size={20} color={C.amber} />
                <Text style={styles.errorText}>Failed to load {item.id}</Text>
                <Text style={styles.errorSub}>{item.error}</Text>
              </View>
            );
          }
          return (
            <CropCard
              batchId={item.id}
              onChain={item.onChain}
              mock={item.mock}
              onPress={() => router.push(`/crop/${item.id}`)}
            />
          );
        }}
      />

      {/* ── Register Modal ─────────────────────────────────────────────────── */}
      <Modal visible={showRegister} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowRegister(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.modal} contentContainerStyle={styles.modalContent}>
            <LinearGradient colors={["#0D1117", "#0F1923"]} style={StyleSheet.absoluteFill} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Register Crop Batch</Text>
              <TouchableOpacity onPress={() => { setShowRegister(false); setTxState({ status: "idle" }); }}>
                <Ionicons name="close" size={24} color={C.muted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalNote}>
              ⚠️ This writes directly to the Ethereum Sepolia blockchain. Requires a signature & small testnet gas from your MetaMask wallet.
            </Text>

            {(["batchId", "cropName", "farmLocation", "farmerName", "harvestDate"] as const).map((field) => (
              <View key={field} style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  {{ batchId: "Batch ID", cropName: "Crop Name", farmLocation: "Farm Location", farmerName: "Farmer Name (illustrative)", harvestDate: "Harvest Date (YYYY-MM-DD)" }[field]}
                </Text>
                <TextInput
                  style={styles.input}
                  value={form[field]}
                  onChangeText={(v) => setForm((p) => ({ ...p, [field]: v }))}
                  placeholder={field === "batchId" ? "e.g. AG004" : undefined}
                  placeholderTextColor={C.muted}
                  autoCapitalize={field === "batchId" ? "characters" : "words"}
                />
              </View>
            ))}

            {/* TX Status & Interactive Action Prompts */}
            {txState.status === "awaiting_approval" && (
              <View style={[styles.txStatus, { borderColor: C.amber }]}>
                <View style={styles.txRow}>
                  <Ionicons name="wallet-outline" size={20} color={C.amber} />
                  <Text style={[styles.txStatusTitle, { color: C.amber }]}>Action Required in MetaMask</Text>
                </View>
                <Text style={styles.txStatusSub}>
                  Please switch to MetaMask and tap "Confirm" to sign and broadcast the transaction.
                </Text>
                <TouchableOpacity
                  style={styles.openMetaMaskBtn}
                  onPress={() => Linking.openURL("metamask://").catch(() => {})}
                >
                  <Ionicons name="open-outline" size={16} color="#000" />
                  <Text style={styles.openMetaMaskText}>Open MetaMask App</Text>
                </TouchableOpacity>
              </View>
            )}

            {txState.status === "pending" && (
              <View style={[styles.txStatus, { borderColor: C.blue }]}>
                <View style={styles.txRow}>
                  <ActivityIndicator color={C.blue} size="small" />
                  <Text style={[styles.txStatusTitle, { color: C.blue }]}>Waiting for Sepolia Block Confirmation…</Text>
                </View>
                {txState.txHash && (
                  <TouchableOpacity
                    style={styles.explorerRow}
                    onPress={() => Linking.openURL(getSepoliaExplorerUrl("tx", txState.txHash!))}
                  >
                    <Text style={styles.txHash}>Tx: {txState.txHash.slice(0, 18)}… ↗</Text>
                    <Text style={{ color: C.blue, fontSize: 12 }}>View on Etherscan</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {txState.status === "confirmed" && (
              <View style={[styles.txStatus, { borderColor: C.green }]}>
                <View style={styles.txRow}>
                  <Ionicons name="checkmark-circle" size={20} color={C.green} />
                  <Text style={[styles.txStatusTitle, { color: C.green }]}>Confirmed on Ethereum Sepolia!</Text>
                </View>
                <Text style={styles.txStatusSub}>
                  Batch {form.batchId.toUpperCase()} has been immutably written to the blockchain.
                </Text>
              </View>
            )}

            {txState.status === "failed" && (
              <View style={[styles.txStatus, { borderColor: C.red }]}>
                <View style={styles.txRow}>
                  <Ionicons name="close-circle" size={20} color={C.red} />
                  <Text style={[styles.txStatusTitle, { color: C.red }]}>Transaction Failed</Text>
                </View>
                <Text style={styles.txError}>{txState.error}</Text>
                {txState.error?.toLowerCase().includes("sepoliaeth") && (
                  <TouchableOpacity
                    style={styles.faucetBtn}
                    onPress={() => Linking.openURL("https://cloud.google.com/application/web3/faucet/ethereum/sepolia")}
                  >
                    <Ionicons name="water-outline" size={16} color={C.accent} />
                    <Text style={styles.faucetBtnText}>Get Free SepoliaETH Faucet ↗</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {txState.status === "rejected" && (
              <View style={[styles.txStatus, { borderColor: C.amber }]}>
                <Text style={[styles.txStatusTitle, { color: C.amber }]}>🚫 Transaction Rejected in Wallet</Text>
                <Text style={styles.txStatusSub}>You cancelled or rejected the transaction in MetaMask.</Text>
              </View>
            )}

            {/* Action Buttons */}
            {txState.status !== "confirmed" ? (
              <TouchableOpacity
                style={[styles.submitBtn, (txState.status === "awaiting_approval" || txState.status === "pending") && styles.submitBtnDisabled]}
                onPress={handleRegister}
                disabled={txState.status === "awaiting_approval" || txState.status === "pending"}
              >
                {txState.status === "awaiting_approval" ? (
                  <Text style={styles.submitBtnText}>Waiting for Signature…</Text>
                ) : txState.status === "pending" ? (
                  <ActivityIndicator color="#000" />
                ) : (
                  <Text style={styles.submitBtnText}>Submit to Blockchain</Text>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.doneBtn}
                onPress={() => {
                  setShowRegister(false);
                  setTxState({ status: "idle" });
                  setForm({
                    batchId: "",
                    cropName: "",
                    farmLocation: "",
                    farmerName: "",
                    harvestDate: todayIso(),
                  });
                  fetchAll();
                }}
              >
                <Text style={styles.doneBtnText}>Done – View Crop Batches</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: C.bg },
  list:            { padding: 16, gap: 12, paddingBottom: 40 },
  header:          { marginBottom: 8 },
  headerTitle:     { fontSize: 24, fontWeight: "800", color: C.text, marginBottom: 4 },
  headerSub:       { fontSize: 13, color: C.muted },

  loadingCard:     { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 24, alignItems: "center", gap: 10 },
  loadingText:     { color: C.muted, fontSize: 13 },
  errorCard:       { backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.amber + "44", padding: 16, gap: 4 },
  errorText:       { color: C.amber, fontWeight: "700" },
  errorSub:        { color: C.muted, fontSize: 12 },

  registerBtn:     { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, borderColor: C.accent + "44", borderStyle: "dashed", padding: 16, marginTop: 8, overflow: "hidden", justifyContent: "center" },
  registerBtnText: { color: C.accent, fontWeight: "700", fontSize: 15 },

  // Modal
  modal:           { flex: 1, backgroundColor: C.bg },
  modalContent:    { padding: 20, gap: 14, paddingBottom: 40 },
  modalHeader:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  modalTitle:      { fontSize: 22, fontWeight: "800", color: C.text },
  modalNote:       { backgroundColor: C.amber + "22", borderRadius: 10, borderWidth: 1, borderColor: C.amber + "44", padding: 12, color: C.amber, fontSize: 13, lineHeight: 19 },
  inputGroup:      { gap: 6 },
  inputLabel:      { fontSize: 12, color: C.muted, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  input:           { backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border, padding: 12, color: C.text, fontSize: 15 },

  txStatus:        { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8, backgroundColor: C.surface },
  txRow:           { flexDirection: "row", alignItems: "center", gap: 8 },
  txStatusTitle:   { fontWeight: "700", fontSize: 14 },
  txStatusSub:     { color: C.textDim, fontSize: 13, lineHeight: 18 },
  txHash:          { color: C.blue, fontSize: 12, fontFamily: "monospace" },
  txError:         { color: C.red, fontSize: 12, lineHeight: 17 },
  explorerRow:     { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },

  openMetaMaskBtn: { backgroundColor: C.amber, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 },
  openMetaMaskText:{ color: "#000", fontWeight: "700", fontSize: 14 },

  faucetBtn:       { backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.accent, paddingVertical: 10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 6 },
  faucetBtnText:   { color: C.accent, fontWeight: "600", fontSize: 13 },

  submitBtn:       { backgroundColor: C.accent, borderRadius: 14, padding: 16, alignItems: "center", marginTop: 6 },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText:   { color: "#000", fontWeight: "800", fontSize: 16 },

  doneBtn:         { backgroundColor: C.green + "22", borderRadius: 14, borderWidth: 1, borderColor: C.green, padding: 16, alignItems: "center", marginTop: 6 },
  doneBtnText:     { color: C.green, fontWeight: "800", fontSize: 16 },
});
