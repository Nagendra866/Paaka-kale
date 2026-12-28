import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { computePrice } from '../lib/constants';

const CART_KEY = 'pakakale_cart_v1';
const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  const addItem = (drink, options = {}) => {
    const sizeLabel = options.sizeLabel || '250 ml';
    const sweetness = options.sweetness || 'Organic Jaggery';
    const quantity = Math.max(1, Number(options.quantity) || 1);
    const unitPrice = computePrice(drink.price, sizeLabel);
    const key = `${drink.id}::${sizeLabel}::${sweetness}`;

    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: Math.min(20, i.quantity + quantity) } : i
        );
      }
      return [
        ...prev,
        {
          key,
          drinkId: drink.id,
          name: drink.name,
          milletType: drink.milletType,
          imageUrl: drink.imageUrl,
          sizeLabel,
          sweetness,
          unitPrice,
          quantity,
        },
      ];
    });
  };

  const updateQuantity = (key, delta) => {
    setItems((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (key) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const clearCart = () => {
    setItems([]);
  };

  const totals = useMemo(() => {
    const count = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const deliveryFee = subtotal === 0 ? 0 : subtotal >= 299 ? 0 : 35;
    const gstAmount = Math.round(subtotal * 0.05);
    const totalAmount = subtotal + deliveryFee + gstAmount;
    const freeDeliveryRemaining = Math.max(0, 299 - subtotal);
    return { count, subtotal, deliveryFee, gstAmount, totalAmount, freeDeliveryRemaining };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        setIsOpen,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        totals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
