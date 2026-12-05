import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { money, validateDraft, withAmounts } from "./src/calc";
import { useStore, type SyncStatus } from "./src/store";
import {
  SPACES,
  STATUSES,
  type Booking,
  type ExtraCharge,
  type NewBooking,
  type Status,
} from "./src/types";

const colors = {
  bg: "#faf6ee",
  card: "#ffffff",
  ink: "#2b2118",
  muted: "#7a6d5f",
  gold: "#a8802f",
  line: "#e6dccb",
  danger: "#b3261e",
  ok: "#2e7d4f",
};

const statusColor: Record<Status, string> = {
  new: "#a8802f",
  contacted: "#2a6fb0",
  confirmed: colors.ok,
  cancelled: colors.danger,
};

type Store = ReturnType<typeof useStore>;
type Screen =
  | { name: "list" }
  | { name: "detail"; id: string }
  | { name: "create" };

export default function App() {
  const store = useStore();
  const [screen, setScreen] = useState<Screen>({ name: "list" });

  if (!store.ready) {
    return (
      <SafeAreaView style={[styles.root, styles.center]}>
        <ActivityIndicator color={colors.gold} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      {!store.signedIn ? (
        <LoginScreen store={store} />
      ) : screen.name === "create" ? (
        <CreateScreen
          store={store}
          onDone={() => setScreen({ name: "list" })}
        />
      ) : screen.name === "detail" ? (
        <DetailScreen
          store={store}
          id={screen.id}
          onBack={() => setScreen({ name: "list" })}
        />
      ) : (
        <ListScreen
          store={store}
          onOpen={(id) => setScreen({ name: "detail", id })}
          onCreate={() => setScreen({ name: "create" })}
        />
      )}
    </SafeAreaView>
  );
}

function LoginScreen({ store }: { store: Store }) {
  const [apiUrl, setApiUrl] = useState(store.state.apiUrl);
  const [email, setEmail] = useState(store.state.staff?.email ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await store.signIn(apiUrl, email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.loginWrap}
      keyboardShouldPersistTaps="handled"
    >
      <Image
        source={require("./assets/Logo PNG.png")}
        style={{
          position: "absolute",
          top: 0,
          left: "59%",
          transform: [{ translateX: -50 }],
          width: 80,
          height: 80,
        }}
        resizeMode="contain"
      />
      <Text style={styles.brand}>The Royal Dot</Text>
      <Text style={styles.subtle}>Staff app · works offline</Text>
      <Field
        label="Server URL"
        value={apiUrl}
        onChangeText={setApiUrl}
        placeholder="https://your-site.com"
        autoCapitalize="none"
        keyboardType="url"
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />
      {store.pendingCount > 0 && (
        <Text style={styles.warn}>
          {store.pendingCount} unsynced change(s) are saved on this device and
          will upload after you sign in.
        </Text>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Button
        label={busy ? "Signing in…" : "Sign in"}
        onPress={submit}
        disabled={busy || !apiUrl || !email || !password}
      />
      <Text style={styles.hint}>
        Sign in once while online; afterwards the app keeps working without
        internet.
      </Text>
    </ScrollView>
  );
}

function SyncBar({ store }: { store: Store }) {
  const labels: Record<SyncStatus, string> = {
    idle: "Up to date",
    syncing: "Syncing…",
    offline: "Offline — changes saved on device",
    error: store.message || "Sync failed",
    "signed-out": store.message || "Signed out",
  };
  const tone =
    store.status === "idle"
      ? colors.ok
      : store.status === "syncing"
        ? colors.gold
        : colors.danger;
  const last = store.state.lastSync
    ? new Date(store.state.lastSync).toLocaleString()
    : "never";
  return (
    <View style={styles.syncBar}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.syncText, { color: tone }]}>
          {labels[store.status]}
        </Text>
        <Text style={styles.small}>
          {store.pendingCount > 0 ? `${store.pendingCount} pending · ` : ""}Last
          sync: {last}
        </Text>
      </View>
      <Pressable
        onPress={store.sync}
        disabled={store.status === "syncing"}
        style={styles.syncBtn}
      >
        <Text style={styles.syncBtnText}>Sync now</Text>
      </Pressable>
    </View>
  );
}

function ListScreen({
  store,
  onOpen,
  onCreate,
}: {
  store: Store;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [visibleMonth, setVisibleMonth] = useState(today().slice(0, 7));

  const monthLabel = useMemo(() => {
    const [y, m] = visibleMonth.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }, [visibleMonth]);

  const monthDays = useMemo(() => {
    const [year, month] = visibleMonth.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    const startWeekday = first.getDay();
    const count = new Date(year, month, 0).getDate();
    const days: (string | null)[] = Array(startWeekday).fill(null);
    for (let d = 1; d <= count; d += 1) {
      days.push(`${visibleMonth}-${String(d).padStart(2, "0")}`);
    }
    return days;
  }, [visibleMonth]);

  const bookingDateStatus = useMemo(() => {
    const priority: Record<Status, number> = {
      cancelled: 0,
      new: 1,
      contacted: 2,
      confirmed: 3,
    };
    const formatLocalDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`;
    const byDate: Record<
      string,
      {
        status: Status;
        count: number;
        activeCount: number;
        hasNew: boolean;
        hasConfirmedCheckout: boolean;
      }
    > = {};
    for (const b of store.state.bookings) {
      const start = new Date(`${b.startDate}T00:00:00`);
      const end = new Date(`${b.endDate}T00:00:00`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
        continue;
      for (
        let d = new Date(start);
        d <= end;
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
      ) {
        const key = formatLocalDate(d);
        const prev = byDate[key];
        const isActive = b.status !== "cancelled";
        const isConfirmedCheckout =
          b.status === "confirmed" && key === b.endDate;
        if (!prev) {
          byDate[key] = {
            status: b.status,
            count: 1,
            activeCount: isActive ? 1 : 0,
            hasNew: b.status === "new",
            hasConfirmedCheckout: isConfirmedCheckout,
          };
        } else {
          const nextStatus =
            isActive && priority[b.status] > priority[prev.status]
              ? b.status
              : prev.status;
          byDate[key] = {
            status: nextStatus,
            count: prev.count + 1,
            activeCount: prev.activeCount + (isActive ? 1 : 0),
            hasNew: prev.hasNew || b.status === "new",
            hasConfirmedCheckout:
              prev.hasConfirmedCheckout || isConfirmedCheckout,
          };
        }
      }
    }
    return byDate;
  }, [store.state.bookings]);

  const inSelectedRange = (date: string) => date === selectedDate;

  const selectDate = (date: string) => {
    setSelectedDate(date);
  };

  const shiftMonth = (delta: number) => {
    const [y, m] = visibleMonth.split("-").map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setVisibleMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`,
    );
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.state.bookings
      .filter((b) => filter === "all" || b.status === filter)
      .filter((b) => {
        if (!selectedDate) return false;
        return !(b.endDate < selectedDate || b.startDate > selectedDate);
      })
      .filter(
        (b) =>
          !q || `${b.name} ${b.phone} ${b.email}`.toLowerCase().includes(q),
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [store.state.bookings, query, filter, selectedDate]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Bookings</Text>
          <Text style={styles.small}>
            {store.state.staff?.name} ·{" "}
            {store.state.staff?.role === "admin" ? "Admin" : "Front desk"}
          </Text>
        </View>

        <Image
          source={require("./assets/Logo PNG.png")}
          style={{
            position: "absolute",
            top: 0,
            left: "57%",
            transform: [{ translateX: -50 }],
            width: 80,
            height: 80,
          }}
          resizeMode="contain"
        />

        <Pressable onPress={store.signOut}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
      <SyncBar store={store} />
      {store.state.rejected.map((r) => (
        <Pressable
          key={r.at}
          style={styles.rejected}
          onPress={() => store.dismissRejected(r.at)}
        >
          <Text style={styles.error}>
            Change to {r.name} was rejected by the server: {r.message} (tap to
            dismiss)
          </Text>
        </Pressable>
      ))}
      {/* <View style={{ paddingHorizontal: 16 }}>
        <TextInput
          style={styles.input}
          placeholder="Search name, phone, email"
          value={query}
          onChangeText={setQuery}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginVertical: 8 }}
        >
          {(["all", ...STATUSES] as const).map((s) => (
            <Chip
              key={s}
              label={s}
              active={filter === s}
              onPress={() => setFilter(s)}
            />
          ))}
        </ScrollView>
      </View> */}
      <View style={styles.calendarWrap}>
        <View style={styles.calendarHeader}>
          <Pressable onPress={() => shiftMonth(-1)}>
            <Text style={[styles.link, { fontSize: 20, fontWeight: "bold" }]}>
              ←
            </Text>
          </Pressable>
          <Text style={styles.calendarTitle}>{monthLabel}</Text>
          <Pressable onPress={() => shiftMonth(1)}>
            <Text style={[styles.link, { fontSize: 20, fontWeight: "bold" }]}>
              →
            </Text>
          </Pressable>
        </View>
        <View style={styles.calendarLegendRow}>
          <Text
            style={[
              styles.calendarLegend,
              { backgroundColor: "#f6d96f", fontSize: 6 },
            ]}
          >
            new
          </Text>
          <Text
            style={[
              styles.calendarLegend,
              { backgroundColor: "#7cb7f0", fontSize: 6 },
            ]}
          >
            contacted
          </Text>
          <Text
            style={[
              styles.calendarLegend,
              { backgroundColor: "#7dd8a0", fontSize: 6 },
            ]}
          >
            confirmed
          </Text>
          <Text
            style={[
              styles.calendarLegend,
              { backgroundColor: "#ff8a80", fontSize: 6 },
            ]}
          >
            multiple
          </Text>
          <Pressable
            onPress={() => {
              setSelectedDate("");
            }}
          >
            {/* <Text style={styles.link}>Clear</Text> */}
          </Pressable>
        </View>
        <View style={styles.calendarGrid}>
          {monthDays.map((date, i) => {
            if (!date)
              return (
                <View key={`empty-${i}`} style={styles.calendarDayEmpty} />
              );
            const info = bookingDateStatus[date];
            const s = info?.status;
            const highlighted =
              !info || info.activeCount === 0
                ? colors.card
                : info.activeCount > 1 && info.hasNew
                  ? "#ff8a80"
                  : s === "new"
                    ? "#f6d96f"
                    : s === "contacted"
                      ? "#7cb7f0"
                      : s === "confirmed"
                        ? info?.hasConfirmedCheckout
                          ? "#b8eecb"
                          : "#7dd8a0"
                        : colors.card;
            const selected = inSelectedRange(date);
            return (
              <Pressable
                key={date}
                onPress={() => selectDate(date)}
                style={[
                  styles.calendarDay,
                  { backgroundColor: highlighted },
                  selected && styles.calendarDaySelected,
                ]}
              >
                <Text style={styles.calendarDayText}>
                  {String(Number(date.slice(-2)))}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.small}>Date: {selectedDate || "not set"}</Text>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            No bookings yet. Connect to the internet to load them.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => onOpen(item.id)}>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              <Text style={[styles.badge, { color: statusColor[item.status] }]}>
                {item.status}
              </Text>
            </View>
            <Text style={styles.muted}>
              {item.startDate} {item.startTime} → {item.endDate} {item.endTime}
            </Text>
            <Text style={styles.muted}>
              {item.guests} guests · {item.selections.join(", ")}
            </Text>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>{money(item.finalAmount)}</Text>
              {store.isPending(item) && (
                <Text style={styles.pending}>● not synced</Text>
              )}
            </View>
          </Pressable>
        )}
      />
      <Pressable style={styles.fab} onPress={onCreate}>
        <Text style={styles.fabText}>+ New booking</Text>
      </Pressable>
    </View>
  );
}

function DetailScreen({
  store,
  id,
  onBack,
}: {
  store: Store;
  id: string;
  onBack: () => void;
}) {
  const booking = store.state.bookings.find((b) => b.id === id);
  const isAdmin = store.state.staff?.role === "admin";
  if (!booking) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>This booking is no longer available.</Text>
        <Button label="Back" onPress={onBack} />
      </View>
    );
  }
  // Keyed by id so a local booking's temporary id changing on sync resets the form cleanly.
  return (
    <BookingDetail
      key={booking.id}
      booking={booking}
      isAdmin={isAdmin}
      store={store}
      onBack={onBack}
    />
  );
}

function BookingDetail({
  booking,
  isAdmin,
  store,
  onBack,
}: {
  booking: Booking;
  isAdmin: boolean;
  store: Store;
  onBack: () => void;
}) {
  const [notes, setNotes] = useState(booking.internalNotes);
  const [charges, setCharges] = useState<ExtraCharge[]>(booking.extraCharges);
  const [discount, setDiscount] = useState(String(booking.discount));
  const [advance, setAdvance] = useState(String(booking.advanceAmount));
  const [mode, setMode] = useState<"cash" | "online" | null>(
    booking.paymentMode,
  );
  const [utr, setUtr] = useState(booking.utrNumber);
  const [costs, setCosts] = useState<Record<string, string>>(
    Object.fromEntries(
      Object.entries(booking.selectionCosts).map(([k, v]) => [k, String(v)]),
    ),
  );
  const [lawnCost, setLawnCost] = useState(
    booking.extendedLawnCost === null ? "" : String(booking.extendedLawnCost),
  );

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

  const savePayment = () => {
    const d = num(discount);
    const a = num(advance);
    const bad = charges.some(
      (c) =>
        !c.label.trim() ||
        !Number.isFinite(c.rate) ||
        c.rate < 0 ||
        !Number.isFinite(c.quantity) ||
        c.quantity < 0,
    );
    if (bad || !Number.isFinite(d) || d < 0 || !Number.isFinite(a) || a < 0) {
      Alert.alert(
        "Check the payment details",
        "Names, rates, quantities and amounts must be valid.",
      );
      return;
    }
    store.editBooking(booking.id, {
      extraCharges: withAmounts(
        charges.map((c) => ({ ...c, label: c.label.trim() })),
      ),
      discount: d,
      advanceAmount: a,
      paymentMode: mode,
      utrNumber: mode === "online" ? utr.trim() : "",
    });
    Alert.alert("Saved", "Saved on this device. It will sync when online.");
  };

  const saveCosts = () => {
    const parsed: Record<string, number> = {};
    for (const [k, v] of Object.entries(costs)) {
      const n = num(v);
      if (!Number.isFinite(n) || n < 0)
        return Alert.alert("Invalid cost", "Costs must be zero or more.");
      parsed[k] = n;
    }
    const lawn = lawnCost.trim() === "" ? null : Number(lawnCost);
    if (lawn !== null && (!Number.isFinite(lawn) || lawn < 0))
      return Alert.alert("Invalid cost", "Costs must be zero or more.");
    store.editBooking(booking.id, {
      selectionCosts: parsed,
      extendedLawnCost: lawn,
    });
    Alert.alert("Saved", "Saved on this device. It will sync when online.");
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={onBack}>
          <Text style={styles.link}>← Bookings</Text>
        </Pressable>
        <Text style={[styles.title, { marginTop: 8 }]}>{booking.name}</Text>
        {store.isPending(booking) && (
          <Text style={styles.pending}>● Changes waiting to sync</Text>
        )}
        <View style={styles.card}>
          <Text style={styles.muted}>
            {booking.phone} · {booking.email}
          </Text>
          <Text style={styles.muted}>
            {booking.startDate} {booking.startTime} → {booking.endDate}{" "}
            {booking.endTime} ({booking.billingUnits} day
            {booking.billingUnits > 1 ? "s" : ""})
          </Text>
          <Text style={styles.muted}>{booking.guests} guests</Text>
          <Text style={styles.muted}>
            Spaces: {booking.selections.join(", ")}
            {booking.roomCount ? ` (${booking.roomCount} rooms)` : ""}
            {booking.extendedLawn ? " + extended lawn" : ""}
          </Text>
          {!!booking.notes && (
            <Text style={styles.muted}>Customer note: {booking.notes}</Text>
          )}
        </View>

        <Text style={styles.section}>Status</Text>
        <View style={styles.wrap}>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              label={s}
              active={booking.status === s}
              onPress={() => store.editBooking(booking.id, { status: s })}
            />
          ))}
        </View>

        <Text style={styles.section}>Internal notes</Text>
        <TextInput
          style={[styles.input, { minHeight: 80 }]}
          multiline
          value={notes}
          onChangeText={setNotes}
          maxLength={2000}
        />
        <Button
          label="Save notes"
          onPress={() =>
            store.editBooking(booking.id, { internalNotes: notes.trim() })
          }
        />

        {isAdmin && (
          <>
            <Text style={styles.section}>Costs (per booking)</Text>
            {Object.keys(costs).length === 0 && (
              <Text style={styles.hint}>
                Costs appear after the server prices this booking.
              </Text>
            )}
            {Object.keys(costs).map((k) => (
              <Field
                key={k}
                label={k}
                value={costs[k]}
                keyboardType="numeric"
                onChangeText={(v) => setCosts({ ...costs, [k]: v })}
              />
            ))}
            {booking.extendedLawn && (
              <Field
                label="Extended lawn"
                value={lawnCost}
                keyboardType="numeric"
                onChangeText={setLawnCost}
              />
            )}
            <Button label="Save costs" onPress={saveCosts} />
          </>
        )}

        <Text style={styles.section}>Extra charges</Text>
        {charges.map((c, i) => (
          <View key={c.id} style={styles.card}>
            <Field
              label="Item"
              value={c.label}
              onChangeText={(v) =>
                setCharges(
                  charges.map((x, j) => (j === i ? { ...x, label: v } : x)),
                )
              }
            />
            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Field
                  label="Rate"
                  value={String(c.rate)}
                  keyboardType="numeric"
                  onChangeText={(v) =>
                    setCharges(
                      charges.map((x, j) =>
                        j === i ? { ...x, rate: Number(v) } : x,
                      ),
                    )
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Qty"
                  value={String(c.quantity)}
                  keyboardType="numeric"
                  onChangeText={(v) =>
                    setCharges(
                      charges.map((x, j) =>
                        j === i ? { ...x, quantity: Number(v) } : x,
                      ),
                    )
                  }
                />
              </View>
            </View>
            <Pressable
              onPress={() => setCharges(charges.filter((_, j) => j !== i))}
            >
              <Text style={styles.error}>Remove</Text>
            </Pressable>
          </View>
        ))}
        <Button
          label="+ Add charge"
          secondary
          onPress={() =>
            setCharges([
              ...charges,
              {
                id: `charge-${Date.now()}`,
                label: "",
                rate: 0,
                quantity: 1,
                amount: 0,
              },
            ])
          }
        />

        <Text style={styles.section}>Payment</Text>
        <Field
          label="Discount"
          value={discount}
          keyboardType="numeric"
          onChangeText={setDiscount}
        />
        <Field
          label="Advance received"
          value={advance}
          keyboardType="numeric"
          onChangeText={setAdvance}
        />
        <View style={styles.wrap}>
          <Chip
            label="no payment"
            active={mode === null}
            onPress={() => setMode(null)}
          />
          <Chip
            label="cash"
            active={mode === "cash"}
            onPress={() => setMode("cash")}
          />
          <Chip
            label="online"
            active={mode === "online"}
            onPress={() => setMode("online")}
          />
        </View>
        {mode === "online" && (
          <Field
            label="UTR number"
            value={utr}
            onChangeText={setUtr}
            maxLength={100}
          />
        )}
        <Button label="Save payment" onPress={savePayment} />

        <View style={[styles.card, { marginTop: 16 }]}>
          <Line label="Base cost" value={money(booking.totalCost)} />
          <Line label="Extra charges" value={money(booking.extraChargeTotal)} />
          <Line label="Discount" value={`− ${money(booking.discount)}`} />
          <Line label="Final amount" value={money(booking.finalAmount)} bold />
          <Line label="Advance" value={money(booking.advanceAmount)} />
          <Line label="Balance" value={money(booking.balanceAmount)} bold />
          {booking.local && (
            <Text style={styles.hint}>
              Amounts are calculated by the server after this booking syncs.
            </Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function CreateScreen({ store, onDone }: { store: Store; onDone: () => void }) {
  const [d, setD] = useState<NewBooking>({
    name: "",
    email: "",
    phone: "",
    startDate: today(),
    startTime: "12:00",
    endDate: today(),
    endTime: "23:59",
    guests: "",
    selections: [],
    roomCount: 1,
    extendedLawn: false,
    notes: "",
  });
  const set = (patch: Partial<NewBooking>) =>
    setD((cur) => ({ ...cur, ...patch }));

  const toggle = (key: string) => {
    let next: string[];
    if (key === "full-property") next = d.selections.includes(key) ? [] : [key];
    else {
      next = d.selections.filter((s) => s !== "full-property");
      next = next.includes(key)
        ? next.filter((s) => s !== key)
        : [...next, key];
    }
    const lawn = next.includes("lawn") || next.includes("full-property");
    set({ selections: next, extendedLawn: lawn ? d.extendedLawn : false });
  };

  const hasLawn =
    d.selections.includes("lawn") || d.selections.includes("full-property");

  const submit = () => {
    const problem = validateDraft(d);
    if (problem) return Alert.alert("Check the form", problem);
    store.addBooking({
      ...d,
      roomCount: d.selections.includes("rooms") ? d.roomCount : 0,
    });
    onDone();
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={onDone}>
          <Text style={styles.link}>← Cancel</Text>
        </Pressable>
        <Text style={[styles.title, { marginTop: 8 }]}>New booking</Text>
        <Field
          label="Name"
          value={d.name}
          onChangeText={(v) => set({ name: v })}
        />
        <Field
          label="Phone"
          value={d.phone}
          keyboardType="phone-pad"
          onChangeText={(v) => set({ phone: v })}
        />
        <Field
          label="Email"
          value={d.email}
          autoCapitalize="none"
          keyboardType="email-address"
          onChangeText={(v) => set({ email: v })}
        />
        <View style={styles.row}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Field
              label="Start date"
              value={d.startDate}
              placeholder="YYYY-MM-DD"
              onChangeText={(v) => set({ startDate: v })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Start time"
              value={d.startTime}
              placeholder="HH:MM"
              onChangeText={(v) => set({ startTime: v })}
            />
          </View>
        </View>
        <View style={styles.row}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Field
              label="End date"
              value={d.endDate}
              placeholder="YYYY-MM-DD"
              onChangeText={(v) => set({ endDate: v })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="End time"
              value={d.endTime}
              placeholder="HH:MM"
              onChangeText={(v) => set({ endTime: v })}
            />
          </View>
        </View>
        <Field
          label="Guests"
          value={d.guests}
          keyboardType="number-pad"
          onChangeText={(v) => set({ guests: v.replace(/\D/g, "") })}
        />
        <Text style={styles.label}>Spaces</Text>
        <View style={styles.wrap}>
          {SPACES.map((s) => (
            <Chip
              key={s.key}
              label={s.label}
              active={d.selections.includes(s.key)}
              onPress={() => toggle(s.key)}
            />
          ))}
        </View>
        {d.selections.includes("rooms") && (
          <Field
            label="Rooms (1–8)"
            value={String(d.roomCount)}
            keyboardType="number-pad"
            onChangeText={(v) =>
              set({ roomCount: Number(v.replace(/\D/g, "")) })
            }
          />
        )}
        {hasLawn && (
          <View style={[styles.row, { marginVertical: 8 }]}>
            <Text style={styles.label}>Extended lawn</Text>
            <Switch
              value={d.extendedLawn}
              onValueChange={(v) => set({ extendedLawn: v })}
            />
          </View>
        )}
        <Field
          label="Notes"
          value={d.notes}
          multiline
          onChangeText={(v) => set({ notes: v })}
          maxLength={2000}
        />
        <Button label="Save booking" onPress={submit} />
        <Text style={styles.hint}>
          Saved on this device first and uploaded automatically when online.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        style={[styles.input, props.multiline && { minHeight: 70 }]}
        placeholderTextColor="#b5a998"
      />
    </View>
  );
}

function Button({
  label,
  onPress,
  disabled,
  secondary,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        secondary && styles.buttonSecondary,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.gold }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && { color: "#fff" }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Line({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.muted, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.muted, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: Platform.OS === "android" ? 28 : 0,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loginWrap: { padding: 24, paddingTop: 72 },
  brand: { fontSize: 32, fontWeight: "700", color: colors.gold },
  subtle: { color: colors.muted, marginBottom: 24 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    paddingBottom: 8,
  },
  title: { fontSize: 24, fontWeight: "700", color: colors.ink },
  headerLogo: {
    width: 36,
    height: 36,
    marginRight: 12,
  },
  section: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
    marginTop: 20,
    marginBottom: 8,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 4,
    textTransform: "capitalize",
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 10,
    color: colors.ink,
    fontSize: 15,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 10,
  },
  cardTitle: { fontWeight: "700", color: colors.ink, fontSize: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", marginBottom: 8 },
  muted: { color: colors.muted, marginVertical: 2 },
  bold: { fontWeight: "700", color: colors.ink },
  small: { color: colors.muted, fontSize: 12 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 8 },
  warn: { color: colors.gold, marginBottom: 12 },
  error: { color: colors.danger, marginBottom: 8 },
  link: { color: colors.gold, fontWeight: "600" },
  empty: { textAlign: "center", color: colors.muted, marginTop: 48 },
  badge: { fontWeight: "700", textTransform: "capitalize" },
  pending: { color: colors.gold, fontSize: 12, fontWeight: "600" },
  rejected: {
    backgroundColor: "#fdecea",
    padding: 10,
    marginHorizontal: 16,
    borderRadius: 8,
    marginBottom: 8,
  },
  syncBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  syncText: { fontWeight: "600" },
  syncBtn: {
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  syncBtnText: { color: colors.gold, fontWeight: "600" },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { color: colors.ink, textTransform: "capitalize" },
  calendarWrap: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 10,
  },
  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  calendarTitle: { fontWeight: "700", color: colors.ink },
  calendarLegendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  calendarLegend: {
    color: "#000",
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    textTransform: "capitalize",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  calendarDay: {
    width: "13.5%",
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  calendarDayEmpty: { width: "13.5%", aspectRatio: 1, marginBottom: 6 },
  calendarDayText: { color: "#000", fontWeight: "600" },
  calendarDaySelected: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  button: {
    backgroundColor: colors.gold,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  buttonSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.gold,
  },
  buttonText: { color: "#fff", fontWeight: "700" },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 24,
    backgroundColor: colors.gold,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 14,
    elevation: 4,
  },
  fabText: { color: "#fff", fontWeight: "700" },
});
