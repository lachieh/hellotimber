// Its own module so Home.tsx exports only components, which React Fast Refresh needs.
import { createContext } from "react";
import type { HomeView } from "./view";

export const HomeViewContext = createContext<HomeView | undefined>(undefined);
