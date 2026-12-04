import { createContext } from "react";
import type { HomeView } from "./view";

export const HomeViewContext = createContext<HomeView | undefined>(undefined);
