import { storage } from '@/go/web/storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import { CatalogProduct } from './api';

export interface CartLine {
  product: CatalogProduct;
  quantity: number;
  modifierIds: string[];
  /** A note for this dish only ("no onions"): goes to the restaurant and the courier. */
  comment?: string;
}

interface CartActions {
  addItem: (partnerId: string, branchId: string, product: CatalogProduct, modifierIds: string[], minOrderAmount?: number | null, quantity?: number) => void;
  removeLine: (index: number) => void;
  setQuantity: (index: number, quantity: number) => void;
  setComment: (index: number, comment: string) => void;
  clear: () => void;
}

interface CartState extends CartActions {
  branchId: string | null;
  partnerId: string | null;
  minOrderAmount: number | null;
  lines: CartLine[];
  productsTotal: number;
}

const CartContext = createContext<CartState | null>(null);
/** The cart's buttons only — they never change, so a screen that only ADDS (a menu) is not redrawn when the cart changes. */
const CartActionsContext = createContext<CartActions | null>(null);
const CART_STORAGE_KEY = 'delivery_mini_app_cart';

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}

/** addItem / removeLine / setQuantity / clear without the cart's contents: use it where the lines are not shown. */
export function useCartActions() {
  const ctx = useContext(CartActionsContext);
  if (!ctx) throw new Error('useCartActions must be used within CartProvider');
  return ctx;
}

function lineTotal(line: CartLine): number {
  const modifiersTotal = line.modifierIds.reduce((sum, id) => {
    const modifier = line.product.modifiers.find((m) => m.id === id);
    return sum + (modifier ? Number(modifier.priceDelta) : 0);
  }, 0);
  return (Number(line.product.price) + modifiersTotal) * line.quantity;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [branchId, setBranchId] = useState<string | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [minOrderAmount, setMinOrderAmount] = useState<number | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  // read by addItem, which must keep one identity (see CartActionsContext)
  const branchRef = useRef<string | null>(null);
  branchRef.current = branchId;

  // A closed Telegram Mini App is fully unmounted, not backgrounded — so
  // without this, every "close the chat, come back in 10 minutes" (which
  // is completely normal usage) silently wipes the cart. Persisted
  // client-side only; nothing here is sent to the backend until checkout.
  useEffect(() => {
    try {
      const raw = storage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.branchId && Array.isArray(saved.lines)) {
          setBranchId(saved.branchId);
          setPartnerId(saved.partnerId ?? null);
          setMinOrderAmount(saved.minOrderAmount ?? null);
          setLines(saved.lines);
        }
      }
    } catch {
      // corrupt/old-shape cache — start with an empty cart rather than crash
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return; // don't overwrite the saved cart with the initial empty state before we've loaded it
    storage.setItem(CART_STORAGE_KEY, JSON.stringify({ branchId, partnerId, minOrderAmount, lines }));
  }, [hydrated, branchId, partnerId, minOrderAmount, lines]);

  // A cart only ever holds items from one branch at a time — adding from a
  // different branch replaces the cart, same convention most delivery apps
  // use rather than silently mixing prep times/delivery fees from two places.
  const addItem = useCallback(
    (newPartnerId: string, newBranchId: string, product: CatalogProduct, modifierIds: string[], newMinOrderAmount?: number | null, quantity = 1) => {
      const sameBranch = branchRef.current === newBranchId;
      setLines((prev) => {
        const base = sameBranch ? prev : [];
        const signature = JSON.stringify([...modifierIds].sort());
        const existingIndex = base.findIndex((l) => l.product.id === product.id && JSON.stringify([...l.modifierIds].sort()) === signature);
        if (existingIndex >= 0) {
          const next = [...base];
          next[existingIndex] = { ...next[existingIndex], quantity: next[existingIndex].quantity + quantity };
          return next;
        }
        return [...base, { product, quantity, modifierIds }];
      });
      branchRef.current = newBranchId;
      setBranchId(newBranchId);
      setPartnerId(newPartnerId);
      if (newMinOrderAmount !== undefined) setMinOrderAmount(newMinOrderAmount);
    },
    [],
  );

  const removeLine = useCallback((index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const setQuantity = useCallback((index: number, quantity: number) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, quantity: Math.max(1, quantity) } : l)));
  }, []);

  const setComment = useCallback((index: number, comment: string) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, comment: comment.slice(0, 300) } : l)));
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    branchRef.current = null;
    setBranchId(null);
    setPartnerId(null);
    setMinOrderAmount(null);
    storage.removeItem(CART_STORAGE_KEY);
  }, []);

  const productsTotal = useMemo(() => lines.reduce((sum, l) => sum + lineTotal(l), 0), [lines]);
  const actions = useMemo<CartActions>(() => ({ addItem, removeLine, setQuantity, setComment, clear }), [addItem, removeLine, setQuantity, setComment, clear]);
  const value = useMemo<CartState>(
    () => ({ branchId, partnerId, minOrderAmount, lines, productsTotal, ...actions }),
    [branchId, partnerId, minOrderAmount, lines, productsTotal, actions],
  );

  return (
    <CartActionsContext.Provider value={actions}>
      <CartContext.Provider value={value}>{children}</CartContext.Provider>
    </CartActionsContext.Provider>
  );
}
