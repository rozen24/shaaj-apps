import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchEmployeeOrders, fetchOrders, fetchProducts } from "@/api/client";
import type { Order, Product } from "@/types";
import { useAuth } from "@/hooks/useAuth";

type DataContextValue = {
  orders: Order[];
  products: Product[];
  employeeOrders: Order[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const defaultValue: DataContextValue = {
  orders: [],
  products: [],
  employeeOrders: [],
  loading: false,
  error: null,
  refresh: async () => undefined,
};

export const DataContext = createContext<DataContextValue>(defaultValue);

export function DataProvider({ children }: { children: ReactNode }) {
  const { tokens, role, isAuthenticated } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [employeeOrders, setEmployeeOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const token = tokens?.accessToken;

  const refresh = useCallback(async () => {
    if (!token || !role) {
      setOrders([]);
      setProducts([]);
      setEmployeeOrders([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (role === "admin") {
        const [ordersPayload, productsPayload] = await Promise.all([
          fetchOrders(token),
          fetchProducts(token),
        ]);
        setOrders(ordersPayload);
        setProducts(productsPayload);
        setEmployeeOrders([]);
      } else {
        const employeeOrdersPayload = await fetchEmployeeOrders(token);
        setEmployeeOrders(employeeOrdersPayload);
        setOrders([]);
        setProducts([]);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load data";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [token, role]);

  useEffect(() => {
    if (!isAuthenticated) {
      setOrders([]);
      setProducts([]);
      setEmployeeOrders([]);
      setLoading(false);
      setError(null);
      return;
    }
    void refresh();
  }, [isAuthenticated, refresh]);

  const value = useMemo<DataContextValue>(
    () => ({
      orders,
      products,
      employeeOrders,
      loading,
      error,
      refresh,
    }),
    [orders, products, employeeOrders, loading, error, refresh]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
