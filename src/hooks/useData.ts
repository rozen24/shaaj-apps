import { useContext } from "react";
import { DataContext } from "@/providers/DataProvider";

export function useData() {
  return useContext(DataContext);
}
