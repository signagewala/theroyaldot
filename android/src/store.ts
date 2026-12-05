import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState as RNAppState } from "react-native";
import * as api from "./api";
import { applyPatch, bookingFromDraft } from "./calc";
import type { AppState, Booking, BookingPatch, NewBooking, PatchOp } from "./types";

const STATE_KEY = "royal-dot-state-v1";
const TOKEN_KEY = "royal-dot-token";

const initial: AppState = {
  apiUrl: "",
  bookings: [],
  creates: [],
  patches: [],
  rejected: [],
  lastSync: null,
  staff: null,
};

export type SyncStatus = "idle" | "syncing" | "offline" | "error" | "signed-out";

export function useStore() {
  const [state, setState] = useState<AppState>(initial);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [message, setMessage] = useState("");
  const stateRef = useRef(state);
  const tokenRef = useRef<string | null>(null);
  const syncing = useRef(false);

  // Every change is persisted before the UI relies on it, so edits survive a crash.
  const commit = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
    AsyncStorage.setItem(STATE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const update = useCallback(
    (fn: (s: AppState) => AppState) => commit(fn(stateRef.current)),
    [commit],
  );

  const sync = useCallback(async () => {
    const token = tokenRef.current;
    const initialState = stateRef.current;
    if (!token || !initialState.staff || syncing.current) return;
    syncing.current = true;
    setStatus("syncing");
    setMessage("");
    const apiUrl = initialState.apiUrl;

    try {
      // 1. Push bookings created offline, remapping local ids to server ids.
      for (const op of [...stateRef.current.creates]) {
        const { id } = await api.createBooking(apiUrl, token, op.localId, op.payload);
        update((s) => ({
          ...s,
          creates: s.creates.filter((c) => c.localId !== op.localId),
          bookings: s.bookings.map((b) =>
            b.id === op.localId ? { ...b, id, local: false } : b,
          ),
          patches: s.patches.map((p) =>
            p.bookingId === op.localId ? { ...p, bookingId: id } : p,
          ),
        }));
      }

      // 2. Push queued edits. A rejected edit is surfaced to the user, not retried forever.
      for (const op of [...stateRef.current.patches]) {
        try {
          await api.patchBooking(apiUrl, token, op.bookingId, op.fields);
          update((s) => ({ ...s, patches: removePatch(s.patches, op) }));
        } catch (error) {
          if (error instanceof api.ApiError && error.status !== 401 && error.status < 500) {
            const name =
              stateRef.current.bookings.find((b) => b.id === op.bookingId)?.name ?? "Booking";
            update((s) => ({
              ...s,
              patches: removePatch(s.patches, op),
              rejected: [
                ...s.rejected,
                { bookingId: op.bookingId, name, message: error.message, at: Date.now() },
              ],
            }));
          } else {
            throw error;
          }
        }
      }

      // 3. Pull fresh data, keeping any edit made while the sync was running.
      const { bookings } = await api.fetchBookings(apiUrl, token);
      update((s) => {
        const pending = new Map(s.patches.map((p) => [p.bookingId, p.fields]));
        const merged = bookings.map((b) => {
          const fields = pending.get(b.id);
          return fields ? applyPatch(b, fields) : b;
        });
        const unsynced = s.bookings.filter((b) => b.local);
        return { ...s, bookings: [...unsynced, ...merged], lastSync: Date.now() };
      });
      setStatus("idle");
    } catch (error) {
      if (error instanceof api.NetworkError) {
        setStatus("offline");
      } else if (error instanceof api.ApiError && error.status === 401) {
        setStatus("signed-out");
        setMessage("Session expired. Sign in again to sync; your changes are safe on this device.");
      } else {
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Sync failed.");
      }
    } finally {
      syncing.current = false;
    }
  }, [update]);

  useEffect(() => {
    (async () => {
      const [saved, token] = await Promise.all([
        AsyncStorage.getItem(STATE_KEY),
        SecureStore.getItemAsync(TOKEN_KEY),
      ]);
      if (saved) {
        const parsed = { ...initial, ...(JSON.parse(saved) as AppState) };
        stateRef.current = parsed;
        setState(parsed);
      }
      tokenRef.current = token;
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  // Sync when the device comes online, when the app returns to the foreground, and on start.
  useEffect(() => {
    if (!ready) return;
    sync();
    const unsubscribe = NetInfo.addEventListener((net) => {
      if (net.isConnected && net.isInternetReachable !== false) sync();
      else setStatus((s) => (s === "syncing" ? s : "offline"));
    });
    const sub = RNAppState.addEventListener("change", (next) => {
      if (next === "active") sync();
    });
    return () => {
      unsubscribe();
      sub.remove();
    };
  }, [ready, sync]);

  const signIn = useCallback(
    async (apiUrl: string, email: string, password: string) => {
      const cleanUrl = apiUrl.trim().replace(/\/+$/, "");
      const result = await api.login(cleanUrl, email.trim(), password);
      if (typeof result.token !== "string" || !result.staff) {
        throw new Error(
          "The server did not return an app token. Make sure the website is running the latest code, then try again.",
        );
      }
      await SecureStore.setItemAsync(TOKEN_KEY, result.token);
      tokenRef.current = result.token;
      // A different account must not inherit the previous account's cached data.
      const sameUser = stateRef.current.staff?.id === result.staff.id;
      commit({
        ...(sameUser ? stateRef.current : initial),
        apiUrl: cleanUrl,
        staff: result.staff,
      });
      setStatus("idle");
      setMessage("");
      sync();
    },
    [commit, sync],
  );

  const signOut = useCallback(async () => {
    const pendingCount = stateRef.current.creates.length + stateRef.current.patches.length;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    tokenRef.current = null;
    // Unsynced work is kept so nothing is lost; synced data is cleared.
    commit(
      pendingCount > 0
        ? { ...stateRef.current }
        : { ...initial, apiUrl: stateRef.current.apiUrl },
    );
    setStatus("signed-out");
  }, [commit]);

  const editBooking = useCallback(
    (id: string, fields: BookingPatch) => {
      update((s) => {
        const existing = s.patches.find((p) => p.bookingId === id);
        // Later edits override earlier ones field by field (last edit wins).
        const merged: PatchOp = {
          bookingId: id,
          fields: { ...existing?.fields, ...fields },
          at: Date.now(),
        };
        return {
          ...s,
          patches: [...s.patches.filter((p) => p.bookingId !== id), merged],
          bookings: s.bookings.map((b) => (b.id === id ? applyPatch(b, fields) : b)),
        };
      });
      sync();
    },
    [update, sync],
  );

  const addBooking = useCallback(
    (draft: NewBooking) => {
      const localId = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      update((s) => ({
        ...s,
        creates: [...s.creates, { localId, payload: draft, at: Date.now() }],
        bookings: [bookingFromDraft(localId, draft), ...s.bookings],
      }));
      sync();
    },
    [update, sync],
  );

  const dismissRejected = useCallback(
    (at: number) => update((s) => ({ ...s, rejected: s.rejected.filter((r) => r.at !== at) })),
    [update],
  );

  const pendingIds = new Set([
    ...state.patches.map((p) => p.bookingId),
    ...state.creates.map((c) => c.localId),
  ]);

  return {
    state,
    ready,
    status,
    message,
    pendingCount: state.patches.length + state.creates.length,
    isPending: (b: Booking) => pendingIds.has(b.id),
    signedIn: !!state.staff && !!tokenRef.current,
    signIn,
    signOut,
    sync,
    editBooking,
    addBooking,
    dismissRejected,
  };
}

// Remove only the op that was sent; a newer edit to the same booking must survive.
function removePatch(patches: PatchOp[], sent: PatchOp) {
  return patches.filter((p) => !(p.bookingId === sent.bookingId && p.at === sent.at));
}
